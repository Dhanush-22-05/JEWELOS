import Decimal from 'decimal.js-light'

export type MeltingMetalType = 'GOLD' | 'SILVER' | 'PLATINUM'
export type MeltingProcessType = 'MELTING' | 'MELTING_AND_ALLOYING' | 'MELTING_WITH_REFINING'
export type MeltingInputSource = 'OLD_JEWELLERY' | 'SCRAP' | 'KARIGAR_RETURN' | 'EXISTING_INVENTORY'
export type MeltingOwnershipType = 'COMPANY' | 'CUSTOMER_CUSTODY' | 'SUPPLIER_CONSIGNMENT'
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
    { code: '9K', label: '9K (375)', targetLabel: '9K (375 Alloyed Ingot)', purityPercent: 37.5, fineness: 37.5 },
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

export const INPUT_SOURCE_LABELS: Record<MeltingInputSource, string> = {
  OLD_JEWELLERY: 'Old Jewellery',
  SCRAP: 'Scrap',
  KARIGAR_RETURN: 'Karigar Return',
  EXISTING_INVENTORY: 'Existing Inventory',
}

export const TARGET_FORM_LABELS: Record<MeltingTargetForm, string> = {
  PURE_INGOT: 'Pure Ingot',
  HALLMARK_INGOT: 'Hallmark Ingot',
  CASTING_INGOT: 'Casting Ingot',
  WORKSHOP_INGOT: 'Workshop Ingot',
  CUSTOM: 'Custom Form',
}

export const PROCESS_TYPE_LABELS: Record<MeltingProcessType, string> = {
  MELTING: 'Simple Melting Only',
  MELTING_AND_ALLOYING: 'Melting + Alloying (with Additions)',
  MELTING_WITH_REFINING: 'Melting + Chemical Refining',
}

export function normalizePurityCode(raw: string): string {
  const upper = (raw || '').trim().toUpperCase()
  const compact = upper.replace(/\s*\([^)]*\)/g, '').trim()
  if (compact === 'PT 950' || compact === 'PT950') return '950'
  if (compact === 'PT 900' || compact === 'PT900') return '900'
  if (compact === 'PT 850' || compact === 'PT850') return '850'
  return compact || upper
}

export function resolvePurityPercentForMetal(metalType: MeltingMetalType, purityCode: string, explicitPercent?: number): number {
  if (explicitPercent !== undefined && !Number.isNaN(Number(explicitPercent)) && Number(explicitPercent) > 0) {
    return Math.min(100, Number(explicitPercent))
  }
  const normalized = normalizePurityCode(purityCode)
  const found = METAL_PURITY_CATALOG[metalType].find((p) => p.code.toUpperCase() === normalized)
  if (found) return found.purityPercent
  if (normalized === '999.9') return 99.99
  if (normalized === '999') return 99.9
  if (normalized === '995') return 99.5
  const parsed = parseFloat(normalized.replace('%', ''))
  if (!Number.isNaN(parsed)) {
    if (parsed > 100 && parsed <= 1000) return parsed / 10
    if (parsed > 0 && parsed <= 100) return parsed
  }
  return METAL_PURITY_CATALOG[metalType][0].purityPercent
}

export function isPurityValidForMetal(metalType: MeltingMetalType, purityCode: string): boolean {
  const normalized = normalizePurityCode(purityCode)
  if (!normalized) return false
  if (metalType === 'SILVER') {
    return !(/K$/i.test(normalized) || ['916', '833', '750', '585', '375', '950', '850'].includes(normalized))
  }
  if (metalType === 'PLATINUM') {
    return !(/K$/i.test(normalized) || ['916', '833', '750', '585', '375', '925', '800'].includes(normalized))
  }
  return !['925', '800'].includes(normalized)
}

