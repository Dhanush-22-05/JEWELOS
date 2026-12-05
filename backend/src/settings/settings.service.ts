import { settingsRepository, SettingsRepository } from './settings.repository'
import type {
  SystemSettingsPayload,
  GoldRateSetting,
  GstTaxRate,
  InvoiceSettings,
  BarcodeSettings,
  NotificationSettings,
  OrganizationProfile,
  UpdateOrganizationProfileDto,
} from './settings.types'

export class SettingsService {
  constructor(private readonly repo: SettingsRepository = settingsRepository) {}

  async getSettings(companyId: string, branchId?: string): Promise<SystemSettingsPayload> {
    return this.repo.getSettingsForScope(companyId, branchId)
  }

  async getOrganizationProfile(companyId: string): Promise<OrganizationProfile> {
    return this.repo.getOrganizationProfile(companyId)
  }

  async updateOrganizationProfile(
    companyId: string,
    data: UpdateOrganizationProfileDto
  ): Promise<OrganizationProfile> {
    return this.repo.updateOrganizationProfile(companyId, data)
  }

  async updateGoldRates(companyId: string, rates: GoldRateSetting[], branchId?: string): Promise<GoldRateSetting[]> {
    const current = await this.repo.getSettingsForScope(companyId, branchId)
    current.goldRates = rates
    await this.repo.saveSettingsForScope(current)
    return current.goldRates
  }

  async updateTaxRates(companyId: string, taxRates: GstTaxRate[], branchId?: string): Promise<GstTaxRate[]> {
    const current = await this.repo.getSettingsForScope(companyId, branchId)
    current.taxRates = taxRates
    await this.repo.saveSettingsForScope(current)
    return current.taxRates
  }

  async updateInvoiceSettings(
    companyId: string,
    invoiceSettings: Partial<InvoiceSettings>,
    branchId?: string
  ): Promise<InvoiceSettings> {
    const current = await this.repo.getSettingsForScope(companyId, branchId)
    current.invoiceSettings = {
      ...current.invoiceSettings,
      ...invoiceSettings,
    }
    await this.repo.saveSettingsForScope(current)
    return current.invoiceSettings
  }

  async updateBarcodeSettings(
    companyId: string,
    barcodeSettings: BarcodeSettings,
    branchId?: string
  ): Promise<BarcodeSettings> {
    const current = await this.repo.getSettingsForScope(companyId, branchId)
    current.barcodeSettings = barcodeSettings
    await this.repo.saveSettingsForScope(current)
    return current.barcodeSettings
  }

  async updateNotificationSettings(
    companyId: string,
    notificationSettings: NotificationSettings,
    branchId?: string
  ): Promise<NotificationSettings> {
    const current = await this.repo.getSettingsForScope(companyId, branchId)
    current.notificationSettings = notificationSettings
    await this.repo.saveSettingsForScope(current)
    return current.notificationSettings
  }

  async getApprovalPolicy(companyId: string) {
    return this.repo.getCompanyApprovalPolicy(companyId)
  }

  async updateApprovalPolicy(companyId: string, allowSelfApproval: boolean) {
    return this.repo.updateCompanyApprovalPolicy(companyId, allowSelfApproval)
  }
}

export const settingsService = new SettingsService()
