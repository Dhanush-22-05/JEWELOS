import assert from 'node:assert/strict'
import { test, describe } from 'node:test'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import jwt from 'jsonwebtoken'
import { app } from '../app'
import { prisma } from '../lib/prisma'

const JWT_SECRET = process.env.JWT_SECRET || 'development_jwt_secret_key_minimum_32_characters_long_12345'

async function jsonRequest(
  baseUrl: string,
  method: string,
  path: string,
  token?: string,
  options: { body?: unknown; headers?: Record<string, string> } = {}
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  })
  const text = await res.text()
  let parsed: any = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = { raw: text }
  }
  return { status: res.status, body: parsed }
}

function signUserToken(userId: string, role: string): string {
  return jwt.sign({ userId, role, tokenVersion: 0 }, JWT_SECRET, { expiresIn: '1h' })
}

describe('JewelOS CRM Offers — Backend Integration Suite (CRUD, Festive Presets, Date Integrity & Tenant Isolation)', () => {
  test('verifies full lifecycle: auth gating, normal offer, all festive templates, edit date stability, tenant isolation, and audit recording', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`

    // Setup HTTP server
    const server: http.Server = app.listen(0, '127.0.0.1')
    await new Promise<void>((resolve) => server.once('listening', () => resolve()))
    const port = (server.address() as AddressInfo).port
    const baseUrl = `http://127.0.0.1:${port}/api/v1`

    // Ensure required permissions exist in Permission catalog
    const requiredPermissions = [
      'campaigns:read',
      'campaigns:create',
      'campaigns:send',
      'campaigns:export',
    ]
    for (const code of requiredPermissions) {
      await prisma.permission.upsert({
        where: { code },
        update: {},
        create: { code, description: `Campaign permission ${code}` },
      })
    }

    // Seed test companies and users for tenant isolation testing
    const companyA = await prisma.company.create({
      data: {
        name: `Company A ${suffix}`,
        status: 'ACTIVE',
      },
    })
    const companyB = await prisma.company.create({
      data: {
        name: `Company B ${suffix}`,
        status: 'ACTIVE',
      },
    })

    const roleA = await prisma.role.create({
      data: {
        companyId: companyA.id,
        name: 'Admin Role A',
        code: `ADMIN_A_${suffix}`.slice(0, 20),
        permissions: {
          create: requiredPermissions.map((permissionCode) => ({ permissionCode })),
        },
      },
    })

    const roleB = await prisma.role.create({
      data: {
        companyId: companyB.id,
        name: 'Admin Role B',
        code: `ADMIN_B_${suffix}`.slice(0, 20),
        permissions: {
          create: requiredPermissions.map((permissionCode) => ({ permissionCode })),
        },
      },
    })

    const userA = await prisma.user.create({
      data: {
        email: `usera_${suffix}@jewelos.test`,
        name: 'Owner User A',
        role: 'OWNER',
        tokenVersion: 0,
        companyMemberships: {
          create: { companyId: companyA.id, roleId: roleA.id },
        },
      },
    })

    const userB = await prisma.user.create({
      data: {
        email: `userb_${suffix}@jewelos.test`,
        name: 'Owner User B',
        role: 'OWNER',
        tokenVersion: 0,
        companyMemberships: {
          create: { companyId: companyB.id, roleId: roleB.id },
        },
      },
    })

    const tokenA = signUserToken(userA.id, 'OWNER')
    const tokenB = signUserToken(userB.id, 'OWNER')

    const createdCampaignIds: string[] = []

    try {
      // 1. UNAUTHORIZED TEST: DELETE /campaigns/:id without token must return 401
      const unauthRes = await jsonRequest(baseUrl, 'DELETE', `/campaigns/non-existent-id?companyId=${companyA.id}`)
      assert.equal(unauthRes.status, 401, 'Unauthenticated request must be rejected with 401')
      assert.equal(unauthRes.body?.code, 'UNAUTHORIZED')

      // 2. CREATE A NORMAL OFFER
      const startDate = new Date(Date.now() + 86400000).toISOString()
      const expiryDate = new Date(Date.now() + 86400000 * 30).toISOString()

      const createRes = await jsonRequest(baseUrl, 'POST', '/campaigns', tokenA, {
        body: {
          companyId: companyA.id,
          title: 'Festive Gold Coins Promo',
          description: 'Flat 5% discount on 22K gold jewellery and coins',
          offerType: 'PERCENTAGE_DISCOUNT',
          discountValue: 5,
          startsAt: startDate,
          expiresAt: expiryDate,
          applicableItems: ['Gold Coins', 'Bangles'],
          minimumPurchase: 25000,
          terms: 'Standard KYC required.',
        },
      })
      assert.equal(createRes.status, 200, `Campaign creation should succeed (got status ${createRes.status})`)
      assert.ok(createRes.body?.id, 'Campaign must have an ID')
      assert.equal(createRes.body?.title, 'Festive Gold Coins Promo')
      assert.equal(createRes.body?.status, 'DRAFT')
      assert.equal(createRes.body?.discountValue, 5)
      const normalCampaignId = createRes.body.id
      createdCampaignIds.push(normalCampaignId)

      // 3. TEST EVERY FESTIVE TEMPLATE
      const templates = [
        {
          title: 'Diwali Dhamaka - Zero Making Charges',
          offerType: 'MAKING_CHARGE_DISCOUNT',
          discountValue: 100,
          description: 'Celebrate Diwali with zero making charges on all 22K gold & diamond jewellery.',
          terms: 'Valid on gold jewellery above 10 grams.',
        },
        {
          title: 'Dhanteras Shubh Muhurat - Complimentary Gold Coin',
          offerType: 'FESTIVAL_OFFER',
          discountValue: 10,
          description: 'Get a free 24K 1-gram certified gold coin on every jewellery purchase above ₹50,000.',
          terms: 'One coin per customer account.',
        },
        {
          title: 'Akshaya Tritiya Gold Rush - Special Rate Lock',
          offerType: 'PERCENTAGE_DISCOUNT',
          discountValue: 20,
          description: "Advance book your gold at today's rate with 20% flat discount on making charges.",
          terms: 'Rate protection valid for up to 30 days.',
        },
        {
          title: 'Royal Wedding Season Special - Bridal Ensembles',
          offerType: 'NEW_COLLECTION',
          discountValue: 15,
          description: 'Handcrafted bridal sets with 15% discount on custom CAD designs.',
          terms: 'Applies to full bridal set bookings.',
        },
        {
          title: 'Eid Mubarak Collection Special',
          offerType: 'FIXED_DISCOUNT',
          discountValue: 2500,
          description: 'Flat ₹2,500 off on antique gold jewellery and uncut polki sets.',
          terms: 'Minimum purchase of ₹40,000 required.',
        },
        {
          title: 'New Year Sparkle Diamond Promo',
          offerType: 'PERCENTAGE_DISCOUNT',
          discountValue: 25,
          description: 'Ring in the New Year with 25% off on certified solitaire diamonds.',
          terms: 'Valid on certified natural diamonds.',
        },
      ]

      for (const tpl of templates) {
        const tplRes = await jsonRequest(baseUrl, 'POST', '/campaigns', tokenA, {
          body: {
            companyId: companyA.id,
            title: tpl.title,
            description: tpl.description,
            offerType: tpl.offerType,
            discountValue: tpl.discountValue,
            startsAt: startDate,
            expiresAt: expiryDate,
            applicableItems: ['All Festive Jewellery'],
            terms: tpl.terms,
          },
        })
        assert.equal(tplRes.status, 200, `Template "${tpl.title}" must create successfully`)
        assert.equal(tplRes.body?.offerType, tpl.offerType)
        assert.equal(tplRes.body?.discountValue, tpl.discountValue)
        createdCampaignIds.push(tplRes.body.id)
      }

      // 4. EDIT EXISTING CAMPAIGN & CONFIRM IST DATE STABILITY
      const fixedStart = '2026-11-25T10:30:00.000Z'
      const fixedExpiry = '2026-12-25T20:00:00.000Z'

      const editRes = await jsonRequest(baseUrl, 'PATCH', `/campaigns/${normalCampaignId}`, tokenA, {
        body: {
          companyId: companyA.id,
          title: 'Festive Gold Coins Promo - Updated Edition',
          description: 'Flat 7.5% discount on 22K gold jewellery and coins',
          offerType: 'PERCENTAGE_DISCOUNT',
          discountValue: 7.5,
          startsAt: fixedStart,
          expiresAt: fixedExpiry,
          applicableItems: ['Gold Coins', 'Bangles', 'Chains'],
        },
      })
      assert.equal(editRes.status, 200, 'Edit must succeed')
      assert.equal(editRes.body?.title, 'Festive Gold Coins Promo - Updated Edition')
      assert.equal(editRes.body?.discountValue, 7.5)
      assert.equal(new Date(editRes.body?.startsAt).toISOString(), fixedStart, 'Start date must not shift')
      assert.equal(new Date(editRes.body?.expiresAt).toISOString(), fixedExpiry, 'Expiry date must not shift')

      // Fetch campaign and confirm dates unchanged
      const fetchRes = await jsonRequest(baseUrl, 'GET', `/campaigns/${normalCampaignId}?companyId=${companyA.id}`, tokenA)
      assert.equal(fetchRes.status, 200)
      const fetchedCampaign = fetchRes.body?.campaign ?? fetchRes.body
      assert.equal(new Date(fetchedCampaign?.startsAt).toISOString(), fixedStart)
      assert.equal(new Date(fetchedCampaign?.expiresAt).toISOString(), fixedExpiry)

      // 5. TEST NON-DRAFT DELETION REJECTION (SCHEDULED / ACTIVE cannot be deleted)
      await prisma.offerCampaign.update({
        where: { id: normalCampaignId },
        data: { status: 'SCHEDULED' },
      })
      const delScheduledRes = await jsonRequest(baseUrl, 'DELETE', `/campaigns/${normalCampaignId}?companyId=${companyA.id}`, tokenA)
      assert.equal(delScheduledRes.status, 409, 'Deleting a SCHEDULED campaign must return 409')
      assert.equal(delScheduledRes.body?.code, 'CAMPAIGN_NOT_DELETABLE')

      // Revert to DRAFT
      await prisma.offerCampaign.update({
        where: { id: normalCampaignId },
        data: { status: 'DRAFT' },
      })

      // 6. TENANT ISOLATION: User B (Company B) cannot delete Company A campaign
      const crossTenantDel = await jsonRequest(baseUrl, 'DELETE', `/campaigns/${normalCampaignId}?companyId=${companyB.id}`, tokenB)
      assert.ok(
        crossTenantDel.status === 403 || crossTenantDel.status === 404,
        `Cross-company deletion must be rejected with 403 or 404 (got ${crossTenantDel.status})`
      )
      // Confirm campaign still exists in database
      const stillExists = await prisma.offerCampaign.findUnique({ where: { id: normalCampaignId } })
      assert.ok(stillExists, 'Campaign must not be deleted by cross-tenant request')

      // 7. SUCCESSFUL DRAFT DELETION & AUDIT EVENT CREATION
      const delSuccessRes = await jsonRequest(baseUrl, 'DELETE', `/campaigns/${normalCampaignId}?companyId=${companyA.id}`, tokenA)
      assert.equal(delSuccessRes.status, 200, 'Draft deletion must return 200')
      assert.equal(delSuccessRes.body?.success, true)

      // Verify campaign is deleted from OfferCampaign
      const afterDel = await prisma.offerCampaign.findUnique({ where: { id: normalCampaignId } })
      assert.equal(afterDel, null, 'Campaign must be completely removed from OfferCampaign')

      // Verify SecurityAuditEvent was created with action 'CAMPAIGN_DRAFT_DELETED'
      const auditEvent = await prisma.securityAuditEvent.findFirst({
        where: {
          targetId: normalCampaignId,
          action: 'CAMPAIGN_DRAFT_DELETED',
        },
      })
      assert.ok(auditEvent, 'An audit record with action CAMPAIGN_DRAFT_DELETED must be created')
      assert.equal(auditEvent.userId, userA.id)
      assert.equal(auditEvent.targetType, 'CAMPAIGN')

    } catch (err) {
      console.error('ERROR CAUGHT IN TEST:', err)
      throw err
    } finally {
      // Clean up test campaigns
      if (createdCampaignIds.length) {
        await prisma.offerCampaign.deleteMany({
          where: { id: { in: createdCampaignIds } },
        })
      }
      // Clean up test audit records created for these test campaigns
      if (createdCampaignIds.length) {
        await prisma.securityAuditEvent.deleteMany({
          where: { targetId: { in: createdCampaignIds } },
        })
      }
      // Clean up test users and roles
      await prisma.userCompanyMembership.deleteMany({ where: { companyId: { in: [companyA.id, companyB.id] } } })
      await prisma.rolePermission.deleteMany({ where: { roleId: { in: [roleA.id, roleB.id] } } })
      await prisma.role.deleteMany({ where: { id: { in: [roleA.id, roleB.id] } } })
      await prisma.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } })
      await prisma.company.deleteMany({ where: { id: { in: [companyA.id, companyB.id] } } })

      server.close()
    }
  })
})
