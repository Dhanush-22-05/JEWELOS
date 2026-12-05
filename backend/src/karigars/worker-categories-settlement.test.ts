import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { karigarsService } from './karigars.service'
import { hrService } from '../hr/hr.service'
import { HrRepository } from '../hr/hr.repository'
import { ManufacturingService } from '../manufacturing/manufacturing.service'
import { calculateLabourAmount } from './karigars.calculations'

test('JewelOS 3 Worker Categories & Labour Settlement Comprehensive Suite', async (t) => {
  const ts = Date.now()
  const mfgService = new ManufacturingService()

  // Setup Company and Branch
  const company = await prisma.company.create({
    data: { name: `Worker Category Suite Co ${ts}` },
  })

  const otherCompany = await prisma.company.create({
    data: { name: `Isolation Tenant Co ${ts}` },
  })

  const branch = await prisma.branch.create({
    data: { name: `Main Workshop ${ts}`, companyId: company.id },
  })

  const scope = {
    companyId: company.id,
    branchId: branch.id,
    userId: 'test-admin-uid',
  }

  const department = await prisma.department.create({
    data: { companyId: company.id, name: `Jewellery Bench Division ${ts}` },
  })

  const designation = await prisma.designation.create({
    data: { companyId: company.id, departmentId: department.id, name: `Master Goldsmith ${ts}` },
  })

  const warehouse = await prisma.warehouse.create({
    data: { name: `Vault ${ts}`, companyId: company.id, branchId: branch.id },
  })

  // =========================================================================
  // CATEGORY 1: PERMANENT EMPLOYEES
  // =========================================================================
  await t.test('Category 1: Permanent Employee lifecycle via HR Payroll and exclusion from Artisan Settlement', async () => {
    // 1. Hire Permanent Employee via HR
    const permanentEmp = await prisma.employee.create({
      data: {
        name: 'Rameshwar Senior Goldsmith',
        phone: `91001${String(ts).slice(-5)}`,
        companyId: company.id,
        branchId: branch.id,
        departmentId: department.id,
        designationId: designation.id,
        employmentType: 'PERMANENT_EMPLOYEE',
        status: 'ACTIVE',
      },
    })

    assert.equal(permanentEmp.employmentType, 'PERMANENT_EMPLOYEE')

    // 2. Generate Payroll for Permanent Employee
    // Formula: Net Salary = Basic Salary + Allowances + Overtime + Incentives - Deductions - Advances
    const payrollRecord = await hrService.processPayroll(company.id, branch.id, {
      employeeId: permanentEmp.id,
      month: 11,
      year: 2026,
      basicSalary: 50000,
      allowances: 10000,
      overtimePay: 4000,
      incentives: 3000,
      pfDeduction: 2000,
      esiDeduction: 500,
      taxDeduction: 1500,
      advances: 5000,
      otherDeductions: 1000,
      remarks: 'November 2026 Monthly Salary for Senior Goldsmith',
    })

    // Gross = 50000 + 10000 + 4000 + 3000 = 67000
    // Total Deductions = 2000 + 500 + 1500 + 5000 + 1000 = 10000
    // Net Salary = 67000 - 10000 = 57000
    assert.equal(Number(payrollRecord.grossSalary), 67000)
    assert.equal(Number(payrollRecord.totalDeductions), 10000)
    assert.equal(Number(payrollRecord.netSalary), 57000)
    assert.equal(payrollRecord.status, 'PROCESSED')

    // Approve payroll
    const approved = await hrService.approvePayroll(company.id, payrollRecord.id)
    assert.equal(approved.status, 'APPROVED')

    // Record salary disbursement
    const paidRecord = await hrService.markPayrollPaid(company.id, payrollRecord.id, {
      paymentDate: '2026-11-30',
      paymentMethod: 'BANK_TRANSFER',
      paymentRef: 'NEFT-SAL-NOV-001',
    })
    assert.equal(paidRecord.paymentStatus, 'PAID')

    // 3. Verify Permanent Employee CANNOT be settled in Artisan Settlement
    // If a Karigar entry is created pointing to this permanent employee:
    const karigarLinkedToEmp = await karigarsService.create(scope, {
      name: permanentEmp.name,
      phone: `91002${String(ts).slice(-5)}`,
      artisanType: 'CONTRACT_WORKER',
      specialization: 'Goldsmithing',
      labourRate: 200,
      labourRateType: 'PER_PIECE',
      employeeId: permanentEmp.id,
    })

    await assert.rejects(
      async () => {
        await karigarsService.createSettlement(scope, {
          idempotencyKey: randomUUID(),
          karigarId: karigarLinkedToEmp.id,
          settlementDate: new Date('2026-11-30'),
          settlementCategory: 'EXTERNAL_ARTISAN',
          productionOutputIds: ['any-id'],
          advanceDeduction: 0,
          recoveryDeduction: 0,
        })
      },
      /Permanent employees cannot be settled via Artisan Settlement/i,
    )
  })

  // =========================================================================
  // CATEGORY 2: CONTRACT WORKERS
  // =========================================================================
  await t.test('Category 2: Contract Worker registration, milestone / percentage settlement, and payroll exclusion', async () => {
    // 1. Register Contract Worker in HR / Karigar Directory
    const contractEmp = await prisma.employee.create({
      data: {
        name: 'Suresh Kumar Bench Artisan',
        phone: `92001${String(ts).slice(-5)}`,
        companyId: company.id,
        branchId: branch.id,
        departmentId: department.id,
        designationId: designation.id,
        employmentType: 'CONTRACT_WORKER',
        contractAmount: 150000,
        status: 'ACTIVE',
      },
    })

    assert.equal(contractEmp.employmentType, 'CONTRACT_WORKER')

    // 2. Verify Contract Worker CANNOT be run through permanent employee monthly payroll
    await assert.rejects(
      async () => {
        await hrService.processPayroll(company.id, branch.id, {
          employeeId: contractEmp.id,
          month: 11,
          year: 2026,
          basicSalary: 50000,
        })
      },
      /Contract workers must be settled through Contract Settlement/i,
    )

    // 3. Register as Karigar for contract operations
    const contractKarigar = await karigarsService.create(scope, {
      name: contractEmp.name,
      phone: `92002${String(ts).slice(-5)}`,
      artisanType: 'CONTRACT_WORKER',
      specialization: 'Filing, Polishing & Bench Setting',
      labourRate: 0,
      labourRateType: 'FIXED',
      employeeId: contractEmp.id,
    })

    // 4. Milestone-based Contract Settlement
    // Formula: Earned Amount = Sum of completed milestones
    // Net Payable = Earned Amount - Deductions - Advances - Previous Payments
    const milestoneSettlement = await karigarsService.createSettlement(scope, {
      idempotencyKey: randomUUID(),
      karigarId: contractKarigar.id,
      settlementDate: new Date('2026-11-15'),
      settlementCategory: 'CONTRACT_WORKER',
      contractAmount: 100000,
      milestones: [
        { name: 'Phase 1: Rough Filing & Assembly (40%)', amount: 40000, completed: true },
        { name: 'Phase 2: Stone Mounting & Setting (30%)', amount: 30000, completed: true },
      ],
      advanceDeduction: 15000,
      recoveryDeduction: 5000,
      notes: 'Milestones 1 & 2 Completed for Bridal Collection',
    })

    // Gross Earned = 40000 + 30000 = 70000
    // Deductions = 15000 + 5000 = 20000
    // Net Payable = 70000 - 20000 = 50000
    assert.equal(Number(milestoneSettlement.grossAmount), 70000)
    assert.equal(Number(milestoneSettlement.advanceDeduction), 15000)
    assert.equal(Number(milestoneSettlement.recoveryDeduction), 5000)
    assert.equal(Number(milestoneSettlement.netPayable), 50000)
    assert.equal(milestoneSettlement.status, 'UNPAID')
    assert.equal(milestoneSettlement.lines.length, 2)

    // 5. Partial Payment for Contract Settlement
    const payment1 = await karigarsService.recordPayment(scope, milestoneSettlement.id, {
      idempotencyKey: randomUUID(),
      paymentDate: new Date('2026-11-16'),
      paymentMode: 'BANK_TRANSFER',
      amount: 30000,
      reference: 'IMPS-CW-SETTL-001',
      notes: 'Partial tranche 1 payment',
    })

    assert.equal(Number(payment1.amount), 30000)

    const updatedSettlement = await prisma.artisanSettlement.findUnique({
      where: { id: milestoneSettlement.id },
      include: { payments: true },
    })
    assert.equal(updatedSettlement?.status, 'PARTIALLY_PAID')

    // 6. Complete Payment for Contract Settlement
    const payment2 = await karigarsService.recordPayment(scope, milestoneSettlement.id, {
      idempotencyKey: randomUUID(),
      paymentDate: new Date('2026-11-20'),
      paymentMode: 'UPI',
      amount: 20000,
      reference: 'UPI-CW-SETTL-002',
      notes: 'Final balance payment',
    })

    assert.equal(Number(payment2.amount), 20000)

    const fullyPaidSettlement = await prisma.artisanSettlement.findUnique({
      where: { id: milestoneSettlement.id },
    })
    assert.equal(fullyPaidSettlement?.status, 'PAID')

    // 7. Percentage-based Contract Settlement verification
    const pctSettlement = await karigarsService.createSettlement(scope, {
      idempotencyKey: randomUUID(),
      karigarId: contractKarigar.id,
      settlementDate: new Date('2026-11-25'),
      settlementCategory: 'CONTRACT_WORKER',
      contractAmount: 50000,
      completionPercentage: 80, // 80% of 50000 = 40000
      advanceDeduction: 10000,
      recoveryDeduction: 2000,
      notes: 'Percentage completion settlement',
    })

    // Gross = 40000, Deductions = 12000, Net = 28000
    assert.equal(Number(pctSettlement.grossAmount), 40000)
    assert.equal(Number(pctSettlement.netPayable), 28000)
  })

  // =========================================================================
  // CATEGORY 3: EXTERNAL ARTISANS / KARIGARS
  // =========================================================================
  await t.test('Category 3: External Artisan registered in Karigar Directory, job card labour calculation, and double-settlement prevention', async () => {
    // 1. Register External Artisan
    const externalArtisan = await karigarsService.create(scope, {
      name: 'Shree Ji Diamond Setting Workshop',
      workshopName: 'Shree Ji Handcraft Studio',
      phone: `93001${String(ts).slice(-5)}`,
      artisanType: 'EXTERNAL_ARTISAN',
      specialization: 'Kundan, Jadau & Diamond Pave Setting',
      labourRate: 350,
      labourRateType: 'PER_PIECE',
    })

    assert.equal(externalArtisan.artisanType, 'EXTERNAL_ARTISAN')

    // 2. Setup Manufacturing Order & Job Cards
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        branchId: branch.id,
        sku: `PROD-NECK-${ts}`,
        name: '22K Handcrafted Filigree Necklace',
        productType: 'JEWELLERY',
        metalType: 'GOLD',
        purity: '22K',
      },
    })

    const order = await prisma.manufacturingOrder.create({
      data: {
        orderNumber: `MO-EXT-${ts}`,
        companyId: company.id,
        branchId: branch.id,
        productId: product.id,
        quantity: 5,
        targetWeight: new Prisma.Decimal('50.000'),
        actualWeight: new Prisma.Decimal('48.500'),
        status: 'IN_PROGRESS',
      },
    })

    // Create Job Card 1 with rate per piece (5 pcs @ ₹350 = ₹1750)
    const jobCard1 = await prisma.jobCard.create({
      data: {
        jobCardNumber: `JC-PC-${ts}`,
        companyId: company.id,
        branchId: branch.id,
        manufacturingOrderId: order.id,
        karigarId: externalArtisan.id,
        operation: 'STONE_SETTING',
        plannedQuantity: 5,
        labourRate: new Prisma.Decimal(350),
        labourRateType: 'PER_PIECE',
        status: 'COMPLETED',
      },
    })

    // Create QC-approved production output for Job Card 1
    const output1 = await prisma.manufacturingProductionOutput.create({
      data: {
        outputNumber: `OUT-PC-${ts}`,
        companyId: company.id,
        branchId: branch.id,
        warehouseId: warehouse.id,
        manufacturingOrderId: order.id,
        jobCardId: jobCard1.id,
        productId: product.id,
        quantity: new Prisma.Decimal(5),
        grossWeight: new Prisma.Decimal('48.500'),
        netWeight: new Prisma.Decimal('48.500'),
        qcStatus: 'APPROVED',
      },
    })

    // Create Job Card 2 with rate per gram (20 grams @ ₹50/g = ₹1000)
    const jobCard2 = await prisma.jobCard.create({
      data: {
        jobCardNumber: `JC-GR-${ts}`,
        companyId: company.id,
        branchId: branch.id,
        manufacturingOrderId: order.id,
        karigarId: externalArtisan.id,
        operation: 'BUFFING_POLISHING',
        plannedQuantity: 1,
        labourRate: new Prisma.Decimal(50),
        labourRateType: 'PER_GRAM',
        status: 'COMPLETED',
      },
    })

    const output2 = await prisma.manufacturingProductionOutput.create({
      data: {
        outputNumber: `OUT-GR-${ts}`,
        companyId: company.id,
        branchId: branch.id,
        warehouseId: warehouse.id,
        manufacturingOrderId: order.id,
        jobCardId: jobCard2.id,
        productId: product.id,
        quantity: new Prisma.Decimal(1),
        grossWeight: new Prisma.Decimal('20.000'),
        netWeight: new Prisma.Decimal('20.000'),
        qcStatus: 'APPROVED',
      },
    })

    // 3. Test getEligibleJobCards endpoint
    const eligibleCards = await karigarsService.getEligibleJobCards(scope, externalArtisan.id)
    assert.ok(eligibleCards.length >= 2)
    const eligibleJc1 = eligibleCards.find(c => c.id === jobCard1.id)
    assert.ok(eligibleJc1)
    assert.equal(eligibleJc1.rateType, 'PER_PIECE')
    assert.equal(eligibleJc1.labourRateType, 'PER_PIECE')
    assert.equal(eligibleJc1.operation, 'STONE_SETTING')
    assert.equal(eligibleJc1.labourRate, 350)
    assert.equal(eligibleJc1.eligibleQuantity, 5)
    assert.equal(eligibleJc1.eligibleWeight, 48.5)
    assert.equal(eligibleJc1.estimatedLabour, 5 * 350) // 1750

    const eligibleJc2 = eligibleCards.find(c => c.id === jobCard2.id)
    assert.ok(eligibleJc2)
    assert.equal(eligibleJc2.rateType, 'PER_GRAM')
    assert.equal(eligibleJc2.labourRateType, 'PER_GRAM')
    assert.equal(eligibleJc2.operation, 'BUFFING_POLISHING')
    assert.equal(eligibleJc2.labourRate, 50)
    assert.equal(eligibleJc2.eligibleQuantity, 1)
    assert.equal(eligibleJc2.eligibleWeight, 20)
    assert.equal(eligibleJc2.estimatedLabour, 20 * 50) // 1000

    // 4. Create Artisan Settlement for output 1 & output 2
    // Formula: Net Payable = Labour Amount + Making Charges - Deductions - Advances - Previous Payments
    // Labour: 1750 + 1000 = 2750
    // Making charges: 500
    // Deductions: advance 400 + recovery 200 + quality 100 + wastage 50 = 750
    // Net Payable: (2750 + 500) - 750 = 2500
    const settlement = await karigarsService.createSettlement(scope, {
      idempotencyKey: randomUUID(),
      karigarId: externalArtisan.id,
      settlementDate: new Date('2026-11-28'),
      settlementCategory: 'EXTERNAL_ARTISAN',
      productionOutputIds: [output1.id, output2.id],
      makingCharges: 500,
      advanceDeduction: 400,
      recoveryDeduction: 200,
      qualityDeduction: 100,
      wastageDeduction: 50,
      notes: 'External Artisan Settlement with Making Charges & Deductions',
    })

    assert.equal(Number(settlement.grossAmount), 2750)
    assert.equal(Number(settlement.makingCharges), 500)
    assert.equal(Number(settlement.advanceDeduction), 400)
    assert.equal(Number(settlement.recoveryDeduction), 200)
    assert.equal(Number(settlement.qualityDeduction), 100)
    assert.equal(Number(settlement.wastageDeduction), 50)
    assert.equal(Number(settlement.netPayable), 2500)
    assert.equal(settlement.status, 'UNPAID')

    // 5. Verify DOUBLE-SETTLEMENT IS PREVENTED
    await assert.rejects(
      async () => {
        await karigarsService.createSettlement(scope, {
          idempotencyKey: randomUUID(),
          karigarId: externalArtisan.id,
          settlementDate: new Date('2026-11-29'),
          settlementCategory: 'EXTERNAL_ARTISAN',
          productionOutputIds: [output1.id],
          advanceDeduction: 0,
          recoveryDeduction: 0,
        })
      },
      /has already been settled|already been settled/i,
    )

    // 6. Test listSettlements filtering by category
    const externalList = await karigarsService.settlements(scope, {
      settlementCategory: 'EXTERNAL_ARTISAN',
      page: 1,
      limit: 10,
    })
    assert.ok(externalList.items.some(s => s.id === settlement.id))

    // 7. Verify multi-tenant isolation: other company cannot access this settlement
    const otherScope = {
      companyId: otherCompany.id,
      userId: 'other-user-uid',
    }
    const otherList = await karigarsService.settlements(otherScope, {
      page: 1,
      limit: 10,
    })
    assert.equal(otherList.items.filter(s => s.id === settlement.id).length, 0)
  })
})
