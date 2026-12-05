import { Prisma } from '@prisma/client'

export type MeltingMetalType = 'GOLD' | 'SILVER' | 'PLATINUM'
export type MeltingProcessType = 'MELTING' | 'MELTING_AND_ALLOYING' | 'MELTING_WITH_REFINING'
export type MeltingInputSource = 'OLD_JEWELLERY' | 'SCRAP' | 'KARIGAR_RETURN' | 'EXISTING_INVENTORY'
export type MeltingOwnershipType = 'COMPANY' | 'CUSTOMER_CUSTODY' | 'SUPPLIER_INWARD'
export type MeltingTargetForm = 'PURE_INGOT' | 'HALLMARK_INGOT' | 'CASTING_INGOT' | 'WORKSHOP_INGOT' | 'CUSTOM'

export interface PurityOption {
  code: string
  label: string
  targetLabel: string
  purityPercent: number
  fineness: number
}

export const METAL_PURITY_CATALOG: Record<MeltingMetalType, PurityOption[]> = {
  GOLD: [
    { code: '24K', label: '24K (Pure 999)', targetLabel: '24K (Pure Ingot 999.9)', purityPercent: 99.9, fineness: 999 },
    { code: '22K', label: '22K (Hallmark 916)', targetLabel: '22K (Hallmark Ingot 916)', purityPercent: 91.6, fineness: 916 },
    { code: '20K', label: '20K (833)', targetLabel: '20K (833 Casting Ingot)', purityPercent: 83.3, fineness: 833 },
    { code: '18K', label: '18K (750)', targetLabel: '18K (750 Workshop Ingot)', purityPercent: 75.0, fineness: 750 },
    { code: '14K', label: '14K (585)', targetLabel: '14K (585 Alloyed Ingot)', purityPercent: 58.5, fineness: 585 },
    { code: '9K', label: '9K (375)', targetLabel: '9K (375 Alloyed Ingot)', purityPercent: 37.5, fineness: 375 },
  ],
  SILVER: [
    { code: '999', label: '999 (Fine Silver)', targetLabel: '999 (Fine Silver Bullion Bar)', purityPercent: 99.9, fineness: 999 },
    { code: '925', label: '925 (Sterling Silver)', targetLabel: '925 (Sterling Silver Ingot)', purityPercent: 92.5, fineness: 925 },
    { code: '900', label: '900 (Coin Silver)', targetLabel: '900 (Coin Grade Ingot)', purityPercent: 90.0, fineness: 900 },
    { code: '800', label: '800 (Articles Silver)', targetLabel: '800 (Alloyed Silver Ingot)', purityPercent: 80.0, fineness: 800 },
  ],
  PLATINUM: [
    { code: '950', label: 'Pt 950 (Fine Platinum)', targetLabel: 'Pt 950 (Fine Platinum Ingot 95.0%)', purityPercent: 95.0, fineness: 950 },
    { code: '900', label: 'Pt 900 (90.0%)', targetLabel: 'Pt 900 (Platinum Ingot 90.0%)', purityPercent: 90.0, fineness: 900 },
    { code: '850', label: 'Pt 850 (85.0%)', targetLabel: 'Pt 850 (Platinum Alloy Ingot 85.0%)', purityPercent: 85.0, fineness: 850 },
  ],
}

const METAL_SPECIFIC_ALIASES: Record<MeltingMetalType, Record<string, number>> = {
  GOLD: {
    '24K': 99.9,
    '999.9': 99.99,
    '999': 99.9,
    '995': 99.5,
    '22K': 91.6,
    '916': 91.6,
    '20K': 83.3,
    '833': 83.3,
    '18K': 75.0,
    '750': 75.0,
    '14K': 58.5,
    '585': 58.5,
    '9K': 37.5,
    '375': 37.5,
  },
  SILVER: {
    '999': 99.9,
    '999.9': 99.99,
    '925': 92.5,
    '900': 90.0,
    '800': 80.0,
  },
  PLATINUM: {
    '999': 99.9,
    '950': 95.0,
    '900': 90.0,
    '850': 85.0,
  },
}

