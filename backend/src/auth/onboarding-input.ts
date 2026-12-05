export type ApplicantApplicationFields = {
  name: string
  email: string
  phone: string
  address: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
  employmentDetails: Record<string, string>
}

const requiredEmploymentFields: Record<string, string[]> = {
  employee: ['experience', 'skills', 'availability'],
  watchman: ['securityExperience', 'shiftPreference', 'availability'],
  manager: ['managementExperience', 'teamSize', 'availability'],
  admin: ['administrativeExperience', 'systemsExperience', 'availability'],
}

function safeText(value: unknown, maxLength: number) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text.length > 0 && text.length <= maxLength ? text : null
}

export function applicantFields(body: Record<string, unknown>, form: string): ApplicantApplicationFields | null {
  const name = safeText(body.name, 120)
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const phone = safeText(body.phone, 32)
  const address = body.address === undefined || body.address === '' ? null : safeText(body.address, 500)
  const emergencyContactName = body.emergencyContactName === undefined || body.emergencyContactName === '' ? null : safeText(body.emergencyContactName, 120)
  const emergencyContactPhone = body.emergencyContactPhone === undefined || body.emergencyContactPhone === '' ? null : safeText(body.emergencyContactPhone, 32)
  const details = (body.employmentDetails && typeof body.employmentDetails === 'object' && !Array.isArray(body.employmentDetails))
    ? body.employmentDetails as Record<string, unknown>
    : body
  const required = requiredEmploymentFields[form] ?? []
  const employmentDetails: Record<string, string> = {}
  for (const field of required) {
    const value = safeText(details[field], 500)
    if (value) employmentDetails[field] = value
  }
  const emailIsValid = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  const phoneIsValid = Boolean(phone && /^[+0-9 ()-]{7,32}$/.test(phone))
  const optionalFieldsValid = (body.address === undefined || body.address === '' || Boolean(address))
    && (body.emergencyContactName === undefined || body.emergencyContactName === '' || Boolean(emergencyContactName))
    && (body.emergencyContactPhone === undefined || body.emergencyContactPhone === '' || Boolean(emergencyContactPhone))
  if (!name || !emailIsValid || !phoneIsValid || !optionalFieldsValid
      || required.some(field => !employmentDetails[field])) return null
  return { name, email, phone: phone!, address, emergencyContactName, emergencyContactPhone, employmentDetails }
}
