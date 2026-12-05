import type { Request, Response, NextFunction } from 'express'
import { createHash } from 'node:crypto'
import { prisma } from '../lib/prisma.js'
import {
  extractRequestedBranchId,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization.js'
import { ForbiddenError, UnauthorizedError, BadRequestError } from '../common/errors/app-error.js'
import { createSuccessResponse } from '../common/types/api-response.js'
import { attendanceCorrectionService } from './attendance-correction.service.js'
import { attendanceDeviceService } from './device.service.js'
import { punchProcessorService } from './punch-processor.service.js'
import {
  manualAttendanceSchema,
  correctAttendanceSchema,
  createAttendanceDeviceSchema,
  updateAttendanceDeviceSchema,
  simulatePunchSchema,
  listAttendanceQuerySchema,
  ingestPunchesSchema,
} from './attendance.validator.js'
import type {
  AttendanceSource,
  AttendanceStatus,
  CreateAttendanceDeviceDto,
  CorrectAttendanceDto,
  DeviceStatus,
  DeviceType,
  PunchType,
  RawDevicePunch,
  RecordManualAttendanceDto,
  SimulatePunchDto,
  UpdateAttendanceDeviceDto,
} from './attendance.types.js'

interface AuthContext {
  companyId: string
  branchId?: string | undefined
  user: AuthenticatedUser
}

function getAuthContext(req: Request, res: Response): AuthContext {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')

  const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))
  const requestedCompanyId =
    (typeof req.query.companyId === 'string' && req.query.companyId.trim()) ||
    (typeof req.body?.companyId === 'string' && req.body.companyId.trim()) ||
    undefined

  if (requestedCompanyId && !userCompanyIds.includes(requestedCompanyId)) {
    throw new ForbiddenError('You do not have permission to access data in this company.')
  }

  const companyId = requestedCompanyId || userCompanyIds[0] || ''
  if (!companyId) {
    throw new ForbiddenError('Company context required.')
  }

  const requestedBranchId = extractRequestedBranchId(req)
  if (requestedBranchId) {
    if (!isUserAuthorizedForBranch(user, requestedBranchId)) {
      throw new ForbiddenError('You do not have permission to access data in this branch.')
    }
    return { companyId, branchId: requestedBranchId, user }
  }

  if (isOrganizationAdmin(user)) {
    return { companyId, branchId: undefined, user }
  }

  const branchGrants = user.grants.filter((g) => g.companyId === companyId && g.branchId)
  if (branchGrants.length === 1 && branchGrants[0]?.branchId) {
    return { companyId, branchId: branchGrants[0].branchId, user }
  }

  if (branchGrants.length === 0) {
    return { companyId, branchId: undefined, user }
  }

  throw new ForbiddenError('Branch specification required for multi-branch user.')
}

// ─── Attendance Records ──────────────────────────────────────────────────────────

