import { prisma } from '../lib/prisma'
import { NotFoundError } from '../common/errors/app-error'
import type {
  SystemSettingsPayload,
  GstTaxRate,
  OrganizationProfile,
  UpdateOrganizationProfileDto,
} from './settings.types'

const memorySettingsStore = new Map<string, SystemSettingsPayload>()

const DEFAULT_GST_RATES = [
  { name: 'GST on Gold & Jewellery', ratePercent: 3.0, hsnCode: '7113', cgstPercent: 1.5, sgstPercent: 1.5, igstPercent: 3.0, isDefault: true },
  { name: 'Making / Labour Charges GST', ratePercent: 5.0, hsnCode: '9988', cgstPercent: 2.5, sgstPercent: 2.5, igstPercent: 5.0, isDefault: false },
  { name: 'Exempt / Zero-Rated Jewellery & Bullion', ratePercent: 0.0, hsnCode: '7113', cgstPercent: 0.0, sgstPercent: 0.0, igstPercent: 0.0, isDefault: false },
  { name: 'Cut & Polished Diamonds / Gemstones', ratePercent: 0.25, hsnCode: '7102', cgstPercent: 0.125, sgstPercent: 0.125, igstPercent: 0.25, isDefault: false },
  { name: 'Bullion Trading / General Services GST', ratePercent: 18.0, hsnCode: '9988', cgstPercent: 9.0, sgstPercent: 9.0, igstPercent: 18.0, isDefault: false },
]

