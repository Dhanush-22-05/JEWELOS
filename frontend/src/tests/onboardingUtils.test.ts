import { describe, expect, it } from 'vitest'
import {
  isPlaceholderEmail,
  formatDisplayEmail,
  formatWaMePhoneNumber,
  buildWhatsAppFallbackMessage,
  buildWaMeUrl,
  getEmailStatusLabel,
  getWhatsAppStatusLabel,
  getPhoneVerificationLabel,
  getEmailVerificationLabel,
  getGoogleFormConfiguredLabel,
  getInvitationCreatedLabel,
} from '../utils/onboardingUtils'

describe('JewelOS HR Candidate Verification & WhatsApp Fallback Utilities', () => {
  describe('Email Formatting & Internal Placeholder Suppression', () => {
    it('detects placeholder emails ending with @jewelos.internal', () => {
      expect(isPlaceholderEmail('rajesh@jewelos.internal')).toBe(true)
      expect(isPlaceholderEmail('RAJESH@JEWELOS.INTERNAL')).toBe(true)
      expect(isPlaceholderEmail('  employee123@jewelos.internal  ')).toBe(true)
      expect(isPlaceholderEmail('')).toBe(true)
      expect(isPlaceholderEmail(null)).toBe(true)
      expect(isPlaceholderEmail(undefined)).toBe(true)
    })

    it('identifies genuine employee emails correctly', () => {
      expect(isPlaceholderEmail('rajesh.kumar@gmail.com')).toBe(false)
      expect(isPlaceholderEmail('priya@tanishq.co.in')).toBe(false)
      expect(isPlaceholderEmail('admin@jewelos.com')).toBe(false)
    })

    it('replaces placeholder emails with "No email address provided"', () => {
      expect(formatDisplayEmail('rajesh@jewelos.internal')).toBe('No email address provided')
      expect(formatDisplayEmail('')).toBe('No email address provided')
      expect(formatDisplayEmail(null)).toBe('No email address provided')
      expect(formatDisplayEmail(undefined)).toBe('No email address provided')
    })

    it('preserves genuine emails for display', () => {
      expect(formatDisplayEmail('rajesh.kumar@gmail.com')).toBe('rajesh.kumar@gmail.com')
      expect(formatDisplayEmail('  priya@example.com  ')).toBe('priya@example.com')
    })
  })

  describe('wa.me Phone Number Normalization', () => {
    it('normalizes standard 10-digit Indian numbers by adding country code 91', () => {
      const res = formatWaMePhoneNumber('9876543210')
      expect(res.valid).toBe(true)
      expect(res.digits).toBe('919876543210')
    })

    it('strips non-digits from formatted numbers with spaces and dashes', () => {
      const res = formatWaMePhoneNumber('+91 98765-43210')
      expect(res.valid).toBe(true)
      expect(res.digits).toBe('919876543210')
    })

    it('strips leading 0 from 11-digit numbers without duplicating country code', () => {
      const res = formatWaMePhoneNumber('09876543210')
      expect(res.valid).toBe(true)
      expect(res.digits).toBe('919876543210')
    })

    it('strips leading 00 international prefix', () => {
      const res = formatWaMePhoneNumber('00919876543210')
      expect(res.valid).toBe(true)
      expect(res.digits).toBe('919876543210')
    })

    it('preserves valid international numbers (e.g. US, UK, UAE)', () => {
      const usRes = formatWaMePhoneNumber('+1 (415) 555-2671')
      expect(usRes.valid).toBe(true)
      expect(usRes.digits).toBe('14155552671')

      const uaeRes = formatWaMePhoneNumber('+971 50 123 4567')
      expect(uaeRes.valid).toBe(true)
      expect(uaeRes.digits).toBe('971501234567')
    })

    it('rejects invalid or incomplete numbers', () => {
      expect(formatWaMePhoneNumber('').valid).toBe(false)
      expect(formatWaMePhoneNumber(null).valid).toBe(false)
      expect(formatWaMePhoneNumber('12345').valid).toBe(false)
      expect(formatWaMePhoneNumber('1234567890123456').valid).toBe(false) // 16 digits
    })
  })

  describe('WhatsApp Fallback Message & URL Generation', () => {
    const validGoogleFormUrl = 'https://docs.google.com/forms/d/e/1FAIpQLSc-jewelos-onboarding/viewform'

    it('generates message prefilled with candidate name, greeting, Google Form link, and instructions', () => {
      const msg = buildWhatsAppFallbackMessage({
        candidateName: 'Vikram Joshi',
        companyName: 'JewelOS Fine Jewels',
        googleFormUrl: validGoogleFormUrl,
      })

      expect(msg).toContain('Dear Vikram Joshi')
      expect(msg).toContain('Welcome to JewelOS Fine Jewels!')
      expect(msg).toContain(validGoogleFormUrl)
      expect(msg).toContain('Instructions to complete:')
      expect(msg).toContain('Open the Google Form link above and submit your candidate details and profile.')
      // Ensure zero tokens or secrets are present
      expect(msg).not.toContain('token')
      expect(msg).not.toContain('password')
    })

    it('builds a valid wa.me URL with digits-only phone and URL-encoded message', () => {
      const result = buildWaMeUrl({
        phone: '+91 98765 43210',
        candidateName: 'Vikram Joshi',
        companyName: 'JewelOS',
        googleFormUrl: validGoogleFormUrl,
      })

      expect(result.error).toBeNull()
      expect(result.url).toBeDefined()
      expect(result.url).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/)

      // Verify encoded parameters decode back correctly
      const urlObj = new URL(result.url!)
      expect(urlObj.pathname).toBe('/919876543210')
      const textParam = urlObj.searchParams.get('text')
      expect(textParam).toContain('Dear Vikram Joshi')
      expect(textParam).toContain(validGoogleFormUrl)
    })

    it('fails gracefully with helpful error if Google Form URL is missing', () => {
      const result = buildWaMeUrl({
        phone: '9876543210',
        candidateName: 'Vikram Joshi',
        googleFormUrl: '',
      })

      expect(result.url).toBeNull()
      expect(result.error).toContain('EMPLOYEE_GOOGLE_FORM_URL')
    })

    it('fails gracefully with error if Google Form URL is not HTTPS', () => {
      const result = buildWaMeUrl({
        phone: '9876543210',
        candidateName: 'Vikram Joshi',
        googleFormUrl: 'http://insecure-form.com/viewform',
      })

      expect(result.url).toBeNull()
      expect(result.error).toContain('HTTPS')
    })

    it('fails gracefully with helpful error if phone number is invalid', () => {
      const result = buildWaMeUrl({
        phone: '123',
        candidateName: 'Vikram Joshi',
        googleFormUrl: validGoogleFormUrl,
      })

      expect(result.url).toBeNull()
      expect(result.error).toContain('Invalid phone number')
    })
  })

  describe('Standardized Status Labels', () => {
    it('formats Email invitation labels accurately', () => {
      expect(getEmailStatusLabel('SENT')).toBe('Email invitation: Sent')
      expect(getEmailStatusLabel('FAILED')).toBe('Email invitation: Failed')
      expect(getEmailStatusLabel('NOT_CONFIGURED')).toBe('Email invitation: Not configured')
      expect(getEmailStatusLabel('PENDING')).toBe('Email invitation: Pending')
      expect(getEmailStatusLabel(null)).toBe('Email invitation: Pending')
    })

    it('formats WhatsApp invitation labels accurately, including manual send and trial states', () => {
      expect(getWhatsAppStatusLabel('SENT')).toBe('WhatsApp invitation: Sent')
      expect(getWhatsAppStatusLabel('SENT_TO_PROVIDER')).toBe('WhatsApp invitation: Sent to provider')
      expect(getWhatsAppStatusLabel('SANDBOX_RECIPIENT_REQUIRED')).toBe('WhatsApp invitation: Sandbox recipient required')
      expect(getWhatsAppStatusLabel('TRIAL_NOT_CONFIGURED')).toBe('WhatsApp invitation: Trial not configured')
      expect(getWhatsAppStatusLabel('FAILED')).toBe('WhatsApp invitation: Failed')
      expect(getWhatsAppStatusLabel('NOT_CONFIGURED')).toBe('WhatsApp invitation: Not configured')
      expect(getWhatsAppStatusLabel('WAITING_MANUAL_SEND')).toBe('WhatsApp invitation: Awaiting manual send')
      expect(getWhatsAppStatusLabel('PENDING')).toBe('WhatsApp invitation: Pending')
      expect(getWhatsAppStatusLabel(null)).toBe('WhatsApp invitation: Pending')
    })

    it('formats phone verification labels accurately', () => {
      expect(getPhoneVerificationLabel(true)).toBe('Phone number: Verified')
      expect(getPhoneVerificationLabel(false)).toBe('Phone number: Not verified')
    })

    it('formats email verification labels accurately, suppressing internal placeholders', () => {
      expect(getEmailVerificationLabel(true, 'real@example.com')).toBe('Email address: Verified')
      expect(getEmailVerificationLabel(false, 'real@example.com')).toBe('Email address: Not verified')
      expect(getEmailVerificationLabel(false, 'test@jewelos.internal')).toBe('No email address provided')
      expect(getEmailVerificationLabel(true, 'test@jewelos.internal')).toBe('No email address provided')
      expect(getEmailVerificationLabel(false, '')).toBe('No email address provided')
    })

    it('formats Google Form link configuration labels accurately', () => {
      expect(getGoogleFormConfiguredLabel(true)).toBe('Google Form link: Configured')
      expect(getGoogleFormConfiguredLabel(false)).toBe('Google Form link: Not configured')
      expect(getGoogleFormConfiguredLabel(null)).toBe('Google Form link: Not configured')
    })

    it('formats invitation created date label accurately', () => {
      const date = new Date('2026-10-12T10:00:00Z')
      expect(getInvitationCreatedLabel(date)).toBe(`Invitation created: ${date.toLocaleDateString()}`)
    })
  })
})

