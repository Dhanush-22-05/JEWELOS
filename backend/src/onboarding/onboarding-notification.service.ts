import { createHash } from 'node:crypto'
import nodemailer from 'nodemailer'

export type DeliveryStatus =
  | 'SENT'
  | 'SENT_TO_PROVIDER'
  | 'NOT_CONFIGURED'
  | 'TRIAL_NOT_CONFIGURED'
  | 'SANDBOX_RECIPIENT_REQUIRED'
  | 'WAITING_MANUAL_SEND'
  | 'FAILED'
  | 'PENDING'

export interface DeliveryChannelResult {
  status: DeliveryStatus
  message?: string
  recipient?: string
  messageId?: string
}

export interface InvitationDeliveryResult {
  email: DeliveryChannelResult
  whatsapp: DeliveryChannelResult
}

export interface InvitationDeliveryPayload {
  name: string
  email: string
  phone: string
  token: string
  tokenExpiresAt: Date
  companyName?: string
}

export function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return email || ''
  const parts = email.split('@')
  const user = parts[0] ?? ''
  const domain = parts[1] ?? ''
  if (user.length <= 2) {
    return `${user.charAt(0)}***@${domain}`
  }
  return `${user.slice(0, 2)}***@${domain}`
}

export function maskPhone(phone: string): string {
  if (!phone || phone.length <= 4) return phone || ''
  return '*'.repeat(phone.length - 4) + phone.slice(-4)
}

export function isLocalhostUrl(url: string): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname)
  } catch {
    return /localhost|127\.0\.0\.1|::1/i.test(url)
  }
}

export function getAppBaseUrl(): string {
  const isProd = process.env.NODE_ENV === 'production'
  const publicAppUrl = process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL
  if (publicAppUrl && publicAppUrl.trim()) {
    return publicAppUrl.trim().replace(/\/+$/, '')
  }

  const frontendUrl = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '')
  if (frontendUrl) {
    if (isProd && isLocalhostUrl(frontendUrl)) {
      // In production, loopback URLs are disallowed; fallback to production origin
      return 'https://app.jewelos.com'
    }
    return frontendUrl
  }

  if (isProd) {
    return 'https://app.jewelos.com'
  }

  return 'http://localhost:5174'
}

export interface GoogleFormUrlValidationResult {
  configured: boolean
  valid: boolean
  url?: string
  error?: string
}

/**
 * Validate that EMPLOYEE_GOOGLE_FORM_URL is configured and is a valid HTTPS URL.
 * Does NOT permit non-HTTPS URLs or empty values.
 */
export function validateGoogleFormUrl(rawUrl?: string | null): GoogleFormUrlValidationResult {
  const urlToTest = (rawUrl !== undefined ? rawUrl : process.env.EMPLOYEE_GOOGLE_FORM_URL)?.trim()
  if (!urlToTest) {
    return {
      configured: false,
      valid: false,
      error: 'EMPLOYEE_GOOGLE_FORM_URL is not configured in the server environment.',
    }
  }
  try {
    const parsed = new URL(urlToTest)
    if (parsed.protocol !== 'https:') {
      return {
        configured: true,
        valid: false,
        error: `EMPLOYEE_GOOGLE_FORM_URL must be a valid HTTPS URL (received protocol '${parsed.protocol}').`,
      }
    }
    return {
      configured: true,
      valid: true,
      url: urlToTest,
    }
  } catch {
    return {
      configured: true,
      valid: false,
      error: 'EMPLOYEE_GOOGLE_FORM_URL is not a valid URL format.',
    }
  }
}

export function getEmployeeGoogleFormUrl(): string | null {
  const result = validateGoogleFormUrl()
  return result.valid && result.url ? result.url : null
}

export function isPlaceholderGoogleFormUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false
  return /YOUR_FORM_ID|<FORM_ID>|REPLACE_WITH/i.test(rawUrl)
}

export function normalizeWhatsAppRecipient(phone: string, defaultCountryCode = '91'): string {
  if (!phone) return ''
  // Strip all non-digits
  let digits = phone.replace(/\D/g, '')

  // Strip international call prefix '00' if present (e.g. 0091... -> 91...)
  if (digits.startsWith('00')) {
    digits = digits.slice(2)
  }

  // Strip single leading '0' (e.g. 09876543210 -> 9876543210)
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1)
  }

  // If 10 digits, assume defaultCountryCode (default '91' for India)
  if (digits.length === 10) {
    digits = `${defaultCountryCode}${digits}`
  }

  return digits
}

export class OnboardingNotificationService {
  /**
   * Determine whether an email provider is configured in the environment.
   */
  isEmailConfigured(): { configured: boolean; provider?: string } {
    if (process.env.RESEND_API_KEY || process.env.RESEND_KEY) {
      return { configured: true, provider: 'Resend' }
    }
    if (process.env.SENDGRID_API_KEY || process.env.SENDGRID_KEY) {
      return { configured: true, provider: 'SendGrid' }
    }
    if (process.env.EMAIL_WEBHOOK_URL || process.env.ONBOARDING_EMAIL_WEBHOOK) {
      return { configured: true, provider: 'Webhook' }
    }
    const hasSmtpUser = Boolean(
      process.env.SMTP_USER ||
      process.env.SMTP_USERNAME ||
      process.env.GMAIL_USER ||
      process.env.GMAIL_USERNAME ||
      process.env.MAIL_USERNAME ||
      process.env.EMAIL_USER,
    )
    const hasSmtpPass = Boolean(
      process.env.SMTP_PASS ||
      process.env.SMTP_PASSWORD ||
      process.env.GMAIL_APP_PASSWORD ||
      process.env.GMAIL_PASSWORD ||
      process.env.MAIL_PASSWORD ||
      process.env.EMAIL_PASSWORD,
    )
    const hasSmtpHost = Boolean(
      process.env.SMTP_HOST ||
      process.env.MAIL_HOST ||
      process.env.EMAIL_HOST ||
      process.env.SMTP_SERVICE === 'gmail' ||
      process.env.GMAIL_USER ||
      process.env.GMAIL_APP_PASSWORD,
    )
    if ((hasSmtpUser && hasSmtpPass) || (hasSmtpHost && hasSmtpPass)) {
      return { configured: true, provider: 'SMTP' }
    }
    return { configured: false }
  }

