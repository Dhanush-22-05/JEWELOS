import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma.js'
import { attendanceCorrectionService } from './attendance-correction.service.js'
import { attendanceDeviceService } from './device.service.js'
import { punchProcessorService } from './punch-processor.service.js'
import { DeviceAdapterFactory } from './device.adapter.js'

test('JewelOS Attendance Management System - Comprehensive Verification Suite', async (t) => {
  // Ensure company and branch exist
  let company = await prisma.company.findFirst()
  if (!company) {
    company = await prisma.company.create({
      data: { name: 'JewelOS Attendance Test Corp', code: 'JOS-ATT-TEST' },
    })
  }
  const companyId = company.id

  let branch = await prisma.branch.findFirst({ where: { companyId } })
  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        companyId,
        name: 'Main Showroom Test Branch',
      },
    })
  }
  const branchId = branch.id

  // Find or create test employee
  let testEmp = await prisma.employee.findFirst({
    where: { companyId },
  })
  if (!testEmp) {
    testEmp = await prisma.employee.create({
      data: {
        companyId,
        branchId,
        name: 'Rahul Sharma',
        phone: '+919876543299',
        deviceEmployeeId: 'BIO-EMP-99',
        status: 'ACTIVE',
      },
    })
  } else if (!testEmp.deviceEmployeeId) {
    testEmp = await prisma.employee.update({
      where: { id: testEmp.id },
      data: { deviceEmployeeId: 'BIO-EMP-99' },
    })
  }

  // Cleanup leftover test data from previous runs to guarantee clean state
  await prisma.attendanceAuditLog.deleteMany({
    where: { employeeId: testEmp.id },
  }).catch(() => {})
  await prisma.attendancePunch.deleteMany({
    where: { employeeId: testEmp.id },
  }).catch(() => {})
  await prisma.attendanceRecord.deleteMany({
    where: { employeeId: testEmp.id },
  }).catch(() => {})
  await prisma.deviceSyncLog.deleteMany({
    where: { device: { branchId } },
  }).catch(() => {})
  await prisma.attendanceDevice.deleteMany({
    where: { branchId, name: { in: ['Showroom Main Gate Fingerprint', 'Workshop Entry Face Terminal'] } },
  }).catch(() => {})

  const testActor = {
    id: 'user-manager-001',
    name: 'Manager Arjun',
    role: 'MANAGER',
  }

  // ─── 1. Manual Attendance Recording & Audit Trail ───────────────────────────
  await t.test('1. Manual attendance record creation and audit log', async () => {
    const testDate = '2026-11-25'
    const record = await attendanceCorrectionService.recordManualAttendance(
      companyId,
      branchId,
      {
        employeeId: testEmp.id,
        date: testDate,
        status: 'PRESENT',
        checkIn: '2026-11-25T09:00:00.000Z',
        checkOut: '2026-11-25T17:30:00.000Z',
        workHours: 8.5,
        overtimeHours: 0.5,
        remarks: 'Recorded by Branch Manager Arjun',
      },
      testActor
    )

    assert.ok(record, 'Manual attendance record must be created')
    assert.equal(record.status, 'PRESENT')
    assert.equal(record.source, 'MANUAL')
    assert.equal(Number(record.workHours), 8.5)

    // Verify audit log
    const auditLogs = await attendanceCorrectionService.getAttendanceAudit(companyId, branchId, record.id)
    assert.ok(auditLogs.length >= 1, 'Audit log entry must be created on record creation')
    assert.equal(auditLogs[0]!.action, 'CREATED')
    assert.equal(auditLogs[0]!.newStatus, 'PRESENT')
    assert.equal(auditLogs[0]!.performedById, testActor.id)
  })

  // ─── 2. Attendance Correction & Mandatory Reason Enforcement ─────────────────
  await t.test('2. Attendance correction requires a mandatory reason and records audit history', async () => {
    const testDate = '2026-11-26'
    const initial = await attendanceCorrectionService.recordManualAttendance(
      companyId,
      branchId,
      {
        employeeId: testEmp.id,
        date: testDate,
        status: 'ABSENT',
        workHours: 0,
        remarks: 'Initially marked absent',
      },
      testActor
    )

    // Attempt correction without reason -> must reject with error
    await assert.rejects(
      async () => {
        await attendanceCorrectionService.correctAttendance(
          companyId,
          branchId,
          initial.id,
          {
            status: 'PRESENT',
            workHours: 8,
            reason: '', // Empty reason
          },
          testActor
        )
      },
      /Reason for attendance correction is mandatory/,
      'Must reject correction when reason is empty'
    )

    // Correct with valid reason
    const corrected = await attendanceCorrectionService.correctAttendance(
      companyId,
      branchId,
      initial.id,
      {
        status: 'PRESENT',
        checkIn: '2026-11-26T09:15:00.000Z',
        checkOut: '2026-11-26T18:15:00.000Z',
        workHours: 9.0,
        overtimeHours: 1.0,
        reason: 'Employee arrived on time; biometric punch failed due to internet outage',
      },
      testActor
    )

    assert.equal(corrected.status, 'PRESENT')
    assert.equal(Number(corrected.workHours), 9.0)

    // Verify audit log history retains both creation and correction
    const auditHistory = await attendanceCorrectionService.getAttendanceAudit(companyId, branchId, initial.id)
    assert.ok(auditHistory.length >= 2, 'Audit history must contain both CREATED and CORRECTED logs')
    const correctionLog = auditHistory.find((l) => l.action === 'CORRECTED')
    assert.ok(correctionLog, 'CORRECTED log entry must be present')
    assert.equal(correctionLog.previousStatus, 'ABSENT')
    assert.equal(correctionLog.newStatus, 'PRESENT')
    assert.match(correctionLog.reason || '', /biometric punch failed/)
  })

  // ─── 3. Fingerprint Device Registration and Credential Security ─────────────
  let fpDevice: any
  await t.test('3. Register Fingerprint device and verify secret token masking', async () => {
    const regResult = await attendanceDeviceService.registerDevice(companyId, branchId, {
      branchId,
      name: 'Showroom Main Gate Fingerprint',
      deviceType: 'FINGERPRINT',
      model: 'ZKTeco iClock 880',
      serialNumber: 'ZK-TEST-SN-001',
      ipAddress: '192.168.1.200',
      port: 4370,
      protocol: 'HTTP_API',
      deviceIdentifier: 'ZK-GATE-01',
    })

    assert.ok(regResult.id)
    assert.ok(regResult.secretToken, 'Secret token must be returned only during initial registration')
    fpDevice = regResult

    // Fetch device via listDevices -> secretToken and apiKeyHash must NOT be exposed
    const devices = await attendanceDeviceService.listDevices(companyId, branchId, 'FINGERPRINT')
    const found = devices.find((d) => d.id === fpDevice.id)
    assert.ok(found, 'Created device must be returned in listDevices')
    assert.equal((found as any).secretToken, undefined, 'secretToken must never be exposed in list')
    assert.equal((found as any).apiKeyHash, undefined, 'apiKeyHash must never be exposed in list')
  })

  // ─── 4. Face Recognition Device Registration and Adapter Testing ─────────────
  let faceDevice: any
  await t.test('4. Register Face Recognition terminal and verify connection adapter', async () => {
    const regResult = await attendanceDeviceService.registerDevice(companyId, branchId, {
      branchId,
      name: 'Workshop Entry Face Terminal',
      deviceType: 'FACE_RECOGNITION',
      model: 'Hikvision DS-K1T673',
      serialNumber: 'HIK-FACE-SN-002',
      ipAddress: '192.168.1.205',
      port: 80,
      protocol: 'HTTP_API',
      deviceIdentifier: 'HIK-FACE-01',
    })

    assert.ok(regResult.id)
    faceDevice = regResult

    // Test adapter directly
    const adapter = DeviceAdapterFactory.getAdapter('FACE_RECOGNITION')
    assert.equal(adapter.deviceType, 'FACE_RECOGNITION')

    // Test device connection through service
    const connTest = await attendanceDeviceService.testDeviceConnection(companyId, branchId, faceDevice.id)
    assert.equal(connTest.success, true)
    assert.equal(connTest.connectionStatus, 'ONLINE')
    assert.ok(connTest.latencyMs !== undefined)
  })

  // ─── 5. Biometric Punch Ingestion, Sequencing & Working Hours ────────────────
  await t.test('5. Ingest biometric punches, calculate checkIn, checkOut, work hours & overtime', async () => {
    const punchDate = '2026-11-27'
    const punch1 = {
      deviceUserId: 'BIO-EMP-99',
      timestamp: `${punchDate}T09:00:00.000Z`,
      punchType: 'IN' as const,
      verificationMode: 'FINGERPRINT' as const,
    }
    const punch2 = {
      deviceUserId: 'BIO-EMP-99',
      timestamp: `${punchDate}T18:00:00.000Z`,
      punchType: 'OUT' as const,
      verificationMode: 'FINGERPRINT' as const,
    }

    const ingestRes = await punchProcessorService.ingestPunches(
      companyId,
      branchId,
      fpDevice.id,
      [punch1, punch2],
      'FINGERPRINT'
    )

    assert.equal(ingestRes.totalReceived, 2)
    assert.equal(ingestRes.newPunches, 2)
    assert.equal(ingestRes.recordsUpdated, 1)

    // Verify AttendanceRecord was updated with correct hours and source
    const record = await prisma.attendanceRecord.findUnique({
      where: {
        employeeId_date: {
          employeeId: testEmp.id,
          date: new Date(`${punchDate}T00:00:00.000Z`),
        },
      },
    })

    assert.ok(record)
    assert.equal(record.source, 'FINGERPRINT')
    assert.equal(record.status, 'PRESENT')
    assert.equal(record.deviceId, fpDevice.id)
    assert.ok(Number(record.workHours) >= 8.0, 'Work hours should reflect 9 hours minus standard break')
  })

  // ─── 6. Duplicate Punch Prevention ──────────────────────────────────────────
  await t.test('6. Duplicate punches within 60 seconds are skipped without error', async () => {
    const punchDate = '2026-11-28'
    const originalPunch = {
      deviceUserId: 'BIO-EMP-99',
      timestamp: `${punchDate}T09:02:00.000Z`,
      punchType: 'IN' as const,
      verificationMode: 'FACE' as const,
    }

    const firstIngest = await punchProcessorService.ingestPunches(
      companyId,
      branchId,
      faceDevice.id,
      [originalPunch],
      'FACE_RECOGNITION'
    )
    assert.equal(firstIngest.newPunches, 1)

    // Re-send identical punch -> must be skipped as duplicate
    const secondIngest = await punchProcessorService.ingestPunches(
      companyId,
      branchId,
      faceDevice.id,
      [originalPunch],
      'FACE_RECOGNITION'
    )
    assert.equal(secondIngest.newPunches, 0)
    assert.equal(secondIngest.duplicatesSkipped, 1)

    // Rapid double-tap punch 20 seconds later -> must also be debounced & skipped
    const nearbyPunch = {
      deviceUserId: 'BIO-EMP-99',
      timestamp: `${punchDate}T09:02:20.000Z`,
      punchType: 'IN' as const,
      verificationMode: 'FACE' as const,
    }
    const thirdIngest = await punchProcessorService.ingestPunches(
      companyId,
      branchId,
      faceDevice.id,
      [nearbyPunch],
      'FACE_RECOGNITION'
    )
    assert.equal(thirdIngest.newPunches, 0)
    assert.equal(thirdIngest.duplicatesSkipped, 1)
  })

  // ─── 7. Simulated Punch API for Live Testing ────────────────────────────────
  await t.test('7. Simulate device punch for verification without hardware terminal', async () => {
    const simRes = await attendanceDeviceService.simulateDevicePunch(
      companyId,
      branchId,
      fpDevice.id,
      {
        deviceUserId: 'BIO-EMP-99',
        timestamp: '2026-11-29T09:05:00.000Z',
        punchType: 'IN',
        verificationMode: 'FINGERPRINT',
      }
    )

    assert.equal(simRes.success, true)
    assert.equal(simRes.ingestResult.newPunches, 1)
  })

  // ─── 8. Device Status Toggle and Sync Logging ────────────────────────────────
  await t.test('8. Toggle device status and test sync logging', async () => {
    const disabled = await attendanceDeviceService.toggleDeviceStatus(
      companyId,
      branchId,
      fpDevice.id,
      'DISABLED'
    )
    assert.equal(disabled.status, 'DISABLED')

    // Disabled device rejects sync
    await assert.rejects(
      async () => {
        await attendanceDeviceService.syncDevicePunches(companyId, branchId, fpDevice.id)
      },
      /Cannot synchronize punches from a disabled device/,
      'Disabled device must reject synchronization'
    )

    // Re-enable device
    const active = await attendanceDeviceService.toggleDeviceStatus(
      companyId,
      branchId,
      fpDevice.id,
      'ACTIVE'
    )
    assert.equal(active.status, 'ACTIVE')

    // Synchronize punches and verify sync log creation
    const syncRes = await attendanceDeviceService.syncDevicePunches(companyId, branchId, fpDevice.id)
    assert.equal(syncRes.success, true)
    assert.ok(syncRes.syncLogId)

    const syncLogs = await attendanceDeviceService.getDeviceSyncLogs(companyId, branchId, fpDevice.id)
    assert.ok(syncLogs.length >= 1)
    assert.equal(syncLogs[0]!.deviceId, fpDevice.id)
    assert.equal(syncLogs[0]!.syncType, 'MANUAL')
  })
})
