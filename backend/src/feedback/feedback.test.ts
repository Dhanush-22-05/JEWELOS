import { describe, it, before, after } from 'node:test'
import assert from 'node:assert'
import { prisma } from '../lib/prisma'
import { feedbackService } from './feedback.service'
import { feedbackRepository } from './feedback.repository'
import { manageFeedbackTicketSchema, publicSubmitFeedbackSchema } from './feedback.validation'

describe('JewelOS Customer Feedback & Rating Module', () => {
  let testCompanyId: string
  let testBranchId: string
  let testCustomerId: string
  let testInvoiceId: string
  let createdFeedbackToken: string
  let createdFeedbackId: string

  before(async () => {
    // Look up or create test company and customer
    const company = await prisma.company.findFirst()
    if (!company) throw new Error('Test company not found')
    testCompanyId = company.id

    const branch = await prisma.branch.findFirst({ where: { companyId: testCompanyId } })
    testBranchId = branch?.id || ''

    // Create or find a test customer
    let customer = await prisma.customer.findFirst({ where: { companyId: testCompanyId } })
    if (!customer) {
      customer = await prisma.customer.create({
        data: {
          firstName: 'Ananya',
          lastName: 'Sharma',
          mobile: `9${Date.now().toString().slice(-9)}`,
          companyId: testCompanyId,
          branchId: testBranchId || null,
        },
      })
    }
    testCustomerId = customer.id

    // Create or find a test sales invoice
    let invoice = await prisma.salesInvoice.findFirst({ where: { companyId: testCompanyId } })
    if (!invoice) {
      invoice = await prisma.salesInvoice.create({
        data: {
          invoiceNumber: `INV-TEST-${Date.now()}`,
          companyId: testCompanyId,
          branchId: testBranchId || null,
          customerId: testCustomerId,
          grandTotal: 45000,
        },
      })
    }
    testInvoiceId = invoice.id
  })

  after(async () => {
    // Clean up created test feedback
    if (createdFeedbackId) {
      await prisma.feedbackAuditLog.deleteMany({ where: { feedbackId: createdFeedbackId } }).catch(() => {})
      await prisma.customerFeedback.delete({ where: { id: createdFeedbackId } }).catch(() => {})
    }
  })

  it('1. Generates a unique customer feedback link and QR code token for a purchase', async () => {
    const linkResult = await feedbackService.generateFeedbackLink(
      {
        companyId: testCompanyId,
        branchId: testBranchId || undefined,
        customerId: testCustomerId,
        customerName: 'Ananya Sharma',
        customerMobile: '9123456789',
        invoiceId: testInvoiceId,
        invoiceNumber: 'INV-TEST-001',
      },
      'staff-user-1'
    )

    assert.ok(linkResult.feedbackToken, 'Token must be generated')
    assert.ok(linkResult.feedbackUrl.includes(linkResult.feedbackToken), 'URL must contain token')
    assert.strictEqual(linkResult.isSubmitted, false, 'Initial feedback must be unsubmitted')

    createdFeedbackToken = linkResult.feedbackToken

    const record = await prisma.customerFeedback.findUnique({
      where: { feedbackToken: createdFeedbackToken },
    })
    assert.ok(record, 'Record must exist in DB')
    createdFeedbackId = record.id
  })

  it('2. Public feedback view returns customer and purchase reference without exposing internal notes or raw phone numbers', async () => {
    const view = await feedbackService.getPublicFeedbackView(createdFeedbackToken)

    assert.strictEqual(view.isSubmitted, false)
    assert.ok(view.companyName, 'Must display company name')
    assert.strictEqual(view.customerMobile, '912*****89', 'Customer mobile must be masked for privacy')
    assert.strictEqual(view.invoiceNumber, 'INV-TEST-001')
    assert.strictEqual((view as any).internalNotes, undefined, 'Internal notes must NEVER be exposed publicly')
  })

  it('3. Customer submits a genuine 5-star rating and comments via their unique link', async () => {
    const submitResult = await feedbackService.submitCustomerFeedback({
      token: createdFeedbackToken,
      rating: 5,
      category: 'CUSTOMER_SERVICE',
      comments: 'Exceptional craftsmanship and patient consultation by the sales staff.',
    })

    assert.strictEqual(submitResult.rating, 5)
    assert.strictEqual(submitResult.category, 'CUSTOMER_SERVICE')
    assert.strictEqual(submitResult.feedbackType, 'REVIEW')
    assert.strictEqual(submitResult.isSubmitted, true)
    assert.ok(submitResult.submittedAt instanceof Date)
    assert.strictEqual(submitResult.feedbackComments, 'Exceptional craftsmanship and patient consultation by the sales staff.')
  })

  it('4. Rejects duplicate submissions for the same token with a 409 conflict error', async () => {
    await assert.rejects(
      async () => {
        await feedbackService.submitCustomerFeedback({
          token: createdFeedbackToken,
          rating: 4,
          category: 'BILLING_PRICING',
          comments: 'Trying to submit again',
        })
      },
      (err: any) => {
        assert.strictEqual(err.status, 409)
        assert.ok(err.message.includes('already been submitted'))
        return true
      }
    )
  })

  it('5. Rejects invalid star ratings (< 1 or > 5)', () => {
    assert.throws(() => {
      publicSubmitFeedbackSchema.parse({
        token: 'test-token',
        rating: 6,
        category: 'OTHER',
      })
    })

    assert.throws(() => {
      publicSubmitFeedbackSchema.parse({
        token: 'test-token',
        rating: 0,
        category: 'OTHER',
      })
    })
  })

  it('6. Staff cannot change customer original rating or comments (immutable audit protection)', () => {
    // manageFeedbackTicketSchema is marked .strict(), rejecting rating or comments
    assert.throws(() => {
      manageFeedbackTicketSchema.parse({
        status: 'IN_PROGRESS',
        rating: 1, // Illegal attempt by staff to alter customer rating
      } as any)
    })

    assert.throws(() => {
      manageFeedbackTicketSchema.parse({
        status: 'IN_PROGRESS',
        feedbackComments: 'Altered comments', // Illegal attempt by staff
      } as any)
    })
  })

  it('7. Staff can assign tickets, update status to RESOLVED, and add internal notes & customer response', async () => {
    const scope = { companyId: testCompanyId }
    const updated = await feedbackService.manageTicket(
      createdFeedbackId,
      scope,
      {
        status: 'RESOLVED',
        priority: 'MEDIUM',
        assignedToEmployeeId: 'emp-1',
        assignedToEmployeeName: 'Rahul Sharma',
        internalNotes: 'Customer called back and confirmed satisfaction with hallmarking explanation.',
        staffResponse: 'Thank you for choosing JewelOS! We look forward to serving you again.',
      },
      { id: 'staff-1', name: 'Store Manager' }
    )

    assert.strictEqual(updated.status, 'RESOLVED')
    assert.strictEqual(updated.assignedToEmployeeName, 'Rahul Sharma')
    assert.strictEqual(updated.internalNotes, 'Customer called back and confirmed satisfaction with hallmarking explanation.')
    assert.strictEqual(updated.staffResponse, 'Thank you for choosing JewelOS! We look forward to serving you again.')
    assert.ok(updated.resolvedAt instanceof Date)

    // Verify audit log
    const auditLogs = await feedbackService.getAuditHistory(createdFeedbackId, scope)
    assert.ok(auditLogs.length >= 2, 'Must record link generation, customer submission, and staff update audit logs')
    const staffLog = auditLogs.find(l => l.action === 'STAFF_MANAGEMENT_UPDATE')
    assert.ok(staffLog, 'Must record STAFF_MANAGEMENT_UPDATE log entry')
  })

  it('8. Calculates accurate live dashboard metrics using customer-submitted ratings only', async () => {
    const scope = { companyId: testCompanyId }
    const metrics = await feedbackService.getMetrics(scope)

    assert.ok(metrics.total >= 1, 'Total customer feedback count must be at least 1')
    assert.ok(metrics.avgRating >= 1.0 && metrics.avgRating <= 5.0, 'Average rating must be between 1.0 and 5.0')
    assert.ok(typeof metrics.resolutionRate === 'number', 'Resolution rate must be a valid percentage')
    assert.ok((metrics.ratingBreakdown[5] ?? 0) >= 1, '5-star breakdown must include our test submission')
  })
})