const DISALLOWED_CROSS_METAL_CODES: Record<MeltingMetalType, RegExp[]> = {
  GOLD: [/^(925|800)$/i],
  SILVER: [/K$/i, /^(916|833|750|585|375|950|850)$/i],
  PLATINUM: [/K$/i, /^(916|833|750|585|375|925|800)$/i],
}

export function normalizePurityCode(raw: string): string {
  const upper = (raw || '').trim().toUpperCase()
  const compact = upper.replace(/\s*\([^)]*\)/g, '').trim()
  if (compact === 'PT 950' || compact === 'PT950') return '950'
  if (compact === 'PT 900' || compact === 'PT900') return '900'
  if (compact === 'PT 850' || compact === 'PT850') return '850'
  return compact || upper
}

export function resolvePurityPercentForMetal(
  metalType: MeltingMetalType,
  purityCode: string,
  explicitPercent?: number | null
): number {
  if (explicitPercent !== undefined && explicitPercent !== null && !Number.isNaN(Number(explicitPercent))) {
    const pct = Number(explicitPercent)
    if (pct <= 0 || pct > 100) {
      throw new Error(`INVALID_PURITY: Purity percentage (${pct}%) must be greater than 0 and at most 100%.`)
    }
    return Number(new Prisma.Decimal(pct).toDecimalPlaces(4).toString())
  }

  const normalized = normalizePurityCode(purityCode)
  const disallowed = DISALLOWED_CROSS_METAL_CODES[metalType] || []
  if (disallowed.some((re) => re.test(normalized))) {
    throw new Error(
      `INVALID_PURITY: Purity '${purityCode}' is not valid for ${metalType}. Select a ${metalType.toLowerCase()} purity.`
    )
  }

  const knownPct = METAL_SPECIFIC_ALIASES[metalType]?.[normalized]
  if (knownPct !== undefined) {
    return knownPct
  }

  if (normalized.endsWith('%')) {
    const parsed = parseFloat(normalized.slice(0, -1))
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 100) {
      return Number(new Prisma.Decimal(parsed).toDecimalPlaces(4).toString())
    }
  }

  const numericMatch = normalized.match(/^(\d{1,3}(?:\.\d+)?)$/)
  if (numericMatch && numericMatch[1]) {
    const num = parseFloat(numericMatch[1])
    if (num > 100 && num <= 1000) {
      return Number(new Prisma.Decimal(num / 10).toDecimalPlaces(4).toString())
    }
    if (num > 0 && num <= 100) {
      return Number(new Prisma.Decimal(num).toDecimalPlaces(4).toString())
    }
  }

  throw new Error(`INVALID_PURITY: Unsupported purity '${purityCode}' for metal type ${metalType}.`)
}

export function assertPurityMatchesMetal(
  metalType: MeltingMetalType,
  purityCode: string,
  explicitPercent?: number | null
): { normalizedPurity: string; purityPercent: number } {
  const normalized = normalizePurityCode(purityCode)
  if (!normalized) {
    throw new Error(`INVALID_PURITY: Purity is required for ${metalType}.`)
  }
  const disallowed = DISALLOWED_CROSS_METAL_CODES[metalType] || []
  if (disallowed.some((re) => re.test(normalized))) {
    throw new Error(
      `INVALID_PURITY: Purity '${purityCode}' cannot be used with ${metalType}. Do not mix karats or incompatible fineness across metals.`
    )
  }
  const purityPercent = resolvePurityPercentForMetal(metalType, normalized, explicitPercent)
  return { normalizedPurity: normalized, purityPercent }
}

