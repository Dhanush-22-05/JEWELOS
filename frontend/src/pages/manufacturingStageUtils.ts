import type { ManufacturingOrderRecord } from '@/api/manufacturingApi'

export interface ManufacturingStageInfo {
  stageNumber: number
  stageName: string
  isStage6Ready: boolean
  lockReason: string | null
}

export const MANUFACTURING_STAGES = [
  { stage: 1, label: '1. Draft', description: 'Order created as Draft' },
  { stage: 2, label: '2. Submitted', description: 'Submitted for manager approval' },
  { stage: 3, label: '3. Approved', description: 'Approved for manufacturing' },
  { stage: 4, label: '4. In Progress', description: 'Production bench work started' },
  { stage: 5, label: '5. Job Card / Artisan', description: 'Karigar operations in progress' },
  { stage: 6, label: '6. Output Receipt', description: 'Receive finished goods & barcode tag' },
  { stage: 7, label: '7. Costing & Recon', description: 'Reconcile material and cost' },
  { stage: 8, label: '8. Completed', description: 'Order completed and closed' },
] as const

export function getProductionOrderStageInfo(order: ManufacturingOrderRecord): ManufacturingStageInfo {
  const status = (order.status || '').toUpperCase()
  const jobCards = order.jobCards ?? []
  const outputs = (order.productionOutputs ?? []).filter((o: any) => o.qcStatus !== 'REJECTED')
  const plannedQty = Number(order.quantity || 1)
  const totalProducedQty = outputs.reduce((sum: number, o: any) => sum + Number(o.quantity || 0), 0)

  if (status === 'DRAFT') {
    return {
      stageNumber: 1,
      stageName: 'Stage 1: Draft',
      isStage6Ready: false,
      lockReason: 'Production Order is in Draft status. Submit and approve the order before starting manufacturing.',
    }
  }

  if (status === 'SUBMITTED') {
    return {
      stageNumber: 2,
      stageName: 'Stage 2: Submitted',
      isStage6Ready: false,
      lockReason: 'Production Order is Submitted and awaiting management approval.',
    }
  }

  if (status === 'APPROVED') {
    return {
      stageNumber: 3,
      stageName: 'Stage 3: Approved',
      isStage6Ready: false,
      lockReason: 'Production Order is Approved. Start manufacturing and issue metal before receiving finished goods.',
    }
  }

  if (status === 'COMPLETED') {
    return {
      stageNumber: 8,
      stageName: 'Stage 8: Completed',
      isStage6Ready: false,
      lockReason: 'Production Order is already completed and finalized.',
    }
  }

  if (status === 'CANCELLED') {
    return {
      stageNumber: 0,
      stageName: 'Cancelled',
      isStage6Ready: false,
      lockReason: 'Production Order has been cancelled.',
    }
  }

  // Order is IN_PROGRESS or IN_QC
  if (jobCards.length === 0) {
    return {
      stageNumber: 4,
      stageName: 'Stage 4: In Progress',
      isStage6Ready: false,
      lockReason: 'No Job Cards created. Required Job Cards must be assigned and completed by artisans before receiving finished goods.',
    }
  }

  const activeCards = jobCards.filter((c: any) => !['COMPLETED', 'CANCELLED'].includes(c.status))
  if (activeCards.length > 0) {
    const cardNums = activeCards.map((c: any) => c.jobCardNumber || 'Job Card').join(', ')
    return {
      stageNumber: 5,
      stageName: 'Stage 5: Job Card / Artisan Work',
      isStage6Ready: false,
      lockReason: `${activeCards.length} Job Card(s) [${cardNums}] are still active or pending. Complete artisan work first.`,
    }
  }

  const completedCards = jobCards.filter((c: any) => c.status === 'COMPLETED')
  if (completedCards.length === 0) {
    return {
      stageNumber: 5,
      stageName: 'Stage 5: Job Card / Artisan Work',
      isStage6Ready: false,
      lockReason: 'At least one completed Job Card is required before receiving finished goods.',
    }
  }

  // Check if planned quantity has already been fulfilled
  if (totalProducedQty >= plannedQty) {
    return {
      stageNumber: 7,
      stageName: 'Stage 7: Costing & Reconciliation',
      isStage6Ready: false,
      lockReason: `Planned quantity (${plannedQty} pcs) has already been received into showroom inventory. Proceed to Costing & Reconciliation to finalize the order.`,
    }
  }

  return {
    stageNumber: 6,
    stageName: 'Stage 6: Production Output',
    isStage6Ready: true,
    lockReason: null,
  }
}

