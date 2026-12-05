import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import type { AttendanceSource, IngestPunchesResult, RawDevicePunch } from './attendance.types.js'

export class PunchProcessorService {
  /**
   * Ingest a batch of punches from a biometric device (fingerprint or face recognition)
   */
  async ingestPunches(
    companyId: string,
    branchId: string,
    deviceId: string | null,
    rawPunches: RawDevicePunch[],
    source: AttendanceSource
  ): Promise<IngestPunchesResult> {
    const result: IngestPunchesResult = {
      totalReceived: rawPunches.length,
      newPunches: 0,
      duplicatesSkipped: 0,
      unmappedEmployees: 0,
      recordsUpdated: 0,
      errors: [],
    }

    if (!rawPunches.length) {
      return result
    }

    // 1. Fetch all active employees for this company & branch to build an ID lookup map
    const employees = await prisma.employee.findMany({
      where: {
        companyId,
        ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        deviceEmployeeId: true,
        branchId: true,
        employeeShifts: {
          where: {
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gte: new Date() } },
            ],
          },
          include: {
            shiftMaster: true,
          },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
    })

    // Create lookup maps: deviceEmployeeId -> employee, id -> employee, phone -> employee
    const byDeviceId = new Map<string, typeof employees[0]>()
    const byId = new Map<string, typeof employees[0]>()
    const byPhone = new Map<string, typeof employees[0]>()

    for (const emp of employees) {
      byId.set(emp.id, emp)
      if (emp.deviceEmployeeId) {
        byDeviceId.set(emp.deviceEmployeeId.trim().toLowerCase(), emp)
      }
      if (emp.phone) {
        byPhone.set(emp.phone.trim(), emp)
      }
    }

    // Track dates and employees that need attendance recalculation
    const affectedRollups = new Map<string, { employeeId: string; date: Date; dateStr: string }>()

    for (const raw of rawPunches) {
      const devUid = String(raw.deviceUserId || '').trim()
      if (!devUid) {
        result.errors.push('Punch received with empty deviceUserId')
        continue
      }

      // Map to employee: check deviceEmployeeId, then id, then phone
      const emp =
        byDeviceId.get(devUid.toLowerCase()) ||
        byId.get(devUid) ||
        byPhone.get(devUid)

      if (!emp) {
        result.unmappedEmployees++
        result.errors.push(`Unmapped biometric device ID: "${devUid}". Please link in employee master.`)
        continue
      }

      const punchTime = new Date(raw.timestamp)
      if (isNaN(punchTime.getTime())) {
        result.errors.push(`Invalid timestamp for employee ${emp.name} (${devUid}): ${String(raw.timestamp)}`)
        continue
      }

      // Check for exact duplicate (unique constraint: employeeId, punchTime, source)
      const existingExact = await prisma.attendancePunch.findFirst({
        where: {
          employeeId: emp.id,
          punchTime,
          source,
        },
      })

      if (existingExact) {
        result.duplicatesSkipped++
        continue
      }

      // Debounce check: prevent double punches within 60 seconds
      const sixtySecondsAgo = new Date(punchTime.getTime() - 60 * 1000)
      const sixtySecondsAfter = new Date(punchTime.getTime() + 60 * 1000)

      const recentNearbyPunch = await prisma.attendancePunch.findFirst({
        where: {
          employeeId: emp.id,
          punchTime: {
            gte: sixtySecondsAgo,
            lte: sixtySecondsAfter,
          },
        },
      })

      if (recentNearbyPunch) {
        result.duplicatesSkipped++
        continue
      }

      // Insert raw verified punch
      const createdPunch = await prisma.attendancePunch.create({
        data: {
          companyId,
          branchId: emp.branchId || branchId,
          employeeId: emp.id,
          deviceId: deviceId || null,
          punchTime,
          punchType: raw.punchType || 'AUTO',
          source,
          deviceUserId: devUid,
          verified: true,
          verificationMode: raw.verificationMode || (source === 'FACE_RECOGNITION' ? 'FACE' : 'FINGERPRINT'),
          rawPayload: raw.rawPayload ? (raw.rawPayload as Prisma.InputJsonValue) : Prisma.JsonNull,
          processed: false,
        },
      })

      result.newPunches++

      // Queue for daily rollup calculation
      const dateStr = punchTime.toISOString().slice(0, 10)
      const rollupKey = `${emp.id}_${dateStr}`
      affectedRollups.set(rollupKey, {
        employeeId: emp.id,
        date: new Date(`${dateStr}T00:00:00.000Z`),
        dateStr,
      })
    }

    // 2. Perform daily rollup for all affected employees and dates
    for (const [key, rollup] of affectedRollups) {
      try {
        const emp = byId.get(rollup.employeeId)
        if (!emp) continue

        await this.rollupDailyAttendance({
          companyId,
          branchId: emp.branchId || branchId,
          employee: emp,
          date: rollup.date,
          dateStr: rollup.dateStr,
          defaultSource: source,
          deviceId: deviceId || null,
        })

        result.recordsUpdated++
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        result.errors.push(`Error processing attendance rollup for ${key}: ${msg}`)
      }
    }

