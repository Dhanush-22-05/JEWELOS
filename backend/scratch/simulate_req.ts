import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../.env') })

import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || ''

async function testAuthForUser(userId: string, email: string) {
  const token = jwt.sign(
    { userId, tokenVersion: 1 },
    JWT_SECRET,
    { expiresIn: '1d' }
  )

  // simulate GET /api/v1/branches/authorized
  try {
    const res1 = await fetch('http://localhost:3000/api/v1/branches/authorized', {
      headers: { Authorization: `Bearer ${token}` }
    })
    const json1 = await res1.json()
    console.log(`GET /api/v1/branches/authorized for ${email}: status = ${res1.status}`)
    console.log(JSON.stringify(json1, null, 2))

    // simulate POST /api/v1/branches/switch to Main Branch
    const mainBranchId = 'cmur6n96l0003yrhm1xkl1wuo'
    const res2 = await fetch('http://localhost:3000/api/v1/branches/switch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ branchId: mainBranchId })
    })
    const json2 = await res2.json()
    console.log(`POST /api/v1/branches/switch to Main Branch for ${email}: status = ${res2.status}`)
    console.log(JSON.stringify(json2, null, 2))
  } catch (e) {
    console.error('Fetch error (is backend server running on 3000?):', e)
  }
}

async function main() {
  console.log('Testing tvm@gmail.com (Bhuvi):')
  await testAuthForUser('cmvj9excc0001iekw1ejgc615', 'tvm@gmail.com')

  console.log('\nTesting sankardhanush93@gmail.com (JewelOS Owner):')
  await testAuthForUser('cmur1ux1d0000vyh272oq9sup', 'sankardhanush93@gmail.com')
}

main()

