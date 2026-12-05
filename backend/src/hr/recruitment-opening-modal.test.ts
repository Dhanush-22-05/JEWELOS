import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { HrService } from './hr.service'
import { createRecruitmentJobSchema } from './hr.validator'
import { BadRequestError, ForbiddenError } from '../common/errors/app-error'

test('JewelOS — Recruitment Opening Modal Requirements Suite', async (t) => {
  const hrService = new HrService()
  const timestamp = Date.now()

  // 1. Setup company, 2 branches, 2 departments, 2 designations
  const company = await prisma.company.create({
    data: {
      name: `Modal Test Jewelry ${timestamp}`,
      legalName: `Modal Test Jewelry Ltd ${timestamp}`,
    },
  })

  const branch1 = await prisma.branch.create({
    data: {
      name: `Main Flagship ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const branch2 = await prisma.branch.create({
    data: {
      name: `City Centre Mall ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const deptDesign = await prisma.department.create({
    data: {
      name: `Jewellery Design ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const deptSales = await prisma.department.create({
    data: {
      name: `Retail Sales ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const desigCad = await prisma.designation.create({
    data: {
      name: `Senior CAD Artisan ${timestamp}`,
      companyId: company.id,
      departmentId: deptDesign.id,
      status: 'ACTIVE',
    },
  })

  const desigSales = await prisma.designation.create({
    data: {
      name: `Luxury Sales Consultant ${timestamp}`,
      companyId: company.id,
      departmentId: deptSales.id,
      status: 'ACTIVE',
    },
  })

  const testUserId = `user_creator_${timestamp}`

  await t.test('1. Schema Validation: departmentId and designationId are required, openings >= 1', () => {
    // Missing departmentId fails
    const invalidDept = createRecruitmentJobSchema.safeParse({
      designationId: desigCad.id,
      openings: 1,
    })
    assert.equal(invalidDept.success, false, 'Must fail when departmentId is missing')

    // Missing designationId fails
    const invalidDesig = createRecruitmentJobSchema.safeParse({
      departmentId: deptDesign.id,
      openings: 1,
    })
    assert.equal(invalidDesig.success, false, 'Must fail when designationId is missing')

    // Negative or zero openings fails
    const invalidOpenings = createRecruitmentJobSchema.safeParse({
      departmentId: deptDesign.id,
      designationId: desigCad.id,
      openings: 0,
    })
    assert.equal(invalidOpenings.success, false, 'Must fail when openings is 0')

    // Valid without title (auto-derived) passes
    const valid = createRecruitmentJobSchema.safeParse({
      departmentId: deptDesign.id,
      designationId: desigCad.id,
      openings: 2,
    })
    assert.equal(valid.success, true, 'Valid schema must succeed')
    if (valid.success) {
      assert.equal(valid.data.openings, 2)
    }
  })

  await t.test('2. Title auto-derived from Designation if not entered manually', async () => {
    const job = await hrService.createRecruitmentJob(
      company.id,
      undefined, // company admin, not branch scoped
      {
        departmentId: deptDesign.id,
        designationId: desigCad.id,
        openings: 1,
      },
      testUserId,
    )

    assert.ok(job.id, 'Job should be created')
    assert.equal(job.title, desigCad.name, 'Title must be automatically set to the designation name')
    assert.equal(job.openings, 1, 'Default openings must be 1')
    assert.equal(job.createdBy, testUserId, 'createdBy must record the creator user ID')
    assert.equal(job.departmentId, deptDesign.id)
    assert.equal(job.designationId, desigCad.id)
  })

  await t.test('3. Rejects designation that does not belong to selected department', async () => {
    await assert.rejects(
      async () => {
        await hrService.createRecruitmentJob(
          company.id,
          undefined,
          {
            departmentId: deptSales.id, // Sales department
            designationId: desigCad.id, // CAD designation (belongs to Design department)
            openings: 1,
          },
          testUserId,
        )
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('Selected designation does not belong'),
      'Must reject mismatched department-designation pair',
    )
  })

  await t.test('4. Branch permissions: Branch Manager cannot post for another branch', async () => {
    // User is scoped to branch1
    await assert.rejects(
      async () => {
        await hrService.createRecruitmentJob(
          company.id,
          branch1.id, // caller is scoped to branch1
          {
            departmentId: deptSales.id,
            designationId: desigSales.id,
            branchId: branch2.id, // tries to post for branch2!
            openings: 1,
          },
          testUserId,
        )
      },
      (err: any) => err instanceof ForbiddenError && err.message.includes('assigned branch'),
      'Must reject cross-branch recruitment creation for branch-scoped user',
    )

    // User scoped to branch1 posting for branch1 succeeds
    const job = await hrService.createRecruitmentJob(
      company.id,
      branch1.id,
      {
        departmentId: deptSales.id,
        designationId: desigSales.id,
        branchId: branch1.id,
        openings: 2,
      },
      testUserId,
    )
    assert.equal(job.branchId, branch1.id, 'Job should be posted for caller branch')
  })

  await t.test('5. Company Admin can post for any authorized branch', async () => {
    const job = await hrService.createRecruitmentJob(
      company.id,
      undefined, // Company admin not restricted to single branch
      {
        departmentId: deptSales.id,
        designationId: desigSales.id,
        branchId: branch2.id,
        openings: 4,
      },
      testUserId,
    )
    assert.equal(job.branchId, branch2.id, 'Company admin can post for branch2')
    assert.equal(job.openings, 4)
  })

  // Cleanup
  await prisma.recruitmentJob.deleteMany({ where: { companyId: company.id } })
  await prisma.designation.deleteMany({ where: { companyId: company.id } })
  await prisma.department.deleteMany({ where: { companyId: company.id } })
  await prisma.branch.deleteMany({ where: { companyId: company.id } })
  await prisma.company.delete({ where: { id: company.id } })
})