/**
 * Determine whether an alloy addition contributes precious metal of the batch's primary metalType.
 * E.g. Fine Silver added when diluting 24K Gold -> 22K adds physical mass only (0% fine Gold).
 * Adding 24K Gold Grain to a Gold batch contributes 99.9% fine Gold to totalFineInputWeight.
 */
export function resolveAlloyPreciousContributionPercent(
  batchMetalType: MeltingMetalType,
  alloyType: string,
  alloyPurityPercent: number
): number {
  const pct = Number(alloyPurityPercent || 0)
  if (pct <= 0) return 0
  if (pct > 100) {
    throw new Error(`INVALID_ALLOY: Alloy purity percentage (${pct}%) cannot exceed 100%.`)
  }
  const upperAlloy = `${alloyType || ''}`.toUpperCase()
  const isBaseMetal =
    upperAlloy.includes('COPPER') ||
    upperAlloy.includes('ZINC') ||
    upperAlloy.includes('CADMIUM') ||
    upperAlloy.includes('NICKEL') ||
    upperAlloy.includes('TIN') ||
    upperAlloy.includes('FLUX') ||
    upperAlloy.includes('DE-OX') ||
    upperAlloy.includes('BORAX')
  if (isBaseMetal) return 0

  if (batchMetalType === 'GOLD') {
    if (upperAlloy.includes('GOLD') || upperAlloy.includes('AU') || upperAlloy.includes('24K') || upperAlloy.includes('22K')) {
      return pct
    }
    return 0
  }
  if (batchMetalType === 'SILVER') {
    if (upperAlloy.includes('SILVER') || upperAlloy.includes('AG') || upperAlloy.includes('999') || upperAlloy.includes('925')) {
      return pct
    }
    return 0
  }
  if (batchMetalType === 'PLATINUM') {
    if (upperAlloy.includes('PLATINUM') || upperAlloy.includes('PT')) {
      return pct
    }
    return 0
  }
  return 0
}

export interface MeltingCalculationInputLine {
  grossWeight: number
  netWeight: number
  purity: string
  purityPercent?: number | null
}

export interface MeltingCalculationAlloyLine {
  alloyType: string
  alloyPurity: string
  alloyPurityPercent?: number | null
  alloyWeight: number
}

export interface MeltingMassBalanceResult {
  inputGrossWeight: Prisma.Decimal
  inputNetWeight: Prisma.Decimal
  inputFineWeight: Prisma.Decimal
  inputPurityPercent: Prisma.Decimal
  totalAlloyWeight: Prisma.Decimal
  addedPreciousFineWeight: Prisma.Decimal
  totalFineInputWeight: Prisma.Decimal
  totalChargedPhysicalWeight: Prisma.Decimal
  effectiveMixPurityPercent: Prisma.Decimal
  outputPurityPercent: Prisma.Decimal
  outputGrossWeight: Prisma.Decimal
  outputNetWeight: Prisma.Decimal
  outputFineWeight: Prisma.Decimal
  expectedOutputWeight: Prisma.Decimal
  fineMetalRecoveryWeight: Prisma.Decimal
  fineMetalLossWeight: Prisma.Decimal
  meltingLossWeight: Prisma.Decimal
  physicalWeightDifference: Prisma.Decimal
  recoveryPercentage: Prisma.Decimal
  lossPercentage: Prisma.Decimal
  isPurityIncreaseOverMix: boolean
  isOver100Recovery: boolean
  isPhysicalGain: boolean
  requiresVarianceApproval: boolean
}

