export interface RefiningPurityGradeOption {
  code: string
  label: string
  factor: number
}

export const REFINING_PURITY_OPTIONS: Record<'GOLD' | 'SILVER' | 'PLATINUM', RefiningPurityGradeOption[]> = {
  GOLD: [
    { code: '999.9', label: '999.9 Fine Gold (99.99%)', factor: 0.9999 },
    { code: '995', label: '995 Fine Gold (99.50%)', factor: 0.995 },
    { code: '916', label: '916 Gold (22K / 91.60%)', factor: 0.916 },
    { code: '24K', label: '24K Bullion (99.90%)', factor: 0.999 },
    { code: '22K', label: '22K Gold (91.60%)', factor: 0.916 },
    { code: '18K', label: '18K Gold (75.00%)', factor: 0.75 },
  ],
  SILVER: [
    { code: '999', label: '999 Fine Silver (99.90%)', factor: 0.999 },
    { code: '999.9', label: '999.9 Ultra-Fine Silver (99.99%)', factor: 0.9999 },
    { code: '995', label: '995 Pure Silver (99.50%)', factor: 0.995 },
    { code: '925', label: '925 Sterling Silver (92.50%)', factor: 0.925 },
    { code: '900', label: '900 Coin Silver (90.00%)', factor: 0.9 },
  ],
  PLATINUM: [
    { code: '999.5', label: '999.5 Fine Platinum (99.95%)', factor: 0.9995 },
    { code: '999', label: '999 Pure Platinum (99.90%)', factor: 0.999 },
    { code: '950', label: '950 Platinum (Pt950 / 95.00%)', factor: 0.95 },
    { code: '900', label: '900 Platinum (90.00%)', factor: 0.9 },
  ],
}

export const REFINING_PURPOSES = [
  { value: 'OLD_GOLD_REFINING', label: 'Old Jewellery / Customer Scrap Refining' },
  { value: 'SCRAP_UPGRADE', label: 'Bench Filing & Workshop Scrap Purification' },
  { value: 'BULLION_PURIFICATION', label: 'Bullion Upgrade to 999.9 / Good Delivery' },
  { value: 'ALLOY_RECLAMATION', label: 'Mixed Alloy & Lemel Reclamation' },
  { value: 'OTHER', label: 'Other Refining Purpose' },
]

export const REFINING_PROCESS_TYPES = [
  { value: 'ACID_REFINING', label: 'Aqua Regia / Chemical Acid Refining' },
  { value: 'ELECTROLYTIC', label: 'Electrolytic (Wohlwill / Moebius) Refining' },
  { value: 'CHLORINATION', label: 'Miller Chlorination Process' },
  { value: 'FIRE_ASSAY', label: 'Cupellation / Fire Assay & Extraction' },
  { value: 'OTHER', label: 'Custom / Refinery Specified Process' },
]

export const REFINING_PRIORITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
] as const

export const CHARGE_METHODS = [
  { value: 'PER_GRAM', label: 'Per Gram (Net Weight)' },
  { value: 'FIXED', label: 'Fixed Batch Fee' },
  { value: 'PERCENTAGE', label: 'Percentage of Fine/Value' },
  { value: 'CUSTOM', label: 'Custom Lump Sum' },
] as const

export const RETURNED_METAL_FORMS = [
  { value: 'BAR', label: 'Refined Bullion Bar' },
  { value: 'INGOT', label: 'Assayed Ingot' },
  { value: 'GRAIN', label: 'Fine Casting Grains / Shot' },
  { value: 'OTHER', label: 'Other Form' },
] as const

export const WORKFLOW_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Pending Approval',
  APPROVED: 'Approved',
  READY_FOR_DISPATCH: 'Ready for Dispatch',
  DISPATCHED: 'Dispatched',
  RECEIVED_AT_REFINERY: 'Received at Refinery',
  REFINING_IN_PROGRESS: 'Refining in Progress',
  PARTIALLY_RETURNED: 'Partially Returned',
  RETURNED: 'Returned',
  QUALITY_VERIFICATION: 'Quality Verification',
  RECONCILIATION_PENDING: 'Reconciliation Pending',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
}

export function getClientFinenessFactor(purity: string, metalType: string = 'GOLD'): number {
  const upper = (purity || '').toUpperCase().trim()
  if (upper === '999.9') return 0.9999
  if (upper === '999.5') return 0.9995
  if (upper === '24K' || upper === '999') return 0.999
  if (upper === '995') return 0.995
  if (upper === '22K' || upper === '916') return 0.916
  if (upper === '20K' || upper === '833') return 0.833
  if (upper === '18K' || upper === '750') return 0.75
  if (upper === '14K' || upper === '585') return 0.585
  if (upper === '9K' || upper === '375') return 0.375
  if (upper === '950') return 0.95
  if (upper === '925') return 0.925
  if (upper === '900') return 0.9
  if (upper === '850') return 0.85
  if (upper === '800') return 0.8
  if (upper.includes('%')) {
    const parsed = parseFloat(upper.replace('%', '').trim())
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 100) return parsed / 100
  }
  const num = parseFloat(upper)
  if (!Number.isNaN(num) && num > 100 && num <= 1000) return num / 1000
  if (metalType.toUpperCase() === 'SILVER') return 0.999
  if (metalType.toUpperCase() === 'PLATINUM') return 0.95
  return 0.916
}

export function calcClientFineWeight(netWeight: number, purity: string, metalType: string = 'GOLD'): number {
  if (!Number.isFinite(netWeight) || netWeight <= 0) return 0
  return Number((netWeight * getClientFinenessFactor(purity, metalType)).toFixed(4))
}

export function getStatusBadgeClass(status: string): string {
  const key = (status || 'DRAFT').toLowerCase()
  return `refining-status-badge refining-status-badge--${key}`
}

export function getStatusDisplayLabel(status: string): string {
  return WORKFLOW_STATUS_LABELS[status] || status.replace(/_/g, ' ')
}

export const refiningInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '7px 10px',
  borderRadius: 6,
  border: '1px solid var(--color-border)',
  background: 'var(--color-card)',
  color: 'var(--color-foreground)',
  fontSize: 12.5,
  outline: 'none',
}

export const refiningReadonlyStyle: React.CSSProperties = {
  ...refiningInputStyle,
  background: 'hsl(var(--muted))',
  color: 'var(--color-muted-foreground)',
  cursor: 'not-allowed',
}