  /**
   * Determine whether a WhatsApp provider is configured in the environment.
   */
  isWhatsAppConfigured(): {
    configured: boolean
    provider?: string
    error?: string
    trialNotConfigured?: boolean
    paidDisabled?: boolean
  } {
    if (process.env.WHATSAPP_ENABLED !== undefined) {
      const enabled = process.env.WHATSAPP_ENABLED.trim().toLowerCase()
      if (enabled === 'false' || enabled === '0' || enabled === 'off' || enabled === 'no') {
        return { configured: false, error: 'WhatsApp delivery is disabled by configuration (WHATSAPP_ENABLED=false).' }
      }
    }

    const explicitProvider = process.env.WHATSAPP_PROVIDER?.trim().toLowerCase()

    // Development safeguard: Disallow paid sending and custom non-sandbox numbers
    const isSandboxMode =
      process.env.TWILIO_SANDBOX_MODE?.trim().toLowerCase() !== 'false' &&
      process.env.WHATSAPP_SANDBOX_MODE?.trim().toLowerCase() !== 'false'
    const isPaidSendingEnabled =
      process.env.TWILIO_ENABLE_PAID_SENDING?.trim().toLowerCase() === 'true' ||
      process.env.ENABLE_PAID_WHATSAPP?.trim().toLowerCase() === 'true'

    const rawTwilioFrom = (process.env.TWILIO_WHATSAPP_FROM || process.env.TWILIO_FROM || '').trim()
    const fromDigits = rawTwilioFrom.replace(/^whatsapp:/i, '').replace(/\D/g, '')

    const hasTwilioCreds = Boolean(
      process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      rawTwilioFrom,
    )

    // Check safeguard if Twilio provider is selected or configured
    if (explicitProvider === 'twilio' || rawTwilioFrom || process.env.TWILIO_ACCOUNT_SID?.trim()) {
      if (!isSandboxMode || isPaidSendingEnabled) {
        return {
          configured: false,
          paidDisabled: true,
          error:
            'Development safeguard active: Paid WhatsApp sending is disabled. Only the free Twilio WhatsApp Sandbox trial configuration (TWILIO_SANDBOX_MODE=true) is permitted.',
        }
      }

      if (fromDigits && fromDigits !== '14155238886') {
        return {
          configured: false,
          paidDisabled: true,
          error: `Development safeguard active: Custom/paid WhatsApp sender number (+${fromDigits}) is disabled. Only the free Twilio WhatsApp Sandbox number (whatsapp:+14155238886) is permitted.`,
        }
      }
    }

    if (explicitProvider === 'twilio') {
      if (hasTwilioCreds) {
        return { configured: true, provider: 'Twilio WhatsApp' }
      }
      const missing: string[] = []
      if (!process.env.TWILIO_ACCOUNT_SID?.trim()) missing.push('TWILIO_ACCOUNT_SID')
      if (!process.env.TWILIO_AUTH_TOKEN?.trim()) missing.push('TWILIO_AUTH_TOKEN')
      if (!rawTwilioFrom) missing.push('TWILIO_WHATSAPP_FROM')
      return {
        configured: false,
        trialNotConfigured: true,
        error: `Twilio WhatsApp provider is selected (WHATSAPP_PROVIDER=twilio), but required credentials are missing: ${missing.join(', ')}. Free testing requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_WHATSAPP_FROM=whatsapp:+14155238886.`,
      }
    }

    if (hasTwilioCreds) {
      return { configured: true, provider: 'Twilio WhatsApp' }
    }

    const hasMetaToken = Boolean(
      process.env.WHATSAPP_TOKEN ||
      process.env.META_WHATSAPP_TOKEN ||
      process.env.WHATSAPP_ACCESS_TOKEN ||
      process.env.FB_WHATSAPP_TOKEN ||
      process.env.WHATSAPP_API_KEY,
    )
    const hasPhoneId = Boolean(
      process.env.WHATSAPP_PHONE_NUMBER_ID ||
      process.env.WHATSAPP_PHONE_ID ||
      process.env.META_PHONE_ID ||
      process.env.WHATSAPP_NUMBER_ID,
    )
    if (hasMetaToken && hasPhoneId) {
      return { configured: true, provider: 'Meta WhatsApp Cloud API' }
    }
    if (process.env.WHATSAPP_WEBHOOK_URL || process.env.ONBOARDING_WHATSAPP_WEBHOOK) {
      return { configured: true, provider: 'Webhook' }
    }
    return { configured: false, error: 'WhatsApp service is not configured in this environment.' }
  }

  /**
   * Deliver onboarding invitation via Email and WhatsApp.
   * Returns structured delivery statuses for both channels.
   * Guaranteed not to throw or fail the caller.
   */
  async deliverInvitation(payload: InvitationDeliveryPayload): Promise<InvitationDeliveryResult> {
    const appBaseUrl = getAppBaseUrl()
    const onboardingUrl = `${appBaseUrl}/onboarding/${payload.token}`
    const expiryFormatted = payload.tokenExpiresAt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

    const [emailResult, whatsappResult] = await Promise.all([
      this.sendEmailInvitation(payload, onboardingUrl, expiryFormatted),
      this.sendWhatsAppInvitation(payload, onboardingUrl, expiryFormatted),
    ])

    return {
      email: emailResult,
      whatsapp: whatsappResult,
    }
  }

