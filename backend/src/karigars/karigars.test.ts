import assert from 'node:assert/strict'
import test from 'node:test'
import { Prisma } from '@prisma/client'
import { calculateLabourAmount, calculateWastageAllowance } from './karigars.calculations'

test('artisan labour uses the configured per-gram basis', () => {
  const amount = calculateLabourAmount(
    new Prisma.Decimal(4),
    new Prisma.Decimal('3.25'),
    new Prisma.Decimal(80),
    'PER_GRAM',
  )

  assert.equal(amount.toString(), '260')
})

test('fixed artisan labour is charged once per output', () => {
  const amount = calculateLabourAmount(
    new Prisma.Decimal(5),
    new Prisma.Decimal(12),
    new Prisma.Decimal(450),
    'FIXED',
  )

  assert.equal(amount.toString(), '450')
})

test('wastage allowance uses the larger of percentage and absolute limits', () => {
  const result = calculateWastageAllowance(
    new Prisma.Decimal(100),
    new Prisma.Decimal('3.5'),
    new Prisma.Decimal(2),
    new Prisma.Decimal(3),
  )

  assert.equal(result.allowedWeight.toString(), '3')
  assert.equal(result.excessWeight.toString(), '0.5')
})
