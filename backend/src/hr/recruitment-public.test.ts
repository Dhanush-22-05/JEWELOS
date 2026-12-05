import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { Server } from 'node:net'
import { PrismaClient } from '@prisma/client'
import { hrRoutes } from './hr.routes'
import { errorHandler } from '../common/middleware/error-handler'

const prisma = new PrismaClient()

describe('JewelOS — Recruitment Public Job Endpoints & Online Apply', () => {
  let app: express.Express
  let server: Server
  let baseUrl: string
  let testCompany: any
  let testBranch: any
  let testDept: any
  let testDesig: any
  let testOpenJob: any
  let testClosedJob: any

  before(async () => {
    app = express()
    app.use(express.json())
    app.use('/api/v1/hr', hrRoutes)
    app.use(errorHandler)

    server = app.listen(0, '127.0.0.1')
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })
    const addr = server.address()
    assert.ok(addr && typeof addr !== 'string')
    baseUrl = `http://127.0.0.1:${addr.port}`

    testCompany = await prisma.company.findFirst()
    if (!testCompany) {
      testCompany = await prisma.company.create({
        data: { name: 'JewelOS Public Recruitment Co', code: `JWL_${Date.now()}` },
      })
    }

    testBranch = await prisma.branch.findFirst({ where: { companyId: testCompany.id } })
    if (!testBranch) {
      testBranch = await prisma.branch.create({
        data: {
          companyId: testCompany.id,
          name: 'Main Showroom',
          status: 'ACTIVE',
        },
      })
    }

    testDept = await prisma.department.findFirst({ where: { companyId: testCompany.id } })
    if (!testDept) {
      testDept = await prisma.department.create({
        data: { companyId: testCompany.id, name: 'Manufacturing & Goldsmithing' },
      })
    }

    testDesig = await prisma.designation.findFirst({ where: { companyId: testCompany.id } })
    if (!testDesig) {
      testDesig = await prisma.designation.create({
        data: { companyId: testCompany.id, name: 'Master Goldsmith & Setter' },
      })
    }

    // Create an OPEN job
    testOpenJob = await prisma.recruitmentJob.create({
      data: {
        companyId: testCompany.id,
        branchId: testBranch.id,
        departmentId: testDept.id,
        designationId: testDesig.id,
        title: 'Senior Platinum & Diamond Artisan',
        openings: 3,
        employmentType: 'FULL_TIME',
        location: 'Mumbai Workshop',
        experienceYears: '3-5 Years',
        status: 'OPEN',
        jobDescription: 'Crafting fine jewelry and diamond setting.',
        requirements: 'Hand fabrication, CAD Rhino, Prong and Bezel setting',
      },
    })

    // Create a CLOSED job
    testClosedJob = await prisma.recruitmentJob.create({
      data: {
        companyId: testCompany.id,
        branchId: testBranch.id,
        title: 'Closed Inventory Assistant',
        openings: 1,
        status: 'CLOSED',
      },
    })
  })

  after(async () => {
    if (server) server.close()
    if (testOpenJob?.id) {
      await prisma.jobCandidate.deleteMany({ where: { jobId: testOpenJob.id } })
      await prisma.recruitmentJob.delete({ where: { id: testOpenJob.id } }).catch(() => {})
    }
    if (testClosedJob?.id) {
      await prisma.recruitmentJob.delete({ where: { id: testClosedJob.id } }).catch(() => {})
    }
    await prisma.$disconnect()
  })

  test('1. GET /api/v1/hr/recruitment/public/jobs/:id - should return job details publicly without auth token', async () => {
    const res = await fetch(`${baseUrl}/api/v1/hr/recruitment/public/jobs/${testOpenJob.id}`)
    assert.equal(res.status, 200)
    const json: any = await res.json()
    assert.equal(json.success, true)
    assert.equal(json.data.id, testOpenJob.id)
    assert.equal(json.data.title, 'Senior Platinum & Diamond Artisan')
    assert.equal(json.data.openings, 3)
    assert.equal(json.data.status, 'OPEN')
    assert.equal(json.data.department?.name, testDept.name)
    assert.equal(json.data.designation?.name, testDesig.name)
    assert.equal(json.data.branch?.name, testBranch.name)
    assert.equal(json.data.requirements, 'Hand fabrication, CAD Rhino, Prong and Bezel setting')
  })

  test('2. GET /api/v1/hr/recruitment/public/jobs/:id - should reject closed or non-existent job', async () => {
    const closedRes = await fetch(`${baseUrl}/api/v1/hr/recruitment/public/jobs/${testClosedJob.id}`)
    assert.equal(closedRes.status, 404)

    const missingRes = await fetch(`${baseUrl}/api/v1/hr/recruitment/public/jobs/non-existent-id`)
    assert.equal(missingRes.status, 404)
  })

  test('3. GET /api/v1/hr/recruitment/public/jobs - should list open jobs publicly', async () => {
    const res = await fetch(`${baseUrl}/api/v1/hr/recruitment/public/jobs?companyId=${testCompany.id}`)
    assert.equal(res.status, 200)
    const json: any = await res.json()
    assert.equal(json.success, true)
    assert.ok(Array.isArray(json.data))
    const found = json.data.find((j: any) => j.id === testOpenJob.id)
    assert.ok(found, 'Open job must be present in public list')
    const closedFound = json.data.find((j: any) => j.id === testClosedJob.id)
    assert.equal(closedFound, undefined, 'Closed job must not be listed publicly')
  })

  test('4. POST /api/v1/hr/recruitment/apply - unauthenticated candidate applies for job with resume', async () => {
    const uniqueEmail = `public.applicant.${Date.now()}@jewelos.internal`
    const uniquePhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`

    const form = new FormData()
    form.append('jobId', testOpenJob.id)
    form.append('name', 'Pooja Varma')
    form.append('email', uniqueEmail)
    form.append('phone', uniquePhone)
    form.append('currentRole', 'Bench Jeweler Specialist')
    form.append('skills', 'Platinum welding, gem mounting')
    const blob = new Blob(['%PDF-1.4 sample public candidate resume content'], { type: 'application/pdf' })
    form.append('resume', blob, 'Pooja_Varma_Resume.pdf')

    const res = await fetch(`${baseUrl}/api/v1/hr/recruitment/apply`, {
      method: 'POST',
      body: form,
    })
    assert.equal(res.status, 201)
    const json: any = await res.json()
    assert.equal(json.success, true)
    assert.equal(json.data.name, 'Pooja Varma')
    assert.equal(json.data.source, 'ONLINE')
    assert.equal(json.data.stage, 'APPLIED')
    assert.equal(json.data.jobId, testOpenJob.id)
    assert.equal(json.data.resumeFileName, 'Pooja_Varma_Resume.pdf')
    assert.ok(json.data.resumeFilePath)
  })

  test('5. POST /api/v1/hr/recruitment/apply - duplicate candidate application rejected with 409', async () => {
    const existing = await prisma.jobCandidate.findFirst({
      where: { jobId: testOpenJob.id },
    })
    assert.ok(existing, 'Candidate from test 4 must exist')

    const form = new FormData()
    form.append('jobId', testOpenJob.id)
    form.append('name', 'Duplicate Candidate')
    form.append('email', existing.email)
    form.append('phone', '9999999999')

    const res = await fetch(`${baseUrl}/api/v1/hr/recruitment/apply`, {
      method: 'POST',
      body: form,
    })
    assert.equal(res.status, 409)
    const json: any = await res.json()
    assert.equal(json.success, false)
    assert.match(json.message, /already applied/i)
  })
})
