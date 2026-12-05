export type AttendanceStatus =
  | 'PRESENT'
  | 'HALF_DAY'
  | 'ABSENT'
  | 'LEAVE'
  | 'WEEK_OFF'
  | 'HOLIDAY'

export type AttendanceSource = 'MANUAL' | 'FINGERPRINT' | 'FACE_RECOGNITION'

export type DeviceType = 'FINGERPRINT' | 'FACE_RECOGNITION'

export type DeviceStatus = 'ACTIVE' | 'DISABLED'

export type DeviceConnectionStatus = 'ONLINE' | 'OFFLINE' | 'ERROR'

export type PunchType = 'IN' | 'OUT' | 'AUTO'

export type DeviceProtocol = 'HTTP_API' | 'ZK_PROTOCOL' | 'TCP_SOCKET' | 'CLOUD_WEBHOOK'

export interface RawDevicePunch {
  deviceUserId: string // ID on the hardware device (e.g. "101", "EMP-001")
  timestamp: string | Date
  punchType?: PunchType | undefined
  verificationMode?: ('FINGERPRINT' | 'FACE' | 'CARD' | 'PIN' | 'PASSWORD') | undefined
  rawPayload?: Record<string, unknown> | undefined
}

export interface IngestPunchesResult {
  totalReceived: number
  newPunches: number
  duplicatesSkipped: number
  unmappedEmployees: number
  recordsUpdated: number
  errors: string[]
}

export interface DeviceTestResult {
  success: boolean
  connectionStatus: DeviceConnectionStatus
  latencyMs?: number | undefined
  message: string
  deviceInfo?: {
    model?: string | undefined
    serialNumber?: string | undefined
    firmwareVersion?: string | undefined
    userCount?: number | undefined
    punchCount?: number | undefined
  } | undefined
}

export interface AttendanceAuditItem {
  id: string
  attendanceId: string
  companyId: string
  branchId?: string | null | undefined
  employeeId: string
  action: string
  previousStatus: string | null
  newStatus: string
  previousCheckIn: string | null
  newCheckIn: string | null
  previousCheckOut: string | null
  newCheckOut: string | null
  previousWorkHours: number | null
  newWorkHours: number | null
  previousOvertime: number | null
  newOvertime: number | null
  reason: string | null
  performedById: string
  performedByName: string | null
  performedByRole: string | null
  source: string
  createdAt: string
}

export interface CreateAttendanceDeviceDto {
  branchId: string
  name: string
  deviceType: DeviceType
  model?: string | undefined
  serialNumber?: string | undefined
  ipAddress?: string | undefined
  port?: number | undefined
  protocol?: DeviceProtocol | undefined
  deviceIdentifier?: string | undefined
  config?: Record<string, unknown> | undefined
}

export interface UpdateAttendanceDeviceDto {
  name?: string | undefined
  branchId?: string | undefined
  model?: string | undefined
  serialNumber?: string | undefined
  ipAddress?: string | undefined
  port?: number | undefined
  protocol?: DeviceProtocol | undefined
  status?: DeviceStatus | undefined
  deviceIdentifier?: string | undefined
  config?: Record<string, unknown> | undefined
}

export interface RecordManualAttendanceDto {
  employeeId: string
  date: string
  status?: AttendanceStatus | undefined
  checkIn?: string | null | undefined
  checkOut?: string | null | undefined
  workHours?: number | string | undefined
  overtimeHours?: number | string | undefined
  remarks?: string | undefined
}

export interface CorrectAttendanceDto {
  status?: AttendanceStatus | undefined
  checkIn?: string | null | undefined
  checkOut?: string | null | undefined
  workHours?: number | string | undefined
  overtimeHours?: number | string | undefined
  reason: string // Mandatory
  remarks?: string | undefined
}

export interface SimulatePunchDto {
  deviceUserId: string
  timestamp?: string | undefined
  punchType?: PunchType | undefined
  verificationMode?: ('FINGERPRINT' | 'FACE' | 'CARD' | 'PIN' | 'PASSWORD') | undefined
}

export interface AttendanceFilterParams {
  date?: string | undefined
  startDate?: string | undefined
  endDate?: string | undefined
  employeeId?: string | undefined
  departmentId?: string | undefined
  designationId?: string | undefined
  status?: AttendanceStatus | undefined
  source?: AttendanceSource | undefined
  search?: string | undefined
}
