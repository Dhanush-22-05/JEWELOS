import { stonesRepository, StonesRepository } from './stones.repository'
import type {
  CreateDiamondDto,
  CreateDiamondCertificationDto,
  CreateDiamondGradingDto,
  CreateDiamondReceiptDto,
  CreateDiamondIssueDto,
  CreateGemstoneDto,
  CreateGemstoneReceiptDto,
  CreateGemstoneIssueDto,
  StonePricingParams,
  CreateReadyMadeDiamondJewelleryDto,
} from './stones.types'

export class StonesService {
  constructor(private readonly repo: StonesRepository = stonesRepository) {}

  // Ready-Made Diamond Jewellery (Finished Goods)
  async createReadyMadeDiamondJewellery(
    dto: CreateReadyMadeDiamondJewelleryDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    return this.repo.createReadyMadeDiamondJewellery(dto, companyId, branchId, userId)
  }

  async listReadyMadeDiamondJewellery(companyId: string, branchId?: string, options?: any) {
    return this.repo.findReadyMadeDiamondJewellery({ companyId, ...(branchId ? { branchId } : {}) }, options)
  }

  // Diamond CRUD
  async createDiamond(dto: CreateDiamondDto, companyId: string, branchId?: string) {
    return this.repo.createDiamond(dto, companyId, branchId)
  }

  async listDiamonds(companyId: string, branchId?: string, options?: any) {
    return this.repo.findDiamonds({ companyId, ...(branchId ? { branchId } : {}) }, options)
  }

  async getDiamondById(id: string, companyId: string) {
    return this.repo.findDiamondById(id, companyId)
  }

  async getDiamondByBarcode(code: string, companyId: string) {
    return this.repo.findDiamondByBarcode(code, companyId)
  }

  async updateDiamond(id: string, companyId: string, data: any) {
    return this.repo.updateDiamond(id, companyId, data)
  }

  // Certifications
  async createCertification(dto: CreateDiamondCertificationDto, companyId: string, branchId?: string) {
    return this.repo.createCertification(dto, companyId, branchId)
  }

  async listCertifications(companyId: string, diamondId?: string) {
    return this.repo.findCertifications({ companyId, ...(diamondId ? { diamondId } : {}) })
  }

  // Grading
  async createGrading(dto: CreateDiamondGradingDto, companyId: string, branchId?: string) {
    return this.repo.createGrading(dto, companyId, branchId)
  }

  async listGradings(companyId: string, diamondId?: string) {
    return this.repo.findGradings({ companyId, ...(diamondId ? { diamondId } : {}) })
  }

  // Diamond Receipts
  async createDiamondReceipt(dto: CreateDiamondReceiptDto, companyId: string, branchId?: string, userId?: string) {
    return this.repo.createDiamondReceipt(dto, companyId, branchId, userId)
  }

  async listDiamondReceipts(companyId: string, branchId?: string) {
    return this.repo.findDiamondReceipts({ companyId, ...(branchId ? { branchId } : {}) })
  }

  // Diamond Issues
  async createDiamondIssue(dto: CreateDiamondIssueDto, companyId: string, branchId?: string, userId?: string) {
    return this.repo.createDiamondIssue(dto, companyId, branchId, userId)
  }

  async listDiamondIssues(companyId: string, branchId?: string) {
    return this.repo.findDiamondIssues({ companyId, ...(branchId ? { branchId } : {}) })
  }

  // Diamond Return
  async returnDiamond(issueId: string, companyId: string, returnedQty: number, condition: string, notes: string, userId?: string) {
    return this.repo.returnDiamond(issueId, companyId, returnedQty, condition, notes, userId)
  }

  // Gemstone CRUD
  async createGemstone(dto: CreateGemstoneDto, companyId: string, branchId?: string) {
    return this.repo.createGemstone(dto, companyId, branchId)
  }

  async listGemstones(companyId: string, _branchId?: string, options?: any) {
    return this.repo.findGemstones({ companyId }, options)
  }

  async getGemstoneById(id: string, companyId: string) {
    return this.repo.findGemstoneById(id, companyId)
  }

  // Gemstone Receipts
  async createGemstoneReceipt(dto: CreateGemstoneReceiptDto, companyId: string, branchId?: string, userId?: string) {
    return this.repo.createGemstoneReceipt(dto, companyId, branchId, userId)
  }

  async listGemstoneReceipts(companyId: string, branchId?: string) {
    return this.repo.findGemstoneReceipts({ companyId, ...(branchId ? { branchId } : {}) })
  }

  // Gemstone Issues
  async createGemstoneIssue(dto: CreateGemstoneIssueDto, companyId: string, branchId?: string, userId?: string) {
    return this.repo.createGemstoneIssue(dto, companyId, branchId, userId)
  }

  async listGemstoneIssues(companyId: string, branchId?: string) {
    return this.repo.findGemstoneIssues({ companyId, ...(branchId ? { branchId } : {}) })
  }

  // Gemstone Return
  async returnGemstone(issueId: string, companyId: string, returnedQty: number, condition: string, notes: string, userId?: string) {
    return this.repo.returnGemstone(issueId, companyId, returnedQty, condition, notes, userId)
  }

  // Ledger & Valuation
  async getStoneLedger(companyId: string, branchId?: string, stoneType?: string) {
    return this.repo.getStoneLedger({ companyId, ...(branchId ? { branchId } : {}), ...(stoneType ? { stoneType } : {}) })
  }

  async getDiamondStockSummary(companyId: string, branchId?: string, warehouseId?: string) {
    return this.repo.getDiamondStockSummary(companyId, branchId, warehouseId)
  }

  async getDiamondOverviewMetrics(companyId: string, branchId?: string) {
    return this.repo.getDiamondOverviewMetrics(companyId, branchId)
  }

  async getDiamondReports(companyId: string, branchId?: string) {
    return this.repo.getDiamondReports(companyId, branchId)
  }

  async getGemstoneStockSummary(companyId: string, branchId?: string, warehouseId?: string) {
    return this.repo.getGemstoneStockSummary(companyId, branchId, warehouseId)
  }

  // Pricing
  calculateDiamondPrice(params: StonePricingParams) {
    return this.repo.calculateStonePricing(params)
  }

  calculateGemstonePrice(params: StonePricingParams) {
    return this.repo.calculateStonePricing(params)
  }
}

export const stonesService = new StonesService()