export class SettingsRepository {
  /**
   * Retrieves organization profile backed by the PostgreSQL Company record.
   */
  async getOrganizationProfile(companyId: string): Promise<OrganizationProfile> {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    })

    if (!company) {
      throw new NotFoundError(`Organization with ID ${companyId} not found.`)
    }

    return {
      id: company.id,
      name: company.name,
      legalName: company.legalName ?? null,
      gstin: company.gstin ?? null,
      pan: company.pan ?? null,
      registrationNumber: company.registrationNumber ?? null,
      addressLine1: company.addressLine1 ?? null,
      addressLine2: company.addressLine2 ?? null,
      city: company.city ?? null,
      state: company.state ?? null,
      pincode: company.pincode ?? null,
      country: company.country ?? 'India',
      phone: company.phone ?? null,
      email: company.email ?? null,
      website: company.website ?? null,
      logoUrl: company.logoUrl ?? null,
      timezone: company.timezone ?? 'Asia/Kolkata',
      financialYearStart: company.financialYearStart ?? '2026-04-01',
      currency: company.currency ?? 'INR',
      status: company.status,
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
    }
  }

  /**
   * Updates organization profile in PostgreSQL and ensures no duplicate records are created.
   */
  async updateOrganizationProfile(
    companyId: string,
    data: UpdateOrganizationProfileDto
  ): Promise<OrganizationProfile> {
    const existing = await prisma.company.findUnique({
      where: { id: companyId },
    })

    if (!existing) {
      throw new NotFoundError(`Organization with ID ${companyId} not found.`)
    }

    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.legalName !== undefined ? { legalName: data.legalName } : {}),
        ...(data.gstin !== undefined ? { gstin: data.gstin } : {}),
        ...(data.pan !== undefined ? { pan: data.pan } : {}),
        ...(data.registrationNumber !== undefined ? { registrationNumber: data.registrationNumber } : {}),
        ...(data.addressLine1 !== undefined ? { addressLine1: data.addressLine1 } : {}),
        ...(data.addressLine2 !== undefined ? { addressLine2: data.addressLine2 } : {}),
        ...(data.city !== undefined ? { city: data.city } : {}),
        ...(data.state !== undefined ? { state: data.state } : {}),
        ...(data.pincode !== undefined ? { pincode: data.pincode } : {}),
        ...(data.country !== undefined ? { country: data.country } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.website !== undefined ? { website: data.website } : {}),
        ...(data.logoUrl !== undefined ? { logoUrl: data.logoUrl } : {}),
        ...(data.timezone !== undefined ? { timezone: data.timezone } : {}),
        ...(data.financialYearStart !== undefined ? { financialYearStart: data.financialYearStart } : {}),
        ...(data.currency !== undefined ? { currency: data.currency } : {}),
      },
    })

    // Also update any in-memory cached scopes for this company
    for (const [key, scope] of memorySettingsStore.entries()) {
      if (key.startsWith(`${companyId}:`)) {
        if (data.currency) {
          scope.currency = data.currency
          scope.currencySymbol = data.currency === 'INR' ? '₹' : (data.currency === 'USD' ? '$' : data.currency)
        }
        if (scope.invoiceSettings && data.name) {
          scope.invoiceSettings.prefix = data.name.slice(0, 3).toUpperCase()
        }
      }
    }

    return {
      id: updated.id,
      name: updated.name,
      legalName: updated.legalName ?? null,
      gstin: updated.gstin ?? null,
      pan: updated.pan ?? null,
      registrationNumber: updated.registrationNumber ?? null,
      addressLine1: updated.addressLine1 ?? null,
      addressLine2: updated.addressLine2 ?? null,
      city: updated.city ?? null,
      state: updated.state ?? null,
      pincode: updated.pincode ?? null,
      country: updated.country ?? 'India',
      phone: updated.phone ?? null,
      email: updated.email ?? null,
      website: updated.website ?? null,
      logoUrl: updated.logoUrl ?? null,
      timezone: updated.timezone ?? 'Asia/Kolkata',
      financialYearStart: updated.financialYearStart ?? '2026-04-01',
      currency: updated.currency ?? 'INR',
      status: updated.status,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    }
  }

  /**
   * Retrieves or initializes database-backed tax rates for the specified company/branch.
   */
  async getDbTaxRates(companyId: string, branchId?: string): Promise<GstTaxRate[]> {
    try {
      let dbRates = await prisma.taxRate.findMany({
        where: {
          companyId,
          ...(branchId ? { branchId } : {}),
          isActive: true,
        },
        orderBy: [{ isDefault: 'desc' }, { ratePercent: 'asc' }],
      })

      // If no branch-specific tax rates exist, fallback to company-level tax rates
      if (dbRates.length === 0 && branchId) {
        dbRates = await prisma.taxRate.findMany({
          where: { companyId, isActive: true },
          orderBy: [{ isDefault: 'desc' }, { ratePercent: 'asc' }],
        })
      }

      // If still no tax rates exist in PostgreSQL for this company, seed standard GST defaults
      if (dbRates.length === 0) {
        for (const item of DEFAULT_GST_RATES) {
          const created = await prisma.taxRate.create({
            data: {
              companyId,
              branchId: branchId ?? null,
              name: item.name,
              ratePercent: item.ratePercent,
              hsnCode: item.hsnCode,
              cgstPercent: item.cgstPercent,
              sgstPercent: item.sgstPercent,
              igstPercent: item.igstPercent,
              isDefault: item.isDefault,
              isActive: true,
            },
          })
          dbRates.push(created)
        }
      }

      return dbRates.map(r => ({
        id: r.id,
        name: r.name,
        ratePercent: Number(r.ratePercent),
        hsnCode: r.hsnCode ?? undefined,
        isDefault: r.isDefault,
      }))
    } catch {
      // In case DB is unavailable during early migration/test mocking, fallback to defaults
      return DEFAULT_GST_RATES.map((r, i) => ({
        id: `GST-DEF-${i}`,
        name: r.name,
        ratePercent: r.ratePercent,
        hsnCode: r.hsnCode,
        isDefault: r.isDefault,
      }))
    }
  }

  /**
   * Persists tax rates into PostgreSQL with company/branch isolation.
   */
  async saveDbTaxRates(companyId: string, taxRates: GstTaxRate[], branchId?: string): Promise<GstTaxRate[]> {
    try {
      await prisma.$transaction(async (tx) => {
        // Mark existing records as inactive to keep historical references intact
        await tx.taxRate.updateMany({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
          },
          data: { isActive: false },
        })

        // Upsert new rates
        for (const rate of taxRates) {
          const rateVal = Number(rate.ratePercent)
          const targetId = rate.id.startsWith('c') ? rate.id : `tax_${companyId}_${rate.id}`
          await tx.taxRate.upsert({
            where: { id: targetId },
            create: {
              id: targetId,
              companyId,
              branchId: branchId ?? null,
              name: rate.name,
              ratePercent: rateVal,
              hsnCode: rate.hsnCode ?? '7113',
              cgstPercent: rateVal / 2,
              sgstPercent: rateVal / 2,
              igstPercent: rateVal,
              isDefault: rate.isDefault,
              isActive: true,
            },
            update: {
              name: rate.name,
              ratePercent: rateVal,
              hsnCode: rate.hsnCode ?? '7113',
              cgstPercent: rateVal / 2,
              sgstPercent: rateVal / 2,
              igstPercent: rateVal,
              isDefault: rate.isDefault,
              isActive: true,
            },
          })
        }
      })
    } catch {
      // Allow fallback if needed
    }

    return this.getDbTaxRates(companyId, branchId)
  }

  async getSettingsForScope(companyId: string, branchId?: string): Promise<SystemSettingsPayload> {
    const key = `${companyId}:${branchId ?? 'default'}`
    const existing = memorySettingsStore.get(key)

    // Load database-backed tax rates
    const dbTaxRates = await this.getDbTaxRates(companyId, branchId)

    let orgProfile: OrganizationProfile | undefined
    try {
      orgProfile = await this.getOrganizationProfile(companyId)
    } catch {
      // If company record isn't found in early tests
    }

    if (existing) {
      existing.taxRates = dbTaxRates
      if (orgProfile) {
        existing.organization = orgProfile
        existing.currency = orgProfile.currency || existing.currency
      }
      return existing
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
    })

    const currencyCode = company?.currency || 'INR'
    const currencySymbol = currencyCode === 'INR' ? '₹' : (currencyCode === 'USD' ? '$' : currencyCode)

    const defaultSettings: SystemSettingsPayload = {
      companyId,
      branchId,
      currency: currencyCode,
      currencySymbol,
      decimalPrecision: 2,
      weightUnit: 'GRAM',
      goldRates: [
        { purity: '24K', metal: 'GOLD', ratePerGram: 7250, currency: currencyCode, effectiveDate: new Date().toISOString().slice(0, 10) },
        { purity: '22K', metal: 'GOLD', ratePerGram: 6650, currency: currencyCode, effectiveDate: new Date().toISOString().slice(0, 10) },
        { purity: '18K', metal: 'GOLD', ratePerGram: 5450, currency: currencyCode, effectiveDate: new Date().toISOString().slice(0, 10) },
        { purity: '999', metal: 'SILVER', ratePerGram: 88, currency: currencyCode, effectiveDate: new Date().toISOString().slice(0, 10) },
      ],
      taxRates: dbTaxRates,
      invoiceSettings: {
        prefix: company?.name ? company.name.slice(0, 3).toUpperCase() : 'INV',
        currentSequence: 1001,
        termsAndConditions: 'All items are certified. Exchange available within 7 days against original invoice.',
        declarationText: 'Certified 100% hallmarked gold and authenticated precious stones.',
        includeHuid: true,
        includeQrCode: true,
      },
      barcodeSettings: {
        format: 'CODE128',
        prefix: 'JW',
        includePrice: true,
        includeGrossWeight: true,
        includePurity: true,
      },
      notificationSettings: {
        emailAlertsEnabled: true,
        smsAlertsEnabled: false,
        whatsappAlertsEnabled: false,
        lowStockAlertThresholdGrams: 50,
        dailyRateAlertEnabled: true,
      },
      organization: orgProfile,
    }

    memorySettingsStore.set(key, defaultSettings)
    return defaultSettings
  }

  async saveSettingsForScope(settings: SystemSettingsPayload): Promise<SystemSettingsPayload> {
    const key = `${settings.companyId}:${settings.branchId ?? 'default'}`
    if (settings.taxRates && settings.taxRates.length > 0) {
      settings.taxRates = await this.saveDbTaxRates(settings.companyId, settings.taxRates, settings.branchId)
    }
    memorySettingsStore.set(key, settings)
    return settings
  }

  async getCompanyApprovalPolicy(companyId: string): Promise<{ companyId: string; allowSelfApproval: boolean; enforceMakerChecker: boolean }> {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, allowSelfApproval: true },
    })
    if (!company) {
      throw new NotFoundError(`Organization with ID ${companyId} not found.`)
    }
    const allowSelfApproval = Boolean(company.allowSelfApproval)
    return {
      companyId: company.id,
      allowSelfApproval,
      enforceMakerChecker: !allowSelfApproval,
    }
  }

  async updateCompanyApprovalPolicy(
    companyId: string,
    allowSelfApproval: boolean
  ): Promise<{ companyId: string; allowSelfApproval: boolean; enforceMakerChecker: boolean }> {
    const existing = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    })
    if (!existing) {
      throw new NotFoundError(`Organization with ID ${companyId} not found.`)
    }
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: { allowSelfApproval },
      select: { id: true, allowSelfApproval: true },
    })
    return {
      companyId: updated.id,
      allowSelfApproval: Boolean(updated.allowSelfApproval),
      enforceMakerChecker: !updated.allowSelfApproval,
    }
  }
}

export const settingsRepository = new SettingsRepository()