    return result
  }

  /**
   * Compute daily attendance record from punches, considering assigned shift rules
   */
  private async rollupDailyAttendance(params: {
    companyId: string
    branchId: string
    employee: {
      id: string
      name: string
      branchId: string | null
      employeeShifts?: Array<{
        shiftMaster: {
          id: string
          name: string
          startTime: string
          endTime: string
          graceMinutes: number
          breakDurationMinutes: number
          workingHours: Prisma.Decimal
          overtimeEligible: boolean
        }
      }>
    }
    date: Date
    dateStr: string
    defaultSource: AttendanceSource
    deviceId: string | null
  }) {
    const { companyId, branchId, employee, date, defaultSource, deviceId } = params

    // Fetch start and end of that day in UTC
    const startOfDay = new Date(date)
    const endOfDay = new Date(date)
    endOfDay.setUTCHours(23, 59, 59, 999)

    // Fetch all punches for this employee on this date
    const dayPunches = await prisma.attendancePunch.findMany({
      where: {
        employeeId: employee.id,
        punchTime: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
      orderBy: { punchTime: 'asc' },
    })

    if (!dayPunches.length) return

    const earliestPunch = dayPunches[0]!
    const latestPunch = dayPunches[dayPunches.length - 1]!

    const checkIn = earliestPunch.punchTime
    // Only set checkOut if there are multiple punches and latest is after earliest by at least 1 minute
    const checkOut =
      dayPunches.length > 1 && latestPunch.punchTime.getTime() > checkIn.getTime() + 60 * 1000
        ? latestPunch.punchTime
        : null

    let workHours = 0
    let overtimeHours = 0

    // Retrieve active shift configuration if assigned
    const assignedShift = employee.employeeShifts?.[0]?.shiftMaster
    const shiftStandardHours = assignedShift ? Number(assignedShift.workingHours) : 8.0
    const breakMinutes = assignedShift?.breakDurationMinutes ?? 0

    if (checkIn && checkOut) {
      const durationMs = checkOut.getTime() - checkIn.getTime()
      let grossHours = durationMs / (1000 * 60 * 60)

      // Subtract lunch/break if worked more than 4 hours
      if (grossHours >= 4 && breakMinutes > 0) {
        grossHours = Math.max(0, grossHours - breakMinutes / 60)
      }

      workHours = Number(grossHours.toFixed(2))

      // Overtime calculation
      if (assignedShift?.overtimeEligible && workHours > shiftStandardHours) {
        overtimeHours = Number((workHours - shiftStandardHours).toFixed(2))
      }
    }

    // Determine status
    let status = 'PRESENT'
    if (workHours > 0) {
      if (workHours >= 6.0) {
        status = 'PRESENT'
      } else if (workHours >= 3.0) {
        status = 'HALF_DAY'
      } else {
        status = 'HALF_DAY'
      }
    } else {
      // Single punch logged
      status = 'PRESENT'
    }

    // Check if existing record exists
    const existing = await prisma.attendanceRecord.findUnique({
      where: {
        employeeId_date: {
          employeeId: employee.id,
          date,
        },
      },
    })

    const effectiveBranchId = employee.branchId || branchId

    let recordId: string
    if (existing) {
      const updated = await prisma.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          checkIn: existing.checkIn ? (checkIn < existing.checkIn ? checkIn : existing.checkIn) : checkIn,
          checkOut: checkOut ? (existing.checkOut && existing.checkOut > checkOut ? existing.checkOut : checkOut) : existing.checkOut,
          workHours: new Prisma.Decimal(Math.max(Number(existing.workHours), workHours)),
          overtimeHours: new Prisma.Decimal(Math.max(Number(existing.overtimeHours), overtimeHours)),
          status: existing.status === 'LEAVE' || existing.status === 'WEEK_OFF' || existing.status === 'HOLIDAY' ? existing.status : status,
          source: defaultSource,
          deviceId: deviceId || existing.deviceId,
        },
      })
      recordId = updated.id
    } else {
      const created = await prisma.attendanceRecord.create({
        data: {
          companyId,
          branchId: effectiveBranchId,
          employeeId: employee.id,
          date,
          checkIn,
          checkOut,
          status,
          workHours: new Prisma.Decimal(workHours),
          overtimeHours: new Prisma.Decimal(overtimeHours),
          source: defaultSource,
          deviceId,
          remarks: `Recorded automatically via ${defaultSource.replace('_', ' ').toLowerCase()}`,
        },
      })
      recordId = created.id
    }

    // Mark punches as processed and link attendance record
    await prisma.attendancePunch.updateMany({
      where: {
        id: { in: dayPunches.map((p) => p.id) },
      },
      data: {
        processed: true,
        attendanceRecordId: recordId,
      },
    })
  }
}

export const punchProcessorService = new PunchProcessorService()