export function calculateMeltingMassBalance(params: {
  metalType: MeltingMetalType
  inputPurity: string
  inputPurityPercent?: number | null
  inputGrossWeight: number
  inputNetWeight: number
  inputs?: MeltingCalculationInputLine[] | undefined
  outputPurity: string
  outputPurityPercent?: number | null
  targetOutputPurity?: string | null
  targetOutputPurityPercent?: number | null
  outputGrossWeight: number
  outputNetWeight: number
  expectedOutputWeight?: number | null
  alloys?: MeltingCalculationAlloyLine[] | undefined
}): MeltingMassBalanceResult {
  const HUNDRED = new Prisma.Decimal(100)
  const ZERO = new Prisma.Decimal(0)

  let sumInGross = ZERO
  let sumInNet = ZERO
  let sumInFine = ZERO

  if (params.inputs && params.inputs.length > 0) {
    for (const line of params.inputs) {
      const pctNum = resolvePurityPercentForMetal(params.metalType, line.purity, line.purityPercent)
      const g = new Prisma.Decimal(line.grossWeight)
      const n = new Prisma.Decimal(line.netWeight)
      if (n.lte(0) || g.lte(0)) {
        throw new Error('INVALID_WEIGHT: Every input line must have positive gross and net weights.')
      }
      if (n.gt(g)) {
        throw new Error('INVALID_WEIGHT: Input net weight cannot exceed input gross weight.')
      }
      const lineFine = n.mul(new Prisma.Decimal(pctNum)).div(HUNDRED)
      sumInGross = sumInGross.add(g)
      sumInNet = sumInNet.add(n)
      sumInFine = sumInFine.add(lineFine)
    }
  } else {
    const pctNum = resolvePurityPercentForMetal(params.metalType, params.inputPurity, params.inputPurityPercent)
    const g = new Prisma.Decimal(params.inputGrossWeight)
    const n = new Prisma.Decimal(params.inputNetWeight)
    if (n.lte(0) || g.lte(0)) {
      throw new Error('INVALID_WEIGHT: Input gross and net weights must be positive.')
    }
    if (n.gt(g)) {
      throw new Error('INVALID_WEIGHT: Input net weight cannot exceed input gross weight.')
    }
    sumInGross = g
    sumInNet = n
    sumInFine = n.mul(new Prisma.Decimal(pctNum)).div(HUNDRED)
  }

  let sumAlloyWeight = ZERO
  let sumPreciousAlloyFine = ZERO

  if (params.alloys && params.alloys.length > 0) {
    for (const alloy of params.alloys) {
      const w = new Prisma.Decimal(alloy.alloyWeight)
      if (w.lte(0)) {
        throw new Error('INVALID_ALLOY: Alloy weight must be positive.')
      }
      const rawAlloyPct = alloy.alloyPurityPercent !== undefined && alloy.alloyPurityPercent !== null
        ? Number(alloy.alloyPurityPercent)
        : 0
      const sameMetalPct = resolveAlloyPreciousContributionPercent(params.metalType, alloy.alloyType, rawAlloyPct)
      const sameMetalFine = w.mul(new Prisma.Decimal(sameMetalPct)).div(HUNDRED)
      sumAlloyWeight = sumAlloyWeight.add(w)
      sumPreciousAlloyFine = sumPreciousAlloyFine.add(sameMetalFine)
    }
  }

  const inputFineDec = sumInFine
  const totalFineInputDec = inputFineDec.add(sumPreciousAlloyFine)
  const totalChargedPhysicalDec = sumInNet.add(sumAlloyWeight)

  const weightedInputPctDec = sumInNet.gt(0)
    ? inputFineDec.div(sumInNet).mul(HUNDRED)
    : ZERO
  const effectiveMixPctDec = totalChargedPhysicalDec.gt(0)
    ? totalFineInputDec.div(totalChargedPhysicalDec).mul(HUNDRED)
    : ZERO

  const resolvedOutPct = resolvePurityPercentForMetal(
    params.metalType,
    params.outputPurity,
    params.outputPurityPercent
  )
  const outPctDec = new Prisma.Decimal(resolvedOutPct)

  const outGrossDec = new Prisma.Decimal(params.outputGrossWeight || params.outputNetWeight || 0)
  const outNetDec = new Prisma.Decimal(params.outputNetWeight || 0)
  if (outNetDec.gt(outGrossDec) && outGrossDec.gt(0)) {
    throw new Error('INVALID_WEIGHT: Actual output weight cannot exceed output gross weight.')
  }

  const outFineDec = outNetDec.gt(0) ? outNetDec.mul(outPctDec).div(HUNDRED) : ZERO

  const targetPctNum = resolvePurityPercentForMetal(
    params.metalType,
    params.targetOutputPurity || params.outputPurity,
    params.targetOutputPurityPercent ?? params.outputPurityPercent
  )
  const targetPctDec = new Prisma.Decimal(targetPctNum)
  const computedExpectedWeight =
    params.expectedOutputWeight !== undefined && params.expectedOutputWeight !== null
      ? new Prisma.Decimal(params.expectedOutputWeight)
      : targetPctDec.gt(0)
      ? totalFineInputDec.div(targetPctDec.div(HUNDRED))
      : totalChargedPhysicalDec

  const recoveryPctDec =
    totalFineInputDec.gt(0) && outNetDec.gt(0)
      ? outFineDec.div(totalFineInputDec).mul(HUNDRED)
      : ZERO

  const fineLossDec = outNetDec.gt(0) ? totalFineInputDec.sub(outFineDec) : ZERO
  const physicalDiffDec = outNetDec.gt(0) ? totalChargedPhysicalDec.sub(outNetDec) : ZERO
  const lossPctDec =
    totalFineInputDec.gt(0) && outNetDec.gt(0)
      ? fineLossDec.div(totalFineInputDec).mul(HUNDRED)
      : ZERO

  const isPurityIncreaseOverMix = outPctDec.sub(effectiveMixPctDec).gt(new Prisma.Decimal('0.05'))
    || targetPctDec.sub(effectiveMixPctDec).gt(new Prisma.Decimal('0.05'))
  const isOver100Recovery = recoveryPctDec.gt(new Prisma.Decimal('100.0001'))
  const isPhysicalGain = physicalDiffDec.lt(new Prisma.Decimal('-0.0001'))
  const requiresVarianceApproval = isOver100Recovery || isPhysicalGain

  return {
    inputGrossWeight: sumInGross.toDecimalPlaces(4),
    inputNetWeight: sumInNet.toDecimalPlaces(4),
    inputFineWeight: inputFineDec.toDecimalPlaces(4),
    inputPurityPercent: weightedInputPctDec.toDecimalPlaces(4),
    totalAlloyWeight: sumAlloyWeight.toDecimalPlaces(4),
    addedPreciousFineWeight: sumPreciousAlloyFine.toDecimalPlaces(4),
    totalFineInputWeight: totalFineInputDec.toDecimalPlaces(4),
    totalChargedPhysicalWeight: totalChargedPhysicalDec.toDecimalPlaces(4),
    effectiveMixPurityPercent: effectiveMixPctDec.toDecimalPlaces(4),
    outputPurityPercent: outPctDec.toDecimalPlaces(4),
    outputGrossWeight: outGrossDec.toDecimalPlaces(4),
    outputNetWeight: outNetDec.toDecimalPlaces(4),
    outputFineWeight: outFineDec.toDecimalPlaces(4),
    expectedOutputWeight: computedExpectedWeight.toDecimalPlaces(4),
    fineMetalRecoveryWeight: outFineDec.toDecimalPlaces(4),
    fineMetalLossWeight: fineLossDec.toDecimalPlaces(4),
    meltingLossWeight: (fineLossDec.gt(0) ? fineLossDec : ZERO).toDecimalPlaces(4),
    physicalWeightDifference: physicalDiffDec.toDecimalPlaces(4),
    recoveryPercentage: recoveryPctDec.toDecimalPlaces(4),
    lossPercentage: lossPctDec.toDecimalPlaces(4),
    isPurityIncreaseOverMix,
    isOver100Recovery,
    isPhysicalGain,
    requiresVarianceApproval,
  }
}
