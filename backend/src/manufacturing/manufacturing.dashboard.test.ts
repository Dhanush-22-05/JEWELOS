import test from 'node:test'
import assert from 'node:assert/strict'
import { Decimal } from '@prisma/client/runtime/library'
import { ManufacturingService } from './manufacturing.service'
import { ManufacturingRepository } from './manufacturing.repository'
import { prisma } from '../lib/prisma'

test('Manufacturing Dashboard Metrics Unit & Isolation Suite', async (t) => {
  await t.test('calculates and returns complete dashboard metrics with all aggregate sums', async () => {
    const mockRepo = {
      getManufacturingDashboardMetrics: async (scope: { companyId: string; branchId?: string }) => {
        return {
          totalOrders: 10,
          activeOrders: 5,
          draftOrders: 2,
          submittedOrders: 1,
          readyForIssueOrders: 1,
          inProductionOrders: 2,
          awaitingQcOrders: 1,
          partiallyCompletedOrders: 0,
          completedOrders: 3,
          cancelledOrders: 2,
          totalJobCards: 8,
          inProgressJobCards: 3,
          pendingJobCards: 2,
          totalFinishedQty: 15,
          totalFinishedWeight: 120.5,
          totalProductionCost: 450000,
          totalIssuedWeight: 135.2,
          totalScrapWeight: 4.2,
          totalRecoveredWeight: 3.8,
          totalRecoveredValue: 24000,
        }
      },
    }

    const service = new ManufacturingService(mockRepo as any)
    const metrics = await service.getDashboardMetrics({ companyId: 'company-1', branchId: 'branch-1' })

    assert.equal(metrics.totalOrders, 10)
    assert.equal(metrics.activeOrders, 5)
    assert.equal(metrics.completedOrders, 3)
    assert.equal(metrics.submittedOrders, 1)
    assert.equal(metrics.totalFinishedQty, 15)
    assert.equal(metrics.totalFinishedWeight, 120.5)
    assert.equal(metrics.totalIssuedWeight, 135.2)
    assert.equal(metrics.totalProductionCost, 450000)
    assert.equal(metrics.totalScrapWeight, 4.2)
    assert.equal(metrics.totalRecoveredWeight, 3.8)
    assert.equal(metrics.totalRecoveredValue, 24000)
  })

  await t.test('handles empty dataset safely without null or undefined exceptions', async () => {
    const mockRepo = {
      getManufacturingDashboardMetrics: async () => ({
        totalOrders: 0,
        activeOrders: 0,
        draftOrders: 0,
        readyForIssueOrders: 0,
        inProductionOrders: 0,
        awaitingQcOrders: 0,
        partiallyCompletedOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        totalJobCards: 0,
        inProgressJobCards: 0,
        pendingJobCards: 0,
        totalFinishedQty: 0,
        totalFinishedWeight: 0,
        totalProductionCost: 0,
        totalScrapWeight: 0,
        totalRecoveredWeight: 0,
        totalRecoveredValue: 0,
      }),
    }

    const service = new ManufacturingService(mockRepo as any)
    const metrics = await service.getDashboardMetrics({ companyId: 'empty-company' })

    assert.equal(metrics.totalOrders, 0)
    assert.equal(metrics.activeOrders, 0)
    assert.equal(metrics.totalFinishedQty, 0)
    assert.equal(metrics.totalFinishedWeight, 0)
    assert.equal(metrics.totalScrapWeight, 0)
    assert.equal(metrics.totalRecoveredWeight, 0)
    assert.equal(metrics.totalRecoveredValue, 0)
  })

  await t.test('preserves company-level and branch-level scope options', async () => {
    let capturedScope: any = null
    const mockRepo = {
      getManufacturingDashboardMetrics: async (scope: any) => {
        capturedScope = scope
        return {
          totalOrders: 1,
          activeOrders: 1,
          draftOrders: 0,
          readyForIssueOrders: 0,
          inProductionOrders: 1,
          awaitingQcOrders: 0,
          partiallyCompletedOrders: 0,
          completedOrders: 0,
          cancelledOrders: 0,
          totalJobCards: 1,
          inProgressJobCards: 1,
          pendingJobCards: 0,
          totalFinishedQty: 0,
          totalFinishedWeight: 0,
          totalProductionCost: 0,
          totalScrapWeight: 0,
          totalRecoveredWeight: 0,
          totalRecoveredValue: 0,
        }
      },
    }

    const service = new ManufacturingService(mockRepo as any)
    await service.getDashboardMetrics({ companyId: 'comp-alpha', branchId: 'branch-south' })

    assert.deepEqual(capturedScope, { companyId: 'comp-alpha', branchId: 'branch-south' })
  })

  await t.test('live database metrics query executes cleanly with complete tenancy isolation', async () => {
    try {
      await prisma.$queryRaw`SELECT 1`
    } catch {
      return // Skip if running without direct db access
    }

    const repo = new ManufacturingRepository()

    // Test real query on empty or existing company scope
    const randomCompanyId = `non-existent-comp-${Date.now()}`
    const emptyResult = await repo.getManufacturingDashboardMetrics({ companyId: randomCompanyId })

    assert.equal(emptyResult.totalOrders, 0)
    assert.equal(emptyResult.activeOrders, 0)
    assert.equal(emptyResult.draftOrders, 0)
    assert.equal(emptyResult.submittedOrders, 0)
    assert.equal(emptyResult.totalFinishedQty, 0)
    assert.equal(emptyResult.totalFinishedWeight, 0)
    assert.equal(emptyResult.totalIssuedWeight, 0)
    assert.equal(emptyResult.totalProductionCost, 0)
    assert.equal(emptyResult.totalScrapWeight, 0)
    assert.equal(emptyResult.totalRecoveredWeight, 0)

    // Test on real company if present
    const existingCompany = await prisma.company.findFirst({ select: { id: true } })
    if (existingCompany) {
      const realResult = await repo.getManufacturingDashboardMetrics({ companyId: existingCompany.id })
      assert.ok(typeof realResult.totalOrders === 'number')
      assert.ok(typeof realResult.activeOrders === 'number')
      assert.ok(typeof realResult.totalFinishedQty === 'number')
      assert.ok(typeof realResult.totalFinishedWeight === 'number')
      assert.ok(typeof realResult.totalIssuedWeight === 'number')
      assert.ok(typeof realResult.totalProductionCost === 'number')
      assert.ok(!Number.isNaN(realResult.totalOrders))
      assert.ok(!Number.isNaN(realResult.totalFinishedWeight))
    }
  })
})