export function resolveAlloyPreciousContributionPercent(
  batchMetalType: MeltingMetalType,
  alloyType: string,
  alloyPurityPercent: number
): number {
  const pct = Number(alloyPurityPercent || 0)
  if (pct <= 0) return 0
  const upperAlloy = (alloyType || '').toUpperCase()
  const isBaseMetal = ['COPPER', 'ZINC', 'CADMIUM', 'NICKEL', 'TIN', 'FLUX', 'DE-OX', 'BORAX'].some((kw) =>
    upperAlloy.includes(kw)
  )
  if (isBaseMetal) return 0
  if (batchMetalType === 'GOLD' && ['GOLD', 'AU', '24K', '22K'].some((kw) => upperAlloy.includes(kw))) return pct
  if (batchMetalType === 'SILVER' && ['SILVER', 'AG', '999', '925'].some((kw) => upperAlloy.includes(kw))) return pct
  if (batchMetalType === 'PLATINUM' && ['PLATINUM', 'PT'].some((kw) => upperAlloy.includes(kw))) return pct
  return 0
}

export interface FrontendMassBalance {
  inputGrossWeight: number
  inputNetWeight: number
  inputFineWeight: number
  inputPurityPercent: number
  totalAlloyWeight: number
  addedPreciousFineWeight: number
  totalFineInputWeight: number
  totalChargedPhysicalWeight: number
  effectiveMixPurityPercent: number
  outputPurityPercent: number
  outputNetWeight: number
  outputFineWeight: number
  expectedOutputWeight: number
  fineMetalRecovery: number
  fineMetalLoss: number
  physicalWeightDifference: number
  recoveryPercentage: number
  lossPercentage: number
  isPurityIncreaseOverMix: boolean
  isOver100Recovery: boolean
  isPhysicalGain: boolean
  requiresVarianceApproval: boolean
}

