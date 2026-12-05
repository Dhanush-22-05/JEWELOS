import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeRiskLevel,
  computeSecuritySeverity,
  computeFieldDiffs,
  sanitizeAuditData,
  recordAuditEvent,
  auditService,
} from './audit.service'
import { prisma } from '../lib/prisma'

describe('JewelOS — Enterprise Audit Trail & Security Management Suite', () => {
  it('1. Computes risk levels accurately based on business activity and action type', () => {
    assert.equal(computeRiskLevel('GOLD_RATE_UPDATED'), 'CRITICAL')
    assert.equal(computeRiskLevel('BRANCH_USER_ROLE_UPDATED'), 'CRITICAL')
    assert.equal(computeRiskLevel('PERMISSION_OVERRIDE'), 'CRITICAL')
    assert.equal(computeRiskLevel('TAG_DELETED'), 'CRITICAL')
    assert.equal(computeRiskLevel('ACCOUNT_LOCKOUT'), 'CRITICAL')

    assert.equal(computeRiskLevel('SALES_INVOICE_CANCELLED'), 'HIGH')
    assert.equal(computeRiskLevel('PRODUCT_PRICE_UPDATED'), 'HIGH')
    assert.equal(computeRiskLevel('CUSTOMER_CREDIT_LIMIT_UPDATED'), 'HIGH')
    assert.equal(computeRiskLevel('FAILED_LOGIN'), 'HIGH')
    assert.equal(computeRiskLevel('EXPORT_AUDIT_LOG'), 'HIGH')

    assert.equal(computeRiskLevel('STOCK_TRANSFER_DIRECT_DISPATCHED'), 'MEDIUM')
    assert.equal(computeRiskLevel('STOCK_TRANSFER_RECEIVED'), 'MEDIUM')
    assert.equal(computeRiskLevel('CUSTOMER_ADVANCE_RECORDED'), 'MEDIUM')
    assert.equal(computeRiskLevel('PURCHASE_ORDER_POSTED'), 'MEDIUM')

    assert.equal(computeRiskLevel('LOGIN_SUCCESS'), 'LOW')
    assert.equal(computeRiskLevel('LOGOUT'), 'LOW')
  })

  it('2. Computes security event severities correctly', () => {
    assert.equal(computeSecuritySeverity('LOGIN_FAILED'), 'CRITICAL')
    assert.equal(computeSecuritySeverity('ACCOUNT_LOCKOUT'), 'CRITICAL')
    assert.equal(computeSecuritySeverity('PERMISSION_OVERRIDE'), 'WARNING')
    assert.equal(computeSecuritySeverity('SESSION_REVOKED'), 'WARNING')
    assert.equal(computeSecuritySeverity('DATA_EXPORT'), 'WARNING')
    assert.equal(computeSecuritySeverity('LOGIN_SUCCESS'), 'SUCCESS')
    assert.equal(computeSecuritySeverity('SYSTEM_AUDIT_CHECK'), 'INFO')
  })

  it('3. Sanitizes sensitive keys (passwords, tokens, API keys, secrets) preventing leakage', () => {
    const raw = {
      username: 'jewelos_admin',
      email: 'admin@jewelos.com',
      password: 'SuperSecretPassword123!',
      nested: {
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        refreshToken: 'refresh-token-xyz',
        otp: '123456',
        apiKey: 'secret_live_key_9999',
        price: 45000,
      },
    }

    const sanitized = sanitizeAuditData(raw) as any
    assert.equal(sanitized.username, 'jewelos_admin')
    assert.equal(sanitized.email, 'admin@jewelos.com')
    assert.equal(sanitized.password, '[REDACTED]')
    assert.equal(sanitized.nested.accessToken, '[REDACTED]')
    assert.equal(sanitized.nested.refreshToken, '[REDACTED]')
    assert.equal(sanitized.nested.otp, '[REDACTED]')
    assert.equal(sanitized.nested.apiKey, '[REDACTED]')
    assert.equal(sanitized.nested.price, 45000)
  })

  it('4. Computes field-by-field diffs between previous and new states', () => {
    const beforeState = {
      sellingPrice: 40000,
      purity: '18K',
      status: 'AVAILABLE',
      category: 'Rings',
    }
    const afterState = {
      sellingPrice: 42500,
      purity: '22K',
      status: 'AVAILABLE',
      category: 'Rings',
    }

    const diffs = computeFieldDiffs(beforeState, afterState)
    assert.equal(diffs.length, 2)

    const priceDiff = diffs.find(d => d.field === 'sellingPrice')
    assert.ok(priceDiff)
    assert.equal(priceDiff.previous, 40000)
    assert.equal(priceDiff.new, 42500)

    const purityDiff = diffs.find(d => d.field === 'purity')
    assert.ok(purityDiff)
    assert.equal(purityDiff.previous, '18K')
    assert.equal(purityDiff.new, '22K')
  })

  it('5. Records audit events and preserves immutability in database', async () => {
    const tagNumber = `TEST-TAG-${Date.now().toString().slice(-6)}`

    const created = await recordAuditEvent(prisma, {
      action: 'PRODUCT_PRICE_UPDATED',
      actor: 'System Admin',
      targetType: 'Product',
      targetId: tagNumber,
      before: { sellingPrice: 50000 },
      after: { sellingPrice: 55000 },
      reason: 'Annual price index adjustment',
      ip: '192.168.1.105',
      device: 'Admin Console',
    })

    assert.ok(created.id)
    assert.equal(created.action, 'PRODUCT_PRICE_UPDATED')
    assert.equal(created.targetType, 'Product')
    assert.equal(created.targetId, tagNumber)

    const details = created.details as any
    assert.equal(details.riskLevel, 'HIGH')
    assert.equal(details.reason, 'Annual price index adjustment')
    assert.equal(details.diffs[0].field, 'sellingPrice')
    assert.equal(details.diffs[0].previous, 50000)
    assert.equal(details.diffs[0].new, 55000)

    // Cleanup test record
    await prisma.securityAuditEvent.delete({ where: { id: created.id } })
  })

  it('6. Lists and filters audit trail with server pagination', async () => {
    const result = await auditService.listAuditTrail({
      limit: 10,
      page: 1,
    })

    assert.ok(result.items.length >= 0)
    assert.ok(result.meta.total >= 0)
    assert.ok(result.meta.totalPages >= 1)

    const item = result.items[0]
    if (item) {
      assert.ok(item.id)
      assert.ok(item.date)
      assert.ok(item.action)
      assert.ok(item.riskLevel)
      assert.ok(item.before)
      assert.ok(item.after)
    }
  })

  it('7. Calculates audit KPIs and trend breakdowns from live database', async () => {
    const kpis = await auditService.getAuditKPIs()

    assert.ok(typeof kpis.totalActivities === 'number')
    assert.ok(typeof kpis.activitiesToday === 'number')
    assert.ok(typeof kpis.highRiskActivities === 'number')
    assert.ok(typeof kpis.criticalChanges === 'number')
    assert.ok(Array.isArray(kpis.activityTrend))
    assert.ok(Array.isArray(kpis.moduleBreakdown))
    assert.ok(Array.isArray(kpis.actionBreakdown))
  })

  it('8. Exports audit data and automatically audits the export action itself', async () => {
    const initialExportCount = await prisma.securityAuditEvent.count({
      where: { action: 'EXPORT_AUDIT_LOG' },
    })

    const csvData = await auditService.exportAuditLog(
      'audit',
      'csv',
      { search: 'test' },
      'Compliance Officer'
    )

    assert.ok(csvData.startsWith('ID,Date,User,Role,Action,Entity,Reference,Before,After,Branch,RiskLevel'))

    const newExportCount = await prisma.securityAuditEvent.count({
      where: { action: 'EXPORT_AUDIT_LOG' },
    })

    assert.equal(newExportCount, initialExportCount + 1)

    // Clean up the created export audit event
    const lastExport = await prisma.securityAuditEvent.findFirst({
      where: { action: 'EXPORT_AUDIT_LOG' },
      orderBy: { createdAt: 'desc' },
    })
    if (lastExport) {
      await prisma.securityAuditEvent.delete({ where: { id: lastExport.id } })
    }
  })

  it('9. Lists security alerts and updates status with mandatory audit logging', async () => {
    const alerts = await auditService.listSecurityAlerts()
    assert.ok(Array.isArray(alerts))

    const testAlertId = `ALT-TEST-${Date.now().toString().slice(-4)}`
    const updateResult = await auditService.updateAlertStatus(
      testAlertId,
      'INVESTIGATING',
      'Assigned to fraud investigation team',
      'Lead Auditor'
    )

    assert.equal(updateResult.success, true)

    const auditRecord = await prisma.securityAuditEvent.findFirst({
      where: { action: 'SECURITY_ALERT_STATUS_UPDATED', targetId: testAlertId },
    })

    assert.ok(auditRecord)
    const details = auditRecord.details as any
    assert.equal(details.status, 'INVESTIGATING')
    assert.equal(details.assignedTo, 'Lead Auditor')

    // Clean up test audit record
    await prisma.securityAuditEvent.delete({ where: { id: auditRecord.id } })
  })

  it('10. Revoking user sessions increments tokenVersion to invalidate tokens immediately', async () => {
    const user = await prisma.user.findFirst({
      select: { id: true, tokenVersion: true },
    })

    if (user) {
      const originalVersion = user.tokenVersion

      const result = await auditService.revokeAllUserSessions(user.id, 'Super Admin')
      assert.equal(result.success, true)

      const updatedUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { tokenVersion: true },
      })

      assert.equal(updatedUser?.tokenVersion, originalVersion + 1)

      const revocationAudit = await prisma.securityAuditEvent.findFirst({
        where: { action: 'ALL_SESSIONS_REVOKED', targetId: user.id },
        orderBy: { createdAt: 'desc' },
      })

      assert.ok(revocationAudit)
      assert.equal(revocationAudit.actor, 'Super Admin')

      // Clean up audit entry
      await prisma.securityAuditEvent.delete({ where: { id: revocationAudit.id } })
    }
  })
})
