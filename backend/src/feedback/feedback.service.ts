import { Prisma } from '@prisma/client'
import {
  feedbackRepository,
  type CreateFeedbackLinkInput,
  type CustomerSubmitInput,
  type ManageFeedbackInput,
} from './feedback.repository'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'

export class FeedbackService {
  /**
   * Verify token for customer-facing page
   */
  async getPublicFeedbackView(token: string) {
    if (!token || typeof token !== 'string') {
      throw new BadRequestError('Invalid feedback token provided.')
    }

    const feedback = await feedbackRepository.findByToken(token)
    if (!feedback) {
      throw new NotFoundError('Feedback link not found or expired.')
    }

    return feedback
  }

  /**
   * Customer submits review & rating
   */
  async submitCustomerFeedback(input: CustomerSubmitInput) {
    if (!input.token) {
      throw new BadRequestError('Token is required.')
    }
    if (input.rating < 1 || input.rating > 5) {
      throw new BadRequestError('Rating must be between 1 and 5.')
    }

    return feedbackRepository.submitCustomerFeedback(input)
  }

  /**
   * Generate customer feedback link
   */
  async generateFeedbackLink(data: CreateFeedbackLinkInput, staffUserId?: string) {
    if (!data.customerName || !data.customerMobile) {
      throw new BadRequestError('Customer name and mobile are required to generate feedback link.')
    }

    const record = await feedbackRepository.createFeedbackLink(data, staffUserId)
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174'
    const feedbackUrl = `${frontendUrl}/feedback/${record.feedbackToken}`

    return {
      ticketNumber: record.ticketNumber,
      feedbackToken: record.feedbackToken,
      feedbackUrl,
      customerName: record.customerName,
      customerMobile: record.customerMobile,
      invoiceNumber: record.invoiceNumber,
      isSubmitted: record.isSubmitted,
      createdAt: record.createdAt,
    }
  }

  /**
   * Dispatch feedback invitation via WhatsApp or Email
   */
  async sendFeedbackLink(input: any, staffUser?: { id: string; name: string }) {
    return feedbackRepository.sendFeedbackLink(input, staffUser)
  }

  /**
   * List submitted feedbacks for staff dashboard
   */
  async listFeedbacks(
    scope: Prisma.CustomerFeedbackWhereInput,
    options: { status?: string; category?: string; feedbackType?: string; search?: string }
  ) {
    return feedbackRepository.listFeedbacks(scope, options)
  }

  /**
   * Live dashboard metrics calculated from database
   */
  async getMetrics(scope: Prisma.CustomerFeedbackWhereInput) {
    return feedbackRepository.getMetrics(scope)
  }

  /**
   * Update management details (status, notes, response, assignee)
   */
  async manageTicket(
    id: string,
    scope: Prisma.CustomerFeedbackWhereInput,
    data: ManageFeedbackInput,
    staffUser: { id: string; name: string }
  ) {
    return feedbackRepository.updateManagement(id, scope, data, staffUser)
  }

  /**
   * Get ticket audit trail
   */
  async getAuditHistory(id: string, scope: Prisma.CustomerFeedbackWhereInput) {
    return feedbackRepository.getAuditHistory(id, scope)
  }
}

export const feedbackService = new FeedbackService()