  /**
   * Send Email invitation via configured provider
   */
  async sendEmailInvitation(
    payload: InvitationDeliveryPayload,
    onboardingUrl: string,
    expiryFormatted: string,
  ): Promise<DeliveryChannelResult> {
    if (!payload.email || !payload.email.trim()) {
      return {
        status: 'NOT_CONFIGURED',
        message: 'No employee email address provided.',
        recipient: 'No email address provided',
      }
    }

    const emailConfig = this.isEmailConfigured()

    if (payload.email.toLowerCase().endsWith('@jewelos.internal')) {
      if (emailConfig.provider !== 'Webhook') {
        return {
          status: 'NOT_CONFIGURED',
          message: 'No external employee email address provided (placeholder internal address ignored).',
          recipient: 'No email address provided',
        }
      }
    }

    const masked = maskEmail(payload.email)

    if (!emailConfig.configured) {
      return {
        status: 'NOT_CONFIGURED',
        message: 'Email service is not configured in this environment.',
        recipient: masked,
      }
    }

    const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/
    if (!emailRegex.test(payload.email.trim())) {
      return {
        status: 'FAILED',
        message: `Invalid recipient email address format: "${payload.email}". Please provide a valid email address.`,
        recipient: masked,
      }
    }

    if (process.env.NODE_ENV === 'production' && isLocalhostUrl(onboardingUrl)) {
      return {
        status: 'FAILED',
        message: 'Production configuration error: PUBLIC_APP_URL is not configured with a valid public HTTPS domain. Emails to employees must not contain localhost URLs.',
        recipient: masked,
      }
    }

    const formUrlCheck = validateGoogleFormUrl()
    const rawGoogleFormUrl = formUrlCheck.valid && formUrlCheck.url ? formUrlCheck.url : null
    const hasValidGoogleForm = Boolean(rawGoogleFormUrl && !isPlaceholderGoogleFormUrl(rawGoogleFormUrl))
    const googleFormUrl = hasValidGoogleForm ? rawGoogleFormUrl : null

    const companyName = payload.companyName || 'JewelOS'
    const subject = `${companyName} Employee Onboarding Invitation - Welcome, ${payload.name}`

    const googleFormSectionText = googleFormUrl
      ? `\n\n📋 Step 1 - Official Onboarding Form (Google Form):\n${googleFormUrl}\n\nPlease submit the Google Form above before or alongside completing your portal documents.`
      : ''

    const textContent = `JewelOS Employee Onboarding Invitation\n\nDear ${payload.name},\n\nYou have been invited to complete your employee onboarding for ${companyName}.${googleFormSectionText}\n\n🔗 JewelOS Candidate Portal Link:\n${onboardingUrl}\n\n⏳ This invitation link expires on ${expiryFormatted}.\n\nInstructions: Please open the candidate portal link above to verify your phone and email, submit your identity documents (Passport Photo, Aadhaar, PAN, Bank Details), and set your account password.\n\nIf you did not expect this invitation, please contact your HR administrator.`

    const googleFormSectionHtml = googleFormUrl
      ? `
        <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; margin: 20px 0; text-align: center;">
          <p style="margin: 0 0 6px 0; font-size: 13px; font-weight: bold; color: #1e293b;">📋 Step 1: Complete Official Onboarding Form</p>
          <p style="margin: 0 0 12px 0; font-size: 12px; color: #64748b;">Please submit your candidate information in our Google Form:</p>
          <a href="${googleFormUrl}" style="background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 24px; border-radius: 6px; font-weight: bold; font-size: 13px; display: inline-block;">
            Open Employee Google Form
          </a>
        </div>
      `
      : ''

    const portalHeading = googleFormUrl ? '🔗 Step 2: JewelOS Candidate Verification Portal' : '🔗 Complete Your Employee Onboarding'

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background-color: #ffffff; color: #1e293b;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h2 style="color: #d97706; margin: 0; font-size: 22px;">JewelOS</h2>
          <p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">Employee Onboarding Invitation</p>
        </div>
        <p style="font-size: 14px; line-height: 1.5;">Dear <strong>${payload.name}</strong>,</p>
        <p style="font-size: 14px; line-height: 1.5;">You have been invited to join <strong>${companyName}</strong>. Please complete your onboarding verification and profile setup using the official link below:</p>
        ${googleFormSectionHtml}
        <div style="background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 8px; padding: 18px; margin: 20px 0; text-align: center;">
          <p style="margin: 0 0 6px 0; font-size: 14px; font-weight: bold; color: #92400e;">${portalHeading}</p>
          <p style="margin: 0 0 14px 0; font-size: 12px; color: #64748b;">Verify your phone & email with OTP, upload Aadhaar, PAN & Bank documents, and create your password:</p>
          <a href="${onboardingUrl}" style="background-color: #d97706; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 6px; font-weight: bold; font-size: 14px; display: inline-block;">
            Start Employee Onboarding
          </a>
        </div>
        <p style="font-size: 12px; color: #64748b; line-height: 1.4;">
          <strong>Portal Link:</strong> <a href="${onboardingUrl}" style="color: #d97706; word-break: break-all;">${onboardingUrl}</a>
        </p>
        <p style="font-size: 12px; color: #64748b; line-height: 1.4;">
          ⏳ <strong>Expiry:</strong> This onboarding link will expire on <strong>${expiryFormatted}</strong>.
        </p>
        <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8;">
          <p style="margin: 0;">Required steps: 1. Verify Phone & Email via OTP • 2. Upload Aadhaar, PAN & Bank documents • 3. Set Account Password.</p>
          <p style="margin: 4px 0 0;">If you did not expect this invitation, please ignore this email or contact your HR department.</p>
        </div>
      </div>
    `

    try {
      if (emailConfig.provider === 'Resend') {
        const fromAddress = process.env.EMAIL_FROM || 'JewelOS HR <onboarding@jewelos.internal>'
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [payload.email],
            subject,
            text: textContent,
            html: htmlContent,
          }),
        })

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}))
          return {
            status: 'FAILED',
            message: (errData as any)?.message || `Resend HTTP error ${response.status}`,
            recipient: masked,
          }
        }
        return {
          status: 'SENT',
          message: `Email invitation sent successfully to ${masked}.`,
          recipient: masked,
        }
      }

      if (emailConfig.provider === 'SendGrid') {
        const fromAddress = process.env.EMAIL_FROM || 'onboarding@jewelos.internal'
        const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: payload.email }] }],
            from: { email: fromAddress, name: `${companyName} HR` },
            subject,
            content: [
              { type: 'text/plain', value: textContent },
              { type: 'text/html', value: htmlContent },
            ],
          }),
        })

        if (!response.ok) {
          const errText = await response.text().catch(() => '')
          return {
            status: 'FAILED',
            message: `SendGrid HTTP error ${response.status}: ${errText.slice(0, 100)}`,
            recipient: masked,
          }
        }
        return {
          status: 'SENT',
          message: `Email invitation sent successfully to ${masked}.`,
          recipient: masked,
        }
      }

      if (emailConfig.provider === 'SMTP') {
        const port = Number(process.env.SMTP_PORT || process.env.MAIL_PORT) || 465
        const secure = port === 465 || process.env.SMTP_SECURE === 'true'
        const smtpHost = process.env.SMTP_HOST || process.env.MAIL_HOST || 'smtp.gmail.com'
        const smtpUser =
          process.env.SMTP_USER ||
          process.env.SMTP_USERNAME ||
          process.env.GMAIL_USER ||
          process.env.GMAIL_USERNAME ||
          process.env.MAIL_USERNAME ||
          process.env.EMAIL_USER ||
          ''
        const smtpPass =
          process.env.SMTP_PASS ||
          process.env.SMTP_PASSWORD ||
          process.env.GMAIL_APP_PASSWORD ||
          process.env.GMAIL_PASSWORD ||
          process.env.MAIL_PASSWORD ||
          process.env.EMAIL_PASSWORD ||
          ''

        if (!smtpUser || !smtpPass) {
          return {
            status: 'NOT_CONFIGURED',
            message: 'SMTP credentials missing (SMTP_USER or SMTP_PASSWORD).',
            recipient: masked,
          }
        }

        const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.TSX_TEST) || process.execArgv.some(a => a.includes('--test'))
        const connTimeout = isTestEnv ? 2000 : 15000
        const greetTimeout = isTestEnv ? 2000 : 10000
        const sockTimeout = isTestEnv ? 3000 : 20000

        const transportConfig: any = {
          host: smtpHost,
          port,
          secure,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
          connectionTimeout: connTimeout,
          greetingTimeout: greetTimeout,
          socketTimeout: sockTimeout,
        }

        const transporter = nodemailer.createTransport(transportConfig)
        let fromAddress = (process.env.SMTP_FROM || process.env.EMAIL_FROM || '').trim()
        if (!fromAddress || fromAddress.includes('@jewelos.internal')) {
          fromAddress = `JewelOS HR <${smtpUser}>`
        }

        const info = await transporter.sendMail({
          from: fromAddress,
          to: payload.email.trim(),
          replyTo: smtpUser,
          subject,
          text: textContent,
          html: htmlContent,
          headers: {
            'X-JewelOS-Onboarding': 'true',
            'X-Entity-Ref-ID': payload.token,
          },
        })

        if (info.rejected && info.rejected.length > 0) {
          return {
            status: 'FAILED',
            message: `Email rejected by SMTP server for recipient: ${masked}`,
            recipient: masked,
          }
        }

        return {
          status: 'SENT',
          message: `Email invitation sent successfully via SMTP to ${masked}.${info.messageId ? ` (ID: ${info.messageId})` : ''}`,
          recipient: masked,
          messageId: info.messageId,
        }
      }

      if (emailConfig.provider === 'Webhook') {
        const webhookUrl = process.env.EMAIL_WEBHOOK_URL || process.env.ONBOARDING_EMAIL_WEBHOOK!
        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: payload.email,
            subject,
            text: textContent,
            html: htmlContent,
            candidateName: payload.name,
            onboardingUrl,
            expiresAt: payload.tokenExpiresAt.toISOString(),
          }),
        })

        if (!response.ok) {
          return {
            status: 'FAILED',
            message: `Email Webhook error ${response.status}`,
            recipient: masked,
          }
        }
        return {
          status: 'SENT',
          message: `Email invitation dispatched via Webhook to ${masked}.`,
          recipient: masked,
        }
      }

      return {
        status: 'NOT_CONFIGURED',
        message: 'Email service is not configured.',
        recipient: masked,
      }
    } catch (err: any) {
      const errMsg = err?.message || String(err)
      let userFriendlyMessage = errMsg

      if (/535|invalid credentials|username and password not accepted/i.test(errMsg)) {
        userFriendlyMessage = 'SMTP authentication failed (535): Invalid username or Google App Password. Please check SMTP credentials in .env.'
      } else if (/ETIMEDOUT|timeout/i.test(errMsg)) {
        userFriendlyMessage = 'SMTP connection timed out. Please check network connectivity and SMTP host/port settings.'
      } else if (/ENOTFOUND/i.test(errMsg)) {
        userFriendlyMessage = 'SMTP host not found. Please verify SMTP_HOST.'
      } else if (/550|553/i.test(errMsg)) {
        userFriendlyMessage = `Recipient email rejected by SMTP server: ${errMsg}`
      }

      return {
        status: 'FAILED',
        message: userFriendlyMessage,
        recipient: masked,
      }
    }
  }

  /**
   * Send Email OTP verification code via configured provider
   */
  async sendEmailOtp(
    recipientEmail: string,
    candidateName: string,
    otpCode: string,
    companyName: string = 'JewelOS',
  ): Promise<DeliveryChannelResult & { messageId?: string }> {
    const masked = maskEmail(recipientEmail)

    if (!recipientEmail || !recipientEmail.trim()) {
      return {
        status: 'NOT_CONFIGURED',
        message: 'No email address provided for OTP verification.',
        recipient: 'No email address provided',
      }
    }

    const emailConfig = this.isEmailConfigured()

    if (recipientEmail.toLowerCase().endsWith('@jewelos.internal')) {
      const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.TSX_TEST) || process.execArgv.some(a => a.includes('--test'))
      if (isTestEnv || emailConfig.provider === 'Webhook') {
        return {
          status: 'SENT',
          message: `Simulated OTP email dispatched for test recipient ${masked}.`,
          recipient: masked,
        }
      }
      return {
        status: 'NOT_CONFIGURED',
        message: 'No external employee email address provided (placeholder internal address ignored).',
        recipient: 'No email address provided',
      }
    }

    const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/
    if (!emailRegex.test(recipientEmail.trim())) {
      return {
        status: 'FAILED',
        message: `Invalid recipient email address format: "${recipientEmail}". Please provide a valid email address.`,
        recipient: masked,
      }
    }

    if (!emailConfig.configured) {
      return {
        status: 'NOT_CONFIGURED',
        message: 'Email service is not configured in this environment.',
        recipient: masked,
      }
    }

    const subject = `${companyName} - Your Email Verification Code: ${otpCode}`
    const textContent = `JewelOS Email Verification Code\n\nDear ${candidateName},\n\nYour 6-digit verification code for JewelOS Employee Onboarding is:\n\n${otpCode}\n\n⏳ This code will expire in 10 minutes.\n\nPlease enter this code on the verification screen to verify your email address.\n\nIf you did not request this verification code, please ignore this email or contact your HR administrator.`

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background-color: #ffffff; color: #1e293b;">
        <div style="text-align: center; margin-bottom: 20px;">
          <h2 style="color: #d97706; margin: 0; font-size: 22px;">JewelOS</h2>
          <p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">Employee Onboarding Verification</p>
        </div>
        <p style="font-size: 14px; line-height: 1.5;">Dear <strong>${candidateName}</strong>,</p>
        <p style="font-size: 14px; line-height: 1.5;">Please use the verification code below to verify your email address for <strong>${companyName}</strong>:</p>
        <div style="background-color: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 8px; padding: 18px; margin: 24px 0; text-align: center;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1e293b; font-family: monospace;">${otpCode}</span>
          <p style="margin: 8px 0 0 0; font-size: 11px; color: #64748b;">⏳ This code expires in 10 minutes.</p>
        </div>
        <p style="font-size: 12px; color: #64748b; line-height: 1.4;">If you did not request this verification code, please ignore this email or contact your HR administrator.</p>
      </div>
    `

    try {
      if (emailConfig.provider === 'SMTP') {
        const port = Number(process.env.SMTP_PORT || process.env.MAIL_PORT) || 465
        const secure = port === 465 || process.env.SMTP_SECURE === 'true'
        const smtpHost = process.env.SMTP_HOST || process.env.MAIL_HOST || 'smtp.gmail.com'
        const smtpUser =
          process.env.SMTP_USER ||
          process.env.SMTP_USERNAME ||
          process.env.GMAIL_USER ||
          process.env.GMAIL_USERNAME ||
          process.env.MAIL_USERNAME ||
          process.env.EMAIL_USER ||
          ''
        const smtpPass =
          process.env.SMTP_PASS ||
          process.env.SMTP_PASSWORD ||
          process.env.GMAIL_APP_PASSWORD ||
          process.env.GMAIL_PASSWORD ||
          process.env.MAIL_PASSWORD ||
          process.env.EMAIL_PASSWORD ||
          ''

        if (!smtpUser || !smtpPass) {
          return {
            status: 'NOT_CONFIGURED',
            message: 'SMTP credentials missing (SMTP_USER or SMTP_PASSWORD).',
            recipient: masked,
          }
        }

        const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.TSX_TEST) || process.execArgv.some(a => a.includes('--test'))
        const connTimeout = isTestEnv ? 2000 : 15000
        const greetTimeout = isTestEnv ? 2000 : 10000
        const sockTimeout = isTestEnv ? 3000 : 20000

        const transportConfig: any = {
          host: smtpHost,
          port,
          secure,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
          connectionTimeout: connTimeout,
          greetingTimeout: greetTimeout,
          socketTimeout: sockTimeout,
        }

        const transporter = nodemailer.createTransport(transportConfig)
        let fromAddress = (process.env.SMTP_FROM || process.env.EMAIL_FROM || '').trim()
        if (!fromAddress || fromAddress.includes('@jewelos.internal')) {
          fromAddress = `JewelOS HR <${smtpUser}>`
        }

        const info = await transporter.sendMail({
          from: fromAddress,
          to: recipientEmail.trim(),
          replyTo: smtpUser,
          subject,
          text: textContent,
          html: htmlContent,
          headers: {
            'X-JewelOS-OTP': 'true',
          },
        })

        if (info.rejected && info.rejected.length > 0) {
          return {
            status: 'FAILED',
            message: `Email OTP rejected by SMTP server for recipient: ${masked}`,
            recipient: masked,
          }
        }

        return {
          status: 'SENT',
          message: `Email OTP sent successfully via SMTP to ${masked}.${info.messageId ? ` (ID: ${info.messageId})` : ''}`,
          recipient: masked,
          messageId: info.messageId,
        }
      }

      if (emailConfig.provider === 'Webhook') {
        const webhookUrl = process.env.EMAIL_WEBHOOK_URL || process.env.ONBOARDING_EMAIL_WEBHOOK!
        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: recipientEmail,
            subject,
            text: textContent,
            html: htmlContent,
            candidateName,
            otp: otpCode,
          }),
        })

        if (!response.ok) {
          return {
            status: 'FAILED',
            message: `Email Webhook error ${response.status}`,
            recipient: masked,
          }
        }
        return {
          status: 'SENT',
          message: `Email OTP dispatched via Webhook to ${masked}.`,
          recipient: masked,
        }
      }

      if (emailConfig.provider === 'Resend') {
        const fromAddress = process.env.EMAIL_FROM || 'JewelOS HR <onboarding@jewelos.internal>'
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [recipientEmail],
            subject,
            text: textContent,
            html: htmlContent,
          }),
        })

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}))
          return {
            status: 'FAILED',
            message: (errData as any)?.message || `Resend HTTP error ${response.status}`,
            recipient: masked,
          }
        }
        return {
          status: 'SENT',
          message: `Email OTP sent successfully to ${masked}.`,
          recipient: masked,
        }
      }

      return {
        status: 'NOT_CONFIGURED',
        message: 'Email service is not configured.',
        recipient: masked,
      }
    } catch (err: any) {
      const errMsg = err?.message || String(err)
      let userFriendlyMessage = errMsg

      if (/535|invalid credentials|username and password not accepted/i.test(errMsg)) {
        userFriendlyMessage = 'SMTP authentication failed (535): Invalid username or Google App Password. Please check SMTP credentials in .env.'
      } else if (/ETIMEDOUT|timeout/i.test(errMsg)) {
        userFriendlyMessage = 'SMTP connection timed out. Please check network connectivity and SMTP host/port settings.'
      } else if (/ENOTFOUND/i.test(errMsg)) {
        userFriendlyMessage = 'SMTP host not found. Please verify SMTP_HOST.'
      } else if (/550|553/i.test(errMsg)) {
        userFriendlyMessage = `Recipient email rejected by SMTP server: ${errMsg}`
      }

      return {
        status: 'FAILED',
        message: userFriendlyMessage,
        recipient: masked,
      }
    }
  }

  /**
   * Send WhatsApp invitation via configured provider
   */
  async sendWhatsAppInvitation(
    payload: InvitationDeliveryPayload,
    onboardingUrl: string,
    expiryFormatted: string,
  ): Promise<DeliveryChannelResult> {
    const masked = maskPhone(payload.phone)
    const whatsappConfig = this.isWhatsAppConfigured()

    if (!whatsappConfig.configured) {
      if (whatsappConfig.trialNotConfigured) {
        return {
          status: 'TRIAL_NOT_CONFIGURED',
          message: whatsappConfig.error || 'Twilio WhatsApp Sandbox trial credentials are not configured.',
          recipient: masked,
        }
      }
      return {
        status: whatsappConfig.paidDisabled ? 'FAILED' : 'NOT_CONFIGURED',
        message: whatsappConfig.error || 'WhatsApp service is not configured in this environment.',
        recipient: masked,
      }
    }

    // Validate Google Form URL from server-side environment
    const formUrlCheck = validateGoogleFormUrl()
    if (!formUrlCheck.configured) {
      return {
        status: 'NOT_CONFIGURED',
        message: 'Google Form URL (EMPLOYEE_GOOGLE_FORM_URL) is not configured in the environment.',
        recipient: masked,
      }
    }
    if (!formUrlCheck.valid || !formUrlCheck.url) {
      return {
        status: 'FAILED',
        message: formUrlCheck.error || 'EMPLOYEE_GOOGLE_FORM_URL must be a valid HTTPS URL.',
        recipient: masked,
      }
    }
    const googleFormUrl = isPlaceholderGoogleFormUrl(formUrlCheck.url) ? onboardingUrl : formUrlCheck.url

    const defaultCountryCode = (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || '91').trim()
    const waPhone = normalizeWhatsAppRecipient(payload.phone, defaultCountryCode)
    const maskedRecipient = maskPhone(waPhone)

    // Validate recipient phone in international E.164 format (10-15 digits)
    if (!waPhone || waPhone.length < 10 || waPhone.length > 15) {
      return {
        status: 'FAILED',
        message: `Invalid recipient phone number (${maskedRecipient}): must be a valid international E.164 phone number.`,
        recipient: maskedRecipient,
      }
    }

    // Twilio Sandbox authorized recipients verification
    if (whatsappConfig.provider === 'Twilio WhatsApp') {
      const authorizedRecipientsRaw = process.env.TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS?.trim()
      if (authorizedRecipientsRaw) {
        const authorizedNumbers = authorizedRecipientsRaw
          .split(/[,\s]+/)
          .map(s => s.replace(/\D/g, ''))
          .filter(Boolean)

        if (authorizedNumbers.length > 0 && !authorizedNumbers.includes(waPhone)) {
          return {
            status: 'SANDBOX_RECIPIENT_REQUIRED',
            message: `Twilio WhatsApp Sandbox restriction: Recipient (${maskedRecipient}) has not joined the Twilio Sandbox or is not in TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS. To receive test messages, the recipient must send your sandbox join keyword to +1 415 523 8886 on WhatsApp and be added to TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS.`,
            recipient: maskedRecipient,
          }
        }
      }
    }

    const companyName = payload.companyName || 'JewelOS'
    const messageText = `✨ *JewelOS HR Employee Onboarding Invitation*\n\n` +
      `Dear *${payload.name}*,\n\n` +
      `Welcome to *${companyName}*! Please complete your employee onboarding using the official onboarding form below:\n\n` +
      `📋 *Employee Onboarding Form (Google Form):*\n${googleFormUrl}\n\n` +
      `🔗 *JewelOS Candidate Portal Link:*\n${onboardingUrl}\n\n` +
      `⏳ *Invitation Link Expires:* ${expiryFormatted}\n\n` +
      `*Instructions to complete:*\n` +
      `1. Open the Google Form link above and submit your candidate details and profile.\n` +
      `2. Access your JewelOS Candidate Portal link to verify your contact with OTP and upload required documents.\n\n` +
      `_If you did not expect this invitation or need assistance, please contact your HR administrator._`

    try {
      if (whatsappConfig.provider === 'Meta WhatsApp Cloud API') {
        const token = (
          process.env.WHATSAPP_ACCESS_TOKEN ||
          process.env.WHATSAPP_TOKEN ||
          process.env.META_WHATSAPP_TOKEN ||
          process.env.FB_WHATSAPP_TOKEN ||
          process.env.WHATSAPP_API_KEY ||
          ''
        ).trim()

        const phoneId = (
          process.env.WHATSAPP_PHONE_NUMBER_ID ||
          process.env.WHATSAPP_PHONE_ID ||
          process.env.META_PHONE_ID ||
          process.env.WHATSAPP_NUMBER_ID ||
          ''
        ).trim()

        const version = (process.env.WHATSAPP_API_VERSION || 'v19.0').trim()
        const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim()
        const templateLang = (process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en_US').trim()

        let requestBody: Record<string, any>

        if (templateName) {
          if (templateName === 'hello_world') {
            requestBody = {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: waPhone,
              type: 'template',
              template: {
                name: 'hello_world',
                language: { code: templateLang },
              },
            }
          } else {
            // Approved business template: parameters include employee name, Google Form URL, and optional instructions
            const templateParams: Array<{ type: 'text'; text: string }> = [
              { type: 'text', text: payload.name },
              { type: 'text', text: googleFormUrl },
            ]
            if (process.env.WHATSAPP_TEMPLATE_INCLUDE_INSTRUCTIONS === 'true') {
              templateParams.push({
                type: 'text',
                text: `Please complete the Google Form and verify your profile at ${onboardingUrl} before ${expiryFormatted}.`,
              })
            }
            requestBody = {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: waPhone,
              type: 'template',
              template: {
                name: templateName,
                language: { code: templateLang },
                components: [
                  {
                    type: 'body',
                    parameters: templateParams,
                  },
                ],
              },
            }
          }
        } else {
          requestBody = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: waPhone,
            type: 'text',
            text: { preview_url: true, body: messageText },
          }
        }

        const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(requestBody),
        })

        if (!response.ok) {
          const errData = (await response.json().catch(() => ({}))) as any
          const errorCode = errData?.error?.code
          const errorSubcode = errData?.error?.error_subcode
          const errorType = errData?.error?.type
          const rawErrorMessage = errData?.error?.message || `WhatsApp API HTTP error ${response.status}`
          const rawErrorDetails = errData?.error?.error_data?.details
          const fbtraceId = errData?.error?.fbtrace_id

          // Safe diagnostic logging (NEVER logs access token or auth headers)
          console.error('[WhatsApp Service] Meta Cloud API Error:', {
            provider: 'Meta WhatsApp Cloud API',
            senderPhoneId: phoneId,
            recipientMasked: maskedRecipient,
            recipientDigitsCount: waPhone.length,
            httpStatus: response.status,
            errorCode,
            errorSubcode,
            errorType,
            errorMessage: rawErrorMessage,
            errorDetails: rawErrorDetails,
            fbtrace_id: fbtraceId,
          })

          let userGuidance: string
          if (errorCode === 131030) {
            userGuidance = `(#131030) Recipient phone number (${maskedRecipient}) is not in Meta's allowed recipient list for Test Sender ID ${phoneId}. Add and verify this recipient number in Meta Developer Portal > WhatsApp > API Setup ("To" phone numbers), or switch to a Live production WhatsApp Business number.`
          } else if (errorCode === 131047) {
            userGuidance = `(#131047) Meta 24-hour service window expired. Business-initiated messages require an approved WhatsApp message template (configured via WHATSAPP_TEMPLATE_NAME) containing employee name and Google Form URL parameters.`
          } else if (errorCode === 132000 || errorCode === 132001 || errorCode === 132005 || errorCode === 132012) {
            userGuidance = `(#${errorCode}) WhatsApp template '${templateName || ''}' is unavailable or not approved by Meta. Please configure an approved template in Meta WhatsApp Business Manager with employee name and Google Form URL parameters.`
          } else if (errorCode === 190) {
            const subcodeNote = errorSubcode === 463 ? ' / subcode 463 (expired access token)' : errorSubcode ? ` / subcode ${errorSubcode}` : ''
            userGuidance = `(#190${subcodeNote}) Meta WhatsApp Access Token is invalid or expired. Please generate a new permanent System User Token in Meta Business Manager with 'whatsapp_business_messaging' and 'whatsapp_business_management' permissions.`
          } else if (errorCode === 131031) {
            userGuidance = `(#131031) Meta WhatsApp account restriction or payment method required.`
          } else {
            userGuidance = rawErrorDetails ? `${rawErrorMessage} (${rawErrorDetails})` : rawErrorMessage
          }

          return {
            status: 'FAILED',
            message: userGuidance,
            recipient: maskedRecipient,
          }
        }

        const successData = (await response.json().catch(() => ({}))) as any
        const messageId = successData?.messages?.[0]?.id

        return {
          status: 'SENT',
          message: `WhatsApp invitation with Google Form delivered to ${maskedRecipient}.${messageId ? ` Message ID: ${messageId}` : ''}`,
          recipient: maskedRecipient,
        }
      }

      if (whatsappConfig.provider === 'Twilio WhatsApp') {
        const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim()
        const token = (process.env.TWILIO_AUTH_TOKEN || '').trim()
        const rawFrom = (process.env.TWILIO_WHATSAPP_FROM || process.env.TWILIO_FROM || '').trim()

        const strippedFrom = rawFrom.replace(/^whatsapp:/i, '').trim()
        const fromDigits = strippedFrom.replace(/\D/g, '')
        if (!fromDigits || fromDigits.length < 7 || fromDigits.length > 15) {
          return {
            status: 'FAILED',
            message: 'Invalid or unconfigured Twilio WhatsApp sender (TWILIO_WHATSAPP_FROM). Must be a valid E.164 number such as whatsapp:+14155238886.',
            recipient: maskedRecipient,
          }
        }

        // Development safeguard: Only free Twilio sandbox sender (+14155238886) is permitted
        if (fromDigits !== '14155238886') {
          return {
            status: 'FAILED',
            message: `Development safeguard active: Custom/paid WhatsApp sender number (+${fromDigits}) is disabled. Only the free Twilio WhatsApp Sandbox number (whatsapp:+14155238886) is permitted.`,
            recipient: maskedRecipient,
          }
        }

        const formattedFrom = `whatsapp:+${fromDigits}`
        const formattedTo = `whatsapp:+${waPhone}`
        const contentSid = process.env.TWILIO_CONTENT_SID?.trim()
        const statusCallbackUrl = process.env.TWILIO_STATUS_CALLBACK_URL?.trim()

        const params = new URLSearchParams()
        params.append('From', formattedFrom)
        params.append('To', formattedTo)

        if (contentSid) {
          params.append('ContentSid', contentSid)
          params.append(
            'ContentVariables',
            JSON.stringify({
              '1': payload.name,
              '2': googleFormUrl,
              '3': onboardingUrl,
              '4': expiryFormatted,
            }),
          )
        } else {
          params.append('Body', messageText)
        }

        if (statusCallbackUrl) {
          params.append('StatusCallback', statusCallbackUrl)
        }

        const authHeader = 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64')
        const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: authHeader,
          },
          body: params.toString(),
        })

        if (!response.ok) {
          const errData = (await response.json().catch(() => ({}))) as any
          const twilioCode = errData?.code
          const rawMsg = errData?.message || `Twilio HTTP error ${response.status}`

          // Safe diagnostic logging (never logs auth token or Authorization header)
          console.error('[WhatsApp Service] Twilio WhatsApp API Error:', {
            provider: 'Twilio WhatsApp Sandbox (Free Testing)',
            accountSidMasked: sid.length > 6 ? `${sid.slice(0, 4)}***${sid.slice(-4)}` : '***',
            fromSender: formattedFrom,
            recipientMasked: maskedRecipient,
            httpStatus: response.status,
            twilioErrorCode: twilioCode,
            errorMessage: rawMsg,
          })

          if (twilioCode === 63015) {
            return {
              status: 'SANDBOX_RECIPIENT_REQUIRED',
              message: `Twilio WhatsApp Sandbox Restriction (63015): Recipient (${maskedRecipient}) has not joined the Twilio WhatsApp Sandbox or opted in. The recipient must send your sandbox join keyword to +1 415 523 8886 before receiving test messages.`,
              recipient: maskedRecipient,
            }
          }

          let userGuidance: string
          if (response.status === 401 || twilioCode === 20003) {
            userGuidance = `Twilio Authentication Error (${twilioCode || 401}): Invalid TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN.`
          } else if (twilioCode === 21212 || twilioCode === 63007 || twilioCode === 21606) {
            userGuidance = `Twilio Sender Error (${twilioCode}): The configured TWILIO_WHATSAPP_FROM (${formattedFrom}) is not a valid or enabled WhatsApp sender on this Twilio account.`
          } else if (twilioCode === 63016 || twilioCode === 63024) {
            userGuidance = `Twilio WhatsApp Template Required (${twilioCode}): Outside the 24-hour customer session window, business-initiated messages require an approved WhatsApp Content Template (configure TWILIO_CONTENT_SID).`
          } else if (twilioCode === 21608 || twilioCode === 21408) {
            userGuidance = `Twilio Recipient Restriction (${twilioCode}): Trial account or regional permission restriction for recipient (${maskedRecipient}).`
          } else if (response.status === 429 || twilioCode === 20429 || twilioCode === 63018) {
            userGuidance = `Twilio Rate Limit Exceeded (${twilioCode || 429}): Too many WhatsApp message requests. Please retry after a short cooldown.`
          } else {
            userGuidance = twilioCode ? `Twilio Error (${twilioCode}): ${rawMsg}` : rawMsg
          }

          return {
            status: 'FAILED',
            message: userGuidance,
            recipient: maskedRecipient,
          }
        }

        const successData = (await response.json().catch(() => ({}))) as any
        const msgStatus = String(successData?.status || 'queued').toLowerCase()
        const msgSid = successData?.sid

        if (msgStatus === 'failed' || msgStatus === 'undelivered' || successData?.error_code) {
          return {
            status: 'FAILED',
            message: successData?.error_message || `Twilio rejected message (${successData?.error_code || msgStatus}).`,
            recipient: maskedRecipient,
          }
        }

        return {
          status: 'SENT_TO_PROVIDER',
          message: `WhatsApp invitation accepted by Twilio Sandbox (${msgStatus} — pending handset delivery) for ${maskedRecipient}.${msgSid ? ` SID: ${msgSid}` : ''}`,
          recipient: maskedRecipient,
        }
      }

      if (whatsappConfig.provider === 'Webhook') {
        const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL || process.env.ONBOARDING_WHATSAPP_WEBHOOK!

        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: waPhone,
            candidateName: payload.name,
            googleFormUrl,
            message: messageText,
            onboardingUrl,
            expiresAt: payload.tokenExpiresAt.toISOString(),
          }),
        })

        if (!response.ok) {
          return {
            status: 'FAILED',
            message: `WhatsApp Webhook error ${response.status}`,
            recipient: maskedRecipient,
          }
        }
        return {
          status: 'SENT',
          message: `WhatsApp invitation with Google Form dispatched via Webhook to ${maskedRecipient}.`,
          recipient: maskedRecipient,
        }
      }

      return {
        status: 'NOT_CONFIGURED',
        message: 'WhatsApp service is not configured.',
        recipient: maskedRecipient,
      }
    } catch (err: any) {
      return {
        status: 'FAILED',
        message: err.message || 'Failed to dispatch WhatsApp message.',
        recipient: maskedRecipient,
      }
    }
  }
}

export const onboardingNotificationService = new OnboardingNotificationService()

