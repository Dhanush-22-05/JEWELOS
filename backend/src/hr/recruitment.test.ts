import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { HrService } from './hr.service'
import { OnboardingService } from '../onboarding/onboarding.service'
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors/app-error'

test('JewelOS — Complete Recruitment to Employee Onboarding Workflow Test Suite', async (t) => {
  const hrService = new HrService()
  const onboardingService = new OnboardingService()

  // Setup unique test company, branch, department, designation and employee
  const timestamp = Date.now()
  const testCompany = await prisma.company.create({
    data: {
      name: `Recruitment Test Corp ${timestamp}`,
      legalName: `Recruitment Test Corp Ltd ${timestamp}`,
    },
  })

  const testBranch = await prisma.branch.create({
    data: {
      name: `Zaveri Bazaar Showroom ${timestamp}`,
      companyId: testCompany.id,
      status: 'ACTIVE',
    },
  })

  const testDept = await prisma.department.create({
    data: {
      name: `Diamond & Gemstone Assaying ${timestamp}`,
      companyId: testCompany.id,
      status: 'ACTIVE',
    },
  })

  const testDesig = await prisma.designation.create({
    data: {
      name: `Master Gemologist ${timestamp}`,
      companyId: testCompany.id,
      departmentId: testDept.id,
      status: 'ACTIVE',
    },
  })

  const testInterviewer = await prisma.employee.create({
    data: {
      name: 'Senior Recruiter Sharma',
      email: `recruiter.${timestamp}@jewelos-test.com`,
      phone: `9188${timestamp.toString().slice(-6)}`,
      companyId: testCompany.id,
      branchId: testBranch.id,
      departmentId: testDept.id,
      designationId: testDesig.id,
      status: 'ACTIVE',
    },
  })

  let testJobId: string

  await t.test('1. Job Openings: Create and edit opening using existing department and designation', async () => {
    // 1.1 Rejects creation with invalid department
    await assert.rejects(
      async () => {
        await hrService.createRecruitmentJob(testCompany.id, testBranch.id, {
          title: 'Master Setter',
          departmentId: 'non-existent-dept-id',
          designationId: testDesig.id,
        })
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('department does not exist')
    )

    // 1.2 Successfully creates opening with existing department, designation and branch
    const job = await hrService.createRecruitmentJob(testCompany.id, testBranch.id, {
      title: 'Senior Gemstone Appraiser',
      departmentId: testDept.id,
      designationId: testDesig.id,
      branchId: testBranch.id,
      openings: 3,
      employmentType: 'FULL_TIME',
      location: 'Mumbai - Zaveri Bazaar',
      experienceYears: '5-8 Years',
      jobDescription: 'Precision certification of diamonds, rubies and emeralds for high-value bridal jewellery.',
      requirements: 'Graduate Gemologist (GIA/IGI), microscopic appraisal, 4Cs grading.',
      openingDate: '2026-11-01',
      closingDate: '2026-12-31',
      status: 'OPEN',
    })

    assert.ok(job.id, 'Job opening must be created with ID')
    assert.equal(job.title, 'Senior Gemstone Appraiser')
    assert.equal(job.openings, 3)
    assert.equal(job.departmentId, testDept.id)
    assert.equal(job.designationId, testDesig.id)
    assert.equal(job.branchId, testBranch.id)
    assert.equal(job.status, 'OPEN')
    testJobId = job.id

    // 1.3 Update job opening
    const updated = await hrService.updateRecruitmentJob(testCompany.id, testJobId, {
      openings: 5,
      experienceYears: '4-8 Years',
    })
    assert.equal(updated.openings, 5)
    assert.equal(updated.experienceYears, '4-8 Years')

    // 1.4 List job openings verifies relations
    const jobs = await hrService.getRecruitmentJobs(testCompany.id, testBranch.id, 'OPEN')
    const match = jobs.find((j) => j.id === testJobId)
    assert.ok(match, 'Job opening must appear in listing')
    assert.equal(match.department?.name, testDept.name)
    assert.equal(match.designation?.name, testDesig.name)
    assert.equal(match.branch?.name, testBranch.name)
  })

  let candidate1Id: string
  const candidate1Email = `kavita.deshmukh.${timestamp}@gem-talent.internal`
  const candidate1Phone = `9822${timestamp.toString().slice(-6)}`

  await t.test('2. Candidate Registration: Online & Manual with source tracking and duplicate prevention', async () => {
    // 2.1 Register Candidate via WALK_IN
    const c1 = await hrService.createJobCandidate(
      testCompany.id,
      {
        jobId: testJobId,
        name: 'Kavita Deshmukh',
        email: candidate1Email,
        phone: candidate1Phone,
        source: 'WALK_IN',
        currentRole: 'Junior Gemologist at Surat Polishing Works',
        skills: 'Diamond clarity grading, loupe inspection, spectrometry',
        resumeUrl: 'https://docs.jewelos.internal/resumes/kavita-deshmukh.pdf',
        interviewNotes: 'Walk-in candidate. Possesses original GIA diploma certificate.',
      },
      testInterviewer.id
    )

    assert.ok(c1.id, 'Candidate must be created with an ID')
    assert.equal(c1.name, 'Kavita Deshmukh')
    assert.equal(c1.source, 'WALK_IN')
    assert.equal(c1.stage, 'APPLIED')
    assert.ok(Array.isArray(c1.statusHistory), 'Candidate must initialize status history array')
    assert.equal((c1.statusHistory as any[])[0].stage, 'APPLIED')
    candidate1Id = c1.id

    // 2.2 Duplicate prevention: Candidate applying for the same job opening with same email
    await assert.rejects(
      async () => {
        await hrService.createJobCandidate(testCompany.id, {
          jobId: testJobId,
          name: 'Kavita Deshmukh Duplicate',
          email: candidate1Email,
          phone: `9111${timestamp.toString().slice(-6)}`,
          source: 'ONLINE',
        })
      },
      (err: any) =>
        err instanceof ConflictError && err.message.includes('already applied for this opening')
    )

    // 2.3 Duplicate prevention: Candidate applying for the same job opening with same phone
    await assert.rejects(
      async () => {
        await hrService.createJobCandidate(testCompany.id, {
          jobId: testJobId,
          name: 'Kavita Different Email',
          email: `different.${timestamp}@gem-talent.internal`,
          phone: candidate1Phone,
          source: 'REFERRAL',
        })
      },
      (err: any) =>
        err instanceof ConflictError && err.message.includes('already applied for this opening')
    )

    // 2.4 Online Candidate Registration
    const onlineCand = await hrService.createJobCandidate(testCompany.id, {
      jobId: testJobId,
      name: 'Rohan Varma',
      email: `rohan.varma.${timestamp}@gem-talent.internal`,
      phone: `9733${timestamp.toString().slice(-6)}`,
      source: 'ONLINE',
      currentRole: 'Optical Gem Analyst',
      skills: 'XRF testing, Specific gravity calculation',
    })
    assert.equal(onlineCand.source, 'ONLINE')
    assert.equal(onlineCand.stage, 'APPLIED')
  })

  await t.test('3. Candidate Selection Workflow: Validation of stages, transitions, interviews & feedback', async () => {
    // 3.1 Invalid stage transition: from APPLIED directly to INTERVIEW_COMPLETED should fail
    await assert.rejects(
      async () => {
        await hrService.updateCandidateStage(testCompany.id, candidate1Id, 'INTERVIEW_COMPLETED')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('Invalid stage transition')
    )

    // 3.2 Transition APPLIED -> SCREENING
    const screened = await hrService.updateCandidateStage(
      testCompany.id,
      candidate1Id,
      'SCREENING',
      'Resume verified with Surat polishing works reference.'
    )
    assert.equal(screened.stage, 'SCREENING')

    // 3.3 Transition SCREENING -> SHORTLISTED
    const shortlisted = await hrService.updateCandidateStage(
      testCompany.id,
      candidate1Id,
      'SHORTLISTED',
      'Selected for in-person bench appraisal round.'
    )
    assert.equal(shortlisted.stage, 'SHORTLISTED')

    // 3.4 Schedule Interview
    const scheduled = await hrService.scheduleCandidateInterview(
      testCompany.id,
      candidate1Id,
      {
        interviewDate: '2026-11-25',
        interviewTime: '11:00 AM',
        interviewerId: testInterviewer.id,
        notes: 'Bench test on 10 melee diamonds and 2 unheated sapphires.',
      },
      testInterviewer.id
    )
    assert.equal(scheduled.stage, 'INTERVIEW_SCHEDULED')
    assert.equal(scheduled.interviewerId, testInterviewer.id)

    // 3.5 Record Interview Feedback
    const feedbackRecorded = await hrService.recordInterviewFeedback(
      testCompany.id,
      candidate1Id,
      {
        rating: 5,
        feedback: 'Exceptional precision in detecting lab-grown CVD diamonds under ultraviolet fluorescence.',
      },
      testInterviewer.id
    )
    assert.equal(feedbackRecorded.stage, 'INTERVIEW_COMPLETED')
    assert.equal(feedbackRecorded.rating, 5)

    // 3.6 Transition to SELECTED
    const selected = await hrService.updateCandidateStage(
      testCompany.id,
      candidate1Id,
      'SELECTED',
      'Candidate selected for hiring with standard grade A salary band.'
    )
    assert.equal(selected.stage, 'SELECTED')
  })

  let generatedOnboardingId: string

  await t.test('4. Hiring and Employee Onboarding Integration', async () => {
    // 4.1 Initiate Onboarding for Selected Candidate
    const hireResult = await hrService.hireCandidate(
      testCompany.id,
      candidate1Id,
      {
        workerCategory: 'PERMANENT_EMPLOYEE',
      },
      testInterviewer.id
    )

    assert.ok(hireResult.candidate, 'Must return updated candidate')
    assert.equal(hireResult.candidate.stage, 'ONBOARDING_PENDING')
    assert.ok(hireResult.onboarding, 'Must return generated onboarding record')
    assert.equal(hireResult.onboarding.name, 'Kavita Deshmukh')
    assert.equal(hireResult.onboarding.email, candidate1Email)
    assert.equal(hireResult.onboarding.departmentId, testDept.id)
    assert.equal(hireResult.onboarding.designationId, testDesig.id)
    assert.equal(hireResult.onboarding.branchId, testBranch.id)
    assert.ok(hireResult.token, 'Must return secure onboarding invitation token')
    generatedOnboardingId = hireResult.onboarding.id

    // 4.2 Duplicate Hire Protection: Repeated click cannot create duplicate onboarding
    const secondAttempt = await hrService.hireCandidate(
      testCompany.id,
      candidate1Id,
      {},
      testInterviewer.id
    )
    assert.equal(secondAttempt.onboarding.id, generatedOnboardingId, 'Must reuse existing active onboarding record')

    // 4.3 Candidate has NOT yet become an active employee in Employees table
    const candidateBeforeOnboarding = await hrService.getJobCandidateById(testCompany.id, candidate1Id)
    assert.equal(candidateBeforeOnboarding.stage, 'ONBOARDING_PENDING')
    assert.equal(candidateBeforeOnboarding.employeeId, null)

    const empInDb = await prisma.employee.findFirst({
      where: { companyId: testCompany.id, email: candidate1Email },
    })
    assert.equal(empInDb, null, 'Candidate must not be present in Employee table before onboarding completes')
  })

  await t.test('5. Complete Employee Onboarding -> Employee Record Creation & Bidirectional Link', async () => {
    // Mark onboarding documents and verification as complete for the candidate
    await prisma.employeeOnboarding.update({
      where: { id: generatedOnboardingId },
      data: {
        emailVerified: true,
        phoneVerified: true,
        verificationStatus: 'VERIFIED',
        bankDetails: {
          accountHolderName: 'Kavita Deshmukh',
          accountNumber: '123456789012',
          ifscCode: 'HDFC0001234',
          bankName: 'HDFC Bank',
        },
      },
    })

    // Execute existing onboarding hireEmployee action
    const hiredResult = await onboardingService.hireEmployee(
      { onboardingId: generatedOnboardingId, dateOfJoining: '2026-12-01' },
      testInterviewer.id,
      testCompany.id
    )

    assert.ok(hiredResult, 'hireEmployee must succeed')

    // 5.1 Verify Employee record was created in the database
    const newEmployee = await prisma.employee.findFirst({
      where: { companyId: testCompany.id, email: candidate1Email },
      include: {
        department: true,
        designation: true,
        branch: true,
        candidate: {
          include: { job: true },
        },
      },
    })

    assert.ok(newEmployee, 'Employee record must exist in Employee table')
    assert.equal(newEmployee.name, 'Kavita Deshmukh')
    assert.equal(newEmployee.email, candidate1Email)
    assert.equal(newEmployee.status, 'ACTIVE')
    assert.equal(newEmployee.departmentId, testDept.id)
    assert.equal(newEmployee.designationId, testDesig.id)
    assert.equal(newEmployee.branchId, testBranch.id)

    // 5.2 Verify bidirectional linkage between Employee and Recruitment Candidate
    assert.ok(newEmployee.candidate, 'Employee must link to original JobCandidate record')
    assert.equal(newEmployee.candidate.id, candidate1Id)
    assert.equal(newEmployee.candidate.jobId, testJobId)
    assert.equal(newEmployee.candidate.stage, 'HIRED')
    assert.equal(newEmployee.candidate.employeeId, newEmployee.id)
    assert.equal(newEmployee.candidate.onboardingId, generatedOnboardingId)

    // 5.3 Repeated hire is strictly blocked
    await assert.rejects(
      async () => {
        await hrService.hireCandidate(testCompany.id, candidate1Id, {})
      },
      (err: any) =>
        err instanceof ConflictError && err.message.includes('already been hired as an active employee')
    )
  })

  await t.test('6. Rejection Workflow: Reason required and candidate marked REJECTED', async () => {
    const candidateToReject = await hrService.createJobCandidate(testCompany.id, {
      jobId: testJobId,
      name: 'Unqualified Applicant',
      email: `unqualified.${timestamp}@gem-talent.internal`,
      phone: `9112${timestamp.toString().slice(-6)}`,
      source: 'ONLINE',
    })

    // 6.1 Rejection without reason fails
    await assert.rejects(
      async () => {
        await hrService.updateCandidateStage(testCompany.id, candidateToReject.id, 'REJECTED')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('Rejection reason is required')
    )

    // 6.2 Rejection with reason succeeds
    const rejected = await hrService.rejectCandidate(
      testCompany.id,
      candidateToReject.id,
      { reason: 'Lacks required 4Cs microscopic diamond appraisal experience.' },
      testInterviewer.id
    )
    assert.equal(rejected.stage, 'REJECTED')
    assert.equal(rejected.rejectionReason, 'Lacks required 4Cs microscopic diamond appraisal experience.')

    // 6.3 Rejected candidates are NEVER created in Employee table
    const rejectedInEmp = await prisma.employee.findFirst({
      where: { companyId: testCompany.id, email: candidateToReject.email },
    })
    assert.equal(rejectedInEmp, null, 'Rejected candidates must NEVER be added to Employee table')
  })

  // Cleanup test entities safely
  await prisma.jobCandidate.deleteMany({ where: { companyId: testCompany.id } })
  await prisma.recruitmentJob.deleteMany({ where: { companyId: testCompany.id } })
  await prisma.onboardingAuditLog.deleteMany({
    where: { onboarding: { companyId: testCompany.id } },
  })
  await prisma.employeeOnboarding.deleteMany({ where: { companyId: testCompany.id } })
  await prisma.employee.deleteMany({ where: { companyId: testCompany.id } })
  await prisma.designation.deleteMany({ where: { companyId: testCompany.id } })
  await prisma.department.deleteMany({ where: { companyId: testCompany.id } })
  await prisma.branch.deleteMany({ where: { companyId: testCompany.id } })
  await prisma.company.deleteMany({ where: { id: testCompany.id } })
})
