import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import type { Server } from 'node:http'
import jwt from 'jsonwebtoken'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import { HrService } from './hr.service'
import {
  validateResumeContent,
  saveResumeBuffer,
  getSafeResumePath,
  deleteStoredResumeFile,
  MAX_RESUME_SIZE_BYTES,
  RESUME_UPLOAD_DIR,
} from './resume-storage'
import { BadRequestError, NotFoundError, ForbiddenError } from '../common/errors/app-error'

const JWT_SECRET = process.env.JWT_SECRET || 'jewelos-jwt-secret-key-super-secure-change-in-production-2026'

// Valid file buffers for testing
const VALID_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF')
const VALID_DOC_BUFFER = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00, 0x00, 0x00])
const VALID_DOCX_BUFFER = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00, 0x08, 0x00, 0x00, 0x00])
const FAKE_SCRIPT_BUFFER = Buffer.from('#!/bin/bash\necho "Disguised script"\n')

test('JewelOS — Candidate Resume Upload, Security & Workflow Test Suite', async (t) => {
  const hrService = new HrService()
  const timestamp = Date.now()

  // Setup Company A and Branches
  const companyA = await prisma.company.create({
    data: {
      name: `Resume Test Corp A ${timestamp}`,
      legalName: `Resume Test Corp A Ltd ${timestamp}`,
    },
  })

  const branchA1 = await prisma.branch.create({
    data: {
      name: `Showroom A1 ${timestamp}`,
      companyId: companyA.id,
      status: 'ACTIVE',
    },
  })

  const branchA2 = await prisma.branch.create({
    data: {
      name: `Showroom A2 ${timestamp}`,
      companyId: companyA.id,
      status: 'ACTIVE',
    },
  })

  // Setup Company B (for cross-tenant checks)
  const companyB = await prisma.company.create({
    data: {
      name: `Resume Test Corp B ${timestamp}`,
      legalName: `Resume Test Corp B Ltd ${timestamp}`,
    },
  })

  const deptA = await prisma.department.create({
    data: {
      name: `Jewelry Design Dept ${timestamp}`,
      companyId: companyA.id,
      status: 'ACTIVE',
    },
  })

  const desigA = await prisma.designation.create({
    data: {
      name: `CAD Artisan ${timestamp}`,
      companyId: companyA.id,
      departmentId: deptA.id,
      status: 'ACTIVE',
    },
  })

  const testJob = await prisma.recruitmentJob.create({
    data: {
      companyId: companyA.id,
      branchId: branchA1.id,
      departmentId: deptA.id,
      designationId: desigA.id,
      title: `Senior CAD Artisan ${timestamp}`,
      openings: 2,
      status: 'OPEN',
    },
  })

  // Role & Users for authentication
  const ownerRoleA = await prisma.role.create({
    data: {
      companyId: companyA.id,
      name: 'Owner',
      code: 'OWNER',
    },
  })

  const adminUser = await prisma.user.create({
    data: {
      name: 'HR Admin Sharma',
      email: `hr.admin.${timestamp}@test.com`,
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

  const adminToken = jwt.sign(
    { userId: adminUser.id, role: adminUser.role, tokenVersion: adminUser.tokenVersion },
    JWT_SECRET
  )

  let createdCandidateId = ''
  let storedResumeFilePath = ''

  // ─── 1. Upload valid PDF ─────────────────────────────────────────────────────
  await t.test('1. Upload valid PDF - magic bytes verification and initial registration', async () => {
    const validation = validateResumeContent(VALID_PDF_BUFFER, 'portfolio_resume.pdf', 'application/pdf')
    assert.equal(validation.valid, true)
    assert.equal(validation.extension, '.pdf')
    assert.equal(validation.mimeType, 'application/pdf')

    const saved = saveResumeBuffer(VALID_PDF_BUFFER, 'portfolio_resume.pdf')
    assert.ok(fs.existsSync(saved.absolutePath))
    assert.ok(saved.relativePath.startsWith('uploads'))

    const candidate = await hrService.createJobCandidate(
      companyA.id,
      {
        jobId: testJob.id,
        name: 'Rohan Verma',
        email: `rohan.${timestamp}@craft.test`,
        phone: `9820${timestamp.toString().slice(-6)}`,
        source: 'ONLINE',
        resumeFileName: saved.originalName,
        resumeFilePath: saved.relativePath,
        resumeMimeType: validation.mimeType,
        resumeFileSize: saved.size,
        resumeUploadedBy: 'HR_ADMIN',
      },
      'HR_ADMIN'
    )

    createdCandidateId = candidate.id
    storedResumeFilePath = saved.relativePath

    assert.equal(candidate.resumeFileName, 'portfolio_resume.pdf')
    assert.equal(candidate.resumeMimeType, 'application/pdf')
    assert.equal(candidate.resumeFileSize, VALID_PDF_BUFFER.length)
    assert.equal(candidate.resumeUploadedBy, 'HR_ADMIN')
    assert.ok(candidate.resumeUploadedAt)
  })

  // ─── 2. Upload valid DOC and DOCX ───────────────────────────────────────────
  await t.test('2. Upload valid DOC and DOCX - magic bytes validation', async () => {
    const docValidation = validateResumeContent(VALID_DOC_BUFFER, 'candidate_resume.doc', 'application/msword')
    assert.equal(docValidation.valid, true)
    assert.equal(docValidation.extension, '.doc')
    assert.equal(docValidation.mimeType, 'application/msword')

    const docxValidation = validateResumeContent(
      VALID_DOCX_BUFFER,
      'candidate_resume.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
    assert.equal(docxValidation.valid, true)
    assert.equal(docxValidation.extension, '.docx')
    assert.equal(docxValidation.mimeType, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  })

  // ─── 3. Reject invalid file types ───────────────────────────────────────────
  await t.test('3. Reject invalid file types (executable, script disguised as pdf, txt)', async () => {
    // A. Shell script named .pdf
    const disguisedValidation = validateResumeContent(FAKE_SCRIPT_BUFFER, 'exploit.pdf', 'application/pdf')
    assert.equal(disguisedValidation.valid, false)
    assert.ok(disguisedValidation.error?.includes('valid PDF document header'))

    // B. Executable .exe file
    const exeBuffer = Buffer.from('MZ\x90\x00\x03\x00\x00\x00')
    const exeValidation = validateResumeContent(exeBuffer, 'malware.exe', 'application/x-msdownload')
    assert.equal(exeValidation.valid, false)
    assert.ok(exeValidation.error?.includes('Unsupported file format'))

    // C. Text file
    const txtBuffer = Buffer.from('Plain text resume')
    const txtValidation = validateResumeContent(txtBuffer, 'notes.txt', 'text/plain')
    assert.equal(txtValidation.valid, false)
    assert.ok(txtValidation.error?.includes('Unsupported file format'))
  })

  // ─── 4. Reject files larger than 5 MB ───────────────────────────────────────
  await t.test('4. Reject files larger than 5 MB', async () => {
    // 5 MB + 1 byte
    const oversizedBuffer = Buffer.alloc(MAX_RESUME_SIZE_BYTES + 1, '%PDF-1.4 oversized')
    const result = validateResumeContent(oversizedBuffer, 'huge.pdf', 'application/pdf')
    assert.equal(result.valid, false)
    assert.ok(result.error?.includes('5 MB limit'))
  })

  // ─── 5. Replace an existing resume ──────────────────────────────────────────
  await t.test('5. Replace an existing resume - unlinks old file and updates metadata', async () => {
    const oldFilePath = path.resolve(process.cwd(), storedResumeFilePath)
    assert.ok(fs.existsSync(oldFilePath), 'Initial file should exist on disk')

    // Prepare replacement DOCX
    const newSaved = saveResumeBuffer(VALID_DOCX_BUFFER, 'updated_cv.docx')
    const updated = await hrService.uploadCandidateResume(
      companyA.id,
      createdCandidateId,
      {
        fileName: newSaved.originalName,
        filePath: newSaved.relativePath,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        fileSize: newSaved.size,
      },
      'HR_LEAD'
    )

    // Old file must be unlinked
    assert.equal(fs.existsSync(oldFilePath), false, 'Old resume file should have been deleted from disk')

    // New file must exist
    const newFilePath = path.resolve(process.cwd(), newSaved.relativePath)
    assert.ok(fs.existsSync(newFilePath), 'New resume file should exist on disk')

    assert.equal(updated.resumeFileName, 'updated_cv.docx')
    assert.equal(updated.resumeUploadedBy, 'HR_LEAD')
    storedResumeFilePath = newSaved.relativePath
  })

  // ─── 6. Delete a resume ─────────────────────────────────────────────────────
  await t.test('6. Delete a resume - cleans disk file and clears database columns', async () => {
    const diskPath = path.resolve(process.cwd(), storedResumeFilePath)
    assert.ok(fs.existsSync(diskPath))

    const deleted = await hrService.deleteCandidateResume(companyA.id, createdCandidateId, 'HR_ADMIN')
    assert.equal(deleted.resumeFileName, null)
    assert.equal(deleted.resumeFilePath, null)
    assert.equal(deleted.resumeMimeType, null)
    assert.equal(deleted.resumeFileSize, null)
    assert.equal(deleted.resumeUploadedBy, null)
    assert.equal(deleted.resumeUploadedAt, null)

    assert.equal(fs.existsSync(diskPath), false, 'Deleted resume file must be removed from disk')
  })

  // ─── 7. Preview and download HTTP endpoints ─────────────────────────────────
  await t.test('7. Preview and download endpoints via HTTP server', async () => {
    // Re-upload a PDF so we can test both preview and download endpoints
    const testPdf = saveResumeBuffer(VALID_PDF_BUFFER, 'final_submission.pdf')
    await hrService.uploadCandidateResume(
      companyA.id,
      createdCandidateId,
      {
        fileName: testPdf.originalName,
        filePath: testPdf.relativePath,
        mimeType: 'application/pdf',
        fileSize: testPdf.size,
      },
      'HR_ADMIN'
    )

    const server = app.listen(0, '127.0.0.1')
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('listening', resolve)
        server.once('error', reject)
      })

      const address = (server as Server).address()
      assert.ok(address && typeof address !== 'string')
      const baseUrl = `http://127.0.0.1:${address.port}`

      // A. Preview PDF (Content-Disposition: inline, Content-Type: application/pdf)
      const previewRes = await fetch(
        `${baseUrl}/api/v1/hr/recruitment/candidates/${createdCandidateId}/resume/preview`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      )
      assert.equal(previewRes.status, 200)
      assert.equal(previewRes.headers.get('content-type'), 'application/pdf')
      const previewDisposition = previewRes.headers.get('content-disposition')
      assert.ok(previewDisposition?.includes('inline'))
      const previewBytes = Buffer.from(await previewRes.arrayBuffer())
      assert.equal(previewBytes.length, VALID_PDF_BUFFER.length)

      // B. Download PDF (Content-Disposition: attachment, Content-Type: application/pdf)
      const downloadRes = await fetch(
        `${baseUrl}/api/v1/hr/recruitment/candidates/${createdCandidateId}/resume/download`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      )
      assert.equal(downloadRes.status, 200)
      assert.equal(downloadRes.headers.get('content-type'), 'application/pdf')
      const downloadDisposition = downloadRes.headers.get('content-disposition')
      assert.ok(downloadDisposition?.includes('attachment'))
      assert.ok(downloadDisposition?.includes('final_submission.pdf'))

      // C. Public direct access to /uploads/resumes must be forbidden (403)
      const directRes = await fetch(`${baseUrl}/${testPdf.relativePath.replace(/\\/g, '/')}`)
      assert.equal(directRes.status, 403)
    } finally {
      server.close()
      deleteStoredResumeFile(testPdf.relativePath)
    }
  })

  // ─── 8. Unauthorized access rejection ───────────────────────────────────────
  await t.test('8. Unauthorized access rejection - requires valid bearer token', async () => {
    const server = app.listen(0, '127.0.0.1')
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('listening', resolve)
        server.once('error', reject)
      })

      const address = (server as Server).address()
      assert.ok(address && typeof address !== 'string')
      const baseUrl = `http://127.0.0.1:${address.port}`

      // No token provided -> 401
      const res = await fetch(
        `${baseUrl}/api/v1/hr/recruitment/candidates/${createdCandidateId}/resume/download`
      )
      assert.equal(res.status, 401)
    } finally {
      server.close()
    }
  })

  // ─── 9. Cross-company and cross-branch access protection ─────────────────────
  await t.test('9. Cross-company and cross-branch access protection', async () => {
    const testPdf = saveResumeBuffer(VALID_PDF_BUFFER, 'protected.pdf')
    await hrService.uploadCandidateResume(
      companyA.id,
      createdCandidateId,
      {
        fileName: testPdf.originalName,
        filePath: testPdf.relativePath,
        mimeType: 'application/pdf',
        fileSize: testPdf.size,
      },
      'HR_ADMIN'
    )

    try {
      // Cross-company access: Company B tries to fetch Company A's candidate resume -> throws NotFoundError (tenant isolated)
      await assert.rejects(
        async () => {
          await hrService.getCandidateResume(companyB.id, createdCandidateId)
        },
        (err: any) => err instanceof NotFoundError
      )

      // Cross-branch access: Branch A2 tries to access candidate belonging to Branch A1 -> throws ForbiddenError
      await assert.rejects(
        async () => {
          await hrService.getCandidateResume(companyA.id, createdCandidateId, branchA2.id)
        },
        (err: any) => err instanceof ForbiddenError
      )
    } finally {
      deleteStoredResumeFile(testPdf.relativePath)
    }
  })

  // ─── 10. Existing candidates without resumes continue working ───────────────
  await t.test('10. Existing candidates without resumes continue working smoothly', async () => {
    const bareCandidate = await hrService.createJobCandidate(
      companyA.id,
      {
        jobId: testJob.id,
        name: 'Existing Legacy Applicant',
        email: `legacy.${timestamp}@test.com`,
        phone: `9111${timestamp.toString().slice(-6)}`,
        source: 'WALK_IN',
      },
      'HR_ADMIN'
    )

    assert.equal(bareCandidate.resumeFileName, null)
    assert.equal(bareCandidate.resumeFilePath, null)

    // Stage progression works normally
    const screened = await hrService.updateCandidateStage(
      companyA.id,
      bareCandidate.id,
      'SCREENING',
      'Initial walk-in screening cleared',
      undefined,
      undefined,
      'HR_ADMIN'
    )
    assert.equal(screened.stage, 'SCREENING')

    // Trying to get resume throws clean NotFoundError
    await assert.rejects(
      async () => {
        await hrService.getCandidateResume(companyA.id, bareCandidate.id)
      },
      (err: any) => err instanceof NotFoundError
    )
  })
})