export async function listAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const query = listAttendanceQuerySchema.parse(req.query)

    const where: any = {
      companyId,
      ...(branchId ? { branchId } : {}),
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.source ? { source: query.source } : {}),
    }

    if (query.date) {
      where.date = new Date(`${query.date}T00:00:00.000Z`)
    } else if (query.startDate || query.endDate) {
      where.date = {
        ...(query.startDate ? { gte: new Date(`${query.startDate}T00:00:00.000Z`) } : {}),
        ...(query.endDate ? { lte: new Date(`${query.endDate}T00:00:00.000Z`) } : {}),
      }
    }

    if (query.departmentId || query.designationId || query.search) {
      where.employee = {
        ...(where.employee || {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(query.designationId ? { designationId: query.designationId } : {}),
        ...(query.search
          ? {
              name: {
                contains: query.search.trim(),
                mode: 'insensitive',
              },
            }
          : {}),
      }
    }

    const records = await prisma.attendanceRecord.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            deviceEmployeeId: true,
            departmentId: true,
            designationId: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        device: {
          select: {
            id: true,
            name: true,
            deviceType: true,
          },
        },
      },
      orderBy: { date: 'desc' },
    })

    res.json(createSuccessResponse(records, 'Attendance records retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function recordManualAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId, user } = getAuthContext(req, res)
    const validated = manualAttendanceSchema.parse(req.body)

    const dto: RecordManualAttendanceDto = {
      employeeId: validated.employeeId,
      date: validated.date,
      ...(validated.status ? { status: validated.status as AttendanceStatus } : {}),
      ...(validated.checkIn !== undefined ? { checkIn: validated.checkIn } : {}),
      ...(validated.checkOut !== undefined ? { checkOut: validated.checkOut } : {}),
      ...(validated.workHours !== undefined ? { workHours: validated.workHours } : {}),
      ...(validated.overtimeHours !== undefined ? { overtimeHours: validated.overtimeHours } : {}),
      ...(validated.remarks !== undefined ? { remarks: validated.remarks } : {}),
    }

    const record = await attendanceCorrectionService.recordManualAttendance(
      companyId,
      branchId,
      dto,
      {
        id: user.id,
        name: user.id,
        role: user.grants?.[0]?.roleCode || 'ADMIN',
      }
    )

    res.status(201).json(createSuccessResponse(record, 'Manual attendance recorded successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function correctAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId, user } = getAuthContext(req, res)
    const attendanceId = req.params.id as string
    const validated = correctAttendanceSchema.parse(req.body)

    const dto: CorrectAttendanceDto = {
      reason: validated.reason,
      ...(validated.status ? { status: validated.status as AttendanceStatus } : {}),
      ...(validated.checkIn !== undefined ? { checkIn: validated.checkIn } : {}),
      ...(validated.checkOut !== undefined ? { checkOut: validated.checkOut } : {}),
      ...(validated.workHours !== undefined ? { workHours: validated.workHours } : {}),
      ...(validated.overtimeHours !== undefined ? { overtimeHours: validated.overtimeHours } : {}),
      ...(validated.remarks !== undefined ? { remarks: validated.remarks } : {}),
    }

    const record = await attendanceCorrectionService.correctAttendance(
      companyId,
      branchId,
      attendanceId,
      dto,
      {
        id: user.id,
        name: user.id,
        role: user.grants?.[0]?.roleCode || 'ADMIN',
      }
    )

    res.json(createSuccessResponse(record, 'Attendance record corrected successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function getAttendanceAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const attendanceId = req.params.id as string

    const auditTrail = await attendanceCorrectionService.getAttendanceAudit(
      companyId,
      branchId,
      attendanceId
    )

    res.json(createSuccessResponse(auditTrail, 'Attendance audit history retrieved.'))
  } catch (err) {
    next(err)
  }
}

// ─── Biometric Device Management ──────────────────────────────────────────────────

export async function listDevices(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceType = req.query.deviceType as DeviceType | undefined

    const devices = await attendanceDeviceService.listDevices(companyId, branchId, deviceType)
    res.json(createSuccessResponse(devices, 'Attendance devices retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function registerDevice(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = createAttendanceDeviceSchema.parse(req.body)

    const targetBranchId = validated.branchId || branchId
    if (!targetBranchId) {
      throw new BadRequestError('Branch ID is required to register a biometric device.')
    }

    const dto: CreateAttendanceDeviceDto = {
      branchId: targetBranchId,
      name: validated.name,
      deviceType: validated.deviceType,
      ...(validated.model !== undefined ? { model: validated.model } : {}),
      ...(validated.serialNumber !== undefined ? { serialNumber: validated.serialNumber } : {}),
      ...(validated.ipAddress !== undefined ? { ipAddress: validated.ipAddress } : {}),
      ...(validated.port !== undefined ? { port: validated.port } : {}),
      ...(validated.protocol !== undefined ? { protocol: validated.protocol } : {}),
      ...(validated.deviceIdentifier !== undefined ? { deviceIdentifier: validated.deviceIdentifier } : {}),
      ...(validated.config !== undefined ? { config: validated.config } : {}),
    }

    const device = await attendanceDeviceService.registerDevice(
      companyId,
      targetBranchId,
      dto
    )

    res.status(201).json(createSuccessResponse(device, 'Biometric device registered successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function getDevice(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceId = req.params.id as string

    const device = await attendanceDeviceService.getDeviceById(companyId, branchId, deviceId)
    res.json(createSuccessResponse(device, 'Device details retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function updateDevice(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceId = req.params.id as string
    const validated = updateAttendanceDeviceSchema.parse(req.body)

    const dto: UpdateAttendanceDeviceDto = {
      ...(validated.name !== undefined ? { name: validated.name } : {}),
      ...(validated.branchId !== undefined ? { branchId: validated.branchId } : {}),
      ...(validated.model !== undefined ? { model: validated.model } : {}),
      ...(validated.serialNumber !== undefined ? { serialNumber: validated.serialNumber } : {}),
      ...(validated.ipAddress !== undefined ? { ipAddress: validated.ipAddress } : {}),
      ...(validated.port !== undefined ? { port: validated.port } : {}),
      ...(validated.protocol !== undefined ? { protocol: validated.protocol } : {}),
      ...(validated.status !== undefined ? { status: validated.status } : {}),
      ...(validated.deviceIdentifier !== undefined ? { deviceIdentifier: validated.deviceIdentifier } : {}),
      ...(validated.config !== undefined ? { config: validated.config } : {}),
    }

    const device = await attendanceDeviceService.updateDevice(companyId, branchId, deviceId, dto)
    res.json(createSuccessResponse(device, 'Device configuration updated.'))
  } catch (err) {
    next(err)
  }
}

export async function toggleDeviceStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceId = req.params.id as string
    const status = (req.body?.status as string || '').toUpperCase() as DeviceStatus

    if (status !== 'ACTIVE' && status !== 'DISABLED') {
      throw new BadRequestError('Status must be ACTIVE or DISABLED')
    }

    const device = await attendanceDeviceService.toggleDeviceStatus(companyId, branchId, deviceId, status)
    res.json(createSuccessResponse(device, `Device is now ${status.toLowerCase()}.`))
  } catch (err) {
    next(err)
  }
}

export async function deleteDevice(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceId = req.params.id as string

    const result = await attendanceDeviceService.deleteDevice(companyId, branchId, deviceId)
    res.json(createSuccessResponse(result, result.message))
  } catch (err) {
    next(err)
  }
}

export async function testDeviceConnection(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceId = req.params.id as string

    const testResult = await attendanceDeviceService.testDeviceConnection(companyId, branchId, deviceId)
    res.json(createSuccessResponse(testResult, testResult.message))
  } catch (err) {
    next(err)
  }
}

export async function syncDevicePunches(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceId = req.params.id as string

    const result = await attendanceDeviceService.syncDevicePunches(companyId, branchId, deviceId)
    res.json(createSuccessResponse(result, 'Device synchronized successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function getDeviceSyncLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceId = req.params.id as string

    const logs = await attendanceDeviceService.getDeviceSyncLogs(companyId, branchId, deviceId)
    res.json(createSuccessResponse(logs, 'Device sync history retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function simulateDevicePunch(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const deviceId = req.params.id as string
    const validated = simulatePunchSchema.parse(req.body)

    const dto: SimulatePunchDto = {
      deviceUserId: validated.deviceUserId,
      ...(validated.timestamp !== undefined ? { timestamp: validated.timestamp } : {}),
      ...(validated.punchType !== undefined ? { punchType: validated.punchType } : {}),
      ...(validated.verificationMode !== undefined ? { verificationMode: validated.verificationMode } : {}),
    }

    const result = await attendanceDeviceService.simulateDevicePunch(companyId, branchId, deviceId, dto)
    res.json(createSuccessResponse(result, 'Simulated device punch recorded.'))
  } catch (err) {
    next(err)
  }
}

// ─── Hardware Device Webhook (External device push authentication) ─────────────────

export async function handleDeviceWebhookPunch(req: Request, res: Response, next: NextFunction) {
  try {
    const deviceIdHeader = req.headers['x-device-id'] as string
    const secretHeader = (req.headers['x-device-secret'] || req.headers['authorization']) as string

    if (!deviceIdHeader || !secretHeader) {
      throw new UnauthorizedError('Missing biometric device credentials headers.')
    }

    const cleanSecret = secretHeader.startsWith('Bearer ') ? secretHeader.slice(7) : secretHeader
    const hash = createHash('sha256').update(cleanSecret).digest('hex')

    const device = await prisma.attendanceDevice.findFirst({
      where: {
        OR: [
          { id: deviceIdHeader },
          { deviceIdentifier: deviceIdHeader },
        ],
        apiKeyHash: hash,
        status: 'ACTIVE',
      },
    })

    if (!device) {
      throw new UnauthorizedError('Invalid device credentials or device is disabled.')
    }

    const validated = ingestPunchesSchema.parse(req.body)
    const normalizedPunches: RawDevicePunch[] = validated.punches.map((p) => ({
      deviceUserId: p.deviceUserId,
      timestamp: p.timestamp,
      ...(p.punchType !== undefined ? { punchType: p.punchType as PunchType } : {}),
      ...(p.verificationMode !== undefined ? { verificationMode: p.verificationMode } : {}),
      ...(p.rawPayload !== undefined ? { rawPayload: p.rawPayload } : {}),
    }))

    const ingestResult = await punchProcessorService.ingestPunches(
      device.companyId,
      device.branchId,
      device.id,
      normalizedPunches,
      device.deviceType as AttendanceSource
    )

    await prisma.attendanceDevice.update({
      where: { id: device.id },
      data: {
        connectionStatus: 'ONLINE',
        lastPingAt: new Date(),
        lastSyncAt: new Date(),
      },
    })

    res.json(createSuccessResponse(ingestResult, 'Biometric punches ingested.'))
  } catch (err) {
    next(err)
  }
}
