import { randomBytes, createHash } from 'node:crypto'
import { prisma } from '../lib/prisma.js'
import { BadRequestError, NotFoundError } from '../common/errors/app-error.js'
import { DeviceAdapterFactory } from './device.adapter.js'
import { punchProcessorService } from './punch-processor.service.js'
import type {
  CreateAttendanceDeviceDto,
  DeviceStatus,
  DeviceType,
  SimulatePunchDto,
  UpdateAttendanceDeviceDto,
} from './attendance.types.js'

export class AttendanceDeviceService {
  /**
   * Register a new biometric attendance device (Fingerprint or Face Recognition)
   */
  async registerDevice(companyId: string, branchId: string, dto: CreateAttendanceDeviceDto) {
    const branch = await prisma.branch.findFirst({
      where: { id: dto.branchId || branchId, companyId },
    })

    if (!branch) {
      throw new NotFoundError('Target branch does not exist or does not belong to company.')
    }

    const effectiveBranchId = branch.id
    const secretToken = randomBytes(24).toString('hex')
    const apiKeyHash = createHash('sha256').update(secretToken).digest('hex')

    const device = await prisma.attendanceDevice.create({
      data: {
        companyId,
        branchId: effectiveBranchId,
        name: dto.name.trim(),
        deviceType: dto.deviceType,
        model: dto.model || null,
        serialNumber: dto.serialNumber || null,
        ipAddress: dto.ipAddress || null,
        port: dto.port || (dto.deviceType === 'FACE_RECOGNITION' ? 80 : 4370),
        protocol: dto.protocol || 'HTTP_API',
        status: 'ACTIVE',
        connectionStatus: 'OFFLINE',
        secretToken,
        apiKeyHash,
        deviceIdentifier: dto.deviceIdentifier || `TERM-${Date.now().toString().slice(-6)}`,
        config: dto.config ? JSON.parse(JSON.stringify(dto.config)) : undefined,
      },
      include: {
        branch: { select: { id: true, name: true } },
      },
    })

    // Return the device object with secretToken only during creation
    return {
      ...this.sanitizeDevice(device),
      secretToken, // Admin copies this once to configure the terminal
    }
  }