export function computeMeltingMassBalance(params: {
  metalType: MeltingMetalType
  inputPurity: string
  inputPurityPercent?: number
  inputGrossWeight: number
  inputNetWeight: number
  inputs?: Array<{ grossWeight: number; netWeight: number; purity: string; purityPercent?: number }>
  outputPurity: string
  outputPurityPercent?: number
  targetOutputPurity?: string
  targetOutputPurityPercent?: number
  outputNetWeight: number
  expectedOutputWeight?: number | null
  alloys?: Array<{ alloyType: string; alloyPurityPercent?: number; alloyWeight: number }>
}): FrontendMassBalance {
  const ZERO = new Decimal(0)
  const HUNDRED = new Decimal(100)
  const to4 = (d: Decimal) => Number(d.toDecimalPlaces(4).toString())

  let sumGross = ZERO
  let sumNet = ZERO
  let sumFine = ZERO

  if (params.inputs && params.inputs.length > 0) {
    for (const line of params.inputs) {
      const pct = new Decimal(resolvePurityPercentForMetal(params.metalType, line.purity, line.purityPercent))
      const g = new Decimal(Math.max(0, Number(line.grossWeight || 0)))
      const n = new Decimal(Math.max(0, Number(line.netWeight || 0)))
      sumGross = sumGross.plus(g)
      sumNet = sumNet.plus(n)
      sumFine = sumFine.plus(n.times(pct).div(HUNDRED))
    }
  } else {
    const pct = new Decimal(resolvePurityPercentForMetal(params.metalType, params.inputPurity, params.inputPurityPercent))
    const g = new Decimal(Math.max(0, Number(params.inputGrossWeight || 0)))
    const n = new Decimal(Math.max(0, Number(params.inputNetWeight || 0)))
    sumGross = g
    sumNet = n
    sumFine = n.times(pct).div(HUNDRED)
  }

  let sumAlloyWeight = ZERO
  let sumPreciousFine = ZERO
  for (const al of params.alloys || []) {
    const w = new Decimal(Math.max(0, Number(al.alloyWeight || 0)))
    const samePct = resolveAlloyPreciousContributionPercent(params.metalType, al.alloyType, Number(al.alloyPurityPercent || 0))
    sumAlloyWeight = sumAlloyWeight.plus(w)
    sumPreciousFine = sumPreciousFine.plus(w.times(samePct).div(HUNDRED))
  }

  const totalFineInput = sumFine.plus(sumPreciousFine)
  const totalChargedPhysical = sumNet.plus(sumAlloyWeight)
  const weightedInputPct = sumNet.gt(0) ? sumFine.div(sumNet).times(HUNDRED) : ZERO
  const effectiveMixPct = totalChargedPhysical.gt(0) ? totalFineInput.div(totalChargedPhysical).times(HUNDRED) : ZERO

  const outPct = new Decimal(resolvePurityPercentForMetal(params.metalType, params.outputPurity, params.outputPurityPercent))
  const targetPct = new Decimal(
    resolvePurityPercentForMetal(
      params.metalType,
      params.targetOutputPurity || params.outputPurity,
      params.targetOutputPurityPercent ?? params.outputPurityPercent
    )
  )

  const outNet = new Decimal(Math.max(0, Number(params.outputNetWeight || 0)))
  const outFine = outNet.gt(0) ? outNet.times(outPct).div(HUNDRED) : ZERO

  const computedExpected =
    params.expectedOutputWeight !== undefined && params.expectedOutputWeight !== null && Number(params.expectedOutputWeight) > 0
      ? new Decimal(params.expectedOutputWeight)
      : targetPct.gt(0)
        ? totalFineInput.div(targetPct.div(HUNDRED))
        : totalChargedPhysical

  const recoveryPct = totalFineInput.gt(0) && outNet.gt(0) ? outFine.div(totalFineInput).times(HUNDRED) : ZERO
  const fineLoss = outNet.gt(0) ? totalFineInput.minus(outFine) : ZERO
  const physicalDiff = outNet.gt(0) ? totalChargedPhysical.minus(outNet) : ZERO
  const lossPct = totalFineInput.gt(0) && outNet.gt(0) ? fineLoss.div(totalFineInput).times(HUNDRED) : ZERO

  const isPurityIncreaseOverMix =
    outPct.minus(effectiveMixPct).gt(new Decimal('0.05')) || targetPct.minus(effectiveMixPct).gt(new Decimal('0.05'))
  const isOver100Recovery = recoveryPct.gt(new Decimal('100.0001'))
  const isPhysicalGain = physicalDiff.lt(new Decimal('-0.0001'))

  return {
    inputGrossWeight: to4(sumGross),
    inputNetWeight: to4(sumNet),
    inputFineWeight: to4(sumFine),
    inputPurityPercent: to4(weightedInputPct),
    totalAlloyWeight: to4(sumAlloyWeight),
    addedPreciousFineWeight: to4(sumPreciousFine),
    totalFineInputWeight: to4(totalFineInput),
    totalChargedPhysicalWeight: to4(totalChargedPhysical),
    effectiveMixPurityPercent: to4(effectiveMixPct),
    outputPurityPercent: to4(outPct),
    outputNetWeight: to4(outNet),
    outputFineWeight: to4(outFine),
    expectedOutputWeight: to4(computedExpected),
    fineMetalRecovery: to4(outFine),
    fineMetalLoss: to4(fineLoss),
    physicalWeightDifference: to4(physicalDiff),
    recoveryPercentage: to4(recoveryPct),
    lossPercentage: to4(lossPct),
    isPurityIncreaseOverMix,
    isOver100Recovery,
    isPhysicalGain,
    requiresVarianceApproval: isOver100Recovery || isPhysicalGain,
  }
}

export const ALLOY_TYPE_SUGGESTIONS: Record<MeltingMetalType, Array<{ label: string; purity: string; purityPercent: number }>> = {
  GOLD: [
    { label: '24K Fine Gold Grain (999)', purity: '24K', purityPercent: 99.9 },
    { label: 'Fine Silver Grain (999)', purity: '999', purityPercent: 99.9 },
    { label: 'Deoxidized Copper', purity: '100Cu', purityPercent: 0 },
    { label: 'Master Alloy Pre-Mix', purity: 'MASTER', purityPercent: 0 },
  ],
  SILVER: [
    { label: '999 Fine Silver Shot', purity: '999', purityPercent: 99.9 },
    { label: 'Deoxidized Copper', purity: '100Cu', purityPercent: 0 },
    { label: 'Sterling Master Alloy', purity: 'MASTER', purityPercent: 0 },
  ],
  PLATINUM: [
    { label: 'Pure Platinum Sponge (999)', purity: '999', purityPercent: 99.9 },
    { label: 'Ruthenium / Iridium Hardener', purity: 'RU-IR', purityPercent: 0 },
    { label: 'Cobalt Alloy', purity: 'CO', purityPercent: 0 },
  ],
}
