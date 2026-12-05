import { z } from 'zod'

const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/
const phoneRegex = /^(\+?[0-9\s\-()]{7,20})$/

export const updateOrganizationProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Organization name must be at least 2 characters').max(150),
    legalName: z.string().trim().max(150).nullable().optional(),
    gstin: z.string().trim().toUpperCase().nullable().optional()
      .refine(val => !val || gstRegex.test(val), {
        message: 'Invalid GSTIN format (e.g., 27AAACB1234M1Z5)',
      }),
    pan: z.string().trim().toUpperCase().nullable().optional()
      .refine(val => !val || panRegex.test(val), {
        message: 'Invalid PAN format (e.g., AAACB1234M)',
      }),
    registrationNumber: z.string().trim().max(100).nullable().optional(),
    addressLine1: z.string().trim().max(255).nullable().optional(),
    addressLine2: z.string().trim().max(255).nullable().optional(),
    city: z.string().trim().max(100).nullable().optional(),
    state: z.string().trim().max(100).nullable().optional(),
    pincode: z.string().trim().nullable().optional(),
    country: z.string().trim().max(100).default('India').nullable().optional(),
    phone: z.string().trim().nullable().optional()
      .refine(val => !val || phoneRegex.test(val), {
        message: 'Invalid phone number format',
      }),
    email: z.string().trim().toLowerCase().nullable().optional()
      .refine(val => !val || z.string().email().safeParse(val).success, {
        message: 'Invalid email address format',
      }),
    website: z.string().trim().nullable().optional()
      .refine(val => !val || /^(https?:\/\/)?([\w.-]+)+([a-z.]{2,6})([/\w .-]*)*\/?$/i.test(val), {
        message: 'Invalid website URL format',
      }),
    logoUrl: z.string().trim().nullable().optional(),
    timezone: z.string().trim().min(1, 'Timezone is required').default('Asia/Kolkata'),
    financialYearStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Financial year start must be in YYYY-MM-DD format'),
    currency: z.string().trim().length(3, 'Currency must be a 3-letter ISO code').toUpperCase().default('INR'),
  }).refine((data) => {
    // If country is India and pincode is provided, enforce 6-digit Indian PIN code
    const isIndia = !data.country || data.country.toLowerCase() === 'india'
    if (isIndia && data.pincode && data.pincode.trim().length > 0) {
      return /^\d{6}$/.test(data.pincode.trim())
    }
    return true
  }, {
    message: 'Indian PIN code must be exactly 6 digits',
    path: ['pincode'],
  }),
})

export const updateGoldRatesSchema = z.object({
  body: z.object({
    rates: z.array(
      z.object({
        purity: z.string().min(1, 'Purity code is required'),
        metal: z.enum(['GOLD', 'SILVER', 'PLATINUM']),
        ratePerGram: z.number().positive('Rate per gram must be positive'),
        currency: z.string().length(3, 'Currency must be a 3-letter ISO code').default('INR'),
        effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
      })
    ).min(1, 'At least one rate must be provided'),
  }),
})

export const updateGstTaxSettingsSchema = z.object({
  body: z.object({
    taxRates: z.array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        ratePercent: z.number().min(0).max(100),
        hsnCode: z.string().optional(),
        isDefault: z.boolean(),
      })
    ),
  }),
})

export const updateInvoiceSettingsSchema = z.object({
  body: z.object({
    prefix: z.string().min(1).max(10),
    termsAndConditions: z.string().max(2000).optional(),
    declarationText: z.string().max(1000).optional(),
    includeHuid: z.boolean(),
    includeQrCode: z.boolean(),
  }),
})

export const updateBarcodeSettingsSchema = z.object({
  body: z.object({
    format: z.enum(['CODE128', 'EAN13', 'QR']),
    prefix: z.string().max(10),
    includePrice: z.boolean(),
    includeGrossWeight: z.boolean(),
    includePurity: z.boolean(),
  }),
})

export const updateNotificationSettingsSchema = z.object({
  body: z.object({
    emailAlertsEnabled: z.boolean(),
    smsAlertsEnabled: z.boolean(),
    whatsappAlertsEnabled: z.boolean(),
    lowStockAlertThresholdGrams: z.number().nonnegative(),
    dailyRateAlertEnabled: z.boolean(),
  }),
})

export const updateApprovalPolicySchema = z.object({
  body: z.object({
    allowSelfApproval: z.boolean(),
  }),
})
