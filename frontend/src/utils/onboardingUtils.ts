/**
 * Utility functions for JewelOS HR Candidate Verification & Onboarding
 */

export function isPlaceholderEmail(email?: string | null): boolean {
  if (!email || !email.trim()) return true
  const lower = email.trim().toLowerCase()
  return lower.endsWith('@jewelos.internal')
}

export function formatDisplayEmail(email?: string | null): string {
  if (isPlaceholderEmail(email)) {
    return 'No email address provided'
  }
  return email!.trim()
}

export interface WaMePhoneValidation {
  valid: boolean
  digits: string
  error?: string
}

/**
 * Normalizes phone number into international E.164 digits-only format for wa.me/
 * Must contain digits only, no +, dashes, spaces, or leading zeroes.
 */
export function formatWaMePhoneNumber(rawPhone?: string | null, defaultCountryCode = '91'): WaMePhoneValidation {
  if (!rawPhone || !rawPhone.trim()) {
    return { valid: false, digits: '', error: 'Phone number is missing.' }
  }

  // Strip all non-digit characters
  let digits = rawPhone.replace(/\D/g, '')

  // Strip leading 00 (common international exit prefix)
  if (digits.startsWith('00')) {
    digits = digits.slice(2)
  }

  // If starts with 0 and has 11 digits (national trunk prefix like 09876543210), strip the leading 0
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1)
  }

  // If standard 10-digit number, prepend default country code (e.g. 91)
  if (digits.length === 10) {
    digits = `${defaultCountryCode}${digits}`
  }

  // E.164 standard without leading + requires between 10 and 15 digits
  if (digits.length < 10 || digits.length > 15) {
    return {
      valid: false,
      digits,
      error: `Invalid phone number format (${digits.length} digits). Must be a valid international number between 10 and 15 digits.`,
    }
  }

  return { valid: true, digits }
}

export function buildWhatsAppFallbackMessage(params: {
  candidateName: string
  companyName?: string
  googleFormUrl: string
}): string {
  const company = params.companyName?.trim() || 'JewelOS'
  return (
    `Dear ${params.candidateName},\n\n` +
    `Welcome to ${company}! Please complete your employee onboarding using the official onboarding form below:\n\n` +
    `📋 Employee Onboarding Form (Google Form):\n${params.googleFormUrl}\n\n` +
    `Instructions to complete:\n` +
    `1. Open the Google Form link above and submit your candidate details and profile.\n` +
    `2. Ensure all submitted documents and information are accurate.\n\n` +
    `Best regards,\n` +
    `HR Team - ${company}`
  )
}

export function buildWaMeUrl(params: {
  phone?: string | null
  candidateName: string
  companyName?: string
  googleFormUrl?: string | null
}): { url: string | null; error: string | null } {
  if (!params.googleFormUrl || !params.googleFormUrl.trim()) {
    return {
      url: null,
      error: 'Google Form URL (EMPLOYEE_GOOGLE_FORM_URL) is not configured in backend environment.',
    }
  }

  if (!params.googleFormUrl.trim().startsWith('https://')) {
    return {
      url: null,
      error: 'Google Form URL must use secure HTTPS protocol.',
    }
  }

  const phoneCheck = formatWaMePhoneNumber(params.phone)
  if (!phoneCheck.valid) {
    return {
      url: null,
      error: phoneCheck.error || 'Invalid recipient phone number.',
    }
  }

  const message = buildWhatsAppFallbackMessage({
    candidateName: params.candidateName,
    companyName: params.companyName,
    googleFormUrl: params.googleFormUrl.trim(),
  })

  return {
    url: `https://wa.me/${phoneCheck.digits}?text=${encodeURIComponent(message)}`,
    error: null,
  }
}

export function getEmailStatusLabel(status?: string | null): string {
  switch (status) {
    case 'SENT':
      return 'Email invitation: Sent'
    case 'FAILED':
      return 'Email invitation: Failed'
    case 'NOT_CONFIGURED':
      return 'Email invitation: Not configured'
    case 'PENDING':
    default:
      return 'Email invitation: Pending'
  }
}

export function getWhatsAppStatusLabel(status?: string | null): string {
  switch (status) {
    case 'SENT':
      return 'WhatsApp invitation: Sent'
    case 'SENT_TO_PROVIDER':
      return 'WhatsApp invitation: Sent to provider'
    case 'SANDBOX_RECIPIENT_REQUIRED':
      return 'WhatsApp invitation: Sandbox recipient required'
    case 'TRIAL_NOT_CONFIGURED':
      return 'WhatsApp invitation: Trial not configured'
    case 'FAILED':
      return 'WhatsApp invitation: Failed'
    case 'NOT_CONFIGURED':
      return 'WhatsApp invitation: Not configured'
    case 'WAITING_MANUAL_SEND':
      return 'WhatsApp invitation: Awaiting manual send'
    case 'PENDING':
    default:
      return 'WhatsApp invitation: Pending'
  }
}

export function getPhoneVerificationLabel(phoneVerified: boolean): string {
  return phoneVerified ? 'Phone number: Verified' : 'Phone number: Not verified'
}

export function getEmailVerificationLabel(emailVerified: boolean, email?: string | null): string {
  if (isPlaceholderEmail(email)) {
    return 'No email address provided'
  }
  return emailVerified ? 'Email address: Verified' : 'Email address: Not verified'
}

export function getGoogleFormConfiguredLabel(configured?: boolean | null): string {
  return configured ? 'Google Form link: Configured' : 'Google Form link: Not configured'
}

export function getInvitationCreatedLabel(date: string | Date): string {
  return `Invitation created: ${new Date(date).toLocaleDateString()}`
}

