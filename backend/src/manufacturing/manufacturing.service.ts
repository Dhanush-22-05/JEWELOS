import { ManufacturingRepository, ScopeOptions, evaluateProductionOrderStage, StageCheckResult } from './manufacturing.repository'
import { ensureStandardScrapProductsForCompany } from './scrap-products.util'
import { Prisma } from '@prisma/client'
import {
  CreateBomDto,
  UpdateBomDto,
  CreateManufacturingOrderDto,
  UpdateManufacturingOrderDto,
  IssueMaterialDto,
  ReturnMaterialDto,
  CreateJobCardDto,
  UpdateJobCardDto,
  CompleteJobCardDto,
  AssignJobCardDto,
  CreateWorkOrderDto,
  UpdateWorkOrderDto,
  CreateProductionOutputDto,
  CreateWastageRecoveryDto,
  ManufacturingOrderReference,
} from './manufacturing.types'

export class ManufacturingService {
  constructor(private repo: ManufacturingRepository = new ManufacturingRepository()) {}

  // ==========================================
  // BOM
  // ==========================================

  async createBom(dto: CreateBomDto, companyId: string, branchId?: string | undefined) {
    return this.repo.createBom(dto, companyId, branchId)
  }

  async getBoms(scope: ScopeOptions, query?: { productId?: string | undefined; isActive?: boolean | undefined }) {
    return this.repo.findBoms(scope, query)
  }

  async getBomById(id: string, companyId: string, branchId?: string | undefined) {
    return this.repo.findBomById(id, companyId, branchId)
  }

  async updateBom(id: string, dto: UpdateBomDto, companyId: string, branchId?: string | undefined) {
    return this.repo.updateBom(id, dto, companyId, branchId)
  }

  async deleteBom(id: string, companyId: string, branchId?: string | undefined) {
    return this.repo.deleteBom(id, companyId, branchId)
  }

  // ==========================================
  // MANUFACTURING ORDER
  // ==========================================

  async createManufacturingOrder(dto: CreateManufacturingOrderDto, companyId: string, branchId?: string | undefined, userId?: string | undefined) {
    return this.repo.createManufacturingOrder(dto, companyId, branchId, userId)
  }

  async getManufacturingOrders(
    scope: ScopeOptions,
    query?: { status?: string | undefined; priority?: string | undefined; productId?: string | undefined }
  ) {
    return this.repo.findManufacturingOrders(scope, query)
  }

  async getManufacturingOrderById(id: string, companyId: string, branchId?: string | undefined, operation?: string | undefined) {
    if (operation !== undefined) {
      return this.repo.findManufacturingOrderById(id, companyId, branchId, operation)
    }
    return this.repo.findManufacturingOrderById(id, companyId, branchId)
  }

