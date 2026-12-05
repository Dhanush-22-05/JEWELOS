import { metalsRepository, MetalsRepository } from './metals.repository'
import { meltingRepository, type MeltingActor } from './melting.repository'
import { refiningWorkflowService } from './refining.workflow'
import type { Prisma } from '@prisma/client'
import type {
  CreateMetalRateDto,
  CreateBatchMetalRatesDto,
  UpdateMetalRateDto,
  CreateMetalReceiptDto,
  CreateMetalIssueDto,
  CreateMetalMeltingDto,
  UpdateMetalMeltingDto,
  CompleteMeltingBatchDto,
  CreateMeltingAttachmentDto,
  CreateMetalRefiningDto,
  CreateMetalReturnDto,
  CreateMetalTransferDto,
  CreateMetalAdjustmentDto,
  CreateRefiningBatchDto,
  DispatchRefiningBatchDto,
  ReceiveRefinedMetalDto,
  TransitionRefiningStatusDto,
  CloseRefiningBatchDto,
  CancelRefiningBatchDto,
  PostRefiningAccountingDto,
} from './metals.types'

export class MetalsService {
  constructor(private readonly repo: MetalsRepository = metalsRepository) {}

  // ─── Fineness & Fine Weight Calculations ─────────────────────────────────
  calculateFineWeight(netWeight: number, purity: string, metalType: string = 'GOLD'): number {
    return this.repo.calculateFineWeight(netWeight, purity, metalType).toNumber()
  }

  // ─── Metal Rates Workflow ────────────────────────────────────────────────
  async createRate(dto: CreateMetalRateDto, createdById?: string) {
    return this.repo.createMetalRate(dto, createdById)
  }

  async createBatchRates(dto: CreateBatchMetalRatesDto, createdById?: string) {
    return this.repo.createBatchMetalRates(dto, createdById)
  }

  async approveRate(rateId: string, companyId: string, approvedById?: string) {
    return this.repo.approveMetalRate(rateId, companyId, approvedById)
  }

  async updateDraftRate(dto: UpdateMetalRateDto, userId?: string) {
    return this.repo.updateDraftMetalRate(dto, userId)
  }

  async listRates(scope: Prisma.MetalRateWhereInput) {
    return this.repo.findMetalRates(scope)
  }

  async getLatestApprovedRate(companyId: string, metalType: string, purity: string) {
    return this.repo.getLatestApprovedRate(companyId, metalType, purity)
  }

  // ─── Metal Receipts ──────────────────────────────────────────────────────
  async createReceipt(dto: CreateMetalReceiptDto, receivedById?: string) {
    return this.repo.createMetalReceipt(dto, receivedById)
  }

  async listReceipts(scope: Prisma.MetalReceiptWhereInput) {
    return this.repo.findReceipts(scope)
  }

  // ─── Metal Issues ────────────────────────────────────────────────────────
  async createIssue(dto: CreateMetalIssueDto, issuedById?: string) {
    return this.repo.createMetalIssue(dto, issuedById)
  }

  async listIssues(scope: Prisma.MetalIssueWhereInput) {
    return this.repo.findIssues(scope)
  }

  // ─── Metal Returns ────────────────────────────────────────────────────────
  async createReturn(dto: CreateMetalReturnDto, returnedById?: string) {
    return this.repo.createMetalReturn(dto, returnedById)
  }

  // ─── Metal Transfers ──────────────────────────────────────────────────────
  async createTransfer(dto: CreateMetalTransferDto, transferredById?: string) {
    return this.repo.createMetalTransfer(dto, transferredById)
  }

  // ─── Metal Adjustments ────────────────────────────────────────────────────
  async createAdjustment(dto: CreateMetalAdjustmentDto, adjustedById?: string) {
    return this.repo.createMetalAdjustment(dto, adjustedById)
  }

  // ─── Melting ─────────────────────────────────────────────────────────────
  async previewNextMeltingNumber(companyId: string) {
    return meltingRepository.previewNextMeltingNumber(companyId)
  }

  async getMeltingLookups(companyId: string, branchId?: string) {
    return meltingRepository.getMeltingLookups(companyId, branchId)
  }

  async createMelting(dto: CreateMetalMeltingDto, operatorName?: string, actor?: MeltingActor) {
    if (dto.workflowMode && dto.workflowMode !== 'LEGACY_DIRECT') {
      return meltingRepository.createBatch(
        dto,
        actor || {
          companyId: dto.companyId,
          branchId: dto.branchId,
          actorName: operatorName || dto.operatorName,
        }
      )
    }
    return this.repo.createMetalMelting(dto, operatorName)
  }

  async updateMeltingBatch(dto: UpdateMetalMeltingDto, actor: MeltingActor) {
    return meltingRepository.updateDraftBatch(dto, actor)
  }

  async submitMeltingBatch(companyId: string, meltingId: string, actor: MeltingActor) {
    return meltingRepository.submitBatch(companyId, meltingId, actor)
  }

