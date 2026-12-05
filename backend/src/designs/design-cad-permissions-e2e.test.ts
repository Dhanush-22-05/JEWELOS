import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Server } from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import jwt from 'jsonwebtoken'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import { StandardPermissions } from '../common/constants/permissions'
import { seedPermissions } from '../scripts/seed-permissions'

test('JewelOS Design Catalog & CAD Models Permissions and Functionality Suite', async (t) => {
  const ts = Date.now()
  const jwtSecret = process.env.JWT_SECRET || 'test-jwt-secret-jewelos-dev-2026'
  process.env.JWT_SECRET = jwtSecret

  // 1. Setup Company A and Branches
  const companyA = await prisma.company.create({
    data: {
      name: `Design Test Company A ${ts}`,
      status: 'ACTIVE',
    },
  })

  const branchA = await prisma.branch.create({
    data: {
      companyId: companyA.id,
      name: `Main Showroom A ${ts}`,
      status: 'ACTIVE',
    },
  })

  // Setup Company B (for cross-tenant isolation testing)
  const companyB = await prisma.company.create({
    data: {
      name: `Design Foreign Company B ${ts}`,
      status: 'ACTIVE',
    },
  })

  // Roles in Company A
  const ownerRoleA = await prisma.role.create({
    data: {
      companyId: companyA.id,
      code: 'OWNER',
      name: 'Owner',
    },
  })

  const managerRoleA = await prisma.role.create({
    data: {
      companyId: companyA.id,
      code: 'MANAGER',
      name: 'Manager',
    },
  })

  // Create an Unprivileged Role with NO design/cad permissions
  const unprivRoleA = await prisma.role.create({
    data: {
      companyId: companyA.id,
      code: `RESTRICTED_${ts}`,
      name: 'Restricted User',
      description: 'Role with no design or CAD access',
    },
  })

  // Ensure all permissions are seeded in database and mapped to OWNER/MANAGER
  await seedPermissions(prisma)

  // Users
  // 1. Owner Admin User
  const adminUser = await prisma.user.create({
    data: {
      email: `admin.${ts}@jewelos.test`,
      name: `Admin Owner ${ts}`,
      role: 'OWNER',
      tokenVersion: 1,
      companyMemberships: {
        create: {
          companyId: companyA.id,
          roleId: ownerRoleA.id,
        },
      },
    },
  })

  // 2. Authorized Manager User
  const managerUser = await prisma.user.create({
    data: {
      email: `manager.${ts}@jewelos.test`,
      name: `Manager User ${ts}`,
      role: 'MANAGER',
      tokenVersion: 1,
      companyMemberships: {
        create: {
          companyId: companyA.id,
          roleId: managerRoleA.id,
        },
      },
      branchMemberships: {
        create: {
          companyId: companyA.id,
          branchId: branchA.id,
          roleId: managerRoleA.id,
        },
      },
    },
  })

  // 3. Unauthorized User (no design or CAD permissions)
  const unprivUser = await prisma.user.create({
    data: {
      email: `unpriv.${ts}@jewelos.test`,
      name: `Unprivileged User ${ts}`,
      role: 'EMPLOYEE',
      tokenVersion: 1,
      companyMemberships: {
        create: {
          companyId: companyA.id,
          roleId: unprivRoleA.id,
        },
      },
    },
  })

  // Tokens
  const adminToken = jwt.sign(
    { userId: adminUser.id, role: adminUser.role, tokenVersion: adminUser.tokenVersion },
    jwtSecret,
    { expiresIn: '1h' }
  )

  const managerToken = jwt.sign(
    { userId: managerUser.id, role: managerUser.role, tokenVersion: managerUser.tokenVersion },
    jwtSecret,
    { expiresIn: '1h' }
  )

  const unprivToken = jwt.sign(
    { userId: unprivUser.id, role: unprivUser.role, tokenVersion: unprivUser.tokenVersion },
    jwtSecret,
    { expiresIn: '1h' }
  )

  // Start ephemeral HTTP server
  const server = app.listen(0, '127.0.0.1')
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  const address = (server as Server).address()
  assert.ok(address && typeof address !== 'string')
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`

  try {
    let createdDesignId = ''
    let createdDesignNumber = ''
    let createdCadId = ''
    let createdCollectionId = ''

    // ─── Test 1: Admin Access to Design Catalog, CAD Models, & Collections ───────
    await t.test('1. Admin user can access Design Catalog, CAD models, and Collections', async () => {
      const resDesigns = await fetch(`${baseUrl}/designs`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(resDesigns.status, 200, 'Admin should have permission to view designs')
      const bodyDesigns = await resDesigns.json()
      assert.equal(bodyDesigns.success, true)
      assert.ok(Array.isArray(bodyDesigns.data))

      const resCad = await fetch(`${baseUrl}/cad-models`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(resCad.status, 200, 'Admin should have permission to view CAD models')
      const bodyCad = await resCad.json()
      assert.equal(bodyCad.success, true)
      assert.ok(Array.isArray(bodyCad.data))

      const resCollections = await fetch(`${baseUrl}/collections`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(resCollections.status, 200, 'Admin should have permission to view Collections')
      const bodyCollections = await resCollections.json()
      assert.equal(bodyCollections.success, true)
      assert.ok(Array.isArray(bodyCollections.data))
    })

    // ─── Test 2: Authorized Manager Access ───────────────────────────────────────
    await t.test('2. Authorized Manager with role permissions can view designs and CAD models', async () => {
      const res = await fetch(`${baseUrl}/designs`, {
        headers: { Authorization: `Bearer ${managerToken}`, 'x-branch-id': branchA.id },
      })
      assert.equal(res.status, 200, 'Manager with DESIGNS_VIEW should access designs')
      const body = await res.json()
      assert.equal(body.success, true)
    })

    // ─── Test 3: Unauthorized Access Denied with 403 FORBIDDEN ─────────────────
    await t.test('3. Unauthorized user without design permissions receives 403 FORBIDDEN', async () => {
      const res = await fetch(`${baseUrl}/designs`, {
        headers: { Authorization: `Bearer ${unprivToken}` },
      })
      assert.equal(res.status, 403, 'User without permissions must receive HTTP 403')
      const body = await res.json()
      assert.equal(body.code, 'FORBIDDEN')

      const resCad = await fetch(`${baseUrl}/cad-models`, {
        headers: { Authorization: `Bearer ${unprivToken}` },
      })
      assert.equal(resCad.status, 403, 'User without CAD permissions must receive HTTP 403')

      const resCreate = await fetch(`${baseUrl}/designs`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${unprivToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'Unauthorized Design',
          category: 'Rings',
          metal: 'Gold',
          purity: '22K',
        }),
      })
      assert.equal(resCreate.status, 403, 'Unauthorized create design must receive HTTP 403')
    })

    // ─── Test 4: Design CRUD Operations ─────────────────────────────────────────
    await t.test('4. Design CRUD: create, get by id, search, update, and archive/delete', async () => {
      // Create Design
      const createRes = await fetch(`${baseUrl}/designs`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'Royal Heritage Temple Necklace',
          description: 'Handcrafted temple jewellery with ruby cabochons and nakshi work.',
          category: 'Necklaces',
          metal: 'Gold',
          purity: '22K',
          style: 'Temple / Antique',
          status: 'ACTIVE',
          expectedGrossWeight: 68.5,
          expectedNetWeight: 62.0,
          laborChargePerGram: 850,
          makingChargeType: 'PER_GRAM',
          companyId: companyA.id,
        }),
      })

      assert.equal(createRes.status, 201)
      const createBody = await createRes.json()
      assert.equal(createBody.success, true)
      assert.equal(createBody.data.name, 'Royal Heritage Temple Necklace')
      assert.ok(createBody.data.designNumber.startsWith('DES-'))
      createdDesignId = createBody.data.id
      createdDesignNumber = createBody.data.designNumber

      // Get Design By ID with linkages
      const getRes = await fetch(`${baseUrl}/designs/${createdDesignId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(getRes.status, 200)
      const getBody = await getRes.json()
      assert.equal(getBody.data.id, createdDesignId)
      assert.ok(Array.isArray(getBody.data.cadModels))
      assert.ok(Array.isArray(getBody.data.collectionDesigns))

      // Search Design by Name and Metal
      const searchRes = await fetch(`${baseUrl}/designs?query=Royal+Heritage&metal=Gold`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(searchRes.status, 200)
      const searchBody = await searchRes.json()
      assert.ok(searchBody.data.some((d: any) => d.id === createdDesignId))

      // Update Design
      const updateRes = await fetch(`${baseUrl}/designs/${createdDesignId}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'Royal Heritage Temple Necklace (Revised)',
          expectedGrossWeight: 70.0,
          laborChargePerGram: 900,
        }),
      })
      assert.equal(updateRes.status, 200)
      const updateBody = await updateRes.json()
      assert.equal(updateBody.data.name, 'Royal Heritage Temple Necklace (Revised)')
      assert.equal(Number(updateBody.data.expectedGrossWeight), 70.0)

      // Test Duplicate Design Code rejection
      const dupRes = await fetch(`${baseUrl}/designs`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          designNumber: createdDesignNumber,
          name: 'Duplicate Design',
          category: 'Rings',
          metal: 'Gold',
          purity: '22K',
          companyId: companyA.id,
        }),
      })
      assert.equal(dupRes.status, 400, 'Duplicate designNumber in same company must be rejected')
    })

    // ─── Test 5: CAD Models Upload, Linkage, Approval, & Secure Download ─────────
    await t.test('5. CAD Models: upload, link to design, approve status, and secure download', async () => {
      // Prepare temporary test CAD file on disk
      const uploadDir = path.resolve(process.cwd(), 'uploads', 'cad')
      fs.mkdirSync(uploadDir, { recursive: true })
      const sampleFileName = `test_cad_${ts}.stl`
      const sampleFilePath = path.join(uploadDir, sampleFileName)
      fs.writeFileSync(sampleFilePath, 'solid test_cad\nfacet normal 0 0 0\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid test_cad')

      // Use FormData from global fetch/undici
      const formData = new FormData()
      const blob = new Blob([fs.readFileSync(sampleFilePath)], { type: 'application/octet-stream' })
      formData.append('file', blob, sampleFileName)
      formData.append('name', 'Temple Necklace 3D Master CAD')
      formData.append('version', 'v1.0')
      formData.append('designId', createdDesignId)
      formData.append('software', 'MatrixGold')
      formData.append('metalWeightEstimate', '65.5')
      formData.append('diamondWeightEstimate', '1.25')

      const uploadRes = await fetch(`${baseUrl}/cad-models`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
        body: formData,
      })

      assert.equal(uploadRes.status, 201, 'CAD model upload should succeed')
      const uploadBody = await uploadRes.json()
      assert.equal(uploadBody.success, true)
      assert.equal(uploadBody.data.designId, createdDesignId)
      assert.equal(uploadBody.data.fileFormat, 'STL')
      assert.equal(uploadBody.data.status, 'PENDING')
      createdCadId = uploadBody.data.id

      // List CAD Models filtered by designId
      const listCadRes = await fetch(`${baseUrl}/cad-models?designId=${createdDesignId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(listCadRes.status, 200)
      const listCadBody = await listCadRes.json()
      assert.ok(listCadBody.data.some((c: any) => c.id === createdCadId))

      // Approval Workflow: Update CAD status to APPROVED
      const statusRes = await fetch(`${baseUrl}/cad-models/${createdCadId}/status`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: 'APPROVED',
          approvalNotes: 'Casting dimensions and prong thickness approved for casting.',
        }),
      })
      assert.equal(statusRes.status, 200)
      const statusBody = await statusRes.json()
      assert.equal(statusBody.data.status, 'APPROVED')
      assert.equal(statusBody.data.approvalNotes, 'Casting dimensions and prong thickness approved for casting.')
      assert.equal(statusBody.data.approvedBy, adminUser.id)

      // Secure File Download Endpoint
      const downloadRes = await fetch(`${baseUrl}/cad-models/${createdCadId}/download`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(downloadRes.status, 200)
      assert.ok(downloadRes.headers.get('content-disposition')?.includes('attachment'))
      const downloadedContent = await downloadRes.text()
      assert.ok(downloadedContent.includes('solid test_cad'), 'Downloaded content must match uploaded CAD file')

      // Clean up sample file
      if (fs.existsSync(sampleFilePath)) fs.unlinkSync(sampleFilePath)
    })

    // ─── Test 6: Seasonal Collections & Design Association ─────────────────────
    await t.test('6. Seasonal Collections: create collection, add designs, prevent duplicate association', async () => {
      // Create Seasonal Collection
      const colRes = await fetch(`${baseUrl}/collections`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `Diwali Royal Heritage ${ts}`,
          code: `DWH_${ts}`,
          season: 'FESTIVE',
          year: 2026,
          theme: 'Grand Antique Bridal Temple Sets',
          designIds: [createdDesignId],
          companyId: companyA.id,
        }),
      })

      assert.equal(colRes.status, 201)
      const colBody = await colRes.json()
      assert.equal(colBody.success, true)
      assert.equal(colBody.data.name, `Diwali Royal Heritage ${ts}`)
      createdCollectionId = colBody.data.id

      // Verify Collection contains the Design
      const getColRes = await fetch(`${baseUrl}/collections/${createdCollectionId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(getColRes.status, 200)
      const getColBody = await getColRes.json()
      assert.ok(getColBody.data.designs.some((d: any) => d.designId === createdDesignId))

      // Prevent Duplicate Design association
      const addDupRes = await fetch(`${baseUrl}/collections/${createdCollectionId}/designs`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          designIds: [createdDesignId],
        }),
      })
      assert.equal(addDupRes.status, 200)
      const addDupBody = await addDupRes.json()
      // Duplicate should be deduplicated cleanly without database constraint crash
      assert.equal(addDupBody.success, true)

      // Remove Design from Collection
      const removeRes = await fetch(`${baseUrl}/collections/${createdCollectionId}/designs/${createdDesignId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(removeRes.status, 200)
      const removeBody = await removeRes.json()
      assert.ok(!removeBody.data.designs?.some((d: any) => d.designId === createdDesignId))
    })

    // ─── Test 7: Cross-Company Isolation ────────────────────────────────────────
    await t.test('7. Cross-company access is isolated and protected against data leakage', async () => {
      // Create Design in Company B
      const designB = await prisma.design.create({
        data: {
          companyId: companyB.id,
          designNumber: `DES-B-${ts}`,
          name: 'Exclusive Company B Design',
          category: 'Bangles',
          metal: 'Gold',
          purity: '22K',
          expectedGrossWeight: 45.0,
          expectedNetWeight: 40.0,
        },
      })

      // Querying without explicit foreign company filter should NOT leak Company B designs
      const res = await fetch(`${baseUrl}/designs`, {
        headers: { Authorization: `Bearer ${managerToken}`, 'x-branch-id': branchA.id },
      })
      const body = await res.json()
      assert.equal(body.success, true)
      assert.ok(!body.data.some((d: any) => d.id === designB.id), 'Company A manager must never see Company B designs')

      // Manager of Company A attempting to access Company B scope must be strictly rejected with HTTP 403
      const resCross = await fetch(`${baseUrl}/designs?companyId=${companyB.id}`, {
        headers: { Authorization: `Bearer ${managerToken}` },
      })
      assert.equal(resCross.status, 403, 'Unauthorized cross-company tenant query must return HTTP 403 Forbidden')
      const crossBody = await resCross.json()
      assert.equal(crossBody.code, 'FORBIDDEN')
    })

    // ─── Test 8: Clean Archive/Delete Design ─────────────────────────────────────
    await t.test('8. Delete or archive design successfully', async () => {
      const delRes = await fetch(`${baseUrl}/designs/${createdDesignId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      assert.equal(delRes.status, 200)
    })
  } finally {
    server.close()
    // Clean up test database records safely
    await prisma.collectionDesign.deleteMany({ where: { design: { companyId: { in: [companyA.id, companyB.id] } } } }).catch(() => {})
    await prisma.cadModel.deleteMany({ where: { companyId: { in: [companyA.id, companyB.id] } } }).catch(() => {})
    await prisma.seasonalCollection.deleteMany({ where: { companyId: { in: [companyA.id, companyB.id] } } }).catch(() => {})
    await prisma.design.deleteMany({ where: { companyId: { in: [companyA.id, companyB.id] } } }).catch(() => {})
    await prisma.userCompanyMembership.deleteMany({ where: { companyId: { in: [companyA.id, companyB.id] } } }).catch(() => {})
    await prisma.userBranchMembership.deleteMany({ where: { companyId: { in: [companyA.id, companyB.id] } } }).catch(() => {})
    await prisma.user.deleteMany({ where: { id: { in: [adminUser.id, managerUser.id, unprivUser.id] } } }).catch(() => {})
    await prisma.rolePermission.deleteMany({ where: { roleId: { in: [ownerRoleA.id, managerRoleA.id, unprivRoleA.id] } } }).catch(() => {})
    await prisma.role.deleteMany({ where: { id: { in: [ownerRoleA.id, managerRoleA.id, unprivRoleA.id] } } }).catch(() => {})
    await prisma.branch.deleteMany({ where: { companyId: { in: [companyA.id, companyB.id] } } }).catch(() => {})
    await prisma.company.deleteMany({ where: { id: { in: [companyA.id, companyB.id] } } }).catch(() => {})
  }
})