  /**
   * List devices for company and optionally scoped to branch or deviceType
   */
  async listDevices(companyId: string, branchId?: string, deviceType?: DeviceType) {
    const devices = await prisma.attendanceDevice.findMany({
      where: {
        companyId,
        ...(branchId ? { branchId } : {}),
        ...(deviceType ? { deviceType } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        _count: {
          select: { punches: true, syncLogs: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return devices.map((d) => this.sanitizeDevice(d))
  }

  /**
   * Get single device by ID
   */
  async getDeviceById(companyId: string, branchId: string | undefined, deviceId: string) {
    const device = await prisma.attendanceDevice.findFirst({
      where: {
        id: deviceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        syncLogs: {
          orderBy: { startedAt: 'desc' },
          take: 10,
        },
        _count: { select: { punches: true } },
      },
    })

    if (!device) {
      throw new NotFoundError('Biometric device not found or inaccessible.')
    }

    return this.sanitizeDevice(device)
  }

  /**
   * Update biometric device configuration
   */
  async updateDevice(
    companyId: string,
    branchId: string | undefined,
    deviceId: string,
    dto: UpdateAttendanceDeviceDto
  ) {
    const existing = await prisma.attendanceDevice.findFirst({
      where: {
        id: deviceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })

    if (!existing) {
      throw new NotFoundError('Attendance device not found.')
    }

    if (dto.branchId && dto.branchId !== existing.branchId) {
      const branch = await prisma.branch.findFirst({
        where: { id: dto.branchId, companyId },
      })
      if (!branch) {
        throw new NotFoundError('Target branch does not exist.')
      }
    }

    const updated = await prisma.attendanceDevice.update({
      where: { id: deviceId },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : existing.name,
        branchId: dto.branchId || existing.branchId,
        model: dto.model !== undefined ? dto.model : existing.model,
        serialNumber: dto.serialNumber !== undefined ? dto.serialNumber : existing.serialNumber,
        ipAddress: dto.ipAddress !== undefined ? dto.ipAddress : existing.ipAddress,
        port: dto.port !== undefined ? dto.port : existing.port,
        protocol: dto.protocol || existing.protocol,
        status: dto.status || existing.status,
        deviceIdentifier: dto.deviceIdentifier !== undefined ? dto.deviceIdentifier : existing.deviceIdentifier,
        config: dto.config !== undefined ? JSON.parse(JSON.stringify(dto.config)) : existing.config,
      },
      include: {
        branch: { select: { id: true, name: true } },
      },
    })

    return this.sanitizeDevice(updated)
  }

  /**
   * Toggle device status (ACTIVE / DISABLED)
   */
  async toggleDeviceStatus(
    companyId: string,
    branchId: string | undefined,
    deviceId: string,
    status: DeviceStatus
  ) {
    const existing = await prisma.attendanceDevice.findFirst({
      where: {
        id: deviceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })

    if (!existing) {
      throw new NotFoundError('Attendance device not found.')
    }

    const updated = await prisma.attendanceDevice.update({
      where: { id: deviceId },
      data: { status },
      include: {
        branch: { select: { id: true, name: true } },
      },
    })

    return this.sanitizeDevice(updated)
  }

  /**
   * Delete attendance device
   */
  async deleteDevice(companyId: string, branchId: string | undefined, deviceId: string) {
    const existing = await prisma.attendanceDevice.findFirst({
      where: {
        id: deviceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
      include: {
        _count: { select: { punches: true, attendanceRecords: true } },
      },
    })

    if (!existing) {
      throw new NotFoundError('Attendance device not found.')
    }

    if (existing._count.punches > 0 || existing._count.attendanceRecords > 0) {
      // Soft disable if historic punch records exist
      await prisma.attendanceDevice.update({
        where: { id: deviceId },
        data: { status: 'DISABLED' },
      })
      return { success: true, message: 'Device disabled because historical punch records are associated.' }
    }

    await prisma.attendanceDevice.delete({
      where: { id: deviceId },
    })

    return { success: true, message: 'Device deleted successfully.' }
  }

  /**
   * Test physical or simulated connection to device
   */
  async testDeviceConnection(companyId: string, branchId: string | undefined, deviceId: string) {
    const device = await prisma.attendanceDevice.findFirst({
      where: {
        id: deviceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })

    if (!device) {
      throw new NotFoundError('Biometric device not found.')
    }

    const adapter = DeviceAdapterFactory.getAdapter(device.deviceType as DeviceType)
    const testResult = await adapter.testConnection(device)

    await prisma.attendanceDevice.update({
      where: { id: device.id },
      data: {
        connectionStatus: testResult.connectionStatus,
        lastPingAt: new Date(),
        lastError: testResult.success ? null : testResult.message,
      },
    })

    return testResult
  }

  /**
   * Manually trigger device synchronization
   */
  async syncDevicePunches(companyId: string, branchId: string | undefined, deviceId: string) {
    const device = await prisma.attendanceDevice.findFirst({
      where: {
        id: deviceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })

    if (!device) {
      throw new NotFoundError('Attendance device not found.')
    }

    if (device.status !== 'ACTIVE') {
      throw new BadRequestError('Cannot synchronize punches from a disabled device.')
    }

    const startedAt = new Date()
    const syncLog = await prisma.deviceSyncLog.create({
      data: {
        deviceId: device.id,
        companyId: device.companyId,
        branchId: device.branchId,
        syncType: 'MANUAL',
        status: 'SUCCESS',
        punchesCount: 0,
        newPunchesCount: 0,
        duplicateCount: 0,
        startedAt,
      },
    })

    try {
      const adapter = DeviceAdapterFactory.getAdapter(device.deviceType as DeviceType)
      const rawPunches = await adapter.fetchPunches(device, device.lastSyncAt || undefined)

      const ingestResult = await punchProcessorService.ingestPunches(
        device.companyId,
        device.branchId,
        device.id,
        rawPunches,
        device.deviceType as 'FINGERPRINT' | 'FACE_RECOGNITION'
      )

      await prisma.deviceSyncLog.update({
        where: { id: syncLog.id },
        data: {
          status: ingestResult.errors.length > 0 ? 'PARTIAL' : 'SUCCESS',
          punchesCount: ingestResult.totalReceived,
          newPunchesCount: ingestResult.newPunches,
          duplicateCount: ingestResult.duplicatesSkipped,
          errorMessage: ingestResult.errors.join('; ') || null,
          completedAt: new Date(),
        },
      })

      await prisma.attendanceDevice.update({
        where: { id: device.id },
        data: {
          connectionStatus: 'ONLINE',
          lastSyncAt: new Date(),
          lastError: ingestResult.errors.length > 0 ? (ingestResult.errors[0] || null) : null,
        },
      })

      return {
        success: true,
        syncLogId: syncLog.id,
        ingestResult,
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err)
      await prisma.deviceSyncLog.update({
        where: { id: syncLog.id },
        data: {
          status: 'FAILED',
          errorMessage: errorMsg,
          completedAt: new Date(),
        },
      })

      await prisma.attendanceDevice.update({
        where: { id: device.id },
        data: {
          connectionStatus: 'ERROR',
          lastError: errorMsg,
        },
      })

      throw err
    }
  }

  /**
   * Simulate a device punch (for automated testing or live demonstration without hardware)
   */
  async simulateDevicePunch(
    companyId: string,
    branchId: string | undefined,
    deviceId: string,
    dto: SimulatePunchDto
  ) {
    const device = await prisma.attendanceDevice.findFirst({
      where: {
        id: deviceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })

    if (!device) {
      throw new NotFoundError('Device not found.')
    }

    const timestamp = dto.timestamp ? new Date(dto.timestamp) : new Date()
    const verificationMode =
      dto.verificationMode || (device.deviceType === 'FACE_RECOGNITION' ? 'FACE' : 'FINGERPRINT')

    const rawPunch = {
      deviceUserId: dto.deviceUserId,
      timestamp,
      punchType: dto.punchType || 'AUTO',
      verificationMode,
      rawPayload: { simulated: true, simulatedAt: new Date().toISOString() },
    }

    const ingestResult = await punchProcessorService.ingestPunches(
      device.companyId,
      device.branchId,
      device.id,
      [rawPunch],
      device.deviceType as 'FINGERPRINT' | 'FACE_RECOGNITION'
    )

    return {
      success: ingestResult.newPunches > 0,
      ingestResult,
    }
  }

  /**
   * Get sync history logs for a device
   */
  async getDeviceSyncLogs(companyId: string, branchId: string | undefined, deviceId: string) {
    const device = await prisma.attendanceDevice.findFirst({
      where: {
        id: deviceId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })

    if (!device) {
      throw new NotFoundError('Device not found.')
    }

    return prisma.deviceSyncLog.findMany({
      where: {
        deviceId,
        companyId,
      },
      orderBy: { startedAt: 'desc' },
      take: 20,
    })
  }

  /**
   * Remove sensitive security fields (secretToken, apiKeyHash) before sending to client
   */
  private sanitizeDevice<T extends { secretToken?: string | null; apiKeyHash?: string | null }>(device: T) {
    const { secretToken, apiKeyHash, ...safe } = device
    return safe
  }
}

export const attendanceDeviceService = new AttendanceDeviceService()
