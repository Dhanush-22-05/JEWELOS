import { describe, it, before, after } from 'node:test'
import assert from 'node:assert'
import { prisma } from '../lib/prisma'
import { crmLeadsService } from './crm-leads.service'

describe('JewelOS CRM Leads & Pipeline Persistence Suite', () => {
  let testCompanyId: string
  let otherCompanyId: string
  let testBranchId: string
  let testCustomerId: string
  let testProductId: string
  let testInvoiceId: string
  let cancelledInvoiceId: string
  let returnedInvoiceId: string
  const createdLeadIds: string[] = []

  before(async () => {
    // 1. Look up or find primary test company
    const companies = await prisma.company.findMany({ take: 2 })
    if (companies.length === 0 || !companies[0]) throw new Error('No company found in database')
    testCompanyId = companies[0].id
    otherCompanyId = companies[1] ? companies[1].id : 'other-comp-fake-id'

    const branch = await prisma.branch.findFirst({ where: { companyId: testCompanyId } })
    testBranchId = branch?.id || ''

    // 2. Ensure test customer exists
    let customer = await prisma.customer.findFirst({ where: { companyId: testCompanyId } })
    if (!customer) {
      customer = await prisma.customer.create({
        data: {
          firstName: 'Simran',
          lastName: 'Kaur',
          mobile: `9${Date.now().toString().slice(-9)}`,
          companyId: testCompanyId,
          branchId: testBranchId || null,
        },
      })
    }
    testCustomerId = customer.id

    // 3. Ensure test product exists
    let product = await prisma.product.findFirst({ where: { companyId: testCompanyId, status: 'ACTIVE' } })
    if (!product) {
      product = await prisma.product.create({
        data: {
          sku: `SKU-CRM-${Date.now()}`,
          name: '22K Gold Antique Choker',
          metalType: 'GOLD',
          purity: '22K',
          sellingPrice: 185000,
          companyId: testCompanyId,
          branchId: testBranchId || null,
          status: 'ACTIVE',
        },
      })
    }
    testProductId = product.id

    // 4. Create active completed sales invoice for conversion test
    const validInvoice = await prisma.salesInvoice.create({
      data: {
        invoiceNumber: `INV-WON-${Date.now()}`,
        companyId: testCompanyId,
        branchId: testBranchId || null,
        customerId: testCustomerId,
        status: 'POSTED',
        grandTotal: 185000,
        subtotalAmount: 180000,
        totalTaxAmount: 5000,
      },
    })
    testInvoiceId = validInvoice.id

    // 5. Create cancelled invoice
    const cancelledInvoice = await prisma.salesInvoice.create({
      data: {
        invoiceNumber: `INV-CANCELLED-${Date.now()}`,
        companyId: testCompanyId,
        branchId: testBranchId || null,
        customerId: testCustomerId,
        status: 'CANCELLED',
        grandTotal: 95000,
      },
    })
    cancelledInvoiceId = cancelledInvoice.id

    // 6. Create returned invoice
    const returnedInvoice = await prisma.salesInvoice.create({
      data: {
        invoiceNumber: `INV-RETURNED-${Date.now()}`,
        companyId: testCompanyId,
        branchId: testBranchId || null,
        customerId: testCustomerId,
        status: 'RETURNED',
        grandTotal: 65000,
      },
    })
    returnedInvoiceId = returnedInvoice.id
  })

  after(async () => {
    // Clean up created test leads and interactions
    for (const leadId of createdLeadIds) {
      await prisma.crmLeadInteraction.deleteMany({ where: { leadId } }).catch(() => {})
      await prisma.crmLead.delete({ where: { id: leadId } }).catch(() => {})
    }
    // Clean up test invoices created specifically for this test
    if (testInvoiceId) await prisma.salesInvoice.delete({ where: { id: testInvoiceId } }).catch(() => {})
    if (cancelledInvoiceId) await prisma.salesInvoice.delete({ where: { id: cancelledInvoiceId } }).catch(() => {})
    if (returnedInvoiceId) await prisma.salesInvoice.delete({ where: { id: returnedInvoiceId } }).catch(() => {})
  })

  it('1. Creates and persists a new CRM lead in PostgreSQL with customer & product links', async () => {
    const lead = await crmLeadsService.createLead(
      {
        customerId: testCustomerId,
        productId: testProductId,
        customerName: 'Simran Kaur',
        mobile: '9876543210',
        stage: 'LEAD',
        productInterest: '22K Gold Antique Choker',
        estimatedValue: 185000,
        source: 'WALK_IN',
        leadScore: 60,
        nextFollowUp: '2026-11-30',
        assignedTo: 'Rahul Sharma',
        notes: 'Inquired about wedding collection.',
      },
      { companyId: testCompanyId, branchId: testBranchId },
      { id: 'user-1', name: 'Rahul Sharma' }
    )

    assert.ok(lead.id, 'Lead must have an ID')
    assert.strictEqual(lead.customerName, 'Simran Kaur')
    assert.strictEqual(lead.customerId, testCustomerId)
    assert.strictEqual(lead.productId, testProductId)
    assert.strictEqual(lead.stage, 'LEAD')
    assert.strictEqual(Number(lead.estimatedValue), 185000)
    createdLeadIds.push(lead.id)

    // Verify record in PostgreSQL directly
    const dbRecord = await prisma.crmLead.findUnique({
      where: { id: lead.id },
      include: { customer: true, product: true, interactions: true },
    })
    assert.ok(dbRecord, 'Lead must be found directly in PostgreSQL')
    assert.strictEqual(dbRecord?.companyId, testCompanyId)
    assert.strictEqual(dbRecord?.interactions.length, 1)
  })

  it('2. Enforces company and tenant isolation on lead retrieval', async () => {
    const lead = await crmLeadsService.createLead(
      {
        customerName: 'Tenant Isolation Test Client',
        mobile: '9988776655',
        stage: 'OPPORTUNITY',
        productInterest: 'Solitaire Ring',
        estimatedValue: 250000,
        source: 'WEBSITE',
        leadScore: 50,
      },
      { companyId: testCompanyId },
      { id: 'user-1', name: 'Staff' }
    )
    createdLeadIds.push(lead.id)

    // User in testCompanyId can see it
    const foundInCompany = await crmLeadsService.getLeadById(lead.id, { companyId: testCompanyId })
    assert.strictEqual(foundInCompany.id, lead.id)

    // User in otherCompanyId CANNOT see it
    await assert.rejects(
      crmLeadsService.getLeadById(lead.id, { companyId: otherCompanyId }),
      /not found or you do not have permission/
    )
  })

  it('3. Searches and filters leads by stage and source', async () => {
    const result = await crmLeadsService.listLeads(
      { companyId: testCompanyId },
      { stage: 'LEAD', limit: 10, offset: 0 }
    )
    assert.ok(Array.isArray(result.items))
    assert.ok(result.items.every(l => l.stage === 'LEAD'))
  })

  it('4. Updates lead stage and logs stage change interaction', async () => {
    const lead = createdLeadIds[0]!
    const updated = await crmLeadsService.updateLead(
      lead,
      { stage: 'NEGOTIATION', notes: 'Agreed on making charge discount.' },
      { companyId: testCompanyId },
      { id: 'user-1', name: 'Rahul Sharma' }
    )

    assert.strictEqual(updated.stage, 'NEGOTIATION')

    // Verify interaction logged
    const dbLead: any = await prisma.crmLead.findUnique({
      where: { id: lead } as any,
      include: { interactions: true },
    })
    const noteInteraction = dbLead?.interactions?.find((i: any) => i.summary.includes('Stage updated from'))
    assert.ok(noteInteraction, 'Stage update interaction must be logged')
  })

  it('5. Blocks direct update to WON without genuine invoice conversion', async () => {
    const lead = createdLeadIds[0]!
    await assert.rejects(
      crmLeadsService.updateLead(lead, { stage: 'WON' }, { companyId: testCompanyId }),
      /To mark a lead as WON, convert it by providing a genuine completed sales invoice/
    )
  })

  it('6. Rejects conversion when sales invoice is CANCELLED or RETURNED', async () => {
    const lead = createdLeadIds[0]!

    // Cancelled invoice
    await assert.rejects(
      crmLeadsService.convertLeadToSale(
        lead,
        { convertedInvoiceId: cancelledInvoiceId },
        { companyId: testCompanyId },
        { companyId: testCompanyId }
      ),
      /sales invoice has been CANCELLED/
    )

    // Returned invoice
    await assert.rejects(
      crmLeadsService.convertLeadToSale(
        lead,
        { convertedInvoiceId: returnedInvoiceId },
        { companyId: testCompanyId },
        { companyId: testCompanyId }
      ),
      /sales invoice has been RETURNED/
    )
  })

  it('7. Successfully converts lead to sale with genuine SalesInvoice and records actual converted revenue', async () => {
    const lead = createdLeadIds[0]!

    const wonLead = await crmLeadsService.convertLeadToSale(
      lead,
      { convertedInvoiceId: testInvoiceId, notes: 'Paid in full via Card and UPI' },
      { companyId: testCompanyId },
      { companyId: testCompanyId },
      { id: 'user-1', name: 'Rahul Sharma' }
    )

    assert.strictEqual(wonLead.stage, 'WON')
    assert.strictEqual(wonLead.leadScore, 100)
    assert.strictEqual(wonLead.convertedInvoiceId, testInvoiceId)
    assert.strictEqual(Number(wonLead.convertedRevenue), 185000)
    assert.ok(wonLead.convertedAt, 'Must have convertedAt timestamp')

    // Verify in database
    const dbRecord: any = await prisma.crmLead.findUnique({
      where: { id: lead } as any,
      include: { convertedInvoice: true, interactions: true },
    })
    assert.strictEqual(dbRecord?.stage, 'WON')
    assert.strictEqual(dbRecord?.convertedInvoiceNumber, dbRecord?.convertedInvoice?.invoiceNumber)
    assert.strictEqual(Number(dbRecord?.convertedRevenue), 185000)
  })

  it('8. Prevents duplicate conversion using the same invoice across multiple leads', async () => {
    // Create second lead
    const secondLead = await crmLeadsService.createLead(
      {
        customerName: 'Second Prospect',
        mobile: '9777788888',
        stage: 'NEGOTIATION',
        productInterest: 'Diamond Choker',
        estimatedValue: 185000,
        source: 'WALK_IN',
        leadScore: 60,
      },
      { companyId: testCompanyId },
      { id: 'user-1', name: 'Staff' }
    )
    createdLeadIds.push(secondLead.id)

    // Attempting to convert using testInvoiceId (already used by createdLeadIds[0]) must fail
    await assert.rejects(
      crmLeadsService.convertLeadToSale(
        secondLead.id,
        { convertedInvoiceId: testInvoiceId },
        { companyId: testCompanyId },
        { companyId: testCompanyId }
      ),
      /has already been converted to lead/
    )
  })

  it('9. Computes genuine database-backed metrics including actual converted revenue', async () => {
    const metrics = await crmLeadsService.getMetrics({ companyId: testCompanyId })

    assert.ok(metrics.totalInquiries >= 2)
    assert.ok(metrics.wonCount >= 1)
    assert.ok(metrics.actualConvertedRevenue >= 185000, 'Actual converted revenue must include 185000 from won invoice')
    assert.ok(metrics.conversionRate > 0)
  })

  it('10. Logs follow-up interaction and updates nextFollowUp date', async () => {
    const lead = createdLeadIds[1]!
    const interaction = await crmLeadsService.addInteraction(
      lead,
      {
        type: 'CALL',
        summary: 'Followed up regarding diamond certification and price quotation.',
        outcome: 'Customer requested showroom visit on Sunday.',
        nextFollowUp: '2026-12-05',
      },
      { companyId: testCompanyId },
      { id: 'user-1', name: 'Priya Mehta' }
    )

    assert.strictEqual(interaction.type, 'CALL')
    assert.strictEqual(interaction.outcome, 'Customer requested showroom visit on Sunday.')

    const dbLead = await prisma.crmLead.findUnique({ where: { id: lead } as any })
    assert.ok(dbLead?.nextFollowUp)
    assert.strictEqual(dbLead?.nextFollowUp?.toISOString().slice(0, 10), '2026-12-05')
  })
})

