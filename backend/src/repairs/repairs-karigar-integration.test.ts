import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { prisma } from '../lib/prisma'
import { repairsRepository } from './repairs.repository'
import { karigarsRepository } from '../karigars/karigars.repository'

describe('Repair Orders to Karigar / Artisan Integration Suite (PostgreSQL)', () => {
  it('Executes the complete 16-point repair-to-artisan lifecycle on PostgreSQL', async () => {
    let isConnected = false
    try {
      await prisma.$queryRaw`SELECT 1`
      isConnected = true
    } catch {
      console.log('PostgreSQL offline, skipping test.')
      return
    }
    if (!isConnected) return

    const timestamp = Date.now()

    // Setup Tenant: Company & Branches
    const company = await prisma.company.create({
      data: {
        name: `Repair Test Jewellers ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const branch = await prisma.branch.create({
      data: {
        companyId: company.id,
        name: `T Nagar Flagship ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const otherCompany = await prisma.company.create({
      data: {
        name: `Other Company ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const scope = {
      companyId: company.id,
      branchId: branch.id,
    }

    try {
      // Create Customer
      const customer = await prisma.customer.create({
        data: {
          companyId: company.id,
          branchId: branch.id,
          firstName: 'Ananya',
          lastName: 'Sundaram',
          mobile: `98${String(timestamp).slice(-8)}`,
          email: `ananya.${timestamp}@example.com`,
          city: 'Chennai',
          state: 'Tamil Nadu',
        },
      })

      // Create Active Karigar
      const activeKarigar = await prisma.karigar.create({
        data: {
          companyId: company.id,
          branchId: branch.id,
          code: `K-ACT-${String(timestamp).slice(-4)}`,
          name: 'Ramesh Goldsmith (Master Karigar)',
          artisanType: 'CONTRACT_WORKER',
          phone: `91${String(timestamp).slice(-8)}`,
          specialization: 'Filigree & Laser Soldering',
          workshopName: 'Shri Ram Benchmark',
          status: 'ACTIVE',
        },
      })

      // Create Inactive Karigar
      const inactiveKarigar = await prisma.karigar.create({
        data: {
          companyId: company.id,
          branchId: branch.id,
          code: `K-INA-${String(timestamp).slice(-4)}`,
          name: 'Somu Ex-Artisan (Suspended)',
          artisanType: 'EXTERNAL_ARTISAN',
          phone: `92${String(timestamp).slice(-8)}`,
          specialization: 'Setting',
          status: 'INACTIVE',
        },
      })

      // ─── 1. Create Repair Order ───
      const repair = await repairsRepository.createRepair(
        {
          customerId: customer.id,
          item: '22K Traditional Antique Choker (Broken Link & Clasp)',
          category: 'Necklaces',
          metal: 'Gold',
          purity: '22K',
          weight: 45.200,
          problem: 'Main clasp spring deformed and link detached near center motif.',
          expectedDelivery: '2026-11-20',
          notes: 'Customer urgently needs this restored for family function.',
        },
        {
          id: customer.id,
          name: `${customer.firstName} ${customer.lastName}`,
          phone: customer.mobile || '',
        },
        scope
      )

      assert.ok(repair.id, 'Repair should be created with an ID')
      assert.ok(repair.repairNo.startsWith('RPR-'), 'Repair number should format RPR-XXXX')
      assert.equal(repair.status, 'RECEIVED')
      assert.equal(repair.weight, 45.200)

      // ─── 2. Generate Quotation ───
      const estimated = await repairsRepository.updateRepair(repair.id, {
        status: 'ESTIMATE',
        quoteStatus: 'SENT',
        estimate: 3500,
        metalCost: 1500,
        labourCost: 1800,
        otherCost: 200,
        advancePaid: 1000,
        notes: 'Quote sent via SMS & WhatsApp: 1800 labour + 1500 22K solder wire.',
      })

      assert.ok(estimated)
      assert.equal(estimated.status, 'ESTIMATE')
      assert.equal(estimated.quoteStatus, 'SENT')
      assert.equal(estimated.estimate, 3500)
      assert.equal(estimated.advancePaid, 1000)

      // ─── 8. Prevent Assignment Before Approval ───
      await assert.rejects(
        async () => {
          await repairsRepository.assignArtisan(repair.id, activeKarigar.id, scope)
        },
        { message: /must be approved before assigning an artisan/i },
        'Should reject artisan assignment when quote is not yet approved'
      )

      // ─── 3. Approve Quotation ───
      const approved = await repairsRepository.updateRepair(repair.id, {
        status: 'APPROVED',
        quoteStatus: 'APPROVED',
        notes: 'Customer approved quotation of ₹3500 via WhatsApp confirmation.',
      })

      assert.ok(approved)
      assert.equal(approved.status, 'APPROVED')
      assert.equal(approved.quoteStatus, 'APPROVED')

      // ─── 4. Verify Repair Appears in Approved Repair Queue ───
      const approvedQueue = await repairsRepository.listApprovedRepairs(scope)
      const foundInQueue = approvedQueue.find(r => r.id === repair.id || r.repairNo === repair.repairNo)
      assert.ok(foundInQueue, 'Approved repair must appear in approved repairs queue')
      assert.equal(foundInQueue.status, 'APPROVED')

      // ─── 7. Reject Assignment to Inactive Artisan ───
      await assert.rejects(
        async () => {
          await repairsRepository.assignArtisan(repair.id, inactiveKarigar.id, scope)
        },
        { message: /inactive, suspended, or not eligible/i },
        'Must reject assignment of repair to inactive artisan'
      )

      // ─── 5. Assign Active Artisan ───
      const assigned = await repairsRepository.assignArtisan(
        repair.id,
        activeKarigar.id,
        scope,
        'Use 22K 916 gold solder wire only. Laser weld joint.'
      )

      assert.ok(assigned)
      assert.equal(assigned.status, 'ASSIGNED')
      assert.equal(assigned.assignedKarigarId, activeKarigar.id)
      assert.equal(assigned.assignedTo, activeKarigar.name)
      assert.ok(assigned.assignedAt, 'Should record assignedAt timestamp')

      // ─── 9. Prevent Duplicate Assignments (Idempotent) ───
      const reAssigned = await repairsRepository.assignArtisan(repair.id, activeKarigar.id, scope)
      assert.equal(reAssigned.id, assigned.id)
      assert.equal(reAssigned.assignedKarigarId, activeKarigar.id)

      // ─── 6. Verify Repair Appears in Artisan Repair Workload ───
      const artisanRepairs = await repairsRepository.listRepairsByArtisan(activeKarigar.id, scope)
      assert.ok(
        artisanRepairs.some(r => r.id === repair.id || r.repairNo === repair.repairNo),
        'Assigned repair must appear in artisan repair workload'
      )

      // Verify artisan profile includes the assigned repair
      const artisanProfile = await karigarsRepository.getById(activeKarigar.id, scope)
      assert.ok(artisanProfile)
      const profileRepairs = (artisanProfile as any).repairs || (artisanProfile as any).repairOrders || []
      assert.ok(
        profileRepairs.some((r: any) => r.id === repair.id || r.repairNo === repair.repairNo),
        'Artisan profile getById must include the assigned customer repairs'
      )

      // ─── 10. Start Repair Work ───
      const started = await repairsRepository.startRepair(repair.id, scope)
      assert.equal(started.status, 'IN_REPAIR')

      // ─── 12. Fail QC and Return to Repair ───
      const failedQc = await repairsRepository.submitQc(
        repair.id,
        {
          passed: false,
          notes: 'Clasp spring alignment loose; rework clasp tension.',
        },
        scope
      )
      assert.equal(failedQc.status, 'IN_REPAIR', 'Failed QC must return status to IN_REPAIR')
      assert.equal(failedQc.qcPassed, false)
      assert.ok(failedQc.qcNotes?.includes('Clasp spring alignment loose'))

      // ─── 11 & 13. Pass QC and Mark Ready ───
      // Customer received weight: 45.200g. Added 0.250g gold solder wire -> Returned weight: 45.450g (+0.250g)
      const passedQc = await repairsRepository.submitQc(
        repair.id,
        {
          passed: true,
          deliveredWeight: 45.450,
          notes: 'Laser weld verified under 10x loupe. Clasp tension spring solid. Rhodium touchup completed.',
          materialsAdded: [{ material: '22K Solder Wire', weight: 0.250 }],
        },
        scope
      )
      assert.equal(passedQc.status, 'READY')
      assert.equal(passedQc.qcPassed, true)
      assert.equal(passedQc.deliveredWeight, 45.450)
      assert.equal(passedQc.weightDifference, 0.25)
      assert.ok(passedQc.qcPassedDate)

      // ─── 14. Deliver Jewellery to Customer ───
      // Total estimate ₹3500 - advance ₹1000 = balance ₹2500 collected upon delivery
      const delivered = await repairsRepository.deliverRepair(
        repair.id,
        {
          paymentMode: 'UPI',
          deliveredTo: 'Ananya Sundaram',
          deliveryNotes: 'Delivered in velvet pouch. Customer tested clasp and verified satisfied.',
          amountPaid: 2500,
        },
        scope
      )
      assert.equal(delivered.status, 'DELIVERED')
      assert.equal(delivered.deliveredTo, 'Ananya Sundaram')
      assert.equal(delivered.advancePaid, 3500, 'Total paid should now equal 1000 + 2500 = 3500')
      assert.ok(delivered.deliveredDate)

      // ─── 15. Verify Payment/Balance and Repair History ───
      const finalRecord = await repairsRepository.getRepairById(repair.id)
      assert.ok(finalRecord)
      assert.equal(finalRecord.status, 'DELIVERED')
      assert.equal(finalRecord.estimate, 3500)
      assert.equal(finalRecord.advancePaid, 3500)
      assert.equal(finalRecord.deliveredWeight, 45.450)
      assert.equal(finalRecord.weightDifference, 0.25)
      assert.equal(finalRecord.qcPassed, true)
      assert.equal(finalRecord.assignedKarigarId, activeKarigar.id)

      // ─── 16. Verify Branch and Tenant Isolation ───
      const otherTenantRepairs = await repairsRepository.listRepairs({ companyId: otherCompany.id })
      assert.ok(
        !otherTenantRepairs.some(r => r.id === repair.id || r.repairNo === repair.repairNo),
        'Other company must not see this company repair order'
      )

      await assert.rejects(
        async () => {
          await repairsRepository.startRepair(repair.id, { companyId: otherCompany.id })
        },
        { message: /tenant mismatch/i },
        'Tenant mismatch must block operations on repair'
      )
    } finally {
      // Safe cleanup of test records
      try {
        await prisma.repairOrder.deleteMany({ where: { companyId: company.id } })
        await prisma.karigar.deleteMany({ where: { companyId: company.id } })
        await prisma.customer.deleteMany({ where: { companyId: company.id } })
        await prisma.branch.deleteMany({ where: { companyId: company.id } })
        await prisma.company.delete({ where: { id: company.id } })
        await prisma.company.delete({ where: { id: otherCompany.id } })
      } catch {
        // Ignored
      }
    }
  })

  it('Enforces Role-Based Repair Stage Permissions and Matrix Authorization', async () => {
    let isConnected = false
    try {
      await prisma.$queryRaw`SELECT 1`
      isConnected = true
    } catch {
      return
    }
    if (!isConnected) return

    const { verifyStageTransition } = await import('./repairs.auth.js')

    const managerCaller = {
      userId: 'usr-mgr',
      role: 'MANAGER',
      isManager: true,
      isKarigar: false,
      isOrgAdmin: false,
      companyId: 'comp-1',
      branchId: 'br-1',
    }

    const assignedKarigarCaller = {
      userId: 'usr-k1',
      role: 'KARIGAR',
      isManager: false,
      isKarigar: true,
      karigarId: 'k-101',
      isOrgAdmin: false,
      companyId: 'comp-1',
      branchId: 'br-1',
    }

    const otherKarigarCaller = {
      userId: 'usr-k2',
      role: 'KARIGAR',
      isManager: false,
      isKarigar: true,
      karigarId: 'k-999',
      isOrgAdmin: false,
      companyId: 'comp-1',
      branchId: 'br-1',
    }

    const mockRepair: any = {
      id: 'rep-1',
      repairNo: 'RPR-1001',
      status: 'RECEIVED',
      quoteStatus: 'PENDING',
      assignedKarigarId: 'k-101',
      qcPassed: false,
    }

    // 1. RECEIVED -> INSPECTION
    const mgr1 = verifyStageTransition(managerCaller, 'RECEIVED', 'INSPECTION', mockRepair)
    assert.equal(mgr1.allowed, true, 'Manager allowed RECEIVED -> INSPECTION')

    const kar1 = verifyStageTransition(assignedKarigarCaller, 'RECEIVED', 'INSPECTION', mockRepair)
    assert.equal(kar1.allowed, false, 'Karigar not allowed RECEIVED -> INSPECTION')
    assert.equal(kar1.httpStatus, 403)

    // 2. INSPECTION -> ESTIMATE
    mockRepair.status = 'INSPECTION'
    const mgr2 = verifyStageTransition(managerCaller, 'INSPECTION', 'ESTIMATE', mockRepair)
    assert.equal(mgr2.allowed, true, 'Manager allowed INSPECTION -> ESTIMATE')

    const kar2 = verifyStageTransition(assignedKarigarCaller, 'INSPECTION', 'ESTIMATE', mockRepair)
    assert.equal(kar2.allowed, false, 'Karigar not allowed INSPECTION -> ESTIMATE')
    assert.equal(kar2.httpStatus, 403)

    // 3. ESTIMATE -> APPROVED (Requires Customer Quote Approval)
    mockRepair.status = 'ESTIMATE'
    mockRepair.quoteStatus = 'REJECTED'
    const mgr3Rejected = verifyStageTransition(managerCaller, 'ESTIMATE', 'APPROVED', mockRepair)
    assert.equal(mgr3Rejected.allowed, false, 'Manager cannot approve rejected quote without customer revision')
    assert.equal(mgr3Rejected.httpStatus, 400)

    mockRepair.quoteStatus = 'APPROVED'
    const mgr3Approved = verifyStageTransition(managerCaller, 'ESTIMATE', 'APPROVED', mockRepair)
    assert.equal(mgr3Approved.allowed, true, 'Manager allowed ESTIMATE -> APPROVED with customer approval')

    const kar3 = verifyStageTransition(assignedKarigarCaller, 'ESTIMATE', 'APPROVED', mockRepair)
    assert.equal(kar3.allowed, false, 'Karigar not allowed ESTIMATE -> APPROVED')
    assert.equal(kar3.httpStatus, 403)

    // 4. APPROVED -> IN_REPAIR
    mockRepair.status = 'APPROVED'
    mockRepair.assignedKarigarId = null
    const mgr4NoArtisan = verifyStageTransition(managerCaller, 'APPROVED', 'IN_REPAIR', mockRepair)
    assert.equal(mgr4NoArtisan.allowed, false, 'Cannot start repair without assigned artisan')
    assert.equal(mgr4NoArtisan.httpStatus, 400)

    mockRepair.assignedKarigarId = 'k-101'
    const mgr4 = verifyStageTransition(managerCaller, 'APPROVED', 'IN_REPAIR', mockRepair)
    assert.equal(mgr4.allowed, true, 'Manager allowed APPROVED -> IN_REPAIR')

    const kar4Assigned = verifyStageTransition(assignedKarigarCaller, 'APPROVED', 'IN_REPAIR', mockRepair)
    assert.equal(kar4Assigned.allowed, true, 'Assigned Karigar allowed APPROVED -> IN_REPAIR')

    const kar4Other = verifyStageTransition(otherKarigarCaller, 'APPROVED', 'IN_REPAIR', mockRepair)
    assert.equal(kar4Other.allowed, false, 'Other Karigar not allowed APPROVED -> IN_REPAIR')
    assert.equal(kar4Other.httpStatus, 403)

    // 5. IN_REPAIR -> QC
    mockRepair.status = 'IN_REPAIR'
    const mgr5 = verifyStageTransition(managerCaller, 'IN_REPAIR', 'QC', mockRepair)
    assert.equal(mgr5.allowed, true, 'Manager allowed IN_REPAIR -> QC')

    const kar5Assigned = verifyStageTransition(assignedKarigarCaller, 'IN_REPAIR', 'QC', mockRepair)
    assert.equal(kar5Assigned.allowed, true, 'Assigned Karigar allowed IN_REPAIR -> QC')

    const kar5Other = verifyStageTransition(otherKarigarCaller, 'IN_REPAIR', 'QC', mockRepair)
    assert.equal(kar5Other.allowed, false, 'Other Karigar not allowed IN_REPAIR -> QC')
    assert.equal(kar5Other.httpStatus, 403)

    // 6. QC -> READY (Requires QC Pass)
    mockRepair.status = 'QC'
    mockRepair.qcPassed = false
    const mgr6Fail = verifyStageTransition(managerCaller, 'QC', 'READY', mockRepair)
    assert.equal(mgr6Fail.allowed, false, 'QC -> READY requires QC pass')
    assert.equal(mgr6Fail.httpStatus, 400)

    mockRepair.qcPassed = true
    const mgr6Pass = verifyStageTransition(managerCaller, 'QC', 'READY', mockRepair)
    assert.equal(mgr6Pass.allowed, true, 'Manager allowed QC -> READY after QC pass')

    const kar6Pass = verifyStageTransition(assignedKarigarCaller, 'QC', 'READY', mockRepair)
    assert.equal(kar6Pass.allowed, true, 'Assigned Karigar allowed QC -> READY after QC pass')

    const kar6Other = verifyStageTransition(otherKarigarCaller, 'QC', 'READY', mockRepair)
    assert.equal(kar6Other.allowed, false, 'Other Karigar not allowed QC -> READY')
    assert.equal(kar6Other.httpStatus, 403)

    // 7. QC -> IN_REPAIR (QC Failure / Rework)
    mockRepair.qcPassed = false
    const mgr7Rework = verifyStageTransition(managerCaller, 'QC', 'IN_REPAIR', mockRepair)
    assert.equal(mgr7Rework.allowed, true, 'Manager allowed QC -> IN_REPAIR for rework')

    const kar7Rework = verifyStageTransition(assignedKarigarCaller, 'QC', 'IN_REPAIR', mockRepair)
    assert.equal(kar7Rework.allowed, true, 'Assigned Karigar allowed QC -> IN_REPAIR for rework')

    const kar7Other = verifyStageTransition(otherKarigarCaller, 'QC', 'IN_REPAIR', mockRepair)
    assert.equal(kar7Other.allowed, false, 'Other Karigar not allowed QC -> IN_REPAIR rework')
    assert.equal(kar7Other.httpStatus, 403)

    // 8. READY -> DELIVERED
    mockRepair.status = 'READY'
    const mgr8 = verifyStageTransition(managerCaller, 'READY', 'DELIVERED', mockRepair)
    assert.equal(mgr8.allowed, true, 'Manager allowed READY -> DELIVERED')

    const kar8 = verifyStageTransition(assignedKarigarCaller, 'READY', 'DELIVERED', mockRepair)
    assert.equal(kar8.allowed, false, 'Karigar not allowed READY -> DELIVERED')
    assert.equal(kar8.httpStatus, 403)

    // 9. Invalid transition (jumping sequence)
    const invalidJump = verifyStageTransition(managerCaller, 'RECEIVED', 'READY', mockRepair)
    assert.equal(invalidJump.allowed, false, 'Sequence jumping is disallowed')
    assert.equal(invalidJump.httpStatus, 400)
  })
})
