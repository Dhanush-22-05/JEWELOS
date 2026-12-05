import { z } from 'zod'

export const attendanceStatusEnum = z.enum([
  'PRESENT',
  'HALF_DAY',
  'ABSENT',
  'LEAVE',
  'WEEK_OFF',
  'HOLIDAY',
])

export const attendanceSourceEnum = z.enum([
  'MANUAL',
  'FINGERPRINT',
  'FACE_RECOGNITION',
])

export const deviceTypeEnum = z.enum([
  'FINGERPRINT',
  'FACE_RECOGNITION',
])

export const deviceStatusEnum = z.enum([
  'ACTIVE',
  'DISABLED',
])

export const deviceProtocolEnum = z.enum([
  'HTTP_API',
  'ZK_PROTOCOL',
  'TCP_SOCKET',
  'CLOUD_WEBHOOK',
])

export const punchTypeEnum = z.enum([
  'IN',
  'OUT',
  'AUTO',
])

export const manualAttendanceSchema = z.object({
  employeeId: z.string().min(1, 'Employee is required'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  status: attendanceStatusEnum.optional(),
  checkIn: z.string().datetime().nullable().optional(),
  checkOut: z.string().datetime().nullable().optional(),
  workHours: z.union([z.number(), z.string()]).optional(),
  overtimeHours: z.union([z.number(), z.string()]).optional(),
  remarks: z.string().max(500).optional(),
})

export const correctAttendanceSchema = z.object({
  status: attendanceStatusEnum.optional(),
  checkIn: z.string().datetime().nullable().optional(),
  checkOut: z.string().datetime().nullable().optional(),
  workHours: z.union([z.number(), z.string()]).optional(),
  overtimeHours: z.union([z.number(), z.string()]).optional(),
  reason: z.string().min(3, 'Reason for correction is mandatory (min 3 characters)'),
  remarks: z.string().max(500).optional(),
})

export const createAttendanceDeviceSchema = z.object({
  branchId: z.string().min(1, 'Branch ID is required'),
  name: z.string().min(2, 'Device name is required').max(100),
  deviceType: deviceTypeEnum,
  model: z.string().max(100).optional(),
  serialNumber: z.string().max(100).optional(),
  ipAddress: z.string().max(100).optional(),
  port: z.number().int().min(1).max(65535).optional(),
  protocol: deviceProtocolEnum.optional(),
  deviceIdentifier: z.string().max(100).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
})

export const updateAttendanceDeviceSchema = z.object({
  branchId: z.string().min(1).optional(),
  name: z.string().min(2).max(100).optional(),
  model: z.string().max(100).optional(),
  serialNumber: z.string().max(100).optional(),
  ipAddress: z.string().max(100).optional(),
  port: z.number().int().min(1).max(65535).optional(),
  protocol: deviceProtocolEnum.optional(),
  status: deviceStatusEnum.optional(),
  deviceIdentifier: z.string().max(100).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
})

export const simulatePunchSchema = z.object({
  deviceUserId: z.string().min(1, 'Device User ID / PIN is required'),
  timestamp: z.string().datetime().optional(),
  punchType: punchTypeEnum.optional(),
  verificationMode: z.enum(['FINGERPRINT', 'FACE', 'CARD', 'PIN', 'PASSWORD']).optional(),
})

export const rawDevicePunchSchema = z.object({
  deviceUserId: z.string().min(1),
  timestamp: z.union([z.string(), z.date()]),
  punchType: punchTypeEnum.optional(),
  verificationMode: z.enum(['FINGERPRINT', 'FACE', 'CARD', 'PIN', 'PASSWORD']).optional(),
  rawPayload: z.record(z.string(), z.unknown()).optional(),
})

export const ingestPunchesSchema = z.object({
  deviceId: z.string().optional(),
  source: attendanceSourceEnum,
  punches: z.array(rawDevicePunchSchema).min(1, 'At least 1 punch required'),
})

export const listAttendanceQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  employeeId: z.string().optional(),
  departmentId: z.string().optional(),
  designationId: z.string().optional(),
  status: attendanceStatusEnum.optional(),
  source: attendanceSourceEnum.optional(),
  search: z.string().optional(),
})
