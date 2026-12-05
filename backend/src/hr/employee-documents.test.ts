import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { HrService } from './hr.service'
import { HrRepository } from './hr.repository'
import { prisma } from '../lib/prisma'

describe('Employee Documents - Complete Operations & Verification', () => {
  const service = new HrService()
  let testCompany: any
  let testBranch: any
  let testEmployee: any
  let testCreatedDocId: string

  before(async () => {
    // Locate active primary company & employee
    testCompany = await prisma.company.findUnique({
      where: { id: 'cmur6n8zq0001yrhme2umaf3i' },
    }) || await prisma.company.findFirst({
      where: { employees: { some: {} } },
    })
    assert.ok(testCompany, 'A company must exist for tests')

    testEmployee = await prisma.employee.findFirst({
      where: { companyId: testCompany.id },
    })
    assert.ok(testEmployee, 'An employee must exist for tests')
  })

  it('1. GET /documents - should list all collected documents (both employee and onboarding)', async () => {
    const docs = await service.getEmployeeDocuments(testCompany.id, undefined, undefined, { source: 'all' })
    assert.ok(Array.isArray(docs), 'Documents must be an array')
    assert.ok(docs.length > 0, 'Should find at least some documents')
    
    // Check structure of returned document items
    const sample = docs[0]
    assert.ok(sample.id, 'Document must have id')
    assert.ok(sample.documentType, 'Document must have documentType')
    assert.ok(sample.fileUrl, 'Document must have fileUrl')
    assert.ok('verified' in sample, 'Document must have verified boolean')
    assert.ok('source' in sample, 'Document must have source')
  })

  it('2. GET /documents - source=repository should filter to employee documents only', async () => {
    const docs = await service.getEmployeeDocuments(testCompany.id, undefined, undefined, { source: 'repository' })
    assert.ok(Array.isArray(docs))
    for (const d of docs) {
      assert.equal(d.source, 'EMPLOYEE')
    }
  })

  it('3. GET /documents - source=onboarding should filter to onboarding documents only', async () => {
    const docs = await service.getEmployeeDocuments(testCompany.id, undefined, undefined, { source: 'onboarding' })
    assert.ok(Array.isArray(docs))
    for (const d of docs) {
      assert.equal(d.source, 'ONBOARDING')
    }
  })

  it('4. POST /documents - should create a new employee document record', async () => {
    const created = await service.createEmployeeDocument(testCompany.id, {
      employeeId: testEmployee.id,
      documentType: 'PAN',
      documentNumber: 'ABCDE1234F',
      documentName: 'Employee Income Tax PAN Card Copy',
      fileUrl: 'https://storage.jewelos.internal/docs/pan_test.pdf',
      expiryDate: '2035-12-31',
    })
    assert.ok(created.id, 'Created document must have an id')
    assert.equal(created.documentType, 'PAN')
    assert.equal(created.documentNumber, 'ABCDE1234F')
    assert.equal(created.verified, false)
    assert.equal(created.companyId, testCompany.id)
    assert.equal(created.employeeId, testEmployee.id)
    testCreatedDocId = created.id
  })

  it('5. GET /documents/:id - should retrieve the created document by id', async () => {
    const doc = await service.getEmployeeDocumentById(testCompany.id, testCreatedDocId)
    assert.ok(doc, 'Document must be found')
    assert.equal(doc.id, testCreatedDocId)
    assert.equal(doc.documentNumber, 'ABCDE1234F')
  })

  it('6. UPDATE /documents/:id - should update document record metadata', async () => {
    const updated = await service.updateEmployeeDocument(testCompany.id, testCreatedDocId, {
      documentName: 'Updated Employee PAN Card Verification',
      documentNumber: 'ABCDE1234Z',
    })
    assert.ok(updated)
    assert.equal(updated.documentName, 'Updated Employee PAN Card Verification')
    assert.equal(updated.documentNumber, 'ABCDE1234Z')
  })

  it('7. VERIFY /documents/:id - should mark document verified with verifiedAt and verifiedById', async () => {
    const verified = await service.verifyEmployeeDocument(testCompany.id, testCreatedDocId, 'test-verifier-admin')
    assert.ok(verified)
    assert.equal((verified as any).verified, true)
    assert.equal(verified.verifiedById, 'test-verifier-admin')
    assert.ok(verified.verifiedAt)
  })

  it('8. FILTER - should filter by documentType and status', async () => {
    const panDocs = await service.getEmployeeDocuments(testCompany.id, undefined, 'PAN', { status: 'VERIFIED' })
    assert.ok(panDocs.length > 0)
    for (const d of panDocs) {
      assert.ok(d.documentType === 'PAN' || d.documentType.startsWith('PAN_'))
      assert.equal(d.verified, true)
    }
  })

  it('9. DELETE /documents/:id - should delete the document record', async () => {
    await service.deleteEmployeeDocument(testCompany.id, testCreatedDocId)
    const docAfterDelete = await service.getEmployeeDocumentById(testCompany.id, testCreatedDocId)
    assert.equal(docAfterDelete, null, 'Deleted document must no longer exist')
  })

  it('10. ACCESS CONTROL - should reject cross-company document access', async () => {
    await assert.rejects(
      async () => {
        await service.verifyEmployeeDocument('wrong-company-id-xyz', 'random-doc-id', 'test-user')
      },
      /Document record not found/
    )
  })
})

