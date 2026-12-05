export interface GstTaxRate {
  id: string
  name: string
  ratePercent: number
  hsnCode?: string | undefined
  isDefault: boolean
}

export interface GoldRateSetting {
  purity: string // e.g. '24K', '22K', '18K', '14K'
  metal: 'GOLD' | 'SILVER' | 'PLATINUM'
  ratePerGram: number
  currency: string
  effectiveDate: string
}

export interface InvoiceSettings {
  prefix: string
  currentSequence: number
  termsAndConditions?: string | undefined
  declarationText?: string | undefined
  includeHuid: boolean
  includeQrCode: boolean
}

export interface BarcodeSettings {
  format: 'CODE128' | 'EAN13' | 'QR'
  prefix: string
  includePrice: boolean
  includeGrossWeight: boolean
  includePurity: boolean
}

export interface NotificationSettings {
  emailAlertsEnabled: boolean
  smsAlertsEnabled: boolean
  whatsappAlertsEnabled: boolean
  lowStockAlertThresholdGrams: number
  dailyRateAlertEnabled: boolean
}

export interface OrganizationProfile {
  id: string
  name: string
  legalName?: string | null
  gstin?: string | null
  pan?: string | null
  registrationNumber?: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  city?: string | null
  state?: string | null
  pincode?: string | null
  country?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  logoUrl?: string | null
  timezone?: string | null
  financialYearStart?: string | null
  currency?: string | null
  status?: string | null
  createdAt?: Date | string | null
  updatedAt?: Date | string | null
}

export interface UpdateOrganizationProfileDto {
  name?: string
  legalName?: string | null
  gstin?: string | null
  pan?: string | null
  registrationNumber?: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  city?: string | null
  state?: string | null
  pincode?: string | null
  country?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  logoUrl?: string | null
  timezone?: string | null
  financialYearStart?: string | null
  currency?: string | null
}

export interface SystemSettingsPayload {
  companyId: string
  branchId?: string | undefined
  currency: string
  currencySymbol: string
  decimalPrecision: number
  weightUnit: 'GRAM' | 'KG' | 'TOLA'
  goldRates: GoldRateSetting[]
  taxRates: GstTaxRate[]
  invoiceSettings: InvoiceSettings
  barcodeSettings: BarcodeSettings
  notificationSettings: NotificationSettings
  organization?: OrganizationProfile | undefined
}
