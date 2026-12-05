import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { BadRequestError, ForbiddenError, NotFoundError } from '../common/errors/app-error.js'
import type {
  AttendanceAuditItem,
  CorrectAttendanceDto,
  RecordManualAttendanceDto,
} from './attendance.types.js'

export interface ActorContext {
  id: string
  name?: string | null
  role?: string | null
}

export class AttendanceCorrectionService {
  /**
   * Record manual attendance entry with audit logging
   */
  async recordManualAttendance(
    companyId: string,
    branchId: string | undefined,
    dto: RecordManualAttendanceDto,
    actor: ActorContext
  ) {
    const employee = await prisma.employee.findFirst({
      where: {
        id: dto.employeeId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
      include: {
        employeeShifts: {
          where: {
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
          },
          include: { shiftMaster: true },
          take: 1,
        },
      },
    })

    if (!employee) {
      throw new NotFoundError('Employee not found or unauthorized for this branch/company.')
    }

    const dateObj = new Date(`${dto.date}T00:00:00.000Z`)
    const checkInDate = dto.checkIn ? new Date(dto.checkIn) : null
    const checkOutDate = dto.checkOut ? new Date(dto.checkOut) : null

    let workHours = dto.workHours !== undefined ? Number(dto.workHours) : 0
    let overtimeHours = dto.overtimeHours !== undefined ? Number(dto.overtimeHours) : 0

    if (dto.workHours === undefined && checkInDate && checkOutDate) {
      const diffMs = checkOutDate.getTime() - checkInDate.getTime()
      if (diffMs > 0) {
        workHours = Number((diffMs / (1000 * 60 * 60)).toFixed(2))
        const assignedShift = employee.employeeShifts?.[0]?.shiftMaster
        const standardHours = assignedShift ? Number(assignedShift.workingHours) : 8.0
        if (assignedShift?.overtimeEligible && workHours > standardHours) {
          overtimeHours = Number((workHours - standardHours).toFixed(2))
        }
      }
    }

    const status = dto.status || (workHours >= 6 ? 'PRESENT' : workHours >= 3 ? 'HALF_DAY' : 'PRESENT')
    const effectiveBranchId = branchId || employee.branchId || null

    const existing = await prisma.attendanceRecord.findUnique({
      where: {
        employeeId_date: {
          employeeId: dto.employeeId,
          date: dateObj,
        },
      },
    })

    let record
    if (existing) {
      // Create audit log for modification
      await prisma.attendanceAuditLog.create({
        data: {
          attendanceId: existing.id,
          companyId,
          branchId: effectiveBranchId,
          employeeId: employee.id,
          action: 'STATUS_CHANGED',
          previousStatus: existing.status,
          newStatus: status,
          previousCheckIn: existing.checkIn,
          newCheckIn: checkInDate,
          previousCheckOut: existing.checkOut,
          newCheckOut: checkOutDate,
          previousWorkHours: existing.workHours,
          newWorkHours: new Prisma.Decimal(workHours),
          previousOvertime: existing.overtimeHours,
          newOvertime: new Prisma.Decimal(overtimeHours),
          reason: dto.remarks || 'Manual attendance updated',
          performedById: actor.id,
          performedByName: actor.name || 'User',
          performedByRole: actor.role || 'MANAGER',
          source: 'MANUAL',
        },
      })

      record = await prisma.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          checkIn: checkInDate,
          checkOut: checkOutDate,
          status,
          workHours: new Prisma.Decimal(workHours),
          overtimeHours: new Prisma.Decimal(overtimeHours),
          source: 'MANUAL',
          remarks: dto.remarks || existing.remarks,
        },
        include: {
          employee: {
            select: {
              id: true,
              name: true,
              phone: true,
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, name: true } },
            },
          },
        },
      })
    } else {
      record = await prisma.attendanceRecord.create({
        data: {
          companyId,
          branchId: effectiveBranchId,
          employeeId: dto.employeeId,
          date: dateObj,
          checkIn: checkInDate,
          checkOut: checkOutDate,
          status,
          workHours: new Prisma.Decimal(workHours),
          overtimeHours: new Prisma.Decimal(overtimeHours),
          source: 'MANUAL',
          remarks: dto.remarks || 'Manual attendance recorded',
        },
        include: {
          employee: {
            select: {
              id: true,
              name: true,
              phone: true,
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, name: true } },
            },
          },
        },
      })

      // Log creation audit
      await prisma.attendanceAuditLog.create({
        data: {
          attendanceId: record.id,
          companyId,
          branchId: effectiveBranchId,
          employeeId: employee.id,
          action: 'CREATED',
          previousStatus: null,
          newStatus: status,
          previousCheckIn: null,
          newCheckIn: checkInDate,
          previousCheckOut: null,
          newCheckOut: checkOutDate,
          previousWorkHours: null,
          newWorkHours: new Prisma.Decimal(workHours),
          previousOvertime: null,
          newOvertime: new Prisma.Decimal(overtimeHours),
          reason: dto.remarks || 'Manual attendance initially recorded',
          performedById: actor.id,
          performedByName: actor.name || 'User',
          performedByRole: actor.role || 'MANAGER',
          source: 'MANUAL',
        },
      })
    }

    return record
  }

  /**
   * Correct an existing attendance record (requires a mandatory reason)
   */
  async correctAttendance(
    companyId: string,
    branchId: string | undefined,
    attendanceId: string,
    dto: CorrectAttendanceDto,
    actor: ActorContext
  ) {
    if (!dto.reason || typeof dto.reason !== 'string' || dto.reason.trim().length < 3) {
      throw new BadRequestError('Reason for attendance correction is mandatory (minimum 3 characters).')
    }

    const record = await prisma.attendanceRecord.findFirst({
      where: {
        id: attendanceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
      include: {
        employee: true,
      },
    })

    if (!record) {
      throw new NotFoundError('Attendance record not found or unauthorized for this branch scope.')
    }

    const newCheckIn = dto.checkIn !== undefined ? (dto.checkIn ? new Date(dto.checkIn) : null) : record.checkIn
    const newCheckOut = dto.checkOut !== undefined ? (dto.checkOut ? new Date(dto.checkOut) : null) : record.checkOut

    let newWorkHours = dto.workHours !== undefined ? Number(dto.workHours) : Number(record.workHours)
    let newOvertime = dto.overtimeHours !== undefined ? Number(dto.overtimeHours) : Number(record.overtimeHours)

    if (dto.workHours === undefined && newCheckIn && newCheckOut) {
      const diffMs = newCheckOut.getTime() - newCheckIn.getTime()
      if (diffMs > 0) {
        newWorkHours = Number((diffMs / (1000 * 60 * 60)).toFixed(2))
      }
    }

    const newStatus = dto.status || record.status

    // 1. Write immutable audit log entry
    await prisma.attendanceAuditLog.create({
      data: {
        attendanceId: record.id,
        companyId,
        branchId: record.branchId,
        employeeId: record.employeeId,
        action: 'CORRECTED',
        previousStatus: record.status,
        newStatus,
        previousCheckIn: record.checkIn,
        newCheckIn,
        previousCheckOut: record.checkOut,
        newCheckOut,
        previousWorkHours: record.workHours,
        newWorkHours: new Prisma.Decimal(newWorkHours),
        previousOvertime: record.overtimeHours,
        newOvertime: new Prisma.Decimal(newOvertime),
        reason: dto.reason.trim(),
        performedById: actor.id,
        performedByName: actor.name || 'User',
        performedByRole: actor.role || 'MANAGER',
        source: 'MANUAL',
      },
    })

    // 2. Update record
    const updated = await prisma.attendanceRecord.update({
      where: { id: record.id },
      data: {
        status: newStatus,
        checkIn: newCheckIn,
        checkOut: newCheckOut,
        workHours: new Prisma.Decimal(newWorkHours),
        overtimeHours: new Prisma.Decimal(newOvertime),
        remarks: dto.remarks !== undefined ? dto.remarks : record.remarks,
      },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
    })

    return updated
  }

  /**
   * Retrieve audit history for an attendance record
   */
  async getAttendanceAudit(
    companyId: string,
    branchId: string | undefined,
    attendanceId: string
  ): Promise<AttendanceAuditItem[]> {
    const record = await prisma.attendanceRecord.findFirst({
      where: {
        id: attendanceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })

    if (!record) {
      throw new NotFoundError('Attendance record not found or inaccessible.')
    }

    const logs = await prisma.attendanceAuditLog.findMany({
      where: {
        attendanceId,
        companyId,
      },
      orderBy: { createdAt: 'desc' },
    })

    return logs.map((log) => ({
      id: log.id,
      attendanceId: log.attendanceId,
      companyId: log.companyId,
      branchId: log.branchId,
      employeeId: log.employeeId,
      action: log.action,
      previousStatus: log.previousStatus,
      newStatus: log.newStatus,
      previousCheckIn: log.previousCheckIn ? log.previousCheckIn.toISOString() : null,
      newCheckIn: log.newCheckIn ? log.newCheckIn.toISOString() : null,
      previousCheckOut: log.previousCheckOut ? log.previousCheckOut.toISOString() : null,
      newCheckOut: log.newCheckOut ? log.newCheckOut.toISOString() : null,
      previousWorkHours: log.previousWorkHours ? Number(log.previousWorkHours) : null,
      newWorkHours: log.newWorkHours ? Number(log.newWorkHours) : null,
      previousOvertime: log.previousOvertime ? Number(log.previousOvertime) : null,
      newOvertime: log.newOvertime ? Number(log.newOvertime) : null,
      reason: log.reason,
      performedById: log.performedById,
      performedByName: log.performedByName,
      performedByRole: log.performedByRole,
      source: log.source,
      createdAt: log.createdAt.toISOString(),
    }))
  }
}

export const attendanceCorrectionService = new AttendanceCorrectionService()
