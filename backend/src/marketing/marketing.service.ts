import { marketingRepository } from './marketing.repository'
import type {
  LoyaltyProgramConfigDto,
  LoyaltyAdjustmentInput,
  CommunicationTemplateInput,
  AlertBroadcastInput,
} from './marketing.types'

export class MarketingService {
  async getLoyaltyConfig(companyId: string) {
    return marketingRepository.getLoyaltyConfig(companyId)
  }

  async updateLoyaltyConfig(companyId: string, data: LoyaltyProgramConfigDto) {
    return marketingRepository.upsertLoyaltyConfig(companyId, data)
  }

  async getLoyaltySummary(companyId: string, branchId?: string | undefined) {
    return marketingRepository.getLoyaltySummary(companyId, branchId)
  }

  async getLoyaltyMembers(
    companyId: string,
    branchId: string | undefined,
    params: { search?: string | undefined; tier?: string | undefined; page?: number | undefined; limit?: number | undefined }
  ) {
    return marketingRepository.getLoyaltyMembers(companyId, branchId, params)
  }

  async getLoyaltyTransactions(
    companyId: string,
    params: {
      customerId?: string | undefined
      transactionType?: string | undefined
      startDate?: string | undefined
      endDate?: string | undefined
      search?: string | undefined
      page?: number | undefined
      limit?: number | undefined
    }
  ) {
    return marketingRepository.getLoyaltyTransactions(companyId, params)
  }

  async adjustCustomerPoints(
    companyId: string,
    branchId: string | undefined,
    input: LoyaltyAdjustmentInput,
    performedById?: string | undefined
  ) {
    return marketingRepository.adjustCustomerPoints(companyId, branchId, input, performedById)
  }

  async getTemplates(
    companyId: string,
    params: { channel?: string | undefined; category?: string | undefined; search?: string | undefined }
  ) {
    return marketingRepository.getTemplates(companyId, params)
  }

  async createTemplate(
    companyId: string,
    branchId: string | undefined,
    input: CommunicationTemplateInput
  ) {
    return marketingRepository.createTemplate(companyId, branchId, input)
  }

  async updateTemplate(
    companyId: string,
    id: string,
    input: Partial<CommunicationTemplateInput>
  ) {
    return marketingRepository.updateTemplate(companyId, id, input)
  }

  async deleteTemplate(companyId: string, id: string) {
    return marketingRepository.deleteTemplate(companyId, id)
  }

  getProviderStatus() {
    return marketingRepository.getProviderStatus()
  }

  async broadcastAlert(
    companyId: string,
    branchId: string | undefined,
    input: AlertBroadcastInput,
    performedById?: string | undefined
  ) {
    return marketingRepository.broadcastAlert(companyId, branchId, input, performedById)
  }
}

export const marketingService = new MarketingService()
