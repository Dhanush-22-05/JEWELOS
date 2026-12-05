import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
dotenv.config({ path: path.resolve(__dirname, '../../../backend/.env') })

import http from 'node:http'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import bcrypt from 'bcryptjs'

const TEST_PASSWORD = 'TestPassword!2026'

test('Comprehensive Custom Bespoke Production Order Video & Media Upload Verification', async (t) => {
  try {
  const server = http.createServer(app)
  await new Promise<void>((resolve) => server.listen(0, resolve))
  const port = (server.address() as any).port
  const baseUrl = `http://127.0.0.1:${port}/api/v1`

  // 1. Authenticate owner user with isolated ephemeral test credentials
  const company = await prisma.company.findFirstOrThrow({
    where: { status: 'ACTIVE', roles: { some: { code: 'OWNER' } } },
  })
  const ownerRole = await prisma.role.findFirstOrThrow({ where: { companyId: company.id, code: 'OWNER' } })
  const testHashed = await bcrypt.hash(TEST_PASSWORD, 10)
  const testOwnerEmail = `bespoke.owner.${Date.now()}@jewelos.test`
  const testOwner = await prisma.user.create({
    data: {
      email: testOwnerEmail,
      name: 'Bespoke Test Owner',
      password: testHashed,
      role: 'OWNER',
      mustSetPassword: false,
      companyMemberships: {
        create: {
          companyId: company.id,
          roleId: ownerRole.id,
        },
      },
    },
  })

  const loginRes = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testOwnerEmail, password: TEST_PASSWORD }),
  })
  assert.equal(loginRes.status, 200, 'Owner login failed')
  const loginData = await loginRes.json()
  const token = loginData.accessToken
  const companyId = loginData.user.companyId || company.id

  const createdOrderIds: string[] = []

  t.after(async () => {
    // Cleanup created test manufacturing orders
    if (createdOrderIds.length > 0) {
      await prisma.manufacturingOrderMaterial.deleteMany({
        where: { manufacturingOrderId: { in: createdOrderIds } },
      })
      await prisma.manufacturingOrder.deleteMany({
        where: { id: { in: createdOrderIds } },
      })
    }
    await prisma.userCompanyMembership.deleteMany({ where: { userId: testOwner.id } }).catch(() => {})
    await prisma.user.delete({ where: { id: testOwner.id } }).catch(() => {})
    server.close()
  })

  // Test 1: Upload 5.4MB MP4 video (simulating "dhanush-intro (1).mp4") and JPG reference image
  await t.test('1. Upload 5.4MB MP4 video and reference images in single multipart request', async () => {
    const videoSize = 5.4 * 1024 * 1024 // 5.4 MB
    const dummyVideo = Buffer.alloc(Math.floor(videoSize), 0x01)
    const dummyImage = Buffer.alloc(200 * 1024, 0x02) // 200 KB image

    const formData = new FormData()
    formData.append('files', new Blob([dummyVideo], { type: 'video/mp4' }), 'dhanush-intro (1).mp4')
    formData.append('files', new Blob([dummyImage], { type: 'image/jpeg' }), 'customer-sketch.jpg')

    const res = await fetch(`${baseUrl}/manufacturing/references/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })

    assert.equal(res.status, 200, `Expected 200 OK, got ${res.status}`)
    const json = await res.json()
    assert.equal(json.success, true)
    assert.equal(Array.isArray(json.data), true)
    assert.equal(json.data.length, 2)

    const videoRef = json.data.find((f: any) => f.fileName === 'dhanush-intro (1).mp4')
    assert.ok(videoRef, 'Video reference should be returned')
    assert.equal(videoRef.fileType, 'VIDEO')
    assert.equal(videoRef.mimeType, 'video/mp4')
    assert.ok(videoRef.fileSize >= 5 * 1024 * 1024, `Expected at least 5MB, got ${videoRef.fileSize}`)
    assert.ok(videoRef.fileUrl.startsWith('/uploads/manufacturing/references/'))

    const imgRef = json.data.find((f: any) => f.fileName === 'customer-sketch.jpg')
    assert.ok(imgRef, 'Image reference should be returned')
    assert.equal(imgRef.fileType, 'IMAGE')
    assert.equal(imgRef.mimeType, 'image/jpeg')
  })

  // Test 2: Reject oversized files (> 100MB) with clear message
  await t.test('2. Reject oversized reference files (> 100MB) with specific message', async () => {
    // Multer rejects when file size exceeds limits (100MB)
    // We can simulate with slightly over 100MB
    const oversizedBuffer = Buffer.alloc(101 * 1024 * 1024, 0x00)
    const formData = new FormData()
    formData.append('files', new Blob([oversizedBuffer], { type: 'video/mp4' }), 'huge-video.mp4')

    const res = await fetch(`${baseUrl}/manufacturing/references/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })

    assert.equal(res.status, 400, `Expected 400 Bad Request, got ${res.status}`)
    const json = await res.json()
    assert.equal(json.success, false)
    assert.ok(json.message.includes('100MB') || json.message.includes('File size exceeds'), `Expected 100MB size message, got: ${json.message}`)
  })

  // Test 3: Reject disallowed file formats (e.g. .exe, .zip) with clear message
  await t.test('3. Reject disallowed file formats (.exe, .zip) with specific error message', async () => {
    const dummyBadFile = Buffer.alloc(1024, 0x00)
    const formData = new FormData()
    formData.append('files', new Blob([dummyBadFile], { type: 'application/x-msdownload' }), 'malware.exe')

    const res = await fetch(`${baseUrl}/manufacturing/references/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })

    assert.equal(res.status, 400, `Expected 400 Bad Request, got ${res.status}`)
    const json = await res.json()
    assert.equal(json.success, false)
    assert.ok(json.message.includes('Invalid file type'), `Expected invalid file type message, got: ${json.message}`)
  })

  // Test 4: Create and submit Custom Bespoke order with 5.4MB video and image attached
  await t.test('4. End-to-end Custom Bespoke Order Creation, Submission, and Persistence in PostgreSQL', async () => {
    // First upload references
    const videoSize = 5.4 * 1024 * 1024
    const dummyVideo = Buffer.alloc(Math.floor(videoSize), 0x01)
    const formData = new FormData()
    formData.append('files', new Blob([dummyVideo], { type: 'video/mp4' }), 'dhanush-intro (1).mp4')

    const uploadRes = await fetch(`${baseUrl}/manufacturing/references/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })
    const uploadJson = await uploadRes.json()
    const uploadedRefs = uploadJson.data

    // Create bespoke order
    const orderPayload = {
      quantity: 1,
      targetWeight: 24.5,
      labourRate: 150,
      priority: 'HIGH',
      notes: 'Category: Necklace | Design: 22K Traditional Bridal Choker | Metal: GOLD 22K (916)',
      materials: [{
        itemType: 'METAL',
        metalType: 'GOLD',
        purity: '22K (916)',
        plannedWeight: 24.5,
        plannedQuantity: 1,
        unit: 'GRAM',
        description: 'GOLD 22K (916) Raw Material',
      }],
      designDescription: 'South Indian temple antique choker with Lakshmi motif',
      customerRequirements: 'Inner circumference 14.5 inches, lightweight filigree back',
      specialDesignInstructions: 'Dual tone antique finish, no sharp edges',
      referenceNotes: 'Approved customer WhatsApp sample dhanush-intro (1).mp4',
      references: uploadedRefs,
    }

    const orderRes = await fetch(`${baseUrl}/manufacturing/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(orderPayload),
    })

    assert.equal(orderRes.status, 201, `Expected 201 Created, got ${orderRes.status}`)
    const orderJson = await orderRes.json()
    assert.equal(orderJson.success, true)
    const orderId = orderJson.data.id
    createdOrderIds.push(orderId)

    // Verify bespoke properties in returned response
    assert.equal(orderJson.data.status, 'DRAFT')
    assert.equal(orderJson.data.designDescription, orderPayload.designDescription)
    assert.equal(orderJson.data.customerRequirements, orderPayload.customerRequirements)
    assert.equal(orderJson.data.specialDesignInstructions, orderPayload.specialDesignInstructions)
    assert.equal(orderJson.data.referenceNotes, orderPayload.referenceNotes)
    assert.equal(orderJson.data.references.length, 1)
    assert.equal(orderJson.data.references[0].fileName, 'dhanush-intro (1).mp4')
    assert.equal(orderJson.data.references[0].fileType, 'VIDEO')

    // Submit order ("Save & Submit Order" workflow)
    const submitRes = await fetch(`${baseUrl}/manufacturing/orders/${orderId}/submit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(submitRes.status, 200, `Expected 200 OK on submit, got ${submitRes.status}`)
    const submitJson = await submitRes.json()
    assert.equal(submitJson.data.status, 'SUBMITTED')

    // Directly verify in PostgreSQL database
    const dbOrder = await prisma.manufacturingOrder.findUniqueOrThrow({
      where: { id: orderId },
      include: { materials: true },
    })
    assert.equal(dbOrder.status, 'SUBMITTED')
    assert.ok(dbOrder.notes?.includes('<!--BESPOKE_METADATA:'), 'Database notes must contain serialized bespoke metadata')
    assert.ok(dbOrder.notes?.includes('dhanush-intro (1).mp4'), 'Database notes must reference video filename')

    // Fetch order list and verify it appears with references
    const listRes = await fetch(`${baseUrl}/manufacturing/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(listRes.status, 200)
    const listJson = await listRes.json()
    const found = listJson.data.find((o: any) => o.id === orderId)
    assert.ok(found, 'Created bespoke order must appear in manufacturing orders list')
    assert.equal(found.status, 'SUBMITTED')
    assert.equal(found.references?.length, 1)
    assert.equal(found.references[0].fileName, 'dhanush-intro (1).mp4')
  })

  // Test 5: Verify orders without attachments (0 attachments) save cleanly without errors
  await t.test('5. Orders without attachments save cleanly without regression', async () => {
    const orderPayload = {
      quantity: 1,
      targetWeight: 10.0,
      labourRate: 150,
      priority: 'MEDIUM',
      notes: 'Category: Ring | Design: Simple 18K Solitaire Ring | Metal: GOLD 18K',
      materials: [{
        itemType: 'METAL',
        metalType: 'GOLD',
        purity: '18K',
        plannedWeight: 10.0,
        plannedQuantity: 1,
        unit: 'GRAM',
        description: 'GOLD 18K Raw Material',
      }],
      designDescription: 'Simple band',
      // No references attached
    }

    const orderRes = await fetch(`${baseUrl}/manufacturing/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(orderPayload),
    })

    assert.equal(orderRes.status, 201)
    const orderJson = await orderRes.json()
    createdOrderIds.push(orderJson.data.id)
    assert.equal(orderJson.data.status, 'DRAFT')
    assert.deepEqual(orderJson.data.references, [])
  })

  // Test 6: Verify company-level warehouse (branchId: null) can be used by branch orders
  await t.test('6. Company-level warehouse (branchId: null) works with branch orders without mismatch error', async () => {
    // Find an active company warehouse with branchId: null
    const companyVault = await prisma.warehouse.findFirst({
      where: { companyId, branchId: null, status: 'ACTIVE' },
    })

    if (companyVault) {
      // Find a branch for this company
      const branch = await prisma.branch.findFirst({
        where: { companyId },
      })

      const orderPayload = {
        quantity: 1,
        targetWeight: 5.0,
        labourRate: 150,
        sourceWarehouseId: companyVault.id,
        targetWarehouseId: companyVault.id,
        notes: 'Testing company-level warehouse with branch header',
        materials: [{
          itemType: 'METAL',
          metalType: 'GOLD',
          purity: '22K',
          plannedWeight: 5.0,
          plannedQuantity: 1,
          unit: 'GRAM',
        }],
      }

      const orderRes = await fetch(`${baseUrl}/manufacturing/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(branch ? { 'x-branch-id': branch.id } : {}),
        },
        body: JSON.stringify(orderPayload),
      })

      assert.equal(orderRes.status, 201, `Expected 201 Created for company warehouse, got ${orderRes.status}`)
      const orderJson = await orderRes.json()
      createdOrderIds.push(orderJson.data.id)
    }
  })
  } catch (err) {
    console.error('BESPOKE UPLOAD TEST ERROR:', err)
    throw err
  }
})
