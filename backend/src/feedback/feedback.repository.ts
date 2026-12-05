import { Prisma } from '@prisma/client'
import nodemailer from 'nodemailer'
import { prisma } from '../lib/prisma'
import { NotFoundError, ConflictError } from '../common/errors/app-error'

export interface CreateFeedbackLinkInput {
  companyId: string
  branchId?: string | null | undefined
  customerId?: string | null | undefined
  customerName: string
  customerMobile: string
  invoiceId?: string | null | undefined
  invoiceNumber?: string | null | undefined
  source?: string | undefined
}

export interface CustomerSubmitInput {
  token: string
  rating: number
  category: string
  comments?: string | null | undefined
}

export interface ManageFeedbackInput {
  status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | undefined
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' | undefined
  assignedToEmployeeId?: string | null | undefined
  assignedToEmployeeName?: string | null | undefined
  internalNotes?: string | null | undefined
  staffResponse?: string | null | undefined
}

export class FeedbackRepository {
  /**
   * Find feedback record by public token for customer verification
   */
  async findByToken(token: string) {
    const feedback = await prisma.customerFeedback.findUnique({
      where: { feedbackToken: token },
      include: {
        company: {
          select: { id: true, name: true },
        },
        branch: {
          select: { id: true, name: true },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            invoiceDate: true,
            grandTotal: true,
            items: {
              select: {
                id: true,
                name: true,
                quantity: true,
                grossWeight: true,
                netWeight: true,
                purity: true,
                itemType: true,
              },
            },
          },
        },
      },
    })

    if (!feedback) return null

    // Return public-safe projection (mask mobile, do NOT expose internal staff notes)
    const maskedMobile = feedback.customerMobile
      ? feedback.customerMobile.slice(0, 3) + '*****' + feedback.customerMobile.slice(-2)
      : ''

    const maskedCustomerName = feedback.customerName
      ? feedback.customerName.split(' ').map((p, i) => i === 0 ? p : p[0] + '***').join(' ')
      : 'Valued Customer'

