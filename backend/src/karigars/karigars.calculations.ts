import { Prisma } from '@prisma/client'

export function calculateLabourAmount(
  quantity: Prisma.Decimal,
  grossWeight: Prisma.Decimal,
  rate: Prisma.Decimal,
  rateType: string,
) {
  const basis = rateType === 'PER_GRAM'
    ? grossWeight
    : rateType === 'FIXED'
      ? new Prisma.Decimal(1)
      : quantity
  return basis.mul(rate)
}

export function calculateWastageAllowance(
  expectedWeight: Prisma.Decimal,
  actualLossWeight: Prisma.Decimal,
  allowedPercent: Prisma.Decimal,
  allowedWeight: Prisma.Decimal | null,
) {
  const percentageAllowance = expectedWeight.mul(allowedPercent).div(100)
  const allowedWeightTotal = Prisma.Decimal.max(percentageAllowance, allowedWeight ?? new Prisma.Decimal(0))
  const excessWeight = Prisma.Decimal.max(actualLossWeight.sub(allowedWeightTotal), 0)
  return { allowedWeight: allowedWeightTotal, excessWeight }
}