  async updateManufacturingOrder(id: string, dto: UpdateManufacturingOrderDto, companyId: string, branchId?: string | undefined) {
    const existing = await this.repo.findManufacturingOrderById(id, companyId, branchId)
    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new Error(`Cannot update manufacturing order with status ${existing.status}`)
    }
    return this.repo.updateManufacturingOrder(id, dto, companyId, branchId)
  }

  async addOrderReferences(
    id: string,
    references: ManufacturingOrderReference[],
    companyId: string,
    branchId?: string | undefined
  ) {
    const existing = await this.repo.findManufacturingOrderById(id, companyId, branchId)
    const existingReferences = (existing as any).references ?? []
    const mergedReferences = [...existingReferences, ...references]
    return this.repo.updateManufacturingOrder(
      id,
      { references: mergedReferences },
      companyId,
      branchId
    )
  }

  async submitOrder(id: string, companyId: string, userId?: string | undefined, branchId?: string | undefined) {
    const existing = await this.repo.findManufacturingOrderById(id, companyId, branchId)
    if (existing.status !== 'DRAFT') {
      throw new Error(`Only DRAFT orders can be submitted (current status: ${existing.status})`)
    }
    return this.repo.updateManufacturingOrderStatus(id, 'SUBMITTED', companyId, userId, branchId)
  }

  async approveOrder(id: string, companyId: string, userId?: string | undefined, branchId?: string | undefined) {
    const existing = await this.repo.findManufacturingOrderById(id, companyId, branchId)
    if (existing.status !== 'SUBMITTED' && existing.status !== 'DRAFT') {
      throw new Error(`Cannot approve order with status ${existing.status}`)
    }
    return this.repo.updateManufacturingOrderStatus(id, 'APPROVED', companyId, userId, branchId)
  }

  async startOrder(id: string, companyId: string, userId?: string | undefined, branchId?: string | undefined) {
    const existing = await this.repo.findManufacturingOrderById(id, companyId, branchId)
    if (existing.status !== 'APPROVED' && existing.status !== 'ON_HOLD') {
      throw new Error(`Cannot start order with status ${existing.status}. Must be APPROVED or ON_HOLD.`)
    }
    return this.repo.updateManufacturingOrderStatus(id, 'IN_PROGRESS', companyId, userId, branchId)
  }

  async holdOrder(id: string, companyId: string, userId?: string | undefined, branchId?: string | undefined) {
    const existing = await this.repo.findManufacturingOrderById(id, companyId, branchId)
    if (existing.status !== 'IN_PROGRESS') {
      throw new Error(`Only IN_PROGRESS orders can be placed on hold (current status: ${existing.status})`)
    }
    return this.repo.updateManufacturingOrderStatus(id, 'ON_HOLD', companyId, userId, branchId)
  }

  async cancelOrder(id: string, companyId: string, userId?: string | undefined, branchId?: string | undefined) {
    const existing = await this.repo.findManufacturingOrderById(id, companyId, branchId)
    if (existing.status === 'COMPLETED') {
      throw new Error('Cannot cancel a completed manufacturing order')
    }
    if (existing.status === 'CANCELLED') {
      throw new Error('Manufacturing order is already cancelled')
    }
    if (existing.productionOutputs && existing.productionOutputs.some(o => o.qcStatus !== 'REJECTED')) {
      throw new Error('Cannot cancel order: finished goods production output has already been recorded and posted to inventory. Reverse production output first.')
    }
    const totalIssuedGross = (existing.materialTransactions ?? [])
      .filter(t => t.transactionType === 'PRODUCTION_ISSUE')
      .reduce((sum, t) => sum.add(new Prisma.Decimal(t.grossWeight)), new Prisma.Decimal(0))
    const totalReturnedGross = (existing.materialTransactions ?? [])
      .filter(t => t.transactionType === 'PRODUCTION_RETURN')
      .reduce((sum, t) => sum.add(new Prisma.Decimal(t.grossWeight)), new Prisma.Decimal(0))
    const netIssued = totalIssuedGross.sub(totalReturnedGross)
    if (netIssued.greaterThan(new Prisma.Decimal(0.001))) {
      throw new Error(`Cannot cancel manufacturing order with outstanding issued metal (${netIssued.toString()}g). Return all issued metal to vault before cancelling.`)
    }
    return this.repo.cancelManufacturingOrder(id, companyId, userId, branchId)
  }

  evaluateOrderStage(order: Parameters<typeof evaluateProductionOrderStage>[0]): StageCheckResult {
    return evaluateProductionOrderStage(order)
  }

  async completeOrder(id: string, companyId: string, userId?: string | undefined, branchId?: string | undefined) {
    const existing = await this.repo.findManufacturingOrderById(id, companyId, branchId)
    if (existing.status === 'COMPLETED') {
      return existing
    }
    if (existing.status !== 'IN_PROGRESS' && existing.status !== 'IN_QC') {
      throw new Error(`Only IN_PROGRESS orders can be completed directly (current status: ${existing.status})`)
    }
    const activeCards = (existing.jobCards ?? []).filter(c => !['COMPLETED', 'CANCELLED'].includes(c.status))
    if (activeCards.length > 0) {
      throw new Error(`Cannot complete order: ${activeCards.length} job card(s) are still active or pending. Complete or cancel all job cards first.`)
    }
    const validOutputs = (existing.productionOutputs ?? []).filter(o => o.qcStatus !== 'REJECTED')
    if (validOutputs.length === 0) {
      throw new Error('Cannot complete order without finished goods production output. Record production output before completing.')
    }

    // Material reconciliation on Job Cards: ensure no outstanding raw metal remains unaccounted with artisans
    for (const jc of existing.jobCards ?? []) {
      if (jc.status === 'COMPLETED') {
        const issued = Number(jc.issuedWeight || 0)
        const returned = Number(jc.returnedWeight || 0)
        const loss = Number(jc.lossWeight || 0)
        const cardOutputs = (existing.productionOutputs ?? [])
          .filter(o => o.jobCardId === jc.id && o.qcStatus !== 'REJECTED')
          .reduce((sum, o) => sum + Number(o.grossWeight || 0), 0)
        const unaccounted = issued - (returned + loss + cardOutputs)
        if (unaccounted > 0.001) {
          throw new Error(`Cannot complete order: Job Card ${jc.jobCardNumber} has ${unaccounted.toFixed(3)}g outstanding unreturned material with artisan. Reconcile returns or process loss before completing.`)
        }
      }
    }

    // Wastage review reconciliation: verify no pending wastage recoveries
    const pendingWastage = (existing.wastageRecoveries ?? []).filter((w: any) => w.dispositionStatus === 'PENDING')
    if (pendingWastage.length > 0) {
      throw new Error(`Cannot complete order: ${pendingWastage.length} wastage recovery record(s) are pending review. Complete wastage review before finalizing order.`)
    }

    return this.repo.updateManufacturingOrderStatus(id, 'COMPLETED', companyId, userId, branchId)
  }

  // ==========================================
  // MATERIAL ISSUE & RETURN
  // ==========================================

  async getMaterialTransactions(
    scope: ScopeOptions,
    query?: {
      manufacturingOrderId?: string | undefined
      jobCardId?: string | undefined
      karigarId?: string | undefined
      productId?: string | undefined
      warehouseId?: string | undefined
      transactionType?: 'PRODUCTION_ISSUE' | 'PRODUCTION_RETURN' | undefined
      search?: string | undefined
      startDate?: Date | undefined
      endDate?: Date | undefined
      limit?: number | undefined
      offset?: number | undefined
    }
  ) {
    return this.repo.findMaterialTransactions(scope, query)
  }

  async issueMaterial(orderId: string | null | undefined, dto: IssueMaterialDto, companyId: string, branchId?: string | undefined, userId?: string | undefined) {
    const resolvedOrderId = (orderId && orderId !== 'direct' && orderId !== 'null') ? orderId : dto.manufacturingOrderId
    if (resolvedOrderId) {
      const order = await this.repo.findManufacturingOrderById(resolvedOrderId, companyId, branchId)
      if (order.status !== 'APPROVED' && order.status !== 'IN_PROGRESS') {
        throw new Error(`Cannot issue materials to an order with status ${order.status}. Order must be APPROVED or IN_PROGRESS.`)
      }
    }
    return this.repo.issueMaterial(resolvedOrderId, dto, companyId, branchId, userId)
  }

  async returnMaterial(orderId: string | null | undefined, dto: ReturnMaterialDto, companyId: string, branchId?: string | undefined, userId?: string | undefined) {
    const resolvedOrderId = (orderId && orderId !== 'direct' && orderId !== 'null') ? orderId : dto.manufacturingOrderId
    if (resolvedOrderId) {
      const order = await this.repo.findManufacturingOrderById(resolvedOrderId, companyId, branchId)
      if (order.status === 'CANCELLED') {
        throw new Error(`Cannot return materials to a cancelled order`)
      }
    }
    return this.repo.returnMaterial(resolvedOrderId, dto, companyId, branchId, userId)
  }

  // ==========================================
  // JOB CARDS
  // ==========================================

  async createJobCard(dto: CreateJobCardDto, companyId: string, branchId?: string | undefined) {
    return this.repo.createJobCard(dto, companyId, branchId)
  }

  async getJobCards(
    scope: ScopeOptions,
    query?: {
      manufacturingOrderId?: string | undefined
      employeeId?: string | undefined
      karigarId?: string | undefined
      productId?: string | undefined
      status?: string | undefined
      search?: string | undefined
    }
  ) {
    return this.repo.findJobCards(scope, query)
  }

  async getJobCardById(id: string, companyId: string, branchId?: string | undefined) {
    return this.repo.findJobCardById(id, companyId, branchId)
  }

  async updateJobCard(id: string, dto: UpdateJobCardDto, companyId: string, branchId?: string | undefined) {
    return this.repo.updateJobCard(id, dto, companyId, branchId)
  }

  async assignJobCard(id: string, assignment: string | { employeeId?: string | undefined; karigarId?: string | undefined }, companyId: string, branchId?: string | undefined, notes?: string) {
    return this.repo.assignJobCard(id, assignment, companyId, branchId, notes)
  }

  async startJobCard(id: string, companyId: string, branchId?: string | undefined) {
    return this.repo.startJobCard(id, companyId, branchId)
  }

  async completeJobCard(id: string, dto: CompleteJobCardDto, companyId: string, branchId?: string | undefined) {
    return this.repo.completeJobCard(id, dto, companyId, branchId)
  }

  async cancelJobCard(id: string, companyId: string, branchId?: string | undefined, reason?: string) {
    return this.repo.cancelJobCard(id, companyId, branchId, reason)
  }

  // ==========================================
  // WORK ORDERS
  // ==========================================

  async createWorkOrder(dto: CreateWorkOrderDto, companyId: string, branchId?: string | undefined) {
    return this.repo.createWorkOrder(dto, companyId, branchId)
  }

  async getWorkOrders(
    scope: ScopeOptions,
    query?: { manufacturingOrderId?: string | undefined; status?: string | undefined }
  ) {
    return this.repo.findWorkOrders(scope, query)
  }

  async getWorkOrderById(id: string, companyId: string, branchId?: string | undefined) {
    return this.repo.findWorkOrderById(id, companyId, branchId)
  }

  async updateWorkOrder(id: string, dto: UpdateWorkOrderDto, companyId: string, branchId?: string | undefined) {
    return this.repo.updateWorkOrder(id, dto, companyId, branchId)
  }

  // ==========================================
  // PRODUCTION OUTPUT
  // ==========================================

  async createProductionOutput(dto: CreateProductionOutputDto, companyId: string, branchId?: string | undefined, userId?: string | undefined) {
    return this.repo.createProductionOutput(dto, companyId, branchId, userId)
  }

  async getProductionOutputs(
    scope: ScopeOptions,
    query?: { manufacturingOrderId?: string | undefined; productId?: string | undefined }
  ) {
    return this.repo.findProductionOutputs(scope, query)
  }

  async updateProductionOutputQc(
    id: string,
    qcStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REWORK_REQUIRED',
    companyId: string,
    branchId?: string | undefined
  ) {
    return this.repo.updateProductionOutputQc(id, qcStatus, companyId, branchId)
  }

  // ==========================================
  // WASTAGE & RECOVERY
  // ==========================================

  async createWastageRecovery(
    dto: CreateWastageRecoveryDto,
    companyId: string,
    branchId?: string | undefined,
    userId?: string | undefined
  ) {
    await ensureStandardScrapProductsForCompany(companyId)
    return this.repo.createWastageRecovery(dto, companyId, branchId, userId)
  }

  async getWastageRecoveries(
    scope: ScopeOptions,
    query?: { manufacturingOrderId?: string | undefined; dispositionStatus?: string | undefined }
  ) {
    await ensureStandardScrapProductsForCompany(scope.companyId)
    return this.repo.findWastageRecoveries(scope, query)
  }

  async updateWastageRecoveryStatus(
    id: string,
    dispositionStatus: string,
    companyId: string,
    branchId?: string | undefined,
    userId?: string | undefined
  ) {
    return this.repo.updateWastageRecoveryStatus(id, dispositionStatus, companyId, branchId, userId)
  }

  // ==========================================
  // DASHBOARD METRICS & COSTING SUMMARY
  // ==========================================

  async getDashboardMetrics(scope: ScopeOptions) {
    return this.repo.getManufacturingDashboardMetrics(scope)
  }

  async getOrderCostingSummary(orderId: string, companyId: string, branchId?: string | undefined) {
    const order = await this.repo.findManufacturingOrderById(orderId, companyId, branchId)

    const materialTransactions = (order as any).materialTransactions as Array<{
      transactionType: string
      totalCost: Prisma.Decimal
    }> | undefined
    const totalMaterialCost = materialTransactions?.length
      ? materialTransactions.reduce((total, transaction) => (
        transaction.transactionType === 'PRODUCTION_ISSUE'
          ? total.add(transaction.totalCost)
          : total.sub(transaction.totalCost)
      ), new Prisma.Decimal(0)).toNumber()
      : order.totalMaterialCost.toNumber()
    let totalLabourCost = order.totalLabourCost.toNumber()
    if (totalLabourCost === 0 && Array.isArray((order as any).jobCards)) {
      totalLabourCost = (order as any).jobCards
        .filter((card: any) => card.status === 'COMPLETED')
        .reduce((acc: number, card: any) => acc + Number(card.labourCost || 0), 0)
    }
    const totalOtherCost = order.totalOtherCost.toNumber()
    const totalCost = totalMaterialCost + totalLabourCost + totalOtherCost

    let totalIssuedWeight = 0
    let totalReturnedWeight = 0
    let totalConsumedWeight = 0

    order.materials?.forEach((m) => {
      totalIssuedWeight += m.issuedWeight.toNumber()
      totalReturnedWeight += m.returnedWeight.toNumber()
      totalConsumedWeight += m.consumedWeight.toNumber()
    })

    if (totalIssuedWeight === 0 && Array.isArray((order as any).materialTransactions)) {
      (order as any).materialTransactions.forEach((tx: any) => {
        if (tx.transactionType === 'PRODUCTION_ISSUE') {
          totalIssuedWeight += Number(tx.grossWeight)
        } else if (tx.transactionType === 'PRODUCTION_RETURN') {
          totalReturnedWeight += Number(tx.grossWeight)
        }
      })
      totalConsumedWeight = Math.max(0, totalIssuedWeight - totalReturnedWeight)
    }

    const actualWeight = order.actualWeight.toNumber()
    const outputWeight = Array.isArray((order as any).productionOutputs) && (order as any).productionOutputs.length > 0
      ? (order as any).productionOutputs.reduce((acc: number, out: any) => acc + Number(out.grossWeight), 0)
      : actualWeight
    const effectiveActualWeight = outputWeight > 0 ? outputWeight : actualWeight
    const netLossWeight = totalConsumedWeight > effectiveActualWeight ? totalConsumedWeight - effectiveActualWeight : 0

    let totalRecoveredScrap = 0
    order.wastageRecoveries?.forEach((w) => {
      totalRecoveredScrap += w.actualRecoveryWeight.toNumber()
    })

    const totalAccountedWeight = totalReturnedWeight + totalRecoveredScrap + effectiveActualWeight
    const rawDiff = totalIssuedWeight - totalAccountedWeight
    const unexplainedDifference = Math.round(Math.abs(rawDiff) * 10000) / 10000
    const hasDiscrepancy = unexplainedDifference > 0.001

    const targetQtyNum = order.quantity.toNumber()
    const targetWeightNum = order.targetWeight.toNumber()
    const costPerPiece = targetQtyNum > 0 ? Math.round((totalCost / targetQtyNum) * 100) / 100 : 0
    const costPerGram = effectiveActualWeight > 0
      ? Math.round((totalCost / effectiveActualWeight) * 100) / 100
      : (targetWeightNum > 0 ? Math.round((totalCost / targetWeightNum) * 100) / 100 : 0)

    let totalStoneCost = 0
    order.materials?.forEach((m: any) => {
      if (['DIAMOND', 'GEMSTONE', 'STONE'].includes((m.itemType || '').toUpperCase())) {
        totalStoneCost += Number(m.totalCost || 0)
      }
    })

    const totalRecoveredValue = (order.wastageRecoveries ?? [])
      .reduce((sum: number, w: any) => sum + Number(w.estimatedValue || 0), 0)

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      targetQuantity: targetQtyNum,
      targetWeight: targetWeightNum,
      actualWeight: effectiveActualWeight,
      totalIssuedWeight,
      totalReturnedWeight,
      totalConsumedWeight,
      netLossWeight,
      totalRecoveredScrap,
      totalAccountedWeight: Math.round(totalAccountedWeight * 10000) / 10000,
      unexplainedDifference,
      hasDiscrepancy,
      discrepancyStatus: hasDiscrepancy ? 'FLAGGED_FOR_INVESTIGATION' : 'BALANCED',
      costing: {
        totalMaterialCost,
        totalLabourCost,
        totalOtherCost,
        totalCost,
      },
      totalMaterialCost,
      totalLabourCost,
      totalOtherCost,
      totalCost,
      costPerPiece,
      costPerGram,
      totalStoneCost,
      totalRecoveredValue,
    }
  }
}
