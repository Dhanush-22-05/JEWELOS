import 'dotenv/config'
import jwt from 'jsonwebtoken'
import { prisma } from '../lib/prisma'

async function test() {
  const user = await prisma.user.findFirst({ where: { email: 'sankardhanush93@gmail.com' } })
  if (!user) throw new Error('User not found')

  const token = jwt.sign(
    { userId: user.id, role: user.role, tokenVersion: user.tokenVersion },
    process.env.JWT_SECRET || 'fe2e12156ccbd4dbf10a63dbd7891d791191ac5056ace6da89bde5b375d484a3',
    { expiresIn: '1d' }
  )

  console.log('--- 1. GET /api/v1/employees (with x-branch-id: cmur6n96l0003yrhm1xkl1wuo) ---')
  const empRes1 = await fetch('http://127.0.0.1:3000/api/v1/employees', {
    headers: { Authorization: 'Bearer ' + token, 'x-branch-id': 'cmur6n96l0003yrhm1xkl1wuo' },
  })
  const empData1 = await empRes1.json()
  console.log('Employees with branch count:', empData1.data?.length)

  console.log('--- 2. GET /api/v1/employees (without x-branch-id) ---')
  const empRes2 = await fetch('http://127.0.0.1:3000/api/v1/employees', {
    headers: { Authorization: 'Bearer ' + token },
  })
  const empData2 = await empRes2.json()
  console.log('Employees without branch count:', empData2.data?.length)
  if (empData2.data) console.log(empData2.data.map((e: any) => ({ id: e.id, name: e.name, branch: e.branch?.name })))

  console.log('--- 3. GET /api/v1/hr/performance?year=2026 (with x-branch-id) ---')
  const perfRes = await fetch('http://127.0.0.1:3000/api/v1/hr/performance?year=2026', {
    headers: { Authorization: 'Bearer ' + token, 'x-branch-id': 'cmur6n96l0003yrhm1xkl1wuo' },
  })
  const perfData = await perfRes.json()
  console.log('Performance with branch count:', perfData.data?.length)

  console.log('--- 4. GET /api/v1/hr/performance (without year or branch) ---')
  const perfRes2 = await fetch('http://127.0.0.1:3000/api/v1/hr/performance', {
    headers: { Authorization: 'Bearer ' + token },
  })
  const perfData2 = await perfRes2.json()
  console.log('Performance without params count:', perfData2.data?.length)

  console.log('--- 5. GET /api/v1/hr/documents ---')
  const docRes = await fetch('http://127.0.0.1:3000/api/v1/hr/documents', {
    headers: { Authorization: 'Bearer ' + token },
  })
  const docData = await docRes.json()
  console.log('Documents count:', docData.data?.length)
  if (docData.data) {
    console.log(docData.data.map((d: any) => ({
      id: d.id,
      employee: d.employeeName,
      type: d.documentType,
      title: d.documentName,
      source: d.source,
      verified: d.verified,
    })))
  }

  console.log('--- 6. GET /api/v1/onboarding/branches ---')
  const branchRes = await fetch('http://127.0.0.1:3000/api/v1/onboarding/branches', {
    headers: { Authorization: 'Bearer ' + token },
  })
  const branchData = await branchRes.json()
  console.log('Branches count:', branchData.length)

  console.log('--- 7. GET /api/v1/onboarding/invites ---')
  const inviteRes = await fetch('http://127.0.0.1:3000/api/v1/onboarding/invites', {
    headers: { Authorization: 'Bearer ' + token },
  })
  const inviteData = await inviteRes.json()
  console.log('Invites count:', inviteData.length)

  console.log('--- 8. GET /api/v1/onboarding/applications ---')
  const appRes = await fetch('http://127.0.0.1:3000/api/v1/onboarding/applications', {
    headers: { Authorization: 'Bearer ' + token },
  })
  const appData = await appRes.json()
  console.log('Applications count:', appData.length)

  console.log('--- 9. Test Employee Document CRUD & Verification ---')
  const rameshwar = empData2.data.find((e: any) => e.name === 'Rameshwar Soni') || empData2.data[0]
  // Create
  const createRes = await fetch('http://127.0.0.1:3000/api/v1/hr/documents', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employeeId: rameshwar.id,
      documentType: 'EMPLOYMENT_CONTRACT',
      documentName: 'Service Agreement 2026',
      documentNumber: 'SA-2026-001',
      fileUrl: '/uploads/documents/test-contract.pdf',
      fileName: 'test-contract.pdf',
      fileSize: 102400,
      mimeType: 'application/pdf',
      notes: 'Standard 2-year service agreement',
    }),
  })
  const createdDoc = await createRes.json()
  console.log('Create Doc Status:', createRes.status, 'ID:', createdDoc.data?.id)

  const docId = createdDoc.data?.id
  if (docId) {
    // Verify
    const verifyRes = await fetch(`http://127.0.0.1:3000/api/v1/hr/documents/${docId}/verify`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ verified: true, notes: 'Verified by HR Admin' }),
    })
    const verifyText = await verifyRes.text()
    let verifiedDoc: any
    try { verifiedDoc = JSON.parse(verifyText) } catch { console.error('Verify parse error:', verifyText) }
    console.log('Verify Doc Status:', verifyRes.status, 'Verified:', verifiedDoc?.data?.verified ?? verifiedDoc?.data?.status)

    // Update
    const updateRes = await fetch(`http://127.0.0.1:3000/api/v1/hr/documents/${docId}`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentName: 'Service Agreement 2026 (Amended)' }),
    })
    const updatedDoc = await updateRes.json()
    console.log('Update Doc Status:', updateRes.status, 'Name:', updatedDoc.data?.documentName)

    // Delete
    const deleteRes = await fetch(`http://127.0.0.1:3000/api/v1/hr/documents/${docId}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + token },
    })
    const deletedDoc = await deleteRes.json()
    console.log('Delete Doc Status:', deleteRes.status, 'Success:', deletedDoc.success)
  }
}

test().catch(console.error)