    return {
      token: feedback.feedbackToken,
      ticketNumber: feedback.ticketNumber,
      isSubmitted: feedback.isSubmitted,
      submittedAt: feedback.submittedAt,
      rating: feedback.isSubmitted ? feedback.rating : null,
      category: feedback.isSubmitted ? feedback.category : null,
      feedbackComments: feedback.isSubmitted ? feedback.feedbackComments : null,
      staffResponse: feedback.staffResponse,
      companyName: feedback.company?.name || 'JewelOS Showroom',
      branchName: feedback.branch?.name || null,
      invoiceNumber: feedback.invoiceNumber || feedback.invoice?.invoiceNumber || null,
      invoiceDate: feedback.invoice?.invoiceDate || null,
      customerName: maskedCustomerName,
      customerMobile: maskedMobile,
      items: feedback.invoice?.items?.map(it => ({
        id: it.id,
        name: it.name,
        quantity: Number(it.quantity),
        grossWeight: Number(it.grossWeight),
        netWeight: Number(it.netWeight),
        purity: it.purity || null,
        itemType: it.itemType || 'JEWELLERY',
      })) || [],
      invoiceGrandTotal: feedback.invoice ? Number(feedback.invoice.grandTotal) : null,
    }
  }

  /**
   * Generates a secure unique customer feedback link for a sale/invoice or customer
   */
  async createFeedbackLink(data: CreateFeedbackLinkInput, staffUserId?: string) {
    // If invoice provided, check if an unsubmitted link already exists
    if (data.invoiceId) {
      const existing = await prisma.customerFeedback.findFirst({
        where: {
          companyId: data.companyId,
          invoiceId: data.invoiceId,
          isSubmitted: false,
        },
      })
      if (existing) {
        return existing
      }
    }

    const year = new Date().getFullYear()
    const latest = await prisma.customerFeedback.findFirst({
      where: { ticketNumber: { startsWith: `FB-${year}-` } },
      orderBy: { ticketNumber: 'desc' },
      select: { ticketNumber: true },
    })
    let seq = 1
    if (latest?.ticketNumber) {
      const match = latest.ticketNumber.match(/FB-\d+-(\d+)/)
      if (match && match[1]) {
        seq = parseInt(match[1], 10) + 1
      }
    }
    let ticketNumber = `FB-${year}-${String(seq).padStart(4, '0')}`
    while (await prisma.customerFeedback.findUnique({ where: { ticketNumber } })) {
      seq++
      ticketNumber = `FB-${year}-${String(seq).padStart(4, '0')}`
    }

    const record = await prisma.customerFeedback.create({
      data: {
        ticketNumber,
        companyId: data.companyId,
        branchId: data.branchId ?? null,
        customerId: data.customerId ?? null,
        customerName: data.customerName.trim(),
        customerMobile: data.customerMobile.trim(),
        invoiceId: data.invoiceId ?? null,
        invoiceNumber: data.invoiceNumber ?? null,
        rating: 5, // Placeholder default until customer rates
        category: 'OTHER',
        feedbackType: 'REVIEW',
        priority: 'MEDIUM',
        status: 'OPEN',
        source: data.source || 'CUSTOMER_LINK',
        isSubmitted: false,
      },
    })

    await prisma.feedbackAuditLog.create({
      data: {
        feedbackId: record.id,
        action: 'FEEDBACK_LINK_GENERATED',
        performedById: staffUserId ?? null,
        details: `Secure feedback invitation link generated for ${record.customerName}`,
      },
    })

    return record
  }

  /**
   * Customer submits their own feedback securely via their unique token
   */
  async submitCustomerFeedback(input: CustomerSubmitInput) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.customerFeedback.findUnique({
        where: { feedbackToken: input.token },
      })

      if (!existing) {
        throw new NotFoundError('Feedback link not found or expired.')
      }

      if (existing.isSubmitted) {
        throw new ConflictError('Feedback for this purchase has already been submitted. Thank you!')
      }

      // Automatically classify as complaint if rating <= 2 or specific critical category
      const isComplaint = input.rating <= 2 || input.category === 'PRODUCT_QUALITY' || input.category === 'DELIVERY_DELAY'
      const feedbackType = isComplaint ? 'COMPLAINT' : 'REVIEW'
      const priority = input.rating === 1 ? 'URGENT' : input.rating === 2 ? 'HIGH' : input.rating === 3 ? 'MEDIUM' : 'LOW'

      const updated = await tx.customerFeedback.update({
        where: { id: existing.id },
        data: {
          rating: input.rating,
          category: input.category,
          feedbackComments: input.comments?.trim() || null,
          feedbackType,
          priority,
          status: 'OPEN',
          isSubmitted: true,
          submittedAt: new Date(),
        },
      })

      await tx.feedbackAuditLog.create({
        data: {
          feedbackId: updated.id,
          action: 'CUSTOMER_SUBMITTED',
          details: `Customer submitted genuine ${input.rating}-star review (${feedbackType}) in category ${input.category}`,
        },
      })

      return updated
    })
  }

  /**
   * List feedback for staff dashboard, strictly tenant isolated
   */
  async listFeedbacks(
    scope: Prisma.CustomerFeedbackWhereInput,
    options: {
      status?: string
      category?: string
      feedbackType?: string
      search?: string
    } = {}
  ) {
    const andConditions: Prisma.CustomerFeedbackWhereInput[] = []
    if (Object.keys(scope).length > 0) {
      andConditions.push(scope)
    }

    if (options.search && options.search.trim()) {
      const q = options.search.trim()
      andConditions.push({
        OR: [
          { ticketNumber: { contains: q, mode: 'insensitive' } },
          { customerName: { contains: q, mode: 'insensitive' } },
          { customerMobile: { contains: q } },
          { invoiceNumber: { contains: q, mode: 'insensitive' } },
          { feedbackComments: { contains: q, mode: 'insensitive' } },
          { assignedToEmployeeName: { contains: q, mode: 'insensitive' } },
        ],
      })
    }

    const where: Prisma.CustomerFeedbackWhereInput = {
      isSubmitted: true,
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    }

    if (options.status && options.status !== 'ALL') {
      where.status = options.status
    }

    if (options.category && options.category !== 'ALL') {
      where.category = options.category
    }

    if (options.feedbackType && options.feedbackType !== 'ALL') {
      where.feedbackType = options.feedbackType
    }

    return prisma.customerFeedback.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      include: {
        customer: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        invoice: {
          select: { id: true, invoiceNumber: true, grandTotal: true },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    })
  }

  /**
   * Calculate live KPI metrics from actual database customer submissions
   */
  async getMetrics(scope: Prisma.CustomerFeedbackWhereInput) {
    const where: Prisma.CustomerFeedbackWhereInput = {
      isSubmitted: true, // Only customer-submitted feedback
      ...(Object.keys(scope).length > 0 ? { AND: [scope] } : {}),
    }

    const records = await prisma.customerFeedback.findMany({
      where,
      select: {
        id: true,
        rating: true,
        feedbackType: true,
        status: true,
      },
    })

    const total = records.length
    if (total === 0) {
      return {
        total: 0,
        avgRating: 0.0,
        openCount: 0,
        resolvedCount: 0,
        resolutionRate: 0,
        totalComplaints: 0,
        ratingBreakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      }
    }

    let sumRating = 0
    let openCount = 0
    let resolvedCount = 0
    let totalComplaints = 0
    const ratingBreakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<number, number>

    for (const r of records) {
      sumRating += r.rating
      if (r.rating in ratingBreakdown) {
        ratingBreakdown[r.rating] = (ratingBreakdown[r.rating] ?? 0) + 1
      }

      if (r.feedbackType === 'COMPLAINT') {
        totalComplaints++
        if (r.status === 'OPEN' || r.status === 'IN_PROGRESS') {
          openCount++
        } else if (r.status === 'RESOLVED' || r.status === 'CLOSED') {
          resolvedCount++
        }
      } else {
        // Review
        if (r.status === 'OPEN' || r.status === 'IN_PROGRESS') {
          openCount++
        } else if (r.status === 'RESOLVED' || r.status === 'CLOSED') {
          resolvedCount++
        }
      }
    }

    const avgRating = Number((sumRating / total).toFixed(1))
    const totalIssues = openCount + resolvedCount
    const resolutionRate = totalIssues > 0 ? Math.round((resolvedCount / totalIssues) * 100) : 100

    return {
      total,
      avgRating,
      openCount,
      resolvedCount,
      resolutionRate,
      totalComplaints,
      ratingBreakdown,
    }
  }

  /**
   * Staff manages a ticket: update status, assign staff, add internal notes or staff response.
   * Staff CANNOT edit customer rating or original comments!
   */
  async updateManagement(
    id: string,
    scope: Prisma.CustomerFeedbackWhereInput,
    data: ManageFeedbackInput,
    staffUser: { id: string; name: string }
  ) {
    const existing = await prisma.customerFeedback.findFirst({
      where: { id, ...scope },
    })

    if (!existing) {
      throw new NotFoundError('Feedback ticket not found or unauthorized.')
    }

    const updatePayload: Prisma.CustomerFeedbackUpdateInput = {}

    if (data.status) {
      updatePayload.status = data.status
      if (data.status === 'RESOLVED' || data.status === 'CLOSED') {
        updatePayload.resolvedAt = new Date()
        updatePayload.resolvedById = staffUser.id
      }
    }

    if (data.priority) {
      updatePayload.priority = data.priority
    }

    if (data.assignedToEmployeeId !== undefined) {
      updatePayload.assignedToEmployeeId = data.assignedToEmployeeId
      updatePayload.assignedToEmployeeName = data.assignedToEmployeeName || null
    }

    if (data.internalNotes !== undefined) {
      updatePayload.internalNotes = data.internalNotes
    }

    if (data.staffResponse !== undefined) {
      updatePayload.staffResponse = data.staffResponse
    }

    const updated = await prisma.customerFeedback.update({
      where: { id: existing.id },
      data: updatePayload,
      include: {
        auditLogs: { orderBy: { createdAt: 'desc' } },
      },
    })

    // Record audit log
    const changes: string[] = []
    if (data.status && data.status !== existing.status) {
      changes.push(`Status changed from ${existing.status} to ${data.status}`)
    }
    if (data.assignedToEmployeeName && data.assignedToEmployeeName !== existing.assignedToEmployeeName) {
      changes.push(`Assigned to ${data.assignedToEmployeeName}`)
    }
    if (data.internalNotes && data.internalNotes !== existing.internalNotes) {
      changes.push('Internal note updated')
    }
    if (data.staffResponse && data.staffResponse !== existing.staffResponse) {
      changes.push('Staff response sent')
    }

    await prisma.feedbackAuditLog.create({
      data: {
        feedbackId: updated.id,
        action: 'STAFF_MANAGEMENT_UPDATE',
        performedById: staffUser.id,
        performedByName: staffUser.name,
        previousStatus: existing.status,
        newStatus: data.status || existing.status,
        details: changes.length > 0 ? changes.join('; ') : 'Ticket details updated',
      },
    })

    return updated
  }

  /**
   * Get full audit history for a ticket
   */
  async getAuditHistory(id: string, scope: Prisma.CustomerFeedbackWhereInput) {
    const feedback = await prisma.customerFeedback.findFirst({
      where: { id, ...scope },
    })

    if (!feedback) {
      throw new NotFoundError('Feedback ticket not found or unauthorized.')
    }

    return prisma.feedbackAuditLog.findMany({
      where: { feedbackId: id },
      orderBy: { createdAt: 'desc' },
    })
  }

  /**
   * Dispatch feedback invitation via Email and/or WhatsApp
   */
  async sendFeedbackLink(input: {
    token?: string
    ticketNumber?: string
    feedbackId?: string
    channel: 'EMAIL' | 'WHATSAPP' | 'BOTH'
    customerMobile?: string
    customerEmail?: string | null
    customerName?: string
    invoiceNumber?: string
    productName?: string
    feedbackUrl?: string
  }, staffUser?: { id?: string; name?: string }) {
    // 1. Locate feedback record
    let feedback = null
    if (input.token) {
      feedback = await prisma.customerFeedback.findUnique({
        where: { feedbackToken: input.token },
        include: { company: true, branch: true, customer: true, invoice: { include: { items: true } } },
      })
    } else if (input.ticketNumber) {
      feedback = await prisma.customerFeedback.findUnique({
        where: { ticketNumber: input.ticketNumber },
        include: { company: true, branch: true, customer: true, invoice: { include: { items: true } } },
      })
    } else if (input.feedbackId) {
      feedback = await prisma.customerFeedback.findUnique({
        where: { id: input.feedbackId },
        include: { company: true, branch: true, customer: true, invoice: { include: { items: true } } },
      })
    }

    const customerName = input.customerName || feedback?.customerName || 'Valued Customer'
    const customerMobile = input.customerMobile || feedback?.customerMobile || ''
    const customerEmail = input.customerEmail || feedback?.customer?.email || ''
    const invoiceNumber = input.invoiceNumber || feedback?.invoiceNumber || feedback?.invoice?.invoiceNumber || ''
    const productName = input.productName || feedback?.invoice?.items?.[0]?.name || ''
    const token = feedback?.feedbackToken || input.token || ''
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5174').replace(/\/+$/, '')
    const feedbackUrl = input.feedbackUrl || `${frontendUrl}/feedback/${token}`
    const companyName = feedback?.company?.name || 'JewelOS Showroom'

    // 2. Prepare WhatsApp details
    const cleanPhone = customerMobile.replace(/\D/g, '')
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone
    const waText = `Namaste ${customerName}! 🙏\nThank you for choosing ${companyName}${productName ? ` for your purchase of ${productName}` : ''}${invoiceNumber ? ` (Invoice: ${invoiceNumber})` : ''}.\n\nWe value your opinion and craftsmanship trust. Please rate your experience: ${feedbackUrl}\n\nWarm regards,\n${companyName}`
    const whatsappUrl = `https://api.whatsapp.com/send?phone=${phoneWithCountry}&text=${encodeURIComponent(waText)}`

    if (feedback?.id && (input.channel === 'WHATSAPP' || input.channel === 'BOTH')) {
      await prisma.feedbackAuditLog.create({
        data: {
          feedbackId: feedback.id,
          action: 'INVITATION_SENT_WHATSAPP',
          performedById: staffUser?.id || null,
          performedByName: staffUser?.name || 'Staff User',
          details: `WhatsApp invitation dispatched to ${customerMobile}`,
        },
      })
    }

    // 3. Prepare Email details
    let emailResult: { status: string; message: string; recipient: string; mailtoUrl?: string } = {
      status: 'NOT_SENT',
      message: 'Email channel was not requested',
      recipient: customerEmail,
    }

    if (input.channel === 'EMAIL' || input.channel === 'BOTH') {
      if (!customerEmail) {
        emailResult = {
          status: 'NO_EMAIL',
          message: 'No email address registered for this customer.',
          recipient: '',
        }
      } else {
        const mailSubject = `Your Jewellery Purchase & Visit Feedback — ${companyName}`
        const mailBodyText = `Dear ${customerName},\n\nThank you for choosing ${companyName}${productName ? ` for your purchase of ${productName}` : ''}${invoiceNumber ? ` (Invoice: ${invoiceNumber})` : ''}.\n\nWe strive for excellence in craftsmanship and service. Please take a moment to rate your experience:\n${feedbackUrl}\n\nWarm regards,\n${companyName}`
        const mailtoUrl = `mailto:${encodeURIComponent(customerEmail)}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(mailBodyText)}`

        const smtpHost = process.env.SMTP_HOST
        const smtpUser = process.env.SMTP_USER || process.env.EMAIL_FROM
        const smtpPass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD

        if (smtpHost && smtpUser && smtpPass) {
          try {
            const transporter = nodemailer.createTransport({
              host: smtpHost,
              port: parseInt(process.env.SMTP_PORT || '587', 10),
              secure: process.env.SMTP_SECURE === 'true',
              auth: { user: smtpUser, pass: smtpPass },
            })
            await transporter.sendMail({
              from: `${companyName} <${smtpUser}>`,
              to: customerEmail,
              subject: mailSubject,
              text: mailBodyText,
              html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;color:#1e293b;">
                <h2 style="color:#0f172a;margin-top:0;">${companyName}</h2>
                <p style="font-size:15px;color:#334155;">Dear <strong>${customerName}</strong>,</p>
                <p style="font-size:14px;color:#475569;line-height:1.5;">Thank you for visiting us and for your purchase${productName ? ` of <strong>${productName}</strong>` : ''}${invoiceNumber ? ` (Invoice #${invoiceNumber})` : ''}. We take immense pride in our craftsmanship and customer experience.</p>
                <div style="text-align:center;margin:28px 0;">
                  <a href="${feedbackUrl}" style="background:#f59e0b;color:#000;font-weight:700;padding:12px 28px;border-radius:8px;text-decoration:none;display:inline-block;font-size:15px;">Rate Your Experience &amp; Leave a Review ★★★★★</a>
                </div>
                <p style="font-size:12px;color:#94a3b8;text-align:center;">Or copy this link: <a href="${feedbackUrl}" style="color:#2563eb;">${feedbackUrl}</a></p>
              </div>`,
            })
            emailResult = { status: 'SENT', message: 'Email delivered successfully via SMTP', recipient: customerEmail }
          } catch (err: any) {
            emailResult = { status: 'FAILED', message: err.message || 'SMTP delivery failed', recipient: customerEmail, mailtoUrl }
          }
        } else {
          emailResult = { status: 'WAITING_MANUAL_SEND', message: 'SMTP not configured in environment. Fallback to Mail Client.', recipient: customerEmail, mailtoUrl }
        }

        if (feedback?.id) {
          await prisma.feedbackAuditLog.create({
            data: {
              feedbackId: feedback.id,
              action: emailResult.status === 'SENT' ? 'INVITATION_SENT_EMAIL' : 'INVITATION_PREPARED_EMAIL',
              performedById: staffUser?.id || null,
              performedByName: staffUser?.name || 'Staff User',
              details: `Email invitation to ${customerEmail}: ${emailResult.message}`,
            },
          })
        }
      }
    }

    return {
      token,
      feedbackUrl,
      whatsapp: {
        status: 'READY',
        url: whatsappUrl,
        recipient: phoneWithCountry,
      },
      email: emailResult,
    }
  }
}

export const feedbackRepository = new FeedbackRepository()
