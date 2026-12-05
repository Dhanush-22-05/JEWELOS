import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { prisma } from '../../lib/prisma'
import { generateSequenceCode } from './sequence'

const SUFFIX = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
const TEST_COMPANY_A = `test-seq-a-${SUFFIX}`
const TEST_COMPANY_B = `test-seq-b-${SUFFIX}`
const UNIQUE_PREFIX = `TST${Math.floor(100 + Math.random() * 899)}`

before(async () => {
  await prisma.company.create({ data: { id: TEST_COMPANY_A, name: 'Sequence Test Co A' } })
  await prisma.company.create({ data: { id: TEST_COMPANY_B, name: 'Sequence Test Co B' } })
})

after(async () => {
  try {
    await prisma.tagCounter.deleteMany({
      where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } },
    })
    await prisma.company.deleteMany({
      where: { id: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } },
    })
  } finally {
    await prisma.$disconnect()
  }
})

test('generateSequenceCode serializes concurrent multi-company Postgres transactions via pg_advisory_xact_lock', async () => {
  const seenGlobal = new Set<string>()
  const jobs = Array.from({ length: 12 }, (_, idx) => {
    const companyId = idx % 2 === 0 ? TEST_COMPANY_A : TEST_COMPANY_B
    return prisma.$transaction(async (tx) => {
      const code = await generateSequenceCode(
        tx,
        companyId,
        UNIQUE_PREFIX,
        6,
        async (candidate) => seenGlobal.has(candidate)
      )
      // Verify transaction remains healthy after sequence allocation (no Postgres 25P02 aborted state)
      const company = await tx.company.findUnique({ where: { id: companyId }, select: { id: true } })
      assert.equal(company?.id, companyId)
      seenGlobal.add(code)
      return code
    })
  })

  const allocated = await Promise.all(jobs)
  assert.equal(allocated.length, 12)
  assert.equal(new Set(allocated).size, 12)
  for (const code of allocated) {
    assert.match(code, new RegExp(`^${UNIQUE_PREFIX}-\\d{6}$`))
  }
})

test('generateSequenceCode jumps cleanly past globally occupied numbers and keeps tx healthy', async () => {
  const occupied = new Set<string>()
  const skipPrefix = `SKP${Math.floor(100 + Math.random() * 899)}`
  for (let i = 1; i <= 150; i++) {
    occupied.add(`${skipPrefix}-${String(i).padStart(6, '0')}`)
  }

  const code = await prisma.$transaction(async (tx) => {
    const generated = await generateSequenceCode(
      tx,
      TEST_COMPANY_A,
      skipPrefix,
      6,
      async (candidate) => occupied.has(candidate)
    )
    // Confirm Postgres transaction is still clean
    const rows = await tx.company.findMany({ where: { id: TEST_COMPANY_A }, select: { id: true } })
    assert.equal(rows.length, 1)
    return generated
  })

  assert.equal(occupied.has(code), false)
  assert.match(code, new RegExp(`^${skipPrefix}-\\d{6}$`))
})

test('generateSequenceCode handles missing companyId and unit-test mockTx without aborting Postgres transaction', async () => {
  const codeFromRealTx = await prisma.$transaction(async (tx) => {
    const code = await generateSequenceCode(tx, 'non-existent-company-id', 'MOV', 6)
    // Crucial: Postgres tx MUST NOT enter 25P02 aborted state
    const existing = await tx.company.findUnique({ where: { id: TEST_COMPANY_A }, select: { id: true } })
    assert.equal(existing?.id, TEST_COMPANY_A)
    return code
  })
  assert.match(codeFromRealTx, /^MOV-\d{6}$/)

  // Minimal mockTx without $executeRaw or $queryRaw
  const mockTx: any = {}
  const mockCode = await generateSequenceCode(mockTx, TEST_COMPANY_A, 'SLG', 6)
  assert.match(mockCode, /^SLG-\d{6}$/)
})
