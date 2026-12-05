import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import * as path from 'node:path'
import * as fs from 'node:fs/promises'
import { prisma } from '../lib/prisma'
import { onboardingService, normalizePhone, maskAccountNumber } from './onboarding.service'
import {
  onboardingNotificationService,
  normalizeWhatsAppRecipient,
  validateGoogleFormUrl,
  getEmployeeGoogleFormUrl,
} from './onboarding-notification.service'
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors/app-error'
import { DOCUMENT_SIZE_LIMITS } from './onboarding.types'
import { createOnboardingInviteSchema, checkEmailSchema, bankDetailsSchema, verifyOtpSchema, sendOtpSchema } from './onboarding.validator'
import { validateRequest } from '../common/middleware/validate'

describe('JEWELOS EMPLOYEE ONBOARDING WORKFLOW — Complete E2E Test Suite', () => {
  let testCompany: { id: string; name: string }
  let otherCompany: { id: string; name: string }
  let testDept: { id: string; name: string }
  let testDesig: { id: string; name: string }
  let createdOnboardingIds: string[] = []
  let createdEmployeeIds: string[] = []
  let origGoogleFormUrl: string | undefined
  let origWhatsappProvider: string | undefined

  before(async () => {
    origGoogleFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    origWhatsappProvider = process.env.WHATSAPP_PROVIDER
    delete process.env.WHATSAPP_PROVIDER
    process.env.EMPLOYEE_GOOGLE_FORM_URL = 'https://forms.gle/jewelos-onboarding-test'
    // Find or create test company and department
    const existingCompany = await prisma.company.findFirst({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true },
    })

    if (!existingCompany) {
      testCompany = await prisma.company.create({
        data: { name: 'Test Jewelers Onboarding Ltd', status: 'ACTIVE' },
        select: { id: true, name: true },
      })
    } else {
      testCompany = existingCompany
    }

    // Find or create other company for tenant isolation tests
    const secondCompany = await prisma.company.findFirst({
      where: { id: { not: testCompany.id }, status: 'ACTIVE' },
      select: { id: true, name: true },
    })

    if (!secondCompany) {
      otherCompany = await prisma.company.create({
        data: { name: 'Other Jewelry Corp', status: 'ACTIVE' },
        select: { id: true, name: true },
      })
    } else {
      otherCompany = secondCompany
    }

    // Find or create Department & Designation
    let dept = await prisma.department.findFirst({
      where: { companyId: testCompany.id },
      select: { id: true, name: true },
    })
    if (!dept) {
      dept = await prisma.department.create({
        data: { name: 'Manufacturing QA', companyId: testCompany.id },
        select: { id: true, name: true },
      })
    }
    testDept = dept

    let desig = await prisma.designation.findFirst({
      where: { companyId: testCompany.id },
      select: { id: true, name: true },
    })
    if (!desig) {
      desig = await prisma.designation.create({
        data: { name: 'Gemologist Quality Inspector', companyId: testCompany.id },
        select: { id: true, name: true },
      })
    }
    testDesig = desig
  })

  after(async () => {
    // Clean up created test onboarding records and employees
    if (createdOnboardingIds.length > 0) {
      await prisma.onboardingAuditLog.deleteMany({
        where: { onboardingId: { in: createdOnboardingIds } },
      })
      await prisma.onboardingOtp.deleteMany({
        where: { onboardingId: { in: createdOnboardingIds } },
      })
      await prisma.onboardingDocument.deleteMany({
        where: { onboardingId: { in: createdOnboardingIds } },
      })
      await prisma.employeeOnboarding.deleteMany({
        where: { id: { in: createdOnboardingIds } },
      })
    }

    if (createdEmployeeIds.length > 0) {
      await prisma.employee.deleteMany({
        where: { id: { in: createdEmployeeIds } },
      })
    }

    if (origGoogleFormUrl !== undefined) {
      process.env.EMPLOYEE_GOOGLE_FORM_URL = origGoogleFormUrl
    } else {
      delete process.env.EMPLOYEE_GOOGLE_FORM_URL
    }
    if (origWhatsappProvider !== undefined) {
      process.env.WHATSAPP_PROVIDER = origWhatsappProvider
    } else {
      delete process.env.WHATSAPP_PROVIDER
    }
  })

  // --------------------------------------------------------------------------
  // A. Duplicate Email Protection
  // --------------------------------------------------------------------------
  test('A. Duplicate email rejects with ConflictError (409)', async () => {
    const uniqueEmail = `onb_test_${Date.now()}@jewelos.internal`
    const phone1 = `91${Math.floor(10000000 + Math.random() * 90000000)}`
    const phone2 = `91${Math.floor(10000000 + Math.random() * 90000000)}`
    const { onboarding } = await onboardingService.createInvite({
      name: 'Rohan Sharma',
      email: uniqueEmail,
      phone: phone1,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Attempting to create another invite with the same email
    await assert.rejects(
      async () => {
        await onboardingService.createInvite({
          name: 'Rohan Duplicate',
          email: uniqueEmail,
          phone: phone2,
          departmentId: testDept.id,
          designationId: testDesig.id,
          companyId: testCompany.id,
        })
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError)
        assert.match(err.message, /already registered or has an active onboarding/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // B. Duplicate Phone Protection
  // --------------------------------------------------------------------------
  test('B. Duplicate phone rejects with ConflictError (409)', async () => {
    const uniquePhone = `91${Math.floor(10000000 + Math.random() * 90000000)}`
    const { onboarding } = await onboardingService.createInvite({
      name: 'Priya Patel',
      email: `priya_${Date.now()}@jewelos.internal`,
      phone: uniquePhone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.createInvite({
          name: 'Priya Duplicate',
          email: `priya_other_${Date.now()}@jewelos.internal`,
          phone: uniquePhone,
          departmentId: testDept.id,
          designationId: testDesig.id,
          companyId: testCompany.id,
        })
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError)
        assert.match(err.message, /already registered or has an active onboarding/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // C. Case-Insensitive Email Duplicate Check
  // --------------------------------------------------------------------------
  test('C. Duplicate email with different casing rejects with ConflictError (409)', async () => {
    const emailBase = `case_test_${Date.now()}@jewelos.internal`
    const { onboarding } = await onboardingService.createInvite({
      name: 'Case Sensitive Test',
      email: emailBase.toLowerCase(),
      phone: `92${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.createInvite({
          name: 'Case Sensitive Duplicate',
          email: emailBase.toUpperCase(),
          phone: `93${Math.floor(10000000 + Math.random() * 90000000)}`,
          departmentId: testDept.id,
          designationId: testDesig.id,
          companyId: testCompany.id,
        })
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // D. Phone Normalization Duplicate Check (+91, spaces, dashes)
  // --------------------------------------------------------------------------
  test('D. Phone normalization detects duplicate formatted numbers', async () => {
    const rawNumber = `94${Math.floor(10000000 + Math.random() * 90000000)}`
    const { onboarding } = await onboardingService.createInvite({
      name: 'Format Phone Test',
      email: `format_${Date.now()}@jewelos.internal`,
      phone: `+91 ${rawNumber.slice(0, 5)}-${rawNumber.slice(5)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    assert.equal(onboarding.normalizedPhone, rawNumber)

    await assert.rejects(
      async () => {
        await onboardingService.createInvite({
          name: 'Format Phone Duplicate',
          email: `format2_${Date.now()}@jewelos.internal`,
          phone: rawNumber,
          departmentId: testDept.id,
          designationId: testDesig.id,
          companyId: testCompany.id,
        })
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // E. Invite Onboarding Success
  // --------------------------------------------------------------------------
  test('E. Creates onboarding invitation with required fields and secure token', async () => {
    const { onboarding, token } = await onboardingService.createInvite({
      name: 'Ananya Roy',
      email: `ananya_${Date.now()}@jewelos.internal`,
      phone: `95${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
      createdBy: 'hr-manager-user',
    })
    createdOnboardingIds.push(onboarding.id)

    assert.ok(onboarding.id)
    assert.equal(onboarding.name, 'Ananya Roy')
    assert.equal(onboarding.status, 'ONBOARDING_INVITED')
    assert.equal(onboarding.verificationStatus, 'PENDING')
    assert.equal(onboarding.emailVerified, false)
    assert.equal(onboarding.phoneVerified, false)
    assert.ok(token)
    assert.ok(token.length >= 32)

    // Token hash is stored, not plaintext token
    const expectedHash = createHash('sha256').update(token).digest('hex')
    const dbRecord = await prisma.employeeOnboarding.findUnique({
      where: { id: onboarding.id },
      select: { tokenHash: true },
    })
    assert.equal(dbRecord?.tokenHash, expectedHash)
  })

  // --------------------------------------------------------------------------
  // F. Token Access
  // --------------------------------------------------------------------------
  test('F. Candidate can access onboarding details via valid token', async () => {
    const { onboarding, token } = await onboardingService.createInvite({
      name: 'Vikram Verma',
      email: `vikram_${Date.now()}@jewelos.internal`,
      phone: `96${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const retrieved = await onboardingService.getOnboardingByToken(token)
    assert.equal(retrieved.id, onboarding.id)
    assert.equal(retrieved.name, 'Vikram Verma')
  })

  // --------------------------------------------------------------------------
  // G. Expired Token Access
  // --------------------------------------------------------------------------
  test('G. Expired token rejects access', async () => {
    const { onboarding, token } = await onboardingService.createInvite({
      name: 'Expired Candidate',
      email: `expired_${Date.now()}@jewelos.internal`,
      phone: `97${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Force expiration in DB
    await prisma.employeeOnboarding.update({
      where: { id: onboarding.id },
      data: { tokenExpiresAt: new Date(Date.now() - 10000) },
    })

    await assert.rejects(
      async () => {
        await onboardingService.getOnboardingByToken(token)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /expired/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // H. Token Reuse Rejection After Hired
  // --------------------------------------------------------------------------
  test('H. Token access rejected if onboarding is already completed / HIRED', async () => {
    const { onboarding, token } = await onboardingService.createInvite({
      name: 'Hired Candidate',
      email: `hired_${Date.now()}@jewelos.internal`,
      phone: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await prisma.employeeOnboarding.update({
      where: { id: onboarding.id },
      data: { status: 'HIRED' },
    })

    await assert.rejects(
      async () => {
        await onboardingService.getOnboardingByToken(token)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /completed/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // I. Email OTP Flow
  // --------------------------------------------------------------------------
  test('I. Sends email OTP and verifies successfully', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Deepak Joshi',
      email: `deepak_${Date.now()}@jewelos.internal`,
      phone: `99${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const sendRes = await onboardingService.sendEmailOtp(onboarding.id)
    assert.equal(sendRes.cooldownSeconds, 60)

    // Inspect stored OTP hash in DB
    const otpRecord = await prisma.onboardingOtp.findFirst({
      where: { onboardingId: onboarding.id, type: 'EMAIL' },
    })
    assert.ok(otpRecord)
    assert.ok(otpRecord.otpHash)

    // Create a known OTP in DB to test verification
    const testOtp = '123456'
    const testHash = createHash('sha256').update(testOtp).digest('hex')
    await prisma.onboardingOtp.update({
      where: { id: otpRecord.id },
      data: { otpHash: testHash },
    })

    const verifyRes = await onboardingService.verifyEmailOtp(onboarding.id, testOtp)
    assert.equal(verifyRes.verified, true)

    const updated = await prisma.employeeOnboarding.findUnique({
      where: { id: onboarding.id },
      select: { emailVerified: true },
    })
    assert.equal(updated?.emailVerified, true)
  })

  // --------------------------------------------------------------------------
  // J. Wrong Email OTP Rejection
  // --------------------------------------------------------------------------
  test('J. Wrong email OTP is rejected with remaining attempts count', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Wrong OTP Test',
      email: `wrong_otp_${Date.now()}@jewelos.internal`,
      phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await onboardingService.sendEmailOtp(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.verifyEmailOtp(onboarding.id, '999999')
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /invalid otp/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // K. Expired OTP Rejection
  // --------------------------------------------------------------------------
  test('K. Expired OTP is rejected', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Expired OTP Test',
      email: `expired_otp_${Date.now()}@jewelos.internal`,
      phone: `92${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await onboardingService.sendEmailOtp(onboarding.id)

    await prisma.onboardingOtp.updateMany({
      where: { onboardingId: onboarding.id },
      data: { expiresAt: new Date(Date.now() - 5000) },
    })

    await assert.rejects(
      async () => {
        await onboardingService.verifyEmailOtp(onboarding.id, '123456')
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /expired/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // L. OTP Attempt Limit (5 attempts max)
  // --------------------------------------------------------------------------
  test('L. OTP attempt limit blocks after 5 failed attempts', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Attempt Limit Test',
      email: `limit_otp_${Date.now()}@jewelos.internal`,
      phone: `93${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await onboardingService.sendEmailOtp(onboarding.id)

    // Set attempts to 5
    await prisma.onboardingOtp.updateMany({
      where: { onboardingId: onboarding.id },
      data: { attempts: 5 },
    })

    await assert.rejects(
      async () => {
        await onboardingService.verifyEmailOtp(onboarding.id, '123456')
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /maximum otp attempts exceeded/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // M. Phone OTP Flow
  // --------------------------------------------------------------------------
  test('M. Sends phone OTP and verifies successfully', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Phone OTP Candidate',
      email: `phone_otp_${Date.now()}@jewelos.internal`,
      phone: `94${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await onboardingService.sendPhoneOtp(onboarding.id)

    const otpRecord = await prisma.onboardingOtp.findFirst({
      where: { onboardingId: onboarding.id, type: 'PHONE' },
    })
    assert.ok(otpRecord)

    const testOtp = '654321'
    await prisma.onboardingOtp.update({
      where: { id: otpRecord.id },
      data: { otpHash: createHash('sha256').update(testOtp).digest('hex') },
    })

    const verifyRes = await onboardingService.verifyPhoneOtp(onboarding.id, testOtp)
    assert.equal(verifyRes.verified, true)

    const updated = await prisma.employeeOnboarding.findUnique({
      where: { id: onboarding.id },
      select: { phoneVerified: true },
    })
    assert.equal(updated?.phoneVerified, true)
  })

  // --------------------------------------------------------------------------
  // N. Profile Edit: Email Change Resets Email Verification
  // --------------------------------------------------------------------------
  test('N. Changing email in profile resets email verification status', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Profile Change Test',
      email: `profile_orig_${Date.now()}@jewelos.internal`,
      phone: `95${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Mark email as verified
    await prisma.employeeOnboarding.update({
      where: { id: onboarding.id },
      data: { emailVerified: true, emailVerifiedAt: new Date() },
    })

    // Update email via profile
    const newEmail = `profile_new_${Date.now()}@jewelos.internal`
    await onboardingService.updateProfile({
      onboardingId: onboarding.id,
      email: newEmail,
    })

    const updated = await prisma.employeeOnboarding.findUnique({
      where: { id: onboarding.id },
      select: { email: true, emailVerified: true, emailVerifiedAt: true },
    })
    assert.equal(updated?.email, newEmail)
    assert.equal(updated?.emailVerified, false)
    assert.equal(updated?.emailVerifiedAt, null)
  })

  // --------------------------------------------------------------------------
  // O - R. Passport Photo Size Boundaries (300KB - 600KB)
  // --------------------------------------------------------------------------
  test('O. Passport Photo: 299KB (306,176 bytes) is rejected', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Size Test Candidate',
      email: `size_test_${Date.now()}@jewelos.internal`,
      phone: `96${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.uploadDocument(
          onboarding.id,
          'PASSPORT_PHOTO',
          'photo.jpg',
          306176, // 299 KB
          'image/jpeg',
          '/fake/path/photo.jpg',
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /between 300KB and 600KB/i)
        return true
      },
    )
  })

  test('P. Passport Photo: 300KB (307,200 bytes) is accepted', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Size Test Candidate P',
      email: `size_p_${Date.now()}@jewelos.internal`,
      phone: `97${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const doc = await onboardingService.uploadDocument(
      onboarding.id,
      'PASSPORT_PHOTO',
      'photo_300kb.jpg',
      307200, // exact 300 KB
      'image/jpeg',
      '/fake/path/photo_300kb.jpg',
    )
    assert.ok(doc.id)
    assert.equal(doc.version, 1)
    assert.equal(doc.isLatest, true)
  })

  test('Q. Passport Photo: 600KB (614,400 bytes) is accepted', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Size Test Candidate Q',
      email: `size_q_${Date.now()}@jewelos.internal`,
      phone: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const doc = await onboardingService.uploadDocument(
      onboarding.id,
      'PASSPORT_PHOTO',
      'photo_600kb.jpg',
      614400, // exact 600 KB
      'image/jpeg',
      '/fake/path/photo_600kb.jpg',
    )
    assert.ok(doc.id)
    assert.equal(doc.fileSize, 614400)
  })

  test('R. Passport Photo: 601KB (615,424 bytes) is rejected', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Size Test Candidate R',
      email: `size_r_${Date.now()}@jewelos.internal`,
      phone: `99${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.uploadDocument(
          onboarding.id,
          'PASSPORT_PHOTO',
          'photo_601kb.jpg',
          615424, // 601 KB
          'image/jpeg',
          '/fake/path/photo_601kb.jpg',
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // S - V. Aadhaar Document Size Boundaries (500KB - 800KB)
  // --------------------------------------------------------------------------
  test('S. Aadhaar: 499KB (510,976 bytes) is rejected', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Aadhaar Boundary Test',
      email: `aadhaar_s_${Date.now()}@jewelos.internal`,
      phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.uploadDocument(
          onboarding.id,
          'AADHAAR_FRONT',
          'aadhaar_front.jpg',
          510976, // 499 KB
          'image/jpeg',
          '/fake/path/aadhaar.jpg',
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /between 500KB and 800KB/i)
        return true
      },
    )
  })

  test('T. Aadhaar: 500KB (512,000 bytes) is accepted', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Aadhaar Boundary Test T',
      email: `aadhaar_t_${Date.now()}@jewelos.internal`,
      phone: `92${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const doc = await onboardingService.uploadDocument(
      onboarding.id,
      'AADHAAR_FRONT',
      'aadhaar_front_500.jpg',
      512000,
      'image/jpeg',
      '/fake/path/aadhaar_500.jpg',
    )
    assert.ok(doc.id)
    assert.equal(doc.fileSize, 512000)
  })

  test('U. Aadhaar: 800KB (819,200 bytes) is accepted', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Aadhaar Boundary Test U',
      email: `aadhaar_u_${Date.now()}@jewelos.internal`,
      phone: `93${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const doc = await onboardingService.uploadDocument(
      onboarding.id,
      'AADHAAR_BACK',
      'aadhaar_back_800.jpg',
      819200,
      'image/jpeg',
      '/fake/path/aadhaar_800.jpg',
    )
    assert.ok(doc.id)
    assert.equal(doc.fileSize, 819200)
  })

  test('V. Aadhaar: 801KB (820,224 bytes) is rejected', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Aadhaar Boundary Test V',
      email: `aadhaar_v_${Date.now()}@jewelos.internal`,
      phone: `94${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.uploadDocument(
          onboarding.id,
          'AADHAAR_BACK',
          'aadhaar_back_801.jpg',
          820224,
          'image/jpeg',
          '/fake/path/aadhaar_801.jpg',
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // W & X. PAN & Bank Book Boundary Validation
  // --------------------------------------------------------------------------
  test('W. PAN Front & Back enforces 500KB - 800KB bounds', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'PAN Boundary Test',
      email: `pan_${Date.now()}@jewelos.internal`,
      phone: `95${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Accepted
    const panFront = await onboardingService.uploadDocument(
      onboarding.id,
      'PAN_FRONT',
      'pan_front.jpg',
      600000,
      'image/jpeg',
      '/fake/path/pan_f.jpg',
    )
    assert.ok(panFront.id)

    // Rejected (under 500KB)
    await assert.rejects(
      async () => {
        await onboardingService.uploadDocument(
          onboarding.id,
          'PAN_BACK',
          'pan_back.jpg',
          400000,
          'image/jpeg',
          '/fake/path/pan_b.jpg',
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        return true
      },
    )
  })

  test('X. Bank Book enforces 500KB - 800KB bounds', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Bank Book Boundary Test',
      email: `bank_book_${Date.now()}@jewelos.internal`,
      phone: `96${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const bankDoc = await onboardingService.uploadDocument(
      onboarding.id,
      'BANK_BOOK',
      'bank_passbook.pdf',
      700000,
      'application/pdf',
      '/fake/path/passbook.pdf',
    )
    assert.ok(bankDoc.id)
    assert.equal(bankDoc.mimeType, 'application/pdf')
  })

  // --------------------------------------------------------------------------
  // Y & Z. Bank Details Validation & Masking
  // --------------------------------------------------------------------------
  test('Y. Bank details masks account number in responses and verifies valid IFSC', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Bank Test Candidate',
      email: `bank_test_${Date.now()}@jewelos.internal`,
      phone: `97${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const bankRes = await onboardingService.updateBankDetails({
      onboardingId: onboarding.id,
      accountHolderName: 'Bank Test Candidate',
      accountNumber: '123456789012',
      ifscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      branchName: 'MG Road Branch',
    })

    assert.equal(bankRes.maskedAccountNumber, 'XXXXXXXX9012')
    assert.equal(bankRes.ifscCode, 'HDFC0001234')

    // Mask helper check
    assert.equal(maskAccountNumber('9876543210'), 'XXXXXX3210')
  })

  test('Z. Invalid IFSC format is rejected', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'IFSC Test Candidate',
      email: `ifsc_test_${Date.now()}@jewelos.internal`,
      phone: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.updateBankDetails({
          onboardingId: onboarding.id,
          accountHolderName: 'Candidate Name',
          accountNumber: '123456789012',
          ifscCode: 'INVALID_IFSC_123',
          bankName: 'Test Bank',
          branchName: 'Test Branch',
        })
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /invalid ifsc/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // AA & AB. Submission Flow (Incomplete vs Complete)
  // --------------------------------------------------------------------------
  test('AA. Incomplete onboarding submission is rejected with clear message', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Incomplete Candidate',
      email: `incomp_${Date.now()}@jewelos.internal`,
      phone: `99${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.submitOnboarding(onboarding.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /email must be verified/i)
        return true
      },
    )
  })

  test('AB. Complete onboarding with 6 documents, OTPs, password and bank details submits successfully', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Complete Candidate',
      email: `complete_${Date.now()}@jewelos.internal`,
      phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // 1. Verify OTPs
    await prisma.employeeOnboarding.update({
      where: { id: onboarding.id },
      data: {
        emailVerified: true,
        emailVerifiedAt: new Date(),
        phoneVerified: true,
        phoneVerifiedAt: new Date(),
        status: 'CONTACT_VERIFIED',
      },
    })

    // 2. Set Password
    await onboardingService.setPassword(onboarding.id, 'SuperSecurePassword123!')

    // 3. Upload all 6 required documents
    const docConfigs = [
      { type: 'PASSPORT_PHOTO', size: 400000, name: 'photo.jpg', mime: 'image/jpeg' },
      { type: 'AADHAAR_FRONT', size: 600000, name: 'aadhaar_f.jpg', mime: 'image/jpeg' },
      { type: 'AADHAAR_BACK', size: 600000, name: 'aadhaar_b.jpg', mime: 'image/jpeg' },
      { type: 'PAN_FRONT', size: 600000, name: 'pan_f.jpg', mime: 'image/jpeg' },
      { type: 'PAN_BACK', size: 600000, name: 'pan_b.jpg', mime: 'image/jpeg' },
      { type: 'BANK_BOOK', size: 600000, name: 'bank_doc.pdf', mime: 'application/pdf' },
    ] as const

    for (const cfg of docConfigs) {
      await onboardingService.uploadDocument(
        onboarding.id,
        cfg.type,
        cfg.name,
        cfg.size,
        cfg.mime,
        `/fake/uploads/${cfg.name}`,
      )
    }

    // 4. Update Bank Details
    await onboardingService.updateBankDetails({
      onboardingId: onboarding.id,
      accountHolderName: 'Complete Candidate',
      accountNumber: '987654321012',
      ifscCode: 'SBIN0001234',
      bankName: 'State Bank of India',
      branchName: 'Main Branch',
    })

    // 5. Submit Onboarding
    const submitRes = await onboardingService.submitOnboarding(onboarding.id)
    assert.equal(submitRes.status, 'SUBMITTED')

    const dbRecord = await prisma.employeeOnboarding.findUnique({
      where: { id: onboarding.id },
      select: { status: true, submittedAt: true },
    })
    assert.equal(dbRecord?.status, 'SUBMITTED')
    assert.ok(dbRecord?.submittedAt)
  })

  // --------------------------------------------------------------------------
  // AC - AF. Document Verification, Rejection, Reupload & History Preservation
  // --------------------------------------------------------------------------
  test('AC. Manager can approve a document', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Approval Candidate',
      email: `approval_${Date.now()}@jewelos.internal`,
      phone: `92${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const doc = await onboardingService.uploadDocument(
      onboarding.id,
      'PASSPORT_PHOTO',
      'photo.jpg',
      450000,
      'image/jpeg',
      '/fake/uploads/photo.jpg',
    )

    const verifyRes = await onboardingService.verifyDocument(
      onboarding.id,
      doc.id,
      'APPROVE',
      undefined,
      'manager-user-1',
    )
    assert.equal(verifyRes.action, 'APPROVE')

    const updatedDoc = await prisma.onboardingDocument.findUnique({
      where: { id: doc.id },
      select: { status: true, verifiedById: true },
    })
    assert.equal(updatedDoc?.status, 'APPROVED')
    assert.equal(updatedDoc?.verifiedById, 'manager-user-1')
  })

  test('AD. Manager rejecting a document requires rejection reason', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Rejection Candidate',
      email: `rejection_${Date.now()}@jewelos.internal`,
      phone: `93${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const doc = await onboardingService.uploadDocument(
      onboarding.id,
      'PAN_FRONT',
      'pan.jpg',
      600000,
      'image/jpeg',
      '/fake/uploads/pan.jpg',
    )

    // Rejecting without reason should fail
    await assert.rejects(
      async () => {
        await onboardingService.verifyDocument(
          onboarding.id,
          doc.id,
          'REJECT',
          '',
          'manager-user-1',
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        return true
      },
    )

    // Rejecting with reason succeeds
    const rejectRes = await onboardingService.verifyDocument(
      onboarding.id,
      doc.id,
      'REJECT',
      'Image is blurry and corners are cropped.',
      'manager-user-1',
    )
    assert.equal(rejectRes.action, 'REJECT')

    const updatedDoc = await prisma.onboardingDocument.findUnique({
      where: { id: doc.id },
      select: { status: true, rejectionReason: true },
    })
    assert.equal(updatedDoc?.status, 'REJECTED')
    assert.equal(updatedDoc?.rejectionReason, 'Image is blurry and corners are cropped.')

    const updatedOnb = await prisma.employeeOnboarding.findUnique({
      where: { id: onboarding.id },
      select: { verificationStatus: true, status: true },
    })
    assert.equal(updatedOnb?.verificationStatus, 'REUPLOAD_REQUIRED')
    assert.equal(updatedOnb?.status, 'CORRECTION_REQUIRED')
  })

  test('AE & AF. Candidate reupload increments version, marks old version isLatest=false and preserves history', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Reupload History Candidate',
      email: `reup_${Date.now()}@jewelos.internal`,
      phone: `94${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Version 1 upload
    const docV1 = await onboardingService.uploadDocument(
      onboarding.id,
      'AADHAAR_FRONT',
      'aadhaar_v1.jpg',
      600000,
      'image/jpeg',
      '/fake/uploads/aadhaar_v1.jpg',
    )
    assert.equal(docV1.version, 1)
    assert.equal(docV1.isLatest, true)

    // Reject V1
    await onboardingService.verifyDocument(
      onboarding.id,
      docV1.id,
      'REJECT',
      'Corner cut off',
      'manager-user-1',
    )

    // Candidate re-uploads (Version 2)
    const docV2 = await onboardingService.uploadDocument(
      onboarding.id,
      'AADHAAR_FRONT',
      'aadhaar_v2.jpg',
      650000,
      'image/jpeg',
      '/fake/uploads/aadhaar_v2.jpg',
    )
    assert.equal(docV2.version, 2)
    assert.equal(docV2.isLatest, true)

    // Verify V1 is preserved with isLatest = false
    const v1Record = await prisma.onboardingDocument.findUnique({
      where: { id: docV1.id },
    })
    assert.equal(v1Record?.isLatest, false)
    assert.equal(v1Record?.version, 1)
    assert.equal(v1Record?.status, 'REJECTED')

    // Verify document history returns both versions
    const history = await onboardingService.getDocumentHistory(onboarding.id)
    const aadhaarDocs = history.filter(d => d.documentType === 'AADHAAR_FRONT')
    assert.equal(aadhaarDocs.length, 2)
  })

  // --------------------------------------------------------------------------
  // AG - AI. Final Verification & Single Employee Creation (Hire)
  // --------------------------------------------------------------------------
  test('AG. Full verification succeeds when all 6 documents are approved and contacts verified', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Verify Candidate',
      email: `verify_cand_${Date.now()}@jewelos.internal`,
      phone: `95${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Contact verified
    await prisma.employeeOnboarding.update({
      where: { id: onboarding.id },
      data: { emailVerified: true, phoneVerified: true },
    })

    // Bank details
    await onboardingService.updateBankDetails({
      onboardingId: onboarding.id,
      accountHolderName: 'Verify Candidate',
      accountNumber: '112233445566',
      ifscCode: 'ICIC0000001',
      bankName: 'ICICI Bank',
      branchName: 'Connaught Place',
    })

    // Upload & approve all 6 documents
    const docTypes = [
      'PASSPORT_PHOTO',
      'AADHAAR_FRONT',
      'AADHAAR_BACK',
      'PAN_FRONT',
      'PAN_BACK',
      'BANK_BOOK',
    ] as const

    for (const dt of docTypes) {
      const doc = await onboardingService.uploadDocument(
        onboarding.id,
        dt,
        `${dt.toLowerCase()}.jpg`,
        dt === 'PASSPORT_PHOTO' ? 400000 : 600000,
        dt === 'BANK_BOOK' ? 'application/pdf' : 'image/jpeg',
        `/fake/uploads/${dt.toLowerCase()}.jpg`,
      )
      await onboardingService.verifyDocument(
        onboarding.id,
        doc.id,
        'APPROVE',
        undefined,
        'manager-user-1',
      )
    }

    // Manager marks onboarding as VERIFIED
    const verifyRes = await onboardingService.verifyOnboarding(onboarding.id, 'manager-user-1')
    assert.equal(verifyRes.status, 'VERIFIED')

    const updated = await prisma.employeeOnboarding.findUnique({
      where: { id: onboarding.id },
      select: { verificationStatus: true, status: true },
    })
    assert.equal(updated?.verificationStatus, 'VERIFIED')
    assert.equal(updated?.status, 'VERIFIED')
  })

  test('AH & AI. Hiring creates Employee record exactly once and repeated hire is rejected', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Hire Single Candidate',
      email: `hire_single_${Date.now()}@jewelos.internal`,
      phone: `96${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Cannot hire before verification
    await assert.rejects(
      async () => {
        await onboardingService.hireEmployee({ onboardingId: onboarding.id }, 'manager-user-1')
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /verification is not complete/i)
        return true
      },
    )

    // Mark verified
    await prisma.employeeOnboarding.update({
      where: { id: onboarding.id },
      data: {
        verificationStatus: 'VERIFIED',
        status: 'VERIFIED',
      },
    })

    // First hire succeeds
    const employee = await onboardingService.hireEmployee(
      { onboardingId: onboarding.id, dateOfJoining: '2026-10-15' },
      'manager-user-1',
    )
    assert.ok(employee.id)
    createdEmployeeIds.push(employee.id)
    assert.equal(employee.name, 'Hire Single Candidate')
    assert.equal(employee.status, 'ACTIVE')
    assert.equal(employee.departmentId, testDept.id)
    assert.equal(employee.designationId, testDesig.id)

    // Onboarding status is now HIRED
    const onbAfterHire = await prisma.employeeOnboarding.findUnique({
      where: { id: onboarding.id },
      select: { status: true, employeeId: true, hiredAt: true },
    })
    assert.equal(onbAfterHire?.status, 'HIRED')
    assert.equal(onbAfterHire?.employeeId, employee.id)
    assert.ok(onbAfterHire?.hiredAt)

    // Repeated hire attempt is rejected with ConflictError
    await assert.rejects(
      async () => {
        await onboardingService.hireEmployee({ onboardingId: onboarding.id }, 'manager-user-1')
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError || err instanceof BadRequestError)
        return true
      },
    )

    // Ensure no duplicate employee was created in database
    const empCount = await prisma.employee.count({
      where: { email: onboarding.email },
    })
    assert.equal(empCount, 1)
  })

  // --------------------------------------------------------------------------
  // AJ - AL. Tenant Isolation & Security
  // --------------------------------------------------------------------------
  test('AJ. Tenant isolation: cannot access another company onboarding record', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Tenant Iso Candidate',
      email: `tenant_${Date.now()}@jewelos.internal`,
      phone: `97${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Accessing with otherCompany.id should throw NotFoundError
    await assert.rejects(
      async () => {
        await onboardingService.getOnboarding(onboarding.id, otherCompany.id)
      },
      (err: any) => {
        assert.ok(err instanceof NotFoundError)
        return true
      },
    )
  })

  test('AK. Audit trail is recorded for major actions without sensitive plaintext', async () => {
    const { onboarding } = await onboardingService.createInvite({
      name: 'Audit Candidate',
      email: `audit_${Date.now()}@jewelos.internal`,
      phone: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await onboardingService.setPassword(onboarding.id, 'SecretPass1234!')

    const auditLogs = await prisma.onboardingAuditLog.findMany({
      where: { onboardingId: onboarding.id },
    })

    const actions = auditLogs.map(l => l.action)
    assert.ok(actions.includes('ONBOARDING_CREATED'))
    assert.ok(actions.includes('ONBOARDING_PASSWORD_SET'))

    // Verify no password in details
    for (const log of auditLogs) {
      const str = JSON.stringify(log.details)
      assert.ok(!str.includes('SecretPass1234!'))
    }
  })

  test('AL. Email and Phone availability checks return correct status', async () => {
    const uniqueEmail = `avail_check_${Date.now()}@jewelos.internal`
    const uniquePhone = `99${Math.floor(10000000 + Math.random() * 90000000)}`

    // Initially available
    const check1 = await onboardingService.checkEmailAvailability(uniqueEmail, testCompany.id)
    assert.equal(check1.available, true)

    const checkP1 = await onboardingService.checkPhoneAvailability(uniquePhone, testCompany.id)
    assert.equal(checkP1.available, true)

    // Create onboarding
    const { onboarding } = await onboardingService.createInvite({
      name: 'Availability Candidate',
      email: uniqueEmail,
      phone: uniquePhone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Now unavailable
    const check2 = await onboardingService.checkEmailAvailability(uniqueEmail, testCompany.id)
    assert.equal(check2.available, false)

    const checkP2 = await onboardingService.checkPhoneAvailability(uniquePhone, testCompany.id)
    assert.equal(checkP2.available, false)
  })

  // --------------------------------------------------------------------------
  // AM - AO. Express Middleware Validation (validateRequest)
  // --------------------------------------------------------------------------
  test('AM. validateRequest(createOnboardingInviteSchema) passes for standard frontend invite payload', async () => {
    const middleware = validateRequest(createOnboardingInviteSchema)
    const req: any = {
      body: {
        name: 'Domi Candidate',
        email: 'domi@example.internal',
        phone: '2387387632',
        departmentId: testDept.id,
        designationId: testDesig.id,
      },
      query: {},
      params: {},
    }
    const res: any = {
      status: (code: number) => ({ json: (data: any) => ({ code, data }) }),
    }
    let nextCalled = false
    await middleware(req, res, () => {
      nextCalled = true
    })
    assert.equal(nextCalled, true, 'validateRequest should call next() for valid payload')
  })

  test('AN. validateRequest(createOnboardingInviteSchema) rejects missing required fields with field errors', async () => {
    const middleware = validateRequest(createOnboardingInviteSchema)
    const req: any = {
      body: {
        name: 'D',
        email: 'not-an-email',
      },
      query: {},
      params: {},
    }
    let responseStatus = 0
    let responseBody: any = null
    const res: any = {
      status: (code: number) => {
        responseStatus = code
        return {
          json: (data: any) => {
            responseBody = data
          },
        }
      },
    }
    let nextCalled = false
    await middleware(req, res, () => {
      nextCalled = true
    })
    assert.equal(nextCalled, false, 'validateRequest should not call next() for invalid payload')
    assert.equal(responseStatus, 400)
    assert.equal(responseBody?.success, false)
    assert.ok(responseBody?.errors?.length > 0)
    const errorFields = responseBody.errors.map((e: any) => e.field)
    assert.ok(errorFields.includes('name'))
    assert.ok(errorFields.includes('email'))
    assert.ok(errorFields.includes('phone'))
    assert.ok(errorFields.includes('departmentId'))
    assert.ok(errorFields.includes('designationId'))
  })

  test('AO. validateRequest(checkEmailSchema) validates query parameters', async () => {
    const middleware = validateRequest(checkEmailSchema)
    const validReq: any = {
      body: {},
      query: { email: 'test@example.com' },
      params: {},
    }
    let nextCalled = false
    await middleware(validReq, {} as any, () => {
      nextCalled = true
    })
    assert.equal(nextCalled, true)
  })

  // --------------------------------------------------------------------------
  // AP - BC. Email & WhatsApp Invitation Delivery, Token Lifecycle & Resend Suite
  // --------------------------------------------------------------------------

  test('AP. Initial onboarding invitation creates record in PENDING state and explicit send dispatches notification', async () => {
    const email = `delivery_init_${Date.now()}@jewelos.internal`
    const phone = `98${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding, token, tokenExpiresAt, delivery } = await onboardingService.createInvite({
      name: 'Priya Sharma',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    assert.ok(token, 'Raw token must be returned')
    assert.ok(tokenExpiresAt, 'Token expiry must be returned')
    assert.ok(delivery, 'Delivery status must be returned')
    assert.equal(delivery.email.status, 'PENDING')
    assert.equal(delivery.whatsapp.status, 'PENDING')
    assert.equal(onboarding.emailDeliveryStatus, 'PENDING')
    assert.equal(onboarding.whatsappDeliveryStatus, 'PENDING')
    assert.equal(onboarding.invitationSentAt, null)

    // Explicit dispatch via sendInvitation
    const sendRes = await onboardingService.sendInvitation(onboarding.id, testCompany.id, token)
    assert.ok(['SENT', 'NOT_CONFIGURED', 'FAILED'].includes(sendRes.delivery.email.status))
    assert.ok(['SENT', 'NOT_CONFIGURED', 'FAILED'].includes(sendRes.delivery.whatsapp.status))
    assert.equal(sendRes.onboarding.emailDeliveryStatus, sendRes.delivery.email.status)
    assert.equal(sendRes.onboarding.whatsappDeliveryStatus, sendRes.delivery.whatsapp.status)
    assert.ok(sendRes.onboarding.invitationSentAt)
  })

  test('AQ. Resend invitation keeps existing onboarding ID, generates new token, and refreshes expiry', async () => {
    const email = `resend_test_${Date.now()}@jewelos.internal`
    const phone = `97${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding: initialRecord, token: initialToken } = await onboardingService.createInvite({
      name: 'Rahul Verma',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(initialRecord.id)

    // Resend invitation
    const resendResult = await onboardingService.resendInvitation(initialRecord.id, testCompany.id)

    // Must be same record ID
    assert.equal(resendResult.onboarding.id, initialRecord.id, 'Resend must not create duplicate record')
    // New token must be different
    assert.notEqual(resendResult.token, initialToken, 'New token must be generated on resend')
    // Expiry refreshed
    assert.ok(resendResult.tokenExpiresAt.getTime() > Date.now() + 6 * 24 * 60 * 60 * 1000)
    // Delivery status captured
    assert.ok(resendResult.delivery)
    assert.ok(['SENT', 'NOT_CONFIGURED', 'FAILED'].includes(resendResult.delivery.email.status))
    assert.ok(['SENT', 'NOT_CONFIGURED', 'FAILED'].includes(resendResult.delivery.whatsapp.status))
  })

  test('AR & AS. Old token is invalidated on resend, while new token is active and valid', async () => {
    const email = `token_lifecycle_${Date.now()}@jewelos.internal`
    const phone = `96${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding, token: oldToken } = await onboardingService.createInvite({
      name: 'Vikram Mehta',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Verify initial token works
    const oldDetails = await onboardingService.getOnboardingByToken(oldToken)
    assert.equal(oldDetails.name, 'Vikram Mehta')

    // Resend invite
    const { token: newToken } = await onboardingService.resendInvitation(onboarding.id, testCompany.id)

    // Old token must fail (410 / token expired / invalid)
    await assert.rejects(
      async () => {
        await onboardingService.getOnboardingByToken(oldToken)
      },
      (err: any) => err.statusCode === 410 || err.message.includes('expired') || err.message.includes('invalid'),
      'Old token must be rejected after resend',
    )

    // New token must succeed
    const newDetails = await onboardingService.getOnboardingByToken(newToken)
    assert.equal(newDetails.id, onboarding.id)
    assert.equal(newDetails.name, 'Vikram Mehta')
  })

  test('AT & AU. Email & WhatsApp report NOT_CONFIGURED gracefully when provider env vars are missing', async () => {
    const envKeys = [
      'RESEND_API_KEY', 'RESEND_KEY',
      'SENDGRID_API_KEY', 'SENDGRID_KEY',
      'EMAIL_WEBHOOK_URL', 'ONBOARDING_EMAIL_WEBHOOK',
      'SMTP_HOST', 'MAIL_HOST', 'EMAIL_HOST', 'SMTP_SERVICE',
      'SMTP_USER', 'SMTP_USERNAME', 'GMAIL_USER', 'GMAIL_USERNAME', 'MAIL_USERNAME', 'EMAIL_USER',
      'SMTP_PASS', 'SMTP_PASSWORD', 'GMAIL_APP_PASSWORD', 'GMAIL_PASSWORD', 'MAIL_PASSWORD', 'EMAIL_PASSWORD',
      'WHATSAPP_TOKEN', 'META_WHATSAPP_TOKEN', 'WHATSAPP_ACCESS_TOKEN', 'FB_WHATSAPP_TOKEN', 'WHATSAPP_API_KEY',
      'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_PHONE_ID', 'META_PHONE_ID', 'WHATSAPP_NUMBER_ID',
      'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM', 'TWILIO_FROM',
      'WHATSAPP_WEBHOOK_URL', 'ONBOARDING_WHATSAPP_WEBHOOK',
    ]
    const savedEnv: Record<string, string | undefined> = {}
    for (const key of envKeys) {
      savedEnv[key] = process.env[key]
      delete process.env[key]
    }

    try {
      const email = `unconfigured_${Date.now()}@jewelos.internal`
      const phone = `95${Math.floor(10000000 + Math.random() * 90000000)}`

      const { delivery, onboarding, token } = await onboardingService.createInvite({
        name: 'Unconfigured Test',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(onboarding.id)

      assert.equal(delivery.email.status, 'PENDING')
      assert.equal(delivery.whatsapp.status, 'PENDING')
      assert.equal(onboarding.emailDeliveryStatus, 'PENDING')
      assert.equal(onboarding.whatsappDeliveryStatus, 'PENDING')

      const sendRes = await onboardingService.sendInvitation(onboarding.id, testCompany.id, token)
      assert.equal(sendRes.delivery.email.status, 'NOT_CONFIGURED')
      assert.equal(sendRes.delivery.whatsapp.status, 'NOT_CONFIGURED')
      assert.equal(sendRes.onboarding.emailDeliveryStatus, 'NOT_CONFIGURED')
      assert.equal(sendRes.onboarding.whatsappDeliveryStatus, 'NOT_CONFIGURED')
    } finally {
      for (const key of envKeys) {
        if (savedEnv[key] !== undefined) {
          process.env[key] = savedEnv[key]
        } else {
          delete process.env[key]
        }
      }
    }
  })

  test('AV & AW. Email provider simulation: success yields SENT, provider error yields FAILED without breaking onboarding', async () => {
    const originalFetch = global.fetch
    const originalWebhook = process.env.EMAIL_WEBHOOK_URL

    try {
      process.env.EMAIL_WEBHOOK_URL = 'https://email-mock.jewelos.internal/send'

      // 1. Success simulation
      global.fetch = async (url: any, _opts: any): Promise<any> => {
        if (String(url).includes('email-mock')) {
          return { ok: true, status: 200, json: async () => ({ success: true }) }
        }
        return originalFetch(url, _opts)
      }

      const email1 = `email_sent_${Date.now()}@jewelos.internal`
      const phone1 = `94${Math.floor(10000000 + Math.random() * 90000000)}`

      const res1 = await onboardingService.createInvite({
        name: 'Email Success Candidate',
        email: email1,
        phone: phone1,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(res1.onboarding.id)
      assert.equal(res1.delivery.email.status, 'PENDING')

      const send1 = await onboardingService.sendInvitation(res1.onboarding.id, testCompany.id, res1.token)
      assert.equal(send1.delivery.email.status, 'SENT')
      assert.equal(send1.onboarding.emailDeliveryStatus, 'SENT')

      // 2. Failure simulation
      global.fetch = async (url: any, _opts: any): Promise<any> => {
        if (String(url).includes('email-mock')) {
          return { ok: false, status: 500, statusText: 'Internal Server Error' }
        }
        return originalFetch(url, _opts)
      }

      const email2 = `email_fail_${Date.now()}@jewelos.internal`
      const phone2 = `93${Math.floor(10000000 + Math.random() * 90000000)}`

      const res2 = await onboardingService.createInvite({
        name: 'Email Fail Candidate',
        email: email2,
        phone: phone2,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(res2.onboarding.id)
      assert.equal(res2.delivery.email.status, 'PENDING')

      const send2 = await onboardingService.sendInvitation(res2.onboarding.id, testCompany.id, res2.token)
      assert.equal(send2.delivery.email.status, 'FAILED')
      assert.equal(send2.onboarding.emailDeliveryStatus, 'FAILED')
      assert.ok(send2.onboarding.id, 'Onboarding record must still be created even if email provider fails')
    } finally {
      global.fetch = originalFetch
      if (originalWebhook) process.env.EMAIL_WEBHOOK_URL = originalWebhook
      else delete process.env.EMAIL_WEBHOOK_URL
    }
  })

  test('AX & AY. WhatsApp provider simulation: success yields SENT, error yields FAILED without breaking onboarding', async () => {
    const originalFetch = globalThis.fetch
    const originalWebhook = process.env.WHATSAPP_WEBHOOK_URL

    const waKeys = [
      'WHATSAPP_TOKEN', 'META_WHATSAPP_TOKEN', 'WHATSAPP_ACCESS_TOKEN', 'FB_WHATSAPP_TOKEN', 'WHATSAPP_API_KEY',
      'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_PHONE_ID', 'META_PHONE_ID', 'WHATSAPP_NUMBER_ID',
      'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM', 'TWILIO_FROM',
    ]
    const savedWaEnv: Record<string, string | undefined> = {}
    for (const key of waKeys) {
      savedWaEnv[key] = process.env[key]
      delete process.env[key]
    }

    try {
      process.env.WHATSAPP_WEBHOOK_URL = 'https://wa-mock.jewelos.internal/send'

      // 1. Success simulation
      const mockSuccessFetch = async (url: any, _opts: any): Promise<any> => {
        if (String(url).includes('wa-mock')) {
          return { ok: true, status: 200, json: async () => ({ success: true }) }
        }
        return originalFetch(url, _opts)
      }
      globalThis.fetch = mockSuccessFetch
      global.fetch = mockSuccessFetch

      const email1 = `wa_sent_${Date.now()}@jewelos.internal`
      const phone1 = `92${Math.floor(10000000 + Math.random() * 90000000)}`

      const res1 = await onboardingService.createInvite({
        name: 'WhatsApp Success Candidate',
        email: email1,
        phone: phone1,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(res1.onboarding.id)
      assert.equal(res1.delivery.whatsapp.status, 'PENDING')

      const send1 = await onboardingService.sendInvitation(res1.onboarding.id, testCompany.id, res1.token)
      assert.equal(send1.delivery.whatsapp.status, 'SENT')
      assert.equal(send1.onboarding.whatsappDeliveryStatus, 'SENT')

      // 2. Failure simulation
      const mockFailFetch = async (url: any, _opts: any): Promise<any> => {
        if (String(url).includes('wa-mock')) {
          return { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid phone' } }) }
        }
        return originalFetch(url, _opts)
      }
      globalThis.fetch = mockFailFetch
      global.fetch = mockFailFetch

      const email2 = `wa_fail_${Date.now()}@jewelos.internal`
      const phone2 = `91${Math.floor(10000000 + Math.random() * 90000000)}`

      const res2 = await onboardingService.createInvite({
        name: 'WhatsApp Fail Candidate',
        email: email2,
        phone: phone2,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(res2.onboarding.id)
      assert.equal(res2.delivery.whatsapp.status, 'PENDING')

      const send2 = await onboardingService.sendInvitation(res2.onboarding.id, testCompany.id, res2.token)
      assert.equal(send2.delivery.whatsapp.status, 'FAILED')
      assert.equal(send2.onboarding.whatsappDeliveryStatus, 'FAILED')
      assert.ok(send2.onboarding.id, 'Onboarding record must still be created even if WhatsApp provider fails')
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (originalWebhook) process.env.WHATSAPP_WEBHOOK_URL = originalWebhook
      else delete process.env.WHATSAPP_WEBHOOK_URL
      for (const key of waKeys) {
        if (savedWaEnv[key] !== undefined) process.env[key] = savedWaEnv[key]
        else delete process.env[key]
      }
    }
  })

  test('AZ. Independent delivery channel reporting: Email SENT while WhatsApp NOT_CONFIGURED', async () => {
    const originalFetch = globalThis.fetch
    const originalEmailWebhook = process.env.EMAIL_WEBHOOK_URL
    const originalWaWebhook = process.env.WHATSAPP_WEBHOOK_URL

    const waKeys = [
      'WHATSAPP_TOKEN', 'META_WHATSAPP_TOKEN', 'WHATSAPP_ACCESS_TOKEN', 'FB_WHATSAPP_TOKEN', 'WHATSAPP_API_KEY',
      'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_PHONE_ID', 'META_PHONE_ID', 'WHATSAPP_NUMBER_ID',
      'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM', 'TWILIO_FROM',
      'WHATSAPP_WEBHOOK_URL', 'ONBOARDING_WHATSAPP_WEBHOOK',
    ]
    const savedWaEnv: Record<string, string | undefined> = {}
    for (const key of waKeys) {
      savedWaEnv[key] = process.env[key]
      delete process.env[key]
    }

    try {
      process.env.EMAIL_WEBHOOK_URL = 'https://email-mock.jewelos.internal/send'

      const mockEmailFetch = async (url: any, _opts: any): Promise<any> => {
        if (String(url).includes('email-mock')) {
          return { ok: true, status: 200, json: async () => ({ success: true }) }
        }
        return originalFetch(url, _opts)
      }
      globalThis.fetch = mockEmailFetch
      global.fetch = mockEmailFetch

      const email = `indep_${Date.now()}@jewelos.internal`
      const phone = `90${Math.floor(10000000 + Math.random() * 90000000)}`

      const res = await onboardingService.createInvite({
        name: 'Independent Status Candidate',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(res.onboarding.id)
      assert.equal(res.delivery.email.status, 'PENDING')
      assert.equal(res.delivery.whatsapp.status, 'PENDING')

      const sendRes = await onboardingService.sendInvitation(res.onboarding.id, testCompany.id, res.token)
      assert.equal(sendRes.delivery.email.status, 'SENT')
      assert.equal(sendRes.delivery.whatsapp.status, 'NOT_CONFIGURED')
      assert.equal(sendRes.onboarding.emailDeliveryStatus, 'SENT')
      assert.equal(sendRes.onboarding.whatsappDeliveryStatus, 'NOT_CONFIGURED')
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (originalEmailWebhook) process.env.EMAIL_WEBHOOK_URL = originalEmailWebhook
      else delete process.env.EMAIL_WEBHOOK_URL
      for (const key of waKeys) {
        if (savedWaEnv[key] !== undefined) process.env[key] = savedWaEnv[key]
        else delete process.env[key]
      }
    }
  })

  test('BA. Resend invitation is rejected if employee is already HIRED', async () => {
    const email = `hired_resend_${Date.now()}@jewelos.internal`
    const phone = `89${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding } = await onboardingService.createInvite({
      name: 'Hired Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Mark as HIRED in db
    await prisma.employeeOnboarding.update({
      where: { id: onboarding.id },
      data: { status: 'HIRED' },
    })

    await assert.rejects(
      async () => {
        await onboardingService.resendInvitation(onboarding.id, testCompany.id)
      },
      (err: any) => err instanceof ConflictError && err.message.includes('already hired'),
      'Resend must be rejected for HIRED employee',
    )
  })

  test('BB. Cross-company resend is rejected (Tenant Isolation)', async () => {
    const email = `cross_company_${Date.now()}@jewelos.internal`
    const phone = `88${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding } = await onboardingService.createInvite({
      name: 'Tenant Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Attempt to resend with other company's ID
    await assert.rejects(
      async () => {
        await onboardingService.resendInvitation(onboarding.id, otherCompany.id)
      },
      (err: any) => err instanceof NotFoundError,
      'Cross-company resend must return NotFoundError',
    )
  })

  test('BC. Security: Audit logs and notification responses never expose secrets, passwords, or raw tokens', async () => {
    const email = `security_check_${Date.now()}@jewelos.internal`
    const phone = `87${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding } = await onboardingService.createInvite({
      name: 'Security Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const resendRes = await onboardingService.resendInvitation(onboarding.id, testCompany.id)

    // Inspect all audit logs for this onboarding
    const logs = await prisma.onboardingAuditLog.findMany({
      where: { onboardingId: onboarding.id },
    })

    for (const log of logs) {
      const serialized = JSON.stringify(log)
      assert.ok(!serialized.includes(resendRes.token), 'Raw token must not appear in audit logs')
      assert.ok(!serialized.includes('SMTP_PASS'), 'SMTP password must not appear in logs')
      assert.ok(!serialized.includes('API_KEY'), 'API keys must not appear in logs')
    }
  })

  // --------------------------------------------------------------------------
  // BD - BG. Bank Details Isolation & Masking Tests
  // --------------------------------------------------------------------------
  test('BD. New onboarding candidate getOnboardingByToken returns null bankDetails and hasBankDetails=false', async () => {
    const email = `bank_iso_${Date.now()}@jewelos.internal`
    const phone = `86${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding, token } = await onboardingService.createInvite({
      name: 'Fresh Bank Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    const candidateRecord = await onboardingService.getOnboardingByToken(token)
    assert.equal(candidateRecord.bankDetails, null, 'New onboarding must start with null bankDetails')
    assert.equal((candidateRecord as any).hasBankDetails, undefined)
  })

  test('BE. Bank account number must be entered and confirmed manually with valid IFSC', async () => {
    const email = `bank_conf_${Date.now()}@jewelos.internal`
    const phone = `85${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding, token } = await onboardingService.createInvite({
      name: 'Bank Validation Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    // Valid IFSC & matching account numbers saves successfully
    const saveResult = await onboardingService.updateBankDetails({
      onboardingId: onboarding.id,
      accountHolderName: 'Candidate Real Name',
      accountNumber: '98765432101234',
      ifscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      branchName: 'Koramangala Branch',
    })

    assert.equal(saveResult.accountHolderName, 'Candidate Real Name')
    assert.equal(saveResult.ifscCode, 'HDFC0001234')
    assert.equal(saveResult.maskedAccountNumber, maskAccountNumber('98765432101234'))
    assert.equal((saveResult as any).accountNumber, undefined, 'Full account number must not be exposed in return')

    // Fetch by token to verify restored values
    const restored = await onboardingService.getOnboardingByToken(token)
    assert.ok(restored.bankDetails)
    const bd = restored.bankDetails as any
    assert.equal(bd.accountHolderName, 'Candidate Real Name')
    assert.equal(bd.ifscCode, 'HDFC0001234')
    assert.equal(bd.bankName, 'HDFC Bank')
    assert.equal(bd.branchName, 'Koramangala Branch')
    assert.equal(bd.accountNumber, undefined, 'Plaintext account number must not be exposed in candidate fetch')
  })

  test('BF. Invalid IFSC code format is rejected on updateBankDetails', async () => {
    const email = `bank_ifsc_${Date.now()}@jewelos.internal`
    const phone = `84${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding } = await onboardingService.createInvite({
      name: 'IFSC Test Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.updateBankDetails({
          onboardingId: onboarding.id,
          accountHolderName: 'Candidate Name',
          accountNumber: '123456789012',
          ifscCode: 'INVALID_IFSC_123',
          bankName: 'Test Bank',
          branchName: 'Test Branch',
        })
      },
      (err: any) => err instanceof BadRequestError && /invalid ifsc/i.test(err.message),
    )
  })

  // --------------------------------------------------------------------------
  // BH - BI. Notification Service Provider Detection & Delivery
  // --------------------------------------------------------------------------
  test('BH. SMTP configuration detection and dispatch verification', async () => {
    const originalHost = process.env.SMTP_HOST
    const originalUser = process.env.SMTP_USER
    const originalPass = process.env.SMTP_PASSWORD

    try {
      process.env.SMTP_HOST = 'smtp.example.com'
      process.env.SMTP_USER = 'hr@example.com'
      process.env.SMTP_PASSWORD = 'super-secret-password'
      delete process.env.RESEND_API_KEY
      delete process.env.SENDGRID_API_KEY
      delete process.env.EMAIL_WEBHOOK_URL

      const isConfigured = onboardingNotificationService.isEmailConfigured()
      assert.equal(isConfigured.configured, true)
      assert.equal(isConfigured.provider, 'SMTP')
    } finally {
      if (originalHost) process.env.SMTP_HOST = originalHost
      else delete process.env.SMTP_HOST
      if (originalUser) process.env.SMTP_USER = originalUser
      else delete process.env.SMTP_USER
      if (originalPass) process.env.SMTP_PASSWORD = originalPass
      else delete process.env.SMTP_PASSWORD
    }
  })

  test('BI. Meta WhatsApp Cloud API configuration detection with WHATSAPP_ACCESS_TOKEN', async () => {
    const originalToken = process.env.WHATSAPP_ACCESS_TOKEN
    const originalPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_access_token_123'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '9876543210'
      delete process.env.TWILIO_ACCOUNT_SID
      delete process.env.WHATSAPP_WEBHOOK_URL

      const isConfigured = onboardingNotificationService.isWhatsAppConfigured()
      assert.equal(isConfigured.configured, true)
      assert.equal(isConfigured.provider, 'Meta WhatsApp Cloud API')
    } finally {
      if (originalToken) process.env.WHATSAPP_ACCESS_TOKEN = originalToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (originalPhoneId) process.env.WHATSAPP_PHONE_NUMBER_ID = originalPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  test('BJ. Comprehensive env alias detection for Gmail, Meta WhatsApp, and Webhooks', async () => {
    // Test Gmail App Password detection
    const origGmailUser = process.env.GMAIL_USER
    const origGmailPass = process.env.GMAIL_APP_PASSWORD
    try {
      process.env.GMAIL_USER = 'hr-jewelos@gmail.com'
      process.env.GMAIL_APP_PASSWORD = 'abcd efgh ijkl mnop'
      delete process.env.SMTP_HOST
      delete process.env.SMTP_USER
      delete process.env.SMTP_PASSWORD
      delete process.env.RESEND_API_KEY
      delete process.env.SENDGRID_API_KEY
      delete process.env.EMAIL_WEBHOOK_URL

      const isConfigured = onboardingNotificationService.isEmailConfigured()
      assert.equal(isConfigured.configured, true)
      assert.equal(isConfigured.provider, 'SMTP')
    } finally {
      if (origGmailUser) process.env.GMAIL_USER = origGmailUser
      else delete process.env.GMAIL_USER
      if (origGmailPass) process.env.GMAIL_APP_PASSWORD = origGmailPass
      else delete process.env.GMAIL_APP_PASSWORD
    }

    // Test Meta WhatsApp Phone ID alias detection
    const origMetaToken = process.env.META_WHATSAPP_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_ID
    try {
      process.env.META_WHATSAPP_TOKEN = 'EAABtestMetaToken'
      process.env.WHATSAPP_PHONE_ID = '10987654321'
      delete process.env.WHATSAPP_TOKEN
      delete process.env.WHATSAPP_PHONE_NUMBER_ID
      delete process.env.TWILIO_ACCOUNT_SID
      delete process.env.WHATSAPP_WEBHOOK_URL

      const isConfigured = onboardingNotificationService.isWhatsAppConfigured()
      assert.equal(isConfigured.configured, true)
      assert.equal(isConfigured.provider, 'Meta WhatsApp Cloud API')
    } finally {
      if (origMetaToken) process.env.META_WHATSAPP_TOKEN = origMetaToken
      else delete process.env.META_WHATSAPP_TOKEN
      if (origPhoneId) process.env.WHATSAPP_PHONE_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_ID
    }
  })

  test('BK. Provider real response status propagation to API and DB on invite & resend', async () => {
    const originalFetch = global.fetch
    try {
      process.env.EMAIL_WEBHOOK_URL = 'https://mock.email/send'
      process.env.WHATSAPP_WEBHOOK_URL = 'https://mock.wa/send'

      global.fetch = async (url: any, _opts: any): Promise<any> => {
        return { ok: true, status: 200, json: async () => ({ success: true, messageId: 'msg_123' }) }
      }

      const email = `prov_succ_${Date.now()}@jewelos.internal`
      const phone = `83${Math.floor(10000000 + Math.random() * 90000000)}`

      const inviteRes = await onboardingService.createInvite({
        name: 'Provider Success Candidate',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(inviteRes.onboarding.id)

      assert.equal(inviteRes.delivery.email.status, 'PENDING')
      assert.equal(inviteRes.delivery.whatsapp.status, 'PENDING')
      assert.equal(inviteRes.onboarding.emailDeliveryStatus, 'PENDING')
      assert.equal(inviteRes.onboarding.whatsappDeliveryStatus, 'PENDING')
      assert.equal(inviteRes.onboarding.invitationSentAt, null)

      // Verify explicit send captures real provider delivery SENT
      const sendRes = await onboardingService.sendInvitation(inviteRes.onboarding.id, testCompany.id)
      assert.equal(sendRes.delivery.email.status, 'SENT')
      assert.equal(sendRes.delivery.whatsapp.status, 'SENT')
      assert.equal(sendRes.onboarding.emailDeliveryStatus, 'SENT')
      assert.equal(sendRes.onboarding.whatsappDeliveryStatus, 'SENT')
      assert.ok(sendRes.onboarding.invitationSentAt)

      // Verify resend also captures real provider delivery SENT
      // Wait for cooldown or clear audit logs for test
      await prisma.onboardingAuditLog.deleteMany({
        where: { onboardingId: inviteRes.onboarding.id },
      })
      const resendRes = await onboardingService.resendInvitation(inviteRes.onboarding.id, testCompany.id)
      assert.equal(resendRes.delivery.email.status, 'SENT')
      assert.equal(resendRes.delivery.whatsapp.status, 'SENT')
      assert.equal(resendRes.onboarding.emailDeliveryStatus, 'SENT')
      assert.equal(resendRes.onboarding.whatsappDeliveryStatus, 'SENT')
    } finally {
      global.fetch = originalFetch
      delete process.env.EMAIL_WEBHOOK_URL
      delete process.env.WHATSAPP_WEBHOOK_URL
    }
  })

  test('BL. retryEmailDelivery reuses valid client token and dispatches email independently', async () => {
    const originalFetch = global.fetch
    try {
      process.env.EMAIL_WEBHOOK_URL = 'https://mock.email/send'
      global.fetch = async (): Promise<any> => ({
        ok: true,
        status: 200,
        json: async () => ({ success: true, id: 'email_retry_1' }),
      })

      const email = `email_retry_${Date.now()}@jewelos.internal`
      const phone = `84${Math.floor(10000000 + Math.random() * 90000000)}`

      const invite = await onboardingService.createInvite({
        name: 'Retry Email Candidate',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(invite.onboarding.id)

      // Retry email with client token preserved
      const retryResult = await onboardingService.retryEmailDelivery(
        invite.onboarding.id,
        testCompany.id,
        invite.token,
      )

      assert.equal(retryResult.token, invite.token, 'Client token should be preserved')
      assert.equal(retryResult.delivery.status, 'SENT')
      assert.equal(retryResult.onboarding.emailDeliveryStatus, 'SENT')

      // Immediate second retry within 15s should throw TooManyRequestsError
      await assert.rejects(
        async () => {
          await onboardingService.retryEmailDelivery(invite.onboarding.id, testCompany.id, invite.token)
        },
        (err: any) => {
          assert.equal(err.statusCode, 429)
          assert.ok(err.retryAfterSeconds > 0)
          return true
        },
      )
    } finally {
      global.fetch = originalFetch
      delete process.env.EMAIL_WEBHOOK_URL
    }
  })

  test('BM. retryWhatsAppDelivery reuses valid client token and dispatches WhatsApp independently', async () => {
    const originalFetch = global.fetch
    try {
      process.env.WHATSAPP_WEBHOOK_URL = 'https://mock.wa/send'
      global.fetch = async (): Promise<any> => ({
        ok: true,
        status: 200,
        json: async () => ({ success: true, id: 'wa_retry_1' }),
      })

      const email = `wa_retry_${Date.now()}@jewelos.internal`
      const phone = `85${Math.floor(10000000 + Math.random() * 90000000)}`

      const invite = await onboardingService.createInvite({
        name: 'Retry WhatsApp Candidate',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(invite.onboarding.id)

      // Retry WhatsApp with client token preserved
      const retryResult = await onboardingService.retryWhatsAppDelivery(
        invite.onboarding.id,
        testCompany.id,
        invite.token,
      )

      assert.equal(retryResult.token, invite.token, 'Client token should be preserved')
      assert.equal(retryResult.delivery.status, 'SENT')
      assert.equal(retryResult.onboarding.whatsappDeliveryStatus, 'SENT')

      // Immediate second retry within 15s should throw TooManyRequestsError
      await assert.rejects(
        async () => {
          await onboardingService.retryWhatsAppDelivery(invite.onboarding.id, testCompany.id, invite.token)
        },
        (err: any) => {
          assert.equal(err.statusCode, 429)
          assert.ok(err.retryAfterSeconds > 0)
          return true
        },
      )
    } finally {
      global.fetch = originalFetch
      delete process.env.WHATSAPP_WEBHOOK_URL
    }
  })

  test('BN. resendInvitation enforces 30s consecutive cooldown rate limit', async () => {
    const email = `resend_cd_${Date.now()}@jewelos.internal`
    const phone = `86${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Cooldown Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    // First resend succeeds
    const resend1 = await onboardingService.resendInvitation(invite.onboarding.id, testCompany.id)
    assert.ok(resend1.token)

    // Immediate second resend throws TooManyRequestsError (429)
    await assert.rejects(
      async () => {
        await onboardingService.resendInvitation(invite.onboarding.id, testCompany.id)
      },
      (err: any) => {
        assert.equal(err.statusCode, 429)
        assert.ok(err.retryAfterSeconds > 0)
        assert.ok(err.message.includes('Please wait'))
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // BO - BS. WhatsApp Normalization, Meta Diagnostics & Error Reporting Suite
  // --------------------------------------------------------------------------
  test('BO. normalizeWhatsAppRecipient correctly normalizes Indian and international phone numbers without duplicating country codes', () => {
    // 10-digit Indian number
    assert.equal(normalizeWhatsAppRecipient('9876543210'), '919876543210')
    // Formatted Indian number with +91
    assert.equal(normalizeWhatsAppRecipient('+91 98765 43210'), '919876543210')
    // Indian number with 91 prefix without plus
    assert.equal(normalizeWhatsAppRecipient('919876543210'), '919876543210')
    // Indian number with leading 0
    assert.equal(normalizeWhatsAppRecipient('09876543210'), '919876543210')
    // Indian number with leading 0091
    assert.equal(normalizeWhatsAppRecipient('00919876543210'), '919876543210')
    // US number
    assert.equal(normalizeWhatsAppRecipient('+1 (555) 642-9745'), '15556429745')
    // UK number
    assert.equal(normalizeWhatsAppRecipient('+44 7911 123456'), '447911123456')
    // UAE number
    assert.equal(normalizeWhatsAppRecipient('+971 50 123 4567'), '971501234567')
    // Empty
    assert.equal(normalizeWhatsAppRecipient(''), '')
  })

  test('BP. Meta WhatsApp Cloud API (#131030) recipient not in allowed list returns actionable error without marking SENT', async () => {
    const originalFetch = globalThis.fetch
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_access_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'
      delete process.env.TWILIO_ACCOUNT_SID
      delete process.env.WHATSAPP_WEBHOOK_URL

      // Mock Meta Graph API returning #131030 error
      const mockMetaErrorFetch = async (url: any, opts: any): Promise<any> => {
        if (String(url).includes('graph.facebook.com')) {
          assert.equal(opts.method, 'POST')
          assert.ok(opts.headers.Authorization.includes('test_access_token'))
          return {
            ok: false,
            status: 400,
            json: async () => ({
              error: {
                message: '(#131030) Recipient phone number not in allowed list',
                code: 131030,
                type: 'OAuthException',
                error_data: {
                  messaging_product: 'whatsapp',
                  details: 'Recipient phone number not in allowed list: Add recipient phone number to recipient list and try again.',
                },
                fbtrace_id: 'AZtestTrace123',
              },
            }),
          }
        }
        return originalFetch(url, opts)
      }
      globalThis.fetch = mockMetaErrorFetch
      global.fetch = mockMetaErrorFetch

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Restricted Candidate',
          email: 'test@jewelos.internal',
          phone: '9876543210',
          token: 'raw_test_token',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5173/onboarding/raw_test_token',
        '10 Oct 2026',
      )

      assert.equal(result.status, 'FAILED', 'Status must be FAILED, never SENT')
      assert.ok(result.message?.includes('131030'), 'Message must contain Meta error code 131030')
      assert.ok(result.message?.includes('allowed recipient list'), 'Message must provide clear guidance')
      assert.ok(result.message?.includes('1439923842526537'), 'Message should indicate test sender ID')
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (origWaToken) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  test('BQ. Meta WhatsApp Cloud API (#131047) 24-hour service window error returns descriptive guidance', async () => {
    const originalFetch = globalThis.fetch
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_access_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'
      delete process.env.TWILIO_ACCOUNT_SID
      delete process.env.WHATSAPP_WEBHOOK_URL

      const mockMetaWindowErrorFetch = async (url: any, opts: any): Promise<any> => {
        if (String(url).includes('graph.facebook.com')) {
          return {
            ok: false,
            status: 400,
            json: async () => ({
              error: {
                message: '(#131047) Re-engagement message: Message failed to send because more than 24 hours have passed.',
                code: 131047,
                type: 'OAuthException',
                fbtrace_id: 'AZtestTrace456',
              },
            }),
          }
        }
        return originalFetch(url, opts)
      }
      globalThis.fetch = mockMetaWindowErrorFetch
      global.fetch = mockMetaWindowErrorFetch

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Window Candidate',
          email: 'test@jewelos.internal',
          phone: '9876543210',
          token: 'raw_test_token',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5173/onboarding/raw_test_token',
        '10 Oct 2026',
      )

      assert.equal(result.status, 'FAILED')
      assert.ok(result.message?.includes('131047'))
      assert.ok(result.message?.includes('24-hour'))
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (origWaToken) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  test('BR. Meta WhatsApp Cloud API (#190) invalid token returns descriptive guidance', async () => {
    const originalFetch = globalThis.fetch
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      process.env.WHATSAPP_ACCESS_TOKEN = 'expired_access_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'
      delete process.env.TWILIO_ACCOUNT_SID
      delete process.env.WHATSAPP_WEBHOOK_URL

      const mockMetaAuthErrorFetch = async (url: any, opts: any): Promise<any> => {
        if (String(url).includes('graph.facebook.com')) {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              error: {
                message: 'Invalid OAuth access token - Cannot parse access token',
                code: 190,
                type: 'OAuthException',
                fbtrace_id: 'AZtestTrace789',
              },
            }),
          }
        }
        return originalFetch(url, opts)
      }
      globalThis.fetch = mockMetaAuthErrorFetch
      global.fetch = mockMetaAuthErrorFetch

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Auth Candidate',
          email: 'test@jewelos.internal',
          phone: '9876543210',
          token: 'raw_test_token',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5173/onboarding/raw_test_token',
        '10 Oct 2026',
      )

      assert.equal(result.status, 'FAILED')
      assert.ok(result.message?.includes('190'))
      assert.ok(result.message?.includes('Access Token is invalid or expired'))
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (origWaToken) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  test('BS. retryWhatsAppDelivery properly propagates Meta error details to DB audit logs and UI response', async () => {
    const originalFetch = globalThis.fetch
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'
      delete process.env.TWILIO_ACCOUNT_SID
      delete process.env.WHATSAPP_WEBHOOK_URL

      // Mock Meta returning #131030 error
      const mockFetch = async (url: any, opts: any): Promise<any> => {
        if (String(url).includes('graph.facebook.com')) {
          return {
            ok: false,
            status: 400,
            json: async () => ({
              error: {
                message: '(#131030) Recipient phone number not in allowed list',
                code: 131030,
                type: 'OAuthException',
                error_data: { details: 'Add recipient phone number to recipient list' },
              },
            }),
          }
        }
        return originalFetch(url, opts)
      }
      globalThis.fetch = mockFetch
      global.fetch = mockFetch

      const email = `wa_retry_diag_${Date.now()}@jewelos.internal`
      const phone = `82${Math.floor(10000000 + Math.random() * 90000000)}`

      const invite = await onboardingService.createInvite({
        name: 'Diag Candidate',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(invite.onboarding.id)

      const retryRes = await onboardingService.retryWhatsAppDelivery(invite.onboarding.id, testCompany.id, invite.token)

      assert.equal(retryRes.delivery.status, 'FAILED')
      assert.ok(retryRes.delivery.message?.includes('131030'))
      assert.equal(retryRes.onboarding.whatsappDeliveryStatus, 'FAILED')

      // Check audit log
      const logs = await prisma.onboardingAuditLog.findMany({
        where: { onboardingId: invite.onboarding.id, action: 'WHATSAPP_DELIVERY_RETRIED' },
      })
      assert.ok(logs.length > 0)
      const lastLog = logs[logs.length - 1]
      assert.equal((lastLog?.details as any)?.status, 'FAILED')
      assert.ok((lastLog?.details as any)?.message?.includes('131030'))
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (origWaToken) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  // --------------------------------------------------------------------------
  // BT - CC. Decoupled Invitation, Send/Resend Rate Limits, and Rejected Application Deletion
  // --------------------------------------------------------------------------

  test('BT. Decoupled createInvite creates record in PENDING state with invitationSentAt null and audit log ONBOARDING_CREATED', async () => {
    const email = `decouple_init_${Date.now()}@jewelos.internal`
    const phone = `81${Math.floor(10000000 + Math.random() * 90000000)}`

    const { onboarding, token, tokenExpiresAt, delivery } = await onboardingService.createInvite({
      name: 'Decoupled Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(onboarding.id)

    assert.equal(onboarding.status, 'ONBOARDING_INVITED')
    assert.equal(onboarding.invitationSentAt, null)
    assert.equal(onboarding.emailDeliveryStatus, 'PENDING')
    assert.equal(onboarding.whatsappDeliveryStatus, 'PENDING')
    assert.equal(delivery.email.status, 'PENDING')
    assert.equal(delivery.whatsapp.status, 'PENDING')
    assert.ok(token)
    assert.ok(tokenExpiresAt)

    // Audit logs must record ONBOARDING_CREATED and NO send logs
    const logs = await prisma.onboardingAuditLog.findMany({
      where: { onboardingId: onboarding.id },
    })
    assert.equal(logs.length, 1)
    assert.equal(logs[0]?.action, 'ONBOARDING_CREATED')
  })

  test('BU. sendInvitation explicitly dispatches notifications, updates DB invitationSentAt & delivery statuses, and records audit log', async () => {
    const originalFetch = global.fetch
    try {
      process.env.EMAIL_WEBHOOK_URL = 'https://mock.email/send'
      process.env.WHATSAPP_WEBHOOK_URL = 'https://mock.wa/send'
      global.fetch = async (): Promise<any> => ({
        ok: true,
        status: 200,
        json: async () => ({ success: true, messageId: 'send_inv_msg_1' }),
      })

      const email = `explicit_send_${Date.now()}@jewelos.internal`
      const phone = `80${Math.floor(10000000 + Math.random() * 90000000)}`

      const invite = await onboardingService.createInvite({
        name: 'Explicit Send Candidate',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(invite.onboarding.id)

      const sendRes = await onboardingService.sendInvitation(invite.onboarding.id, testCompany.id, invite.token)

      assert.equal(sendRes.delivery.email.status, 'SENT')
      assert.equal(sendRes.delivery.whatsapp.status, 'SENT')
      assert.equal(sendRes.onboarding.emailDeliveryStatus, 'SENT')
      assert.equal(sendRes.onboarding.whatsappDeliveryStatus, 'SENT')
      assert.ok(sendRes.onboarding.invitationSentAt)

      // Verify in DB
      const dbRecord = await prisma.employeeOnboarding.findUnique({
        where: { id: invite.onboarding.id },
      })
      assert.ok(dbRecord?.invitationSentAt)
      assert.equal(dbRecord?.emailDeliveryStatus, 'SENT')
      assert.equal(dbRecord?.whatsappDeliveryStatus, 'SENT')

      // Verify audit logs
      const logs = await prisma.onboardingAuditLog.findMany({
        where: { onboardingId: invite.onboarding.id, action: 'INVITATION_SENT' },
      })
      assert.equal(logs.length, 1)
      assert.equal((logs[0]?.details as any)?.emailStatus, 'SENT')
      assert.equal((logs[0]?.details as any)?.whatsappStatus, 'SENT')
    } finally {
      global.fetch = originalFetch
      delete process.env.EMAIL_WEBHOOK_URL
      delete process.env.WHATSAPP_WEBHOOK_URL
    }
  })

  test('BV. sendInvitation rejects if employee is already HIRED (409 Conflict)', async () => {
    const email = `hired_send_${Date.now()}@jewelos.internal`
    const phone = `79${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Hired Send Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    await prisma.employeeOnboarding.update({
      where: { id: invite.onboarding.id },
      data: { status: 'HIRED' },
    })

    await assert.rejects(
      async () => {
        await onboardingService.sendInvitation(invite.onboarding.id, testCompany.id)
      },
      (err: any) => {
        assert.equal(err.statusCode, 409)
        assert.ok(err.message.includes('already hired'))
        return true
      },
    )
  })

  test('BW. sendInvitation rejects if application is REJECTED (400 Bad Request)', async () => {
    const email = `rejected_send_${Date.now()}@jewelos.internal`
    const phone = `78${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Rejected Send Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    await onboardingService.rejectOnboarding(invite.onboarding.id, 'Candidate withdrew', 'mgr-1', testCompany.id)

    await assert.rejects(
      async () => {
        await onboardingService.sendInvitation(invite.onboarding.id, testCompany.id)
      },
      (err: any) => {
        assert.equal(err.statusCode, 400)
        assert.ok(err.message.includes('rejected'))
        return true
      },
    )
  })

  test('BX. sendInvitation and resendInvitation enforce 30s cooldown across both initial send and resend', async () => {
    const originalFetch = global.fetch
    try {
      process.env.EMAIL_WEBHOOK_URL = 'https://mock.email/send'
      global.fetch = async (): Promise<any> => ({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
      })

      const email = `cooldown_shared_${Date.now()}@jewelos.internal`
      const phone = `77${Math.floor(10000000 + Math.random() * 90000000)}`

      const invite = await onboardingService.createInvite({
        name: 'Cooldown Shared Candidate',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(invite.onboarding.id)

      // 1. Initial send succeeds
      await onboardingService.sendInvitation(invite.onboarding.id, testCompany.id, invite.token)

      // 2. Immediate second sendInvitation throws 429
      await assert.rejects(
        async () => {
          await onboardingService.sendInvitation(invite.onboarding.id, testCompany.id, invite.token)
        },
        (err: any) => {
          assert.equal(err.statusCode, 429)
          assert.ok(err.retryAfterSeconds > 0)
          return true
        },
      )

      // 3. Immediate resendInvitation also throws 429 (shared cooldown)
      await assert.rejects(
        async () => {
          await onboardingService.resendInvitation(invite.onboarding.id, testCompany.id)
        },
        (err: any) => {
          assert.equal(err.statusCode, 429)
          assert.ok(err.retryAfterSeconds > 0)
          return true
        },
      )
    } finally {
      global.fetch = originalFetch
      delete process.env.EMAIL_WEBHOOK_URL
    }
  })

  test('BY. resendInvitation rejects if application is REJECTED (400 Bad Request)', async () => {
    const email = `resend_rej_${Date.now()}@jewelos.internal`
    const phone = `76${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Resend Rejection Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    await onboardingService.rejectOnboarding(invite.onboarding.id, 'Candidate not eligible', 'mgr-1', testCompany.id)

    await assert.rejects(
      async () => {
        await onboardingService.resendInvitation(invite.onboarding.id, testCompany.id)
      },
      (err: any) => {
        assert.equal(err.statusCode, 400)
        assert.ok(err.message.includes('rejected'))
        return true
      },
    )
  })

  test('BZ. deleteOnboarding successfully deletes REJECTED record and cascades related documents, OTPs, and audit logs', async () => {
    const email = `delete_rej_${Date.now()}@jewelos.internal`
    const phone = `75${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Delete Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    const id = invite.onboarding.id

    // Create a dummy document, OTP, and rejection
    await prisma.onboardingDocument.create({
      data: {
        onboardingId: id,
        documentType: 'PAN_CARD',
        filePath: '/uploads/pan.pdf',
        fileName: 'pan.pdf',
        fileSize: 1024,
        mimeType: 'application/pdf',
        status: 'PENDING_VERIFICATION',
      },
    })
    await prisma.onboardingOtp.create({
      data: {
        onboardingId: id,
        type: 'EMAIL',
        target: email,
        otpHash: 'dummyhash',
        expiresAt: new Date(Date.now() + 600000),
        resendAvailableAt: new Date(Date.now() + 60000),
      },
    })

    // Reject application
    await onboardingService.rejectOnboarding(id, 'Candidate did not provide documents', 'mgr-1', testCompany.id)

    // Delete application
    const delResult = await onboardingService.deleteOnboarding(id, testCompany.id, 'mgr-1')
    assert.equal(delResult.success, true)
    assert.ok(delResult.message.includes('deleted successfully'))

    // Verify record is gone
    const record = await prisma.employeeOnboarding.findUnique({ where: { id } })
    assert.equal(record, null)

    // Verify cascade deleted
    const docs = await prisma.onboardingDocument.findMany({ where: { onboardingId: id } })
    assert.equal(docs.length, 0)
    const otps = await prisma.onboardingOtp.findMany({ where: { onboardingId: id } })
    assert.equal(otps.length, 0)
    const logs = await prisma.onboardingAuditLog.findMany({ where: { onboardingId: id } })
    assert.equal(logs.length, 0)
  })

  test('CA. deleteOnboarding throws BadRequestError (400) if attempting to delete non-rejected application', async () => {
    const email = `nodelete_active_${Date.now()}@jewelos.internal`
    const phone = `74${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Active Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    await assert.rejects(
      async () => {
        await onboardingService.deleteOnboarding(invite.onboarding.id, testCompany.id, 'mgr-1')
      },
      (err: any) => {
        assert.equal(err.statusCode, 400)
        assert.ok(err.message.includes('Only rejected'))
        return true
      },
    )

    // Verify record still exists
    const record = await prisma.employeeOnboarding.findUnique({ where: { id: invite.onboarding.id } })
    assert.ok(record)
  })

  test('CB. deleteOnboarding throws ConflictError (409) if attempting to delete a HIRED employee onboarding', async () => {
    const email = `nodelete_hired_${Date.now()}@jewelos.internal`
    const phone = `73${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Hired Del Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    await prisma.employeeOnboarding.update({
      where: { id: invite.onboarding.id },
      data: { status: 'HIRED' },
    })

    await assert.rejects(
      async () => {
        await onboardingService.deleteOnboarding(invite.onboarding.id, testCompany.id, 'mgr-1')
      },
      (err: any) => {
        assert.equal(err.statusCode, 409)
        assert.ok(err.message.includes('hired employee'))
        return true
      },
    )
  })

  test('CC. deleteOnboarding enforces tenant isolation (throws 404 for another company onboarding)', async () => {
    const email = `tenant_del_${Date.now()}@jewelos.internal`
    const phone = `72${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Tenant Del Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    await onboardingService.rejectOnboarding(invite.onboarding.id, 'Rejected in company 1', 'mgr-1', testCompany.id)

    // Attempt deletion using otherCompany.id
    await assert.rejects(
      async () => {
        await onboardingService.deleteOnboarding(invite.onboarding.id, otherCompany.id, 'mgr-other')
      },
      (err: any) => {
        assert.equal(err.statusCode, 404)
        assert.ok(err.message.includes('not found'))
        return true
      },
    )

    // Verify record still exists
    const record = await prisma.employeeOnboarding.findUnique({ where: { id: invite.onboarding.id } })
    assert.ok(record)
  })

  // --------------------------------------------------------------------------
  // CD. validateGoogleFormUrl strictly enforces HTTPS protocol
  // --------------------------------------------------------------------------
  test('CD. validateGoogleFormUrl strictly enforces HTTPS protocol and rejects empty or non-HTTPS URLs', () => {
    assert.equal(validateGoogleFormUrl('').valid, false)
    assert.equal(validateGoogleFormUrl('   ').valid, false)
    assert.equal(validateGoogleFormUrl(null).valid, false)
    assert.equal(validateGoogleFormUrl('not-a-url').valid, false)

    const httpResult = validateGoogleFormUrl('http://docs.google.com/forms/d/e/sample/viewform')
    assert.equal(httpResult.valid, false)
    assert.ok(httpResult.error?.includes('HTTPS'))

    const validGoogleDocs = validateGoogleFormUrl('https://docs.google.com/forms/d/e/1FAIpQLScX_sample/viewform')
    assert.equal(validGoogleDocs.valid, true)
    assert.equal(validGoogleDocs.url, 'https://docs.google.com/forms/d/e/1FAIpQLScX_sample/viewform')

    const validFormsGle = validateGoogleFormUrl('https://forms.gle/ABC123xyz')
    assert.equal(validFormsGle.valid, true)
    assert.equal(validFormsGle.url, 'https://forms.gle/ABC123xyz')
  })

  // --------------------------------------------------------------------------
  // CE. Missing EMPLOYEE_GOOGLE_FORM_URL returns NOT_CONFIGURED on WhatsApp delivery
  // --------------------------------------------------------------------------
  test('CE. Missing EMPLOYEE_GOOGLE_FORM_URL returns NOT_CONFIGURED on WhatsApp delivery', async () => {
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Priya Sharma',
          email: 'priya@jewelos.internal',
          phone: '9876543210',
          token: 'token_abc',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5174/onboarding/token_abc',
        '20 Oct 2026',
      )

      assert.equal(result.status, 'NOT_CONFIGURED')
      assert.ok(result.message?.includes('Google Form URL'))
      assert.ok(result.message?.includes('EMPLOYEE_GOOGLE_FORM_URL'))
    } finally {
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  // --------------------------------------------------------------------------
  // CF. Non-HTTPS EMPLOYEE_GOOGLE_FORM_URL returns FAILED on WhatsApp delivery
  // --------------------------------------------------------------------------
  test('CF. Non-HTTPS EMPLOYEE_GOOGLE_FORM_URL returns FAILED on WhatsApp delivery', async () => {
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      process.env.EMPLOYEE_GOOGLE_FORM_URL = 'http://forms.gle/insecure-http-url'
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Priya Sharma',
          email: 'priya@jewelos.internal',
          phone: '9876543210',
          token: 'token_abc',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5174/onboarding/token_abc',
        '20 Oct 2026',
      )

      assert.equal(result.status, 'FAILED')
      assert.ok(result.message?.includes('HTTPS'))
    } finally {
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  // --------------------------------------------------------------------------
  // CG. WhatsApp disabled via WHATSAPP_ENABLED=false returns NOT_CONFIGURED
  // --------------------------------------------------------------------------
  test('CG. WhatsApp disabled via WHATSAPP_ENABLED=false returns NOT_CONFIGURED', async () => {
    const origEnabled = process.env.WHATSAPP_ENABLED
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      process.env.WHATSAPP_ENABLED = 'false'
      process.env.EMPLOYEE_GOOGLE_FORM_URL = 'https://forms.gle/test-form'
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'

      const configCheck = onboardingNotificationService.isWhatsAppConfigured()
      assert.equal(configCheck.configured, false)
      assert.ok(configCheck.error?.includes('WHATSAPP_ENABLED=false'))

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Priya Sharma',
          email: 'priya@jewelos.internal',
          phone: '9876543210',
          token: 'token_abc',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5174/onboarding/token_abc',
        '20 Oct 2026',
      )

      assert.equal(result.status, 'NOT_CONFIGURED')
      assert.ok(result.message?.includes('WHATSAPP_ENABLED=false'))
    } finally {
      if (origEnabled !== undefined) process.env.WHATSAPP_ENABLED = origEnabled
      else delete process.env.WHATSAPP_ENABLED
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  // --------------------------------------------------------------------------
  // CH. Send Invitation triggers WhatsApp sending with employee name and Google Form URL
  // --------------------------------------------------------------------------
  test('CH. Send Invitation triggers WhatsApp sending with employee name and Google Form URL when enabled', async () => {
    const originalFetch = globalThis.fetch
    const origEnabled = process.env.WHATSAPP_ENABLED
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID
    const origTemplate = process.env.WHATSAPP_TEMPLATE_NAME

    let capturedUrl: any = null
    let capturedHeaders: any = null
    let capturedBody: any = null

    try {
      process.env.WHATSAPP_ENABLED = 'true'
      process.env.WHATSAPP_ACCESS_TOKEN = 'valid_meta_token_123'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'
      process.env.EMPLOYEE_GOOGLE_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLScX_sample/viewform'
      delete process.env.WHATSAPP_TEMPLATE_NAME

      globalThis.fetch = async (url: any, opts: any): Promise<any> => {
        capturedUrl = String(url)
        capturedHeaders = opts?.headers
        capturedBody = JSON.parse(opts?.body || '{}')
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messaging_product: 'whatsapp',
            contacts: [{ input: '919876543210', wa_id: '919876543210' }],
            messages: [{ id: 'wamid.HBgLMTIzNDU2' }],
          }),
        }
      }
      global.fetch = globalThis.fetch

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Ananya Sen',
          email: 'ananya@jewelos.internal',
          phone: '9876543210',
          token: 'token_ananya_123',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
          companyName: 'JewelOS Fine Jewelry',
        },
        'http://localhost:5174/onboarding/token_ananya_123',
        '25 Oct 2026',
      )

      assert.equal(result.status, 'SENT')
      assert.ok(result.message?.includes('wamid.HBgLMTIzNDU2'))
      assert.ok(capturedUrl?.includes('1439923842526537/messages'))
      assert.equal(capturedHeaders?.Authorization, 'Bearer valid_meta_token_123')
      assert.equal(capturedBody?.to, '919876543210')
      assert.equal(capturedBody?.type, 'text')

      // Verify message content contains required parts
      const bodyText = capturedBody?.text?.body
      assert.ok(bodyText.includes('JewelOS HR Employee Onboarding Invitation'), 'Must include JewelOS HR greeting')
      assert.ok(bodyText.includes('Ananya Sen'), 'Must include employee name')
      assert.ok(bodyText.includes('https://docs.google.com/forms/d/e/1FAIpQLScX_sample/viewform'), 'Must include Google Form URL')
      assert.ok(bodyText.includes('Instructions to complete'), 'Must include clear instructions')
      assert.ok(bodyText.includes('http://localhost:5174/onboarding/token_ananya_123'), 'Must include candidate portal URL')
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (origEnabled !== undefined) process.env.WHATSAPP_ENABLED = origEnabled
      else delete process.env.WHATSAPP_ENABLED
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
      if (origTemplate !== undefined) process.env.WHATSAPP_TEMPLATE_NAME = origTemplate
      else delete process.env.WHATSAPP_TEMPLATE_NAME
    }
  })

  // --------------------------------------------------------------------------
  // CI. WhatsApp template dispatches employee name and Google Form URL parameters
  // --------------------------------------------------------------------------
  test('CI. WhatsApp template dispatches employee name and Google Form URL parameters', async () => {
    const originalFetch = globalThis.fetch
    const origEnabled = process.env.WHATSAPP_ENABLED
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID
    const origTemplate = process.env.WHATSAPP_TEMPLATE_NAME

    let capturedBody: any = null

    try {
      process.env.WHATSAPP_ENABLED = 'true'
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_template_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'
      process.env.WHATSAPP_TEMPLATE_NAME = 'jewelos_onboarding_invitation'
      process.env.EMPLOYEE_GOOGLE_FORM_URL = 'https://forms.gle/secure-employee-form-123'

      globalThis.fetch = async (url: any, opts: any): Promise<any> => {
        capturedBody = JSON.parse(opts?.body || '{}')
        return {
          ok: true,
          status: 200,
          json: async () => ({
            messaging_product: 'whatsapp',
            messages: [{ id: 'wamid.template_success_001' }],
          }),
        }
      }
      global.fetch = globalThis.fetch

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Rahul Mehta',
          email: 'rahul@jewelos.internal',
          phone: '9876543210',
          token: 'token_rahul',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5174/onboarding/token_rahul',
        '28 Oct 2026',
      )

      assert.equal(result.status, 'SENT')
      assert.equal(capturedBody?.type, 'template')
      assert.equal(capturedBody?.template?.name, 'jewelos_onboarding_invitation')

      const params = capturedBody?.template?.components?.[0]?.parameters
      assert.ok(Array.isArray(params))
      assert.equal(params[0]?.text, 'Rahul Mehta', 'Parameter 1 must be employee name')
      assert.equal(params[1]?.text, 'https://forms.gle/secure-employee-form-123', 'Parameter 2 must be Google Form URL')
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (origEnabled !== undefined) process.env.WHATSAPP_ENABLED = origEnabled
      else delete process.env.WHATSAPP_ENABLED
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
      if (origTemplate !== undefined) process.env.WHATSAPP_TEMPLATE_NAME = origTemplate
      else delete process.env.WHATSAPP_TEMPLATE_NAME
    }
  })

  // --------------------------------------------------------------------------
  // CJ. Meta template error (132000 / 132001) returns actionable template configuration error
  // --------------------------------------------------------------------------
  test('CJ. Meta template error (132000 / 132001) returns actionable template configuration error', async () => {
    const originalFetch = globalThis.fetch
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID
    const origTemplate = process.env.WHATSAPP_TEMPLATE_NAME

    try {
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'
      process.env.WHATSAPP_TEMPLATE_NAME = 'unapproved_template_xyz'
      process.env.EMPLOYEE_GOOGLE_FORM_URL = 'https://forms.gle/test-template-error'

      globalThis.fetch = async (): Promise<any> => ({
        ok: false,
        status: 400,
        json: async () => ({
          error: {
            code: 132000,
            message: '(#132000) Template name does not exist.',
            type: 'OAuthException',
          },
        }),
      })
      global.fetch = globalThis.fetch

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Template Test Candidate',
          email: 'tmpl@jewelos.internal',
          phone: '9876543210',
          token: 'token_tmpl',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5174/onboarding/token_tmpl',
        '28 Oct 2026',
      )

      assert.equal(result.status, 'FAILED', 'Must return FAILED, never SENT')
      assert.ok(result.message?.includes('132000'))
      assert.ok(result.message?.includes('unapproved_template_xyz'))
      assert.ok(result.message?.includes('not approved'))
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
      if (origTemplate !== undefined) process.env.WHATSAPP_TEMPLATE_NAME = origTemplate
      else delete process.env.WHATSAPP_TEMPLATE_NAME
    }
  })

  // --------------------------------------------------------------------------
  // CK. Invalid recipient phone number rejected before dispatch
  // --------------------------------------------------------------------------
  test('CK. Invalid recipient phone number rejected before dispatch', async () => {
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    try {
      process.env.WHATSAPP_ACCESS_TOKEN = 'test_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'
      process.env.EMPLOYEE_GOOGLE_FORM_URL = 'https://forms.gle/test-valid-form'

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Invalid Phone Candidate',
          email: 'invalid@jewelos.internal',
          phone: '12345', // Too short for E.164
          token: 'token_short_phone',
          tokenExpiresAt: new Date(Date.now() + 7 * 86400000),
        },
        'http://localhost:5174/onboarding/token_short_phone',
        '28 Oct 2026',
      )

      assert.equal(result.status, 'FAILED')
      assert.ok(result.message?.includes('E.164'))
    } finally {
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  // --------------------------------------------------------------------------
  // CL. Full Workflow: Send Invitation triggers delivery without creating duplicate employee records on failure or retry
  // --------------------------------------------------------------------------
  test('CL. Send Invitation triggers delivery without creating duplicate employee records on failure or retry', async () => {
    const originalFetch = globalThis.fetch
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const origWaToken = process.env.WHATSAPP_ACCESS_TOKEN
    const origPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID

    const email = `workflow_no_dup_${Date.now()}@jewelos.internal`
    const phone = `98${Math.floor(10000000 + Math.random() * 90000000)}`

    try {
      process.env.EMPLOYEE_GOOGLE_FORM_URL = 'https://forms.gle/jewelos-workflow-test'
      process.env.WHATSAPP_ACCESS_TOKEN = 'valid_test_token'
      process.env.WHATSAPP_PHONE_NUMBER_ID = '1439923842526537'

      // Step 1: Create candidate onboarding record
      const invite = await onboardingService.createInvite({
        name: 'Workflow Resilient Candidate',
        email,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(invite.onboarding.id)

      const initialEmployeesCount = await prisma.employee.count({ where: { companyId: testCompany.id } })
      const initialOnboardingCount = await prisma.employeeOnboarding.count({ where: { companyId: testCompany.id } })

      // Step 2: Mock WhatsApp returning error (#131030 restricted recipient) while Email succeeds
      globalThis.fetch = async (url: any): Promise<any> => {
        if (String(url).includes('graph.facebook.com')) {
          return {
            ok: false,
            status: 400,
            json: async () => ({
              error: {
                code: 131030,
                message: '(#131030) Recipient phone number not in allowed list',
                type: 'OAuthException',
              },
            }),
          }
        }
        return originalFetch(url)
      }
      global.fetch = globalThis.fetch

      // Trigger Send Invitation
      const sendResult = await onboardingService.sendInvitation(invite.onboarding.id, testCompany.id, invite.token)

      // Assert WhatsApp failed gracefully while Email status is evaluated independently
      assert.equal(sendResult.delivery.whatsapp.status, 'FAILED')
      assert.ok(sendResult.delivery.whatsapp.message?.includes('131030'))
      assert.ok(sendResult.delivery.email.status === 'SENT' || sendResult.delivery.email.status === 'NOT_CONFIGURED')

      // Assert NO duplicate employee or onboarding record was created
      const employeesAfterSend = await prisma.employee.count({ where: { companyId: testCompany.id } })
      const onboardingAfterSend = await prisma.employeeOnboarding.count({ where: { companyId: testCompany.id } })
      assert.equal(employeesAfterSend, initialEmployeesCount, 'No duplicate employee record must be created')
      assert.equal(onboardingAfterSend, initialOnboardingCount, 'No duplicate onboarding record must be created')
      assert.equal(sendResult.onboarding.id, invite.onboarding.id, 'Record ID must remain identical')

      // Step 3: Now simulate retry with Meta accepting the message
      globalThis.fetch = async (url: any): Promise<any> => {
        if (String(url).includes('graph.facebook.com')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              messaging_product: 'whatsapp',
              messages: [{ id: 'wamid.retry_success_777' }],
            }),
          }
        }
        return originalFetch(url)
      }
      global.fetch = globalThis.fetch

      const retryResult = await onboardingService.retryWhatsAppDelivery(invite.onboarding.id, testCompany.id, invite.token)
      assert.equal(retryResult.delivery.status, 'SENT')
      assert.ok(retryResult.delivery.message?.includes('wamid.retry_success_777'))

      // Verify still no duplicate records
      const employeesAfterRetry = await prisma.employee.count({ where: { companyId: testCompany.id } })
      const onboardingAfterRetry = await prisma.employeeOnboarding.count({ where: { companyId: testCompany.id } })
      assert.equal(employeesAfterRetry, initialEmployeesCount, 'Employee count must remain identical')
      assert.equal(onboardingAfterRetry, initialOnboardingCount, 'Onboarding count must remain identical')
      assert.equal(retryResult.onboarding.id, invite.onboarding.id, 'Onboarding ID must remain identical')
      assert.equal(retryResult.onboarding.whatsappDeliveryStatus, 'SENT')
    } finally {
      globalThis.fetch = originalFetch
      global.fetch = originalFetch
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      if (origWaToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = origWaToken
      else delete process.env.WHATSAPP_ACCESS_TOKEN
      if (origPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = origPhoneId
      else delete process.env.WHATSAPP_PHONE_NUMBER_ID
    }
  })

  test('CM. getOnboarding and getOnboardingByToken return googleFormConfigured and googleFormUrl', async () => {
    const origFormUrl = process.env.EMPLOYEE_GOOGLE_FORM_URL
    const phone = `98${Math.floor(10000000 + Math.random() * 90000000)}`
    try {
      process.env.EMPLOYEE_GOOGLE_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSc-custom/viewform'

      const invite = await onboardingService.createInvite({
        name: 'Form Candidate',
        email: `form_cand_${Date.now()}_${Math.random()}@example.com`,
        phone,
        departmentId: testDept.id,
        designationId: testDesig.id,
        companyId: testCompany.id,
      })
      createdOnboardingIds.push(invite.onboarding.id)

      // Test getOnboarding
      const fetched = await onboardingService.getOnboarding(invite.onboarding.id, testCompany.id)
      assert.equal(fetched.googleFormConfigured, true)
      assert.equal(fetched.googleFormUrl, 'https://docs.google.com/forms/d/e/1FAIpQLSc-custom/viewform')

      // Test getOnboardingByToken
      const tokenFetched: any = await onboardingService.getOnboardingByToken(invite.token)
      assert.equal(tokenFetched.googleFormConfigured, true)
      assert.equal(tokenFetched.googleFormUrl, 'https://docs.google.com/forms/d/e/1FAIpQLSc-custom/viewform')

      // Test when unconfigured
      delete process.env.EMPLOYEE_GOOGLE_FORM_URL
      const unconfigFetched = await onboardingService.getOnboarding(invite.onboarding.id, testCompany.id)
      assert.equal(unconfigFetched.googleFormConfigured, false)
      assert.equal(unconfigFetched.googleFormUrl, null)
    } finally {
      if (origFormUrl !== undefined) process.env.EMPLOYEE_GOOGLE_FORM_URL = origFormUrl
      else delete process.env.EMPLOYEE_GOOGLE_FORM_URL
    }
  })

  test('CN. recordManualWhatsAppOpened transitions status to WAITING_MANUAL_SEND and records audit log', async () => {
    const phone = `98${Math.floor(10000000 + Math.random() * 90000000)}`
    const invite = await onboardingService.createInvite({
      name: 'Manual WhatsApp Candidate',
      email: `manual_wa_${Date.now()}_${Math.random()}@example.com`,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    assert.equal(invite.onboarding.whatsappDeliveryStatus, 'PENDING')

    const updated = await onboardingService.recordManualWhatsAppOpened(
      invite.onboarding.id,
      testCompany.id,
      'test-hr-user',
      'HR Manager',
    )

    assert.equal(updated.whatsappDeliveryStatus, 'WAITING_MANUAL_SEND')

    // Verify DB update
    const inDb = await prisma.employeeOnboarding.findUnique({
      where: { id: invite.onboarding.id },
      include: { auditLogs: true },
    })
    assert.equal(inDb?.whatsappDeliveryStatus, 'WAITING_MANUAL_SEND')

    const auditLog = inDb?.auditLogs.find(l => l.action === 'WHATSAPP_MANUAL_CHAT_OPENED')
    assert.ok(auditLog, 'WHATSAPP_MANUAL_CHAT_OPENED audit log must be recorded')
    assert.equal(auditLog?.performedBy, 'test-hr-user')
  })

  test('CO. recordManualWhatsAppOpened preserves SENT status without overwriting', async () => {
    const phone = `98${Math.floor(10000000 + Math.random() * 90000000)}`
    const invite = await onboardingService.createInvite({
      name: 'Sent WhatsApp Candidate',
      email: `sent_wa_${Date.now()}_${Math.random()}@example.com`,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    // Manually mark status as SENT in DB
    await prisma.employeeOnboarding.update({
      where: { id: invite.onboarding.id },
      data: { whatsappDeliveryStatus: 'SENT' },
    })

    const updated = await onboardingService.recordManualWhatsAppOpened(
      invite.onboarding.id,
      testCompany.id,
      'test-hr-user',
    )

    assert.equal(updated.whatsappDeliveryStatus, 'SENT', 'Must not downgrade already SENT status')
  })

  // --------------------------------------------------------------------------
  // CP–CW. Twilio WhatsApp Sandbox (Free Testing Setup) & Paid Sending Safeguard Suite
  // --------------------------------------------------------------------------
  test('CP. WHATSAPP_PROVIDER=twilio reports TRIAL_NOT_CONFIGURED with missing env var names when credentials are absent', async () => {
    const origProvider = process.env.WHATSAPP_PROVIDER
    const origSid = process.env.TWILIO_ACCOUNT_SID
    const origToken = process.env.TWILIO_AUTH_TOKEN
    const origFrom = process.env.TWILIO_WHATSAPP_FROM

    try {
      process.env.WHATSAPP_PROVIDER = 'twilio'
      delete process.env.TWILIO_ACCOUNT_SID
      delete process.env.TWILIO_AUTH_TOKEN
      delete process.env.TWILIO_WHATSAPP_FROM

      const config = onboardingNotificationService.isWhatsAppConfigured()
      assert.equal(config.configured, false)
      assert.equal(config.trialNotConfigured, true)
      assert.ok(config.error?.includes('Twilio WhatsApp'))
      assert.ok(config.error?.includes('TWILIO_ACCOUNT_SID'))
      assert.ok(config.error?.includes('TWILIO_AUTH_TOKEN'))
      assert.ok(config.error?.includes('TWILIO_WHATSAPP_FROM'))

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Meera Joshi',
          email: 'meera@example.com',
          phone: '9876543210',
          token: 'token123',
          tokenExpiresAt: new Date(Date.now() + 86400000),
        },
        'https://jewelos.example.com/onboarding/token123',
        '14 Oct 2026, 11:00 am',
      )
      assert.equal(result.status, 'TRIAL_NOT_CONFIGURED')
      assert.ok(result.message?.includes('TWILIO_ACCOUNT_SID'))
    } finally {
      if (origProvider !== undefined) process.env.WHATSAPP_PROVIDER = origProvider
      else delete process.env.WHATSAPP_PROVIDER
      if (origSid !== undefined) process.env.TWILIO_ACCOUNT_SID = origSid
      else delete process.env.TWILIO_ACCOUNT_SID
      if (origToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origToken
      else delete process.env.TWILIO_AUTH_TOKEN
      if (origFrom !== undefined) process.env.TWILIO_WHATSAPP_FROM = origFrom
      else delete process.env.TWILIO_WHATSAPP_FROM
    }
  })

  test('CQ. Twilio WhatsApp Sandbox sends E.164 recipient, employee name, Google Form URL, instructions, and records SENT_TO_PROVIDER on queued acceptance', async () => {
    const origProvider = process.env.WHATSAPP_PROVIDER
    const origSid = process.env.TWILIO_ACCOUNT_SID
    const origToken = process.env.TWILIO_AUTH_TOKEN
    const origFrom = process.env.TWILIO_WHATSAPP_FROM
    const origContentSid = process.env.TWILIO_CONTENT_SID
    const origFetch = globalThis.fetch

    let capturedUrl = ''
    let capturedAuthHeader = ''
    let capturedFormBody = ''

    try {
      process.env.WHATSAPP_PROVIDER = 'twilio'
      process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000001'
      process.env.TWILIO_AUTH_TOKEN = 'test_twilio_auth_token_secret'
      process.env.TWILIO_WHATSAPP_FROM = 'whatsapp:+14155238886'
      delete process.env.TWILIO_CONTENT_SID

      globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url)
        const headers = init?.headers as Record<string, string> | undefined
        capturedAuthHeader = headers?.Authorization ?? ''
        capturedFormBody = String(init?.body ?? '')
        return new Response(
          JSON.stringify({
            sid: 'SM99887766554433221100aabbccddeeff',
            status: 'queued',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        )
      }) as typeof fetch

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Ananya Deshmukh',
          email: 'ananya@example.com',
          phone: '9876543210',
          token: 'token123',
          tokenExpiresAt: new Date(Date.now() + 86400000),
          companyName: 'JewelOS Luxury Corp',
        },
        'https://jewelos.example.com/onboarding/token123',
        '14 Oct 2026, 11:00 am',
      )

      assert.equal(result.status, 'SENT_TO_PROVIDER')
      assert.ok(result.message?.includes('SM99887766554433221100aabbccddeeff'))
      assert.ok(result.message?.includes('queued'), 'Message must distinguish acceptance status (queued)')
      assert.ok(result.message?.includes('pending handset delivery'), 'Message must explicitly note pending handset delivery')
      assert.ok(capturedUrl.includes('AC00000000000000000000000000000001/Messages.json'))
      assert.ok(capturedAuthHeader.startsWith('Basic '))

      const params = new URLSearchParams(capturedFormBody)
      assert.equal(params.get('To'), 'whatsapp:+919876543210')
      assert.equal(params.get('From'), 'whatsapp:+14155238886')
      const bodyText = params.get('Body') ?? ''
      assert.ok(bodyText.includes('Ananya Deshmukh'), 'Message body must include employee name')
      assert.ok(bodyText.includes('https://forms.gle/jewelos-onboarding-test'), 'Message body must include Google Form URL')
      assert.ok(bodyText.includes('Instructions to complete'), 'Message body must include clear instructions')
    } finally {
      globalThis.fetch = origFetch
      if (origProvider !== undefined) process.env.WHATSAPP_PROVIDER = origProvider
      else delete process.env.WHATSAPP_PROVIDER
      if (origSid !== undefined) process.env.TWILIO_ACCOUNT_SID = origSid
      else delete process.env.TWILIO_ACCOUNT_SID
      if (origToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origToken
      else delete process.env.TWILIO_AUTH_TOKEN
      if (origFrom !== undefined) process.env.TWILIO_WHATSAPP_FROM = origFrom
      else delete process.env.TWILIO_WHATSAPP_FROM
      if (origContentSid !== undefined) process.env.TWILIO_CONTENT_SID = origContentSid
      else delete process.env.TWILIO_CONTENT_SID
    }
  })

  test('CR. Twilio WhatsApp adapter uses ContentSid and ContentVariables when TWILIO_CONTENT_SID is configured and records SENT_TO_PROVIDER', async () => {
    const origProvider = process.env.WHATSAPP_PROVIDER
    const origSid = process.env.TWILIO_ACCOUNT_SID
    const origToken = process.env.TWILIO_AUTH_TOKEN
    const origFrom = process.env.TWILIO_WHATSAPP_FROM
    const origContentSid = process.env.TWILIO_CONTENT_SID
    const origFetch = globalThis.fetch

    let capturedFormBody = ''

    try {
      process.env.WHATSAPP_PROVIDER = 'twilio'
      process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000001'
      process.env.TWILIO_AUTH_TOKEN = 'test_twilio_auth_token_secret'
      process.env.TWILIO_WHATSAPP_FROM = '+14155238886'
      process.env.TWILIO_CONTENT_SID = 'HX1234567890abcdef1234567890abcdef'

      globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
        capturedFormBody = String(init?.body ?? '')
        return new Response(
          JSON.stringify({
            sid: 'SM11223344556677889900aabbccddeeff',
            status: 'accepted',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        )
      }) as typeof fetch

      const result = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Vikram Rathore',
          email: 'vikram@example.com',
          phone: '+919812345678',
          token: 'token456',
          tokenExpiresAt: new Date(Date.now() + 86400000),
          companyName: 'JewelOS Luxury Corp',
        },
        'https://jewelos.example.com/onboarding/token456',
        '14 Oct 2026, 11:00 am',
      )

      assert.equal(result.status, 'SENT_TO_PROVIDER')
      const params = new URLSearchParams(capturedFormBody)
      assert.equal(params.get('From'), 'whatsapp:+14155238886', 'Should auto-prefix whatsapp: to E.164 sender')
      assert.equal(params.get('To'), 'whatsapp:+919812345678')
      assert.equal(params.get('ContentSid'), 'HX1234567890abcdef1234567890abcdef')
      const contentVars = JSON.parse(params.get('ContentVariables') ?? '{}')
      assert.equal(contentVars['1'], 'Vikram Rathore')
      assert.equal(contentVars['2'], 'https://forms.gle/jewelos-onboarding-test')
    } finally {
      globalThis.fetch = origFetch
      if (origProvider !== undefined) process.env.WHATSAPP_PROVIDER = origProvider
      else delete process.env.WHATSAPP_PROVIDER
      if (origSid !== undefined) process.env.TWILIO_ACCOUNT_SID = origSid
      else delete process.env.TWILIO_ACCOUNT_SID
      if (origToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origToken
      else delete process.env.TWILIO_AUTH_TOKEN
      if (origFrom !== undefined) process.env.TWILIO_WHATSAPP_FROM = origFrom
      else delete process.env.TWILIO_WHATSAPP_FROM
      if (origContentSid !== undefined) process.env.TWILIO_CONTENT_SID = origContentSid
      else delete process.env.TWILIO_CONTENT_SID
    }
  })

  test('CS. Twilio WhatsApp adapter maps 63015 to SANDBOX_RECIPIENT_REQUIRED, and 20003, 63016, 20429 to clear FAILED diagnostics', async () => {
    const origProvider = process.env.WHATSAPP_PROVIDER
    const origSid = process.env.TWILIO_ACCOUNT_SID
    const origToken = process.env.TWILIO_AUTH_TOKEN
    const origFrom = process.env.TWILIO_WHATSAPP_FROM
    const origFetch = globalThis.fetch

    try {
      process.env.WHATSAPP_PROVIDER = 'twilio'
      process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000001'
      process.env.TWILIO_AUTH_TOKEN = 'test_twilio_auth_token_secret'
      process.env.TWILIO_WHATSAPP_FROM = 'whatsapp:+14155238886'

      const errorCases = [
        { httpStatus: 401, code: 20003, message: 'Authenticate', expectedStatus: 'FAILED', expectedMatch: 'Twilio Authentication Error' },
        { httpStatus: 400, code: 63015, message: 'Channel Sandbox can only send messages to phone numbers that have joined', expectedStatus: 'SANDBOX_RECIPIENT_REQUIRED', expectedMatch: 'has not joined the Twilio WhatsApp Sandbox' },
        { httpStatus: 400, code: 63016, message: 'Failed to send freeform message because you are outside the allowed window', expectedStatus: 'FAILED', expectedMatch: 'TWILIO_CONTENT_SID' },
        { httpStatus: 429, code: 20429, message: 'Too Many Requests', expectedStatus: 'FAILED', expectedMatch: 'Twilio Rate Limit Exceeded' },
      ]

      for (const tc of errorCases) {
        globalThis.fetch = (async () =>
          new Response(
            JSON.stringify({ code: tc.code, message: tc.message, status: tc.httpStatus }),
            { status: tc.httpStatus, headers: { 'Content-Type': 'application/json' } },
          )) as typeof fetch

        const res = await onboardingNotificationService.sendWhatsAppInvitation(
          {
            name: 'Karan Mehta',
            email: 'karan@example.com',
            phone: '9876543210',
            token: 'token789',
            tokenExpiresAt: new Date(Date.now() + 86400000),
          },
          'https://jewelos.example.com/onboarding/token789',
          '14 Oct 2026, 11:00 am',
        )

        assert.equal(res.status, tc.expectedStatus, `Expected status ${tc.expectedStatus} for error code ${tc.code}`)
        assert.ok(
          res.message?.includes(tc.expectedMatch),
          `Expected message "${res.message}" to include "${tc.expectedMatch}" for code ${tc.code}`,
        )
      }
    } finally {
      globalThis.fetch = origFetch
      if (origProvider !== undefined) process.env.WHATSAPP_PROVIDER = origProvider
      else delete process.env.WHATSAPP_PROVIDER
      if (origSid !== undefined) process.env.TWILIO_ACCOUNT_SID = origSid
      else delete process.env.TWILIO_ACCOUNT_SID
      if (origToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origToken
      else delete process.env.TWILIO_AUTH_TOKEN
      if (origFrom !== undefined) process.env.TWILIO_WHATSAPP_FROM = origFrom
      else delete process.env.TWILIO_WHATSAPP_FROM
    }
  })

  test('CT. Development safeguard blocks custom non-sandbox sender numbers to prevent paid charges', async () => {
    const origProvider = process.env.WHATSAPP_PROVIDER
    const origSid = process.env.TWILIO_ACCOUNT_SID
    const origToken = process.env.TWILIO_AUTH_TOKEN
    const origFrom = process.env.TWILIO_WHATSAPP_FROM

    try {
      process.env.WHATSAPP_PROVIDER = 'twilio'
      process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000001'
      process.env.TWILIO_AUTH_TOKEN = 'test_token'
      // Custom non-sandbox number (e.g. +18001234567)
      process.env.TWILIO_WHATSAPP_FROM = 'whatsapp:+18001234567'

      const config = onboardingNotificationService.isWhatsAppConfigured()
      assert.equal(config.configured, false)
      assert.equal(config.paidDisabled, true)
      assert.ok(config.error?.includes('Development safeguard active'))
      assert.ok(config.error?.includes('Custom/paid WhatsApp sender number'))

      const res = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Safeguard Test Candidate',
          email: 'safeguard@example.com',
          phone: '9876543210',
          token: 'token123',
          tokenExpiresAt: new Date(Date.now() + 86400000),
        },
        'https://jewelos.example.com/onboarding/token123',
        '14 Oct 2026, 11:00 am',
      )

      assert.equal(res.status, 'FAILED')
      assert.ok(res.message?.includes('Development safeguard active'))
    } finally {
      if (origProvider !== undefined) process.env.WHATSAPP_PROVIDER = origProvider
      else delete process.env.WHATSAPP_PROVIDER
      if (origSid !== undefined) process.env.TWILIO_ACCOUNT_SID = origSid
      else delete process.env.TWILIO_ACCOUNT_SID
      if (origToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origToken
      else delete process.env.TWILIO_AUTH_TOKEN
      if (origFrom !== undefined) process.env.TWILIO_WHATSAPP_FROM = origFrom
      else delete process.env.TWILIO_WHATSAPP_FROM
    }
  })

  test('CU. Development safeguard blocks dispatch when sandbox mode is disabled or paid sending is enabled', async () => {
    const origProvider = process.env.WHATSAPP_PROVIDER
    const origSid = process.env.TWILIO_ACCOUNT_SID
    const origToken = process.env.TWILIO_AUTH_TOKEN
    const origFrom = process.env.TWILIO_WHATSAPP_FROM
    const origSandboxMode = process.env.TWILIO_SANDBOX_MODE
    const origEnablePaid = process.env.TWILIO_ENABLE_PAID_SENDING

    try {
      process.env.WHATSAPP_PROVIDER = 'twilio'
      process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000001'
      process.env.TWILIO_AUTH_TOKEN = 'test_token'
      process.env.TWILIO_WHATSAPP_FROM = 'whatsapp:+14155238886'

      // Case 1: TWILIO_SANDBOX_MODE=false
      process.env.TWILIO_SANDBOX_MODE = 'false'
      let config = onboardingNotificationService.isWhatsAppConfigured()
      assert.equal(config.configured, false)
      assert.equal(config.paidDisabled, true)
      assert.ok(config.error?.includes('Paid WhatsApp sending is disabled'))

      // Case 2: TWILIO_ENABLE_PAID_SENDING=true
      delete process.env.TWILIO_SANDBOX_MODE
      process.env.TWILIO_ENABLE_PAID_SENDING = 'true'
      config = onboardingNotificationService.isWhatsAppConfigured()
      assert.equal(config.configured, false)
      assert.equal(config.paidDisabled, true)
      assert.ok(config.error?.includes('Paid WhatsApp sending is disabled'))
    } finally {
      if (origProvider !== undefined) process.env.WHATSAPP_PROVIDER = origProvider
      else delete process.env.WHATSAPP_PROVIDER
      if (origSid !== undefined) process.env.TWILIO_ACCOUNT_SID = origSid
      else delete process.env.TWILIO_ACCOUNT_SID
      if (origToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origToken
      else delete process.env.TWILIO_AUTH_TOKEN
      if (origFrom !== undefined) process.env.TWILIO_WHATSAPP_FROM = origFrom
      else delete process.env.TWILIO_WHATSAPP_FROM
      if (origSandboxMode !== undefined) process.env.TWILIO_SANDBOX_MODE = origSandboxMode
      else delete process.env.TWILIO_SANDBOX_MODE
      if (origEnablePaid !== undefined) process.env.TWILIO_ENABLE_PAID_SENDING = origEnablePaid
      else delete process.env.TWILIO_ENABLE_PAID_SENDING
    }
  })

  test('CV. TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS restricts sending to authorized numbers only', async () => {
    const origProvider = process.env.WHATSAPP_PROVIDER
    const origSid = process.env.TWILIO_ACCOUNT_SID
    const origToken = process.env.TWILIO_AUTH_TOKEN
    const origFrom = process.env.TWILIO_WHATSAPP_FROM
    const origAuthList = process.env.TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS
    const origFetch = globalThis.fetch

    try {
      process.env.WHATSAPP_PROVIDER = 'twilio'
      process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000001'
      process.env.TWILIO_AUTH_TOKEN = 'test_token'
      process.env.TWILIO_WHATSAPP_FROM = 'whatsapp:+14155238886'
      // Only authorized number is +919876543210
      process.env.TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS = '+919876543210'

      let fetchCalled = false
      globalThis.fetch = (async () => {
        fetchCalled = true
        return new Response(JSON.stringify({ sid: 'SM123', status: 'queued' }), { status: 201 })
      }) as typeof fetch

      // Attempt 1: Unauthorized recipient (+919811112222)
      const unauthResult = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Unauthorized User',
          email: 'unauth@example.com',
          phone: '9811112222',
          token: 'token123',
          tokenExpiresAt: new Date(Date.now() + 86400000),
        },
        'https://jewelos.example.com/onboarding/token123',
        '14 Oct 2026, 11:00 am',
      )

      assert.equal(unauthResult.status, 'SANDBOX_RECIPIENT_REQUIRED')
      assert.ok(unauthResult.message?.includes('TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS'))
      assert.equal(fetchCalled, false, 'Should not contact Twilio API if recipient is not authorized')

      // Attempt 2: Authorized recipient (9876543210)
      const authResult = await onboardingNotificationService.sendWhatsAppInvitation(
        {
          name: 'Authorized User',
          email: 'auth@example.com',
          phone: '9876543210',
          token: 'token123',
          tokenExpiresAt: new Date(Date.now() + 86400000),
        },
        'https://jewelos.example.com/onboarding/token123',
        '14 Oct 2026, 11:00 am',
      )

      assert.equal(authResult.status, 'SENT_TO_PROVIDER')
      assert.equal(fetchCalled, true, 'Should contact Twilio API for authorized recipient')
    } finally {
      globalThis.fetch = origFetch
      if (origProvider !== undefined) process.env.WHATSAPP_PROVIDER = origProvider
      else delete process.env.WHATSAPP_PROVIDER
      if (origSid !== undefined) process.env.TWILIO_ACCOUNT_SID = origSid
      else delete process.env.TWILIO_ACCOUNT_SID
      if (origToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origToken
      else delete process.env.TWILIO_AUTH_TOKEN
      if (origFrom !== undefined) process.env.TWILIO_WHATSAPP_FROM = origFrom
      else delete process.env.TWILIO_WHATSAPP_FROM
      if (origAuthList !== undefined) process.env.TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS = origAuthList
      else delete process.env.TWILIO_SANDBOX_AUTHORIZED_RECIPIENTS
    }
  })

  test('CW. recordManualWhatsAppOpened preserves SENT_TO_PROVIDER without downgrading to WAITING_MANUAL_SEND', async () => {
    const email = `preserve_stp_${Date.now()}@jewelos.internal`
    const phone = `89${Math.floor(10000000 + Math.random() * 90000000)}`

    const invite = await onboardingService.createInvite({
      name: 'Preserve STP Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    // Manually set status to SENT_TO_PROVIDER in DB
    await prisma.employeeOnboarding.update({
      where: { id: invite.onboarding.id },
      data: { whatsappDeliveryStatus: 'SENT_TO_PROVIDER' },
    })

    const updated = await onboardingService.recordManualWhatsAppOpened(
      invite.onboarding.id,
      testCompany.id,
      'test-hr-user',
    )

    assert.equal(updated.whatsappDeliveryStatus, 'SENT_TO_PROVIDER', 'Must not downgrade SENT_TO_PROVIDER')
  })

  test('CX. sendEmailInvitation returns NOT_CONFIGURED when email is empty or internal placeholder', async () => {
    const dummyToken = 'email-test-token-1'
    const dummyUrl = 'http://localhost:5174/onboarding/token'
    const expiry = '20 Oct 2026, 12:00'

    // Empty email
    const resEmpty = await onboardingNotificationService.sendEmailInvitation(
      {
        name: 'Empty Recipient',
        email: '',
        phone: '919876543210',
        token: dummyToken,
        tokenExpiresAt: new Date(Date.now() + 86400000),
      },
      dummyUrl,
      expiry,
    )
    assert.equal(resEmpty.status, 'NOT_CONFIGURED')
    assert.equal(resEmpty.recipient, 'No email address provided')

    // Internal placeholder email
    const resPlaceholder = await onboardingNotificationService.sendEmailInvitation(
      {
        name: 'Internal Placeholder',
        email: 'internal_user@jewelos.internal',
        phone: '919876543210',
        token: dummyToken,
        tokenExpiresAt: new Date(Date.now() + 86400000),
      },
      dummyUrl,
      expiry,
    )
    assert.equal(resPlaceholder.status, 'NOT_CONFIGURED')
    assert.equal(resPlaceholder.recipient, 'No email address provided')
  })

  test('CY. sendEmailInvitation rejects malformed recipient email addresses with actionable FAILED status', async () => {
    const origUser = process.env.SMTP_USER
    const origPass = process.env.SMTP_PASSWORD

    try {
      process.env.SMTP_USER = 'test_hr@example.com'
      process.env.SMTP_PASSWORD = 'test_password'

      const dummyToken = 'email-test-token-2'
      const dummyUrl = 'http://localhost:5174/onboarding/token'
      const expiry = '20 Oct 2026, 12:00'

      const resInvalid = await onboardingNotificationService.sendEmailInvitation(
        {
          name: 'Invalid Email User',
          email: 'not-an-email-at-all',
          phone: '919876543210',
          token: dummyToken,
          tokenExpiresAt: new Date(Date.now() + 86400000),
        },
        dummyUrl,
        expiry,
      )
      assert.equal(resInvalid.status, 'FAILED')
      assert.match(resInvalid.message || '', /Invalid recipient email address format/i)
    } finally {
      if (origUser !== undefined) process.env.SMTP_USER = origUser
      else delete process.env.SMTP_USER
      if (origPass !== undefined) process.env.SMTP_PASSWORD = origPass
      else delete process.env.SMTP_PASSWORD
    }
  })

  test('CZ. sendEmailInvitation sanitizes SMTP authentication error 535 and timeouts without exposing secrets', async () => {
    const origUser = process.env.SMTP_USER
    const origPass = process.env.SMTP_PASSWORD
    const origHost = process.env.SMTP_HOST
    const origPort = process.env.SMTP_PORT

    try {
      // Configure invalid credentials to trigger SMTP 535 or connection error
      process.env.SMTP_USER = 'invalid_user@gmail.com'
      process.env.SMTP_PASSWORD = 'wrong_password_xyz'
      process.env.SMTP_HOST = '127.0.0.1' // Unreachable SMTP port
      process.env.SMTP_PORT = '9999'

      const res = await onboardingNotificationService.sendEmailInvitation(
        {
          name: 'Sanitized Error Test',
          email: 'valid_recipient@example.com',
          phone: '919876543210',
          token: 'token-xyz',
          tokenExpiresAt: new Date(Date.now() + 86400000),
        },
        'http://localhost:5174/onboarding/xyz',
        '20 Oct 2026',
      )

      assert.equal(res.status, 'FAILED')
      // Ensure the secret password was never leaked in message
      assert.ok(!res.message?.includes('wrong_password_xyz'))
    } finally {
      if (origUser !== undefined) process.env.SMTP_USER = origUser
      else delete process.env.SMTP_USER
      if (origPass !== undefined) process.env.SMTP_PASSWORD = origPass
      else delete process.env.SMTP_PASSWORD
      if (origHost !== undefined) process.env.SMTP_HOST = origHost
      else delete process.env.SMTP_HOST
      if (origPort !== undefined) process.env.SMTP_PORT = origPort
      else delete process.env.SMTP_PORT
    }
  })

  // --------------------------------------------------------------------------
  // DA. verifyEmailOtp prevents OTP reuse (verifiedAt !== null rejects re-verification)
  // --------------------------------------------------------------------------
  test('DA. verifyEmailOtp prevents OTP reuse (verifiedAt !== null rejects re-verification)', async () => {
    const email = `otp_reuse_${Date.now()}@jewelos.internal`
    const phone = `74${Math.floor(10000000 + Math.random() * 90000000)}`
    const invite = await onboardingService.createInvite({
      name: 'OTP Reuse Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    const testOtp = '654321'
    const otpHash = createHash('sha256').update(testOtp).digest('hex')
    const now = new Date()

    await prisma.onboardingOtp.create({
      data: {
        onboardingId: invite.onboarding.id,
        type: 'EMAIL',
        target: email,
        otpHash,
        expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
        resendAvailableAt: new Date(now.getTime() + 60 * 1000),
        attempts: 0,
      },
    })

    // First verification succeeds
    const verifyRes = await onboardingService.verifyEmailOtp(invite.onboarding.id, testOtp, testCompany.id)
    assert.equal(verifyRes.verified, true)

    const updated = await prisma.employeeOnboarding.findUnique({
      where: { id: invite.onboarding.id },
      select: { emailVerified: true },
    })
    assert.equal(updated?.emailVerified, true)

    // Attempting to reuse the exact same OTP must fail because verifiedAt is no longer null
    await assert.rejects(
      async () => {
        await onboardingService.verifyEmailOtp(invite.onboarding.id, testOtp, testCompany.id)
      },
      (err: any) => {
        assert.equal(err.statusCode, 400)
        assert.match(err.message, /expired or does not exist/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // DB. _sendOtp invalidates prior unverified OTP when a new OTP is issued
  // --------------------------------------------------------------------------
  test('DB. _sendOtp invalidates prior unverified OTP when a new OTP is issued', async () => {
    const email = `otp_inval_${Date.now()}@jewelos.internal`
    const phone = `74${Math.floor(10000000 + Math.random() * 90000000)}`
    const invite = await onboardingService.createInvite({
      name: 'OTP Invalidation Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    const oldHash = createHash('sha256').update('111111').digest('hex')
    const priorOtp = await prisma.onboardingOtp.create({
      data: {
        onboardingId: invite.onboarding.id,
        type: 'EMAIL',
        target: email,
        otpHash: oldHash,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        resendAvailableAt: new Date(Date.now() - 5000), // Cooldown passed
        attempts: 0,
      },
    })

    // Call sendEmailOtp (in test env with @jewelos.internal, simulated dispatch succeeds)
    const result = await onboardingService.sendEmailOtp(invite.onboarding.id, testCompany.id)
    assert.equal(result.cooldownSeconds, 60)

    // Check prior OTP is now expired
    const refetchedPrior = await prisma.onboardingOtp.findUnique({
      where: { id: priorOtp.id },
    })
    assert.ok(refetchedPrior)
    assert.ok(refetchedPrior.expiresAt.getTime() <= Date.now(), 'Prior OTP expiresAt must be set to current time')

    // Exactly one active unverified OTP exists
    const activeOtps = await prisma.onboardingOtp.findMany({
      where: {
        onboardingId: invite.onboarding.id,
        type: 'EMAIL',
        verifiedAt: null,
        expiresAt: { gt: new Date() },
      },
    })
    assert.equal(activeOtps.length, 1)
    assert.notEqual(activeOtps[0]!.id, priorOtp.id)
  })

  // --------------------------------------------------------------------------
  // DC. _sendOtp enforces 60-second resend cooldown before allowing another OTP request
  // --------------------------------------------------------------------------
  test('DC. _sendOtp enforces 60-second resend cooldown before allowing another OTP request', async () => {
    const email = `otp_cool_${Date.now()}@jewelos.internal`
    const phone = `74${Math.floor(10000000 + Math.random() * 90000000)}`
    const invite = await onboardingService.createInvite({
      name: 'Cooldown Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    // Insert an active OTP with resend cooldown 45s in future
    await prisma.onboardingOtp.create({
      data: {
        onboardingId: invite.onboarding.id,
        type: 'EMAIL',
        target: email,
        otpHash: createHash('sha256').update('222222').digest('hex'),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        resendAvailableAt: new Date(Date.now() + 45000),
        attempts: 0,
      },
    })

    await assert.rejects(
      async () => {
        await onboardingService.sendEmailOtp(invite.onboarding.id, testCompany.id)
      },
      (err: any) => {
        assert.equal(err.statusCode, 400)
        assert.match(err.message, /Please wait \d+ seconds before requesting another OTP/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // DD. _sendOtp enforces hourly rate limit (max 3 OTP requests per hour)
  // --------------------------------------------------------------------------
  test('DD. _sendOtp enforces hourly rate limit (max 3 OTP requests per hour)', async () => {
    const email = `otp_rate_${Date.now()}@jewelos.internal`
    const phone = `74${Math.floor(10000000 + Math.random() * 90000000)}`
    const invite = await onboardingService.createInvite({
      name: 'Rate Limit Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    // Insert 3 OTPs within the past 30 minutes, with resend cooldown in the past
    for (let i = 0; i < 3; i++) {
      await prisma.onboardingOtp.create({
        data: {
          onboardingId: invite.onboarding.id,
          type: 'EMAIL',
          target: email,
          otpHash: createHash('sha256').update(`99900${i}`).digest('hex'),
          createdAt: new Date(Date.now() - (30 - i * 5) * 60 * 1000),
          expiresAt: new Date(Date.now() - 1000),
          resendAvailableAt: new Date(Date.now() - 1000),
          attempts: 0,
        },
      })
    }

    await assert.rejects(
      async () => {
        await onboardingService.sendEmailOtp(invite.onboarding.id, testCompany.id)
      },
      (err: any) => {
        assert.equal(err.statusCode, 400)
        assert.match(err.message, /Too many OTP requests/i)
        return true
      },
    )
  })

  // --------------------------------------------------------------------------
  // DE. verifyOtpSchema rejects non-numeric or non-6-digit OTP formats
  // --------------------------------------------------------------------------
  test('DE. verifyOtpSchema rejects non-numeric or non-6-digit OTP formats', async () => {
    // Non-numeric
    const nonNumeric = verifyOtpSchema.safeParse({ body: { type: 'EMAIL', otp: '12345a' } })
    assert.equal(nonNumeric.success, false)
    if (!nonNumeric.success) {
      assert.ok(nonNumeric.error.issues.some((e: { message: string }) => e.message.includes('numeric')))
    }

    // Fewer than 6 digits
    const tooShort = verifyOtpSchema.safeParse({ body: { type: 'EMAIL', otp: '12345' } })
    assert.equal(tooShort.success, false)

    // More than 6 digits
    const tooLong = verifyOtpSchema.safeParse({ body: { type: 'EMAIL', otp: '1234567' } })
    assert.equal(tooLong.success, false)

    // Whitespace embedded
    const withSpace = verifyOtpSchema.safeParse({ body: { type: 'EMAIL', otp: ' 12345' } })
    assert.equal(withSpace.success, false)

    // Valid 6-digit numeric
    const valid = verifyOtpSchema.safeParse({ body: { type: 'EMAIL', otp: '987654' } })
    assert.equal(valid.success, true)
    if (valid.success) {
      assert.equal(valid.data.body.otp, '987654')
      assert.equal(valid.data.body.type, 'EMAIL')
    }
  })

  // --------------------------------------------------------------------------
  // DF. sendEmailOtp does not commit OTP or mark candidate verified if email delivery fails
  // --------------------------------------------------------------------------
  test('DF. sendEmailOtp does not commit OTP or mark candidate verified if email delivery fails', async () => {
    const email = `otp_fail_${Date.now()}@jewelos.internal`
    const phone = `74${Math.floor(10000000 + Math.random() * 90000000)}`
    const invite = await onboardingService.createInvite({
      name: 'Delivery Failure Candidate',
      email,
      phone,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    // Intercept sendEmailOtp to simulate an SMTP delivery failure
    const origSendEmailOtp = onboardingNotificationService.sendEmailOtp.bind(onboardingNotificationService)
    onboardingNotificationService.sendEmailOtp = async () => ({
      status: 'FAILED',
      message: 'SMTP authentication failed (535): Simulated delivery failure',
      recipient: 'masked@example.com',
    })

    try {
      await assert.rejects(
        async () => {
          await onboardingService.sendEmailOtp(invite.onboarding.id, testCompany.id)
        },
        (err: any) => {
          assert.equal(err.statusCode, 400)
          assert.match(err.message, /SMTP authentication failed \(535\)/i)
          return true
        },
      )

      // Ensure no OTP record was committed
      const otps = await prisma.onboardingOtp.findMany({
        where: { onboardingId: invite.onboarding.id },
      })
      assert.equal(otps.length, 0, 'No OTP should be created when delivery fails')

      // Ensure candidate emailVerified remained false
      const record = await prisma.employeeOnboarding.findUnique({
        where: { id: invite.onboarding.id },
        select: { emailVerified: true },
      })
      assert.equal(record?.emailVerified, false)
    } finally {
      onboardingNotificationService.sendEmailOtp = origSendEmailOtp
    }
  })

  test('DG. recordGoogleFormResponse idempotently records submission with responseId and timestamp', async () => {
    const invite = await onboardingService.createInvite({
      name: 'Google Form Candidate',
      email: `gf_${Date.now()}@jewelos.internal`,
      phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    // Initially googleFormSubmitted should be false
    const initial = await prisma.employeeOnboarding.findUnique({
      where: { id: invite.onboarding.id },
      select: { googleFormSubmitted: true, googleFormResponseId: true },
    })
    assert.equal(initial?.googleFormSubmitted, false)
    assert.equal(initial?.googleFormResponseId, null)

    // Record submission with a specific responseId
    const res1 = await onboardingService.recordGoogleFormResponse(
      { onboardingId: invite.onboarding.id },
      'RESP_TEST_12345',
      new Date().toISOString(),
      testCompany.id,
    )
    assert.equal(res1.googleFormSubmitted, true)
    assert.equal(res1.googleFormResponseId, 'RESP_TEST_12345')

    // Idempotent re-record with same responseId succeeds without error
    const res2 = await onboardingService.recordGoogleFormResponse(
      { onboardingId: invite.onboarding.id },
      'RESP_TEST_12345',
      undefined,
      testCompany.id,
    )
    assert.equal(res2.googleFormSubmitted, true)
    assert.equal(res2.googleFormResponseId, 'RESP_TEST_12345')

    // Masked response should return googleFormSubmitted
    const masked = await onboardingService.getOnboarding(invite.onboarding.id, testCompany.id)
    assert.equal(masked.googleFormSubmitted, true)
    assert.equal(masked.googleFormResponseId, 'RESP_TEST_12345')
  })

  test('DH. Multi-round correction workflow increments correctionRound, handles doc replacement, enforces re-upload, and transitions to RESUBMITTED', async () => {
    const invite = await onboardingService.createInvite({
      name: 'Correction Candidate',
      email: `corr_${Date.now()}@jewelos.internal`,
      phone: `92${Math.floor(10000000 + Math.random() * 90000000)}`,
      departmentId: testDept.id,
      designationId: testDesig.id,
      companyId: testCompany.id,
    })
    createdOnboardingIds.push(invite.onboarding.id)

    // Upload all 6 required documents
    const docTypes = ['PASSPORT_PHOTO', 'AADHAAR_FRONT', 'AADHAAR_BACK', 'PAN_FRONT', 'PAN_BACK', 'BANK_BOOK'] as const
    const uploadedDocs: Record<string, any> = {}
    for (const dt of docTypes) {
      uploadedDocs[dt] = await onboardingService.uploadDocument(
        invite.onboarding.id,
        dt,
        `${dt.toLowerCase()}.jpg`,
        600000,
        'image/jpeg',
        `/fake/uploads/${dt.toLowerCase()}.jpg`,
      )
    }

    // HR approves 5 docs, rejects 1 doc (PAN_FRONT) with mandatory reason
    for (const dt of docTypes) {
      if (dt === 'PAN_FRONT') {
        await onboardingService.verifyDocument(
          invite.onboarding.id,
          uploadedDocs[dt].id,
          'REJECT',
          'PAN photo is blurry. Please re-upload clear scan.',
          'hr-reviewer-1',
          testCompany.id,
        )
      } else {
        await onboardingService.verifyDocument(
          invite.onboarding.id,
          uploadedDocs[dt].id,
          'APPROVE',
          undefined,
          'hr-reviewer-1',
          testCompany.id,
        )
      }
    }

    // Status should now be CORRECTION_REQUIRED and correctionRound should be 1
    const onbAfterReject = await prisma.employeeOnboarding.findUnique({
      where: { id: invite.onboarding.id },
      select: { status: true, correctionRound: true },
    })
    assert.equal(onbAfterReject?.status, 'CORRECTION_REQUIRED')
    assert.equal(onbAfterReject?.correctionRound, 1)

    // Trying to submit corrections before re-uploading PAN_FRONT should fail
    await assert.rejects(
      async () => {
        await onboardingService.submitCorrections(invite.onboarding.id, 'I forgot to upload', testCompany.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /re-upload all rejected documents/i)
        return true
      },
    )

    // Re-upload PAN_FRONT
    const newPan = await onboardingService.uploadDocument(
      invite.onboarding.id,
      'PAN_FRONT',
      'pan_clear_v2.jpg',
      620000,
      'image/jpeg',
      '/fake/uploads/pan_clear_v2.jpg',
    )
    assert.equal(newPan.version, 2)
    assert.equal(newPan.correctionRound, 1)
    assert.equal(newPan.status, 'PENDING_VERIFICATION')

    // Previous PAN_FRONT should have isLatest: false
    const oldPan = await prisma.onboardingDocument.findUnique({
      where: { id: uploadedDocs['PAN_FRONT'].id },
      select: { isLatest: true },
    })
    assert.equal(oldPan?.isLatest, false)

    // Now candidate submits corrections -> transitions to RESUBMITTED
    const resubmitted = await onboardingService.submitCorrections(
      invite.onboarding.id,
      'Uploaded clear pan card scan as requested.',
      testCompany.id,
    )
    assert.equal(resubmitted.status, 'RESUBMITTED')

    // Audit log should record CORRECTIONS_SUBMITTED
    const auditLogs = await prisma.onboardingAuditLog.findMany({
      where: { onboardingId: invite.onboarding.id, action: 'CORRECTIONS_SUBMITTED' },
    })
    assert.equal(auditLogs.length, 1)
  })

  test('DI. Production safeguards reject invitation emails with localhost URLs when NODE_ENV is production', async () => {
    const origEnv = process.env.NODE_ENV
    const origSmtpHost = process.env.SMTP_HOST
    const origSmtpUser = process.env.SMTP_USER
    const origSmtpPass = process.env.SMTP_PASSWORD
    process.env.NODE_ENV = 'production'
    process.env.SMTP_HOST = 'smtp.gmail.com'
    process.env.SMTP_USER = 'jeweloshr144@gmail.com'
    process.env.SMTP_PASSWORD = 'app-password'
    try {
      const res = await onboardingNotificationService.sendEmailInvitation(
        {
          name: 'Prod Candidate',
          phone: '9876500000',
          email: 'prod_cand@example.com',
          token: 'test-token-1234',
          tokenExpiresAt: new Date(Date.now() + 86400000),
          companyName: 'Test Jewelers',
        },
        'http://localhost:3000/onboarding/test-token-1234',
        'Tomorrow',
      )

      assert.equal(res.status, 'FAILED')
      assert.match(res.message || '', /localhost URLs/i)
    } finally {
      process.env.NODE_ENV = origEnv
      if (origSmtpHost !== undefined) process.env.SMTP_HOST = origSmtpHost; else delete process.env.SMTP_HOST
      if (origSmtpUser !== undefined) process.env.SMTP_USER = origSmtpUser; else delete process.env.SMTP_USER
      if (origSmtpPass !== undefined) process.env.SMTP_PASSWORD = origSmtpPass; else delete process.env.SMTP_PASSWORD
    }
  })
})