  async approveMeltingBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    payload?: {
      approvalNotes?: string | undefined
      confirmVarianceOverride?: boolean | undefined
      varianceExplanation?: string | undefined
      skipApprovalRequestSync?: boolean | undefined
    }
  ) {
    return meltingRepository.approveBatch(companyId, meltingId, actor, payload)
  }

  async rejectMeltingBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    reason: string,
    options?: { skipApprovalRequestSync?: boolean | undefined }
  ) {
    return meltingRepository.rejectBatch(companyId, meltingId, actor, reason, options)
  }

  async startMeltingBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    payload?: { furnaceId?: string | undefined; operatorEmployeeId?: string | undefined; operatorName?: string | undefined; startTime?: string | undefined }
  ) {
    return meltingRepository.startMeltingBatch(companyId, meltingId, actor, payload)
  }

  async completeMeltingBatch(dto: CompleteMeltingBatchDto, actor: MeltingActor) {
    return meltingRepository.completeMeltingBatch(dto, actor)
  }

  async postMeltingBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    payload?: { approveVariance?: boolean | undefined; varianceExplanation?: string | undefined; notes?: string | undefined; idempotencyKey?: string | undefined }
  ) {
    return meltingRepository.postMeltingBatch(companyId, meltingId, actor, payload)
  }

  async cancelMeltingBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    reason: string,
    isApprover: boolean
  ) {
    return meltingRepository.cancelMeltingBatch(companyId, meltingId, actor, reason, isApprover)
  }

  async addMeltingAttachments(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    attachments: CreateMeltingAttachmentDto[]
  ) {
    return meltingRepository.addAttachments(companyId, meltingId, actor, attachments)
  }

  async getMeltingAttachmentForDownload(attachmentId: string, companyId: string) {
    return meltingRepository.findAttachmentById(attachmentId, companyId)
  }

  async listMeltings(scope: Prisma.MetalMeltingWhereInput) {
    if (this.repo !== metalsRepository) {
      return this.repo.findMeltings(scope)
    }
    return meltingRepository.findMeltingsDetailed(scope)
  }

  async getMeltingById(id: string, scope: Prisma.MetalMeltingWhereInput) {
    return meltingRepository.findMeltingById(id, scope)
  }

  // ─── Refining ────────────────────────────────────────────────────────────
  async createRefining(dto: CreateMetalRefiningDto, vendorName?: string) {
    return this.repo.createMetalRefining(dto, vendorName)
  }

  async listRefinings(scope: Prisma.MetalRefiningWhereInput) {
    return this.repo.findRefinings(scope)
  }

  async createRefiningBatch(dto: CreateRefiningBatchDto) {
    return refiningWorkflowService.createRefiningBatch(dto)
  }

  async dispatchRefiningBatch(id: string, dto: DispatchRefiningBatchDto) {
    return refiningWorkflowService.dispatchRefiningBatch(id, dto)
  }

  async receiveRefinedMetal(id: string, dto: ReceiveRefinedMetalDto) {
    return refiningWorkflowService.receiveRefinedMetal(id, dto)
  }

  async transitionRefiningStatus(id: string, dto: TransitionRefiningStatusDto) {
    return refiningWorkflowService.transitionStatus(id, dto)
  }

  async closeRefiningBatch(id: string, dto: CloseRefiningBatchDto) {
    return refiningWorkflowService.closeRefiningBatch(id, dto)
  }

  async cancelRefiningBatch(id: string, dto: CancelRefiningBatchDto) {
    return refiningWorkflowService.cancelRefiningBatch(id, dto)
  }

  async postRefiningAccounting(id: string, dto: PostRefiningAccountingDto) {
    return refiningWorkflowService.postRefiningAccounting(id, dto)
  }

  async getRefiningBatchDetails(companyId: string, idOrNumber: string) {
    return refiningWorkflowService.getBatchDetails(companyId, idOrNumber)
  }

  async attachRefiningDocument(params: {
    companyId: string
    refiningId: string
    returnId?: string | undefined
    documentType: string
    fileName: string
    storedName: string
    mimeType: string
    fileSize: number
    fileUrl: string
    uploadedById?: string | undefined
    uploadedByName?: string | undefined
  }) {
    return refiningWorkflowService.attachDocument(params)
  }

  async getRefiningDocumentForDownload(companyId: string, storedName: string) {
    return refiningWorkflowService.getDocumentForDownload(companyId, storedName)
  }

  async getRefiningReports(
    companyId: string,
    branchId?: string,
    filters?: {
      metalType?: string | undefined
      supplierId?: string | undefined
      status?: string | undefined
      search?: string | undefined
    }
  ) {
    return refiningWorkflowService.getRefiningReports(companyId, branchId, filters)
  }

  // ─── Metal Ledger & Stock Summary ────────────────────────────────────────
  async getMetalLedger(scope: Prisma.MetalLedgerReferenceWhereInput) {
    return this.repo.getMetalLedger(scope)
  }

  async getMetalStockSummary(companyId: string, branchId?: string, warehouseId?: string) {
    return this.repo.getMetalStockSummary(companyId, branchId, warehouseId)
  }

  async reconcileStock(companyId: string, branchId?: string, warehouseId?: string) {
    return this.repo.reconcileMetalStock(companyId, branchId, warehouseId)
  }

  // ─── Old Gold End-to-End Workflow & Traceability ──────────────────────────
  async getEligibleMeltingScrap(companyId: string, branchId?: string) {
    return this.repo.getEligibleMeltingScrap(companyId, branchId)
  }

  async getEligibleRefiningBars(companyId: string, branchId?: string) {
    return this.repo.getEligibleRefiningBars(companyId, branchId)
  }

  async getTraceability(companyId: string, identifier: string) {
    return this.repo.getOldGoldTraceability(companyId, identifier)
  }
}

export const metalsService = new MetalsService()

