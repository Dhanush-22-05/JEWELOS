import { BadRequestError } from '../common/errors/app-error'
import { Prisma } from '@prisma/client'
import { karigarsRepository, KarigarsRepository, type KarigarScope } from './karigars.repository'

export class KarigarsService {
  constructor(private readonly repository: KarigarsRepository = karigarsRepository) {}

  list(scope: KarigarScope, options: { search?: string | undefined; status?: string | undefined; artisanType?: string | undefined; page: number; limit: number }) {
    return this.repository.list(scope, options)
  }

  getById(id: string, scope: KarigarScope) {
    return this.repository.getById(id, scope)
  }

  create(scope: KarigarScope, dto: {
    artisanType?: string | undefined; code?: string | undefined; name: string; workshopName?: string | undefined; phone: string;
    address?: string | undefined; specialization: string; contractStartDate?: Date | null | undefined;
    contractEndDate?: Date | null | undefined; paymentType?: string | undefined; labourRate: number;
    labourRateType: string; status?: string | undefined; paymentDetails?: Record<string, string> | undefined;
    notes?: string | undefined; employeeId?: string | null | undefined
  }) {
    return this.repository.create(scope, {
      ...(dto.artisanType ? { artisanType: dto.artisanType } : {}),
      ...(dto.code ? { code: dto.code } : {}),
      name: dto.name,
      ...(dto.workshopName !== undefined ? { workshopName: dto.workshopName } : {}),
      phone: dto.phone.replace(/[ ()-]/g, ''),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      specialization: dto.specialization,
      ...(dto.contractStartDate !== undefined ? { contractStartDate: dto.contractStartDate } : {}),
      ...(dto.contractEndDate !== undefined ? { contractEndDate: dto.contractEndDate } : {}),
      ...(dto.paymentType !== undefined ? { paymentType: dto.paymentType } : {}),
      labourRate: dto.labourRate,
      labourRateType: dto.labourRateType,
      ...(dto.status ? { status: dto.status } : {}),
      ...(dto.paymentDetails ? { paymentDetails: dto.paymentDetails } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      ...(dto.employeeId !== undefined ? { employeeId: dto.employeeId } : {}),
    })
  }

  update(id: string, scope: KarigarScope, dto: Prisma.KarigarUpdateInput) {
    const data: Prisma.KarigarUpdateInput = {
      ...dto,
      ...(typeof dto.phone === 'string' ? { phone: dto.phone.replace(/[ ()-]/g, '') } : {}),
    }
    return this.repository.update(id, scope, data)
  }

  lookups(scope: KarigarScope) {
    return this.repository.lookups(scope)
  }

  ledger(scope: KarigarScope, options: { karigarId?: string | undefined; productId?: string | undefined; search?: string | undefined; page: number; limit: number }) {
    return this.repository.listLedger(scope, options)
  }

  issue(scope: KarigarScope, dto: Parameters<KarigarsRepository['issue']>[1]) {
    if (dto.fineWeight > dto.netWeight || dto.netWeight > dto.grossWeight) {
      throw new BadRequestError('Weights must satisfy fine weight ≤ net weight ≤ gross weight.')
    }
    return this.repository.issue(scope, dto)
  }

  returnMaterial(scope: KarigarScope, dto: Parameters<KarigarsRepository['returnMaterial']>[1]) {
    return this.repository.returnMaterial(scope, dto)
  }

  settlements(scope: KarigarScope, options: { karigarId?: string | undefined; settlementCategory?: string | undefined; from?: Date | undefined; to?: Date | undefined; page: number; limit: number }) {
    return this.repository.listSettlements(scope, options)
  }

  getEligibleJobCards(scope: KarigarScope, karigarId: string) {
    return this.repository.getEligibleJobCards(scope, karigarId)
  }

  createSettlement(scope: KarigarScope, dto: Parameters<KarigarsRepository['createSettlement']>[1]) {
    return this.repository.createSettlement(scope, dto)
  }

  recordPayment(scope: KarigarScope, id: string, dto: Parameters<KarigarsRepository['recordPayment']>[2]) {
    return this.repository.recordPayment(scope, id, dto)
  }

  wastageLimits(scope: KarigarScope) {
    return this.repository.listWastageLimits(scope)
  }

  saveWastageLimit(scope: KarigarScope, id: string | undefined, dto: Parameters<KarigarsRepository['saveWastageLimit']>[2]) {
    return this.repository.saveWastageLimit(scope, id, dto)
  }

  wastageRecords(scope: KarigarScope) {
    return this.repository.listWastageRecords(scope)
  }

  wastageDashboard(scope: KarigarScope) {
    return this.repository.wastageDashboard(scope)
  }

  recordWastage(scope: KarigarScope, dto: Parameters<KarigarsRepository['recordWastage']>[1]) {
    return this.repository.recordWastage(scope, dto)
  }

  approveWastage(scope: KarigarScope, id: string, status: 'APPROVED' | 'REJECTED', reason: string) {
    return this.repository.approveWastage(scope, id, status, reason)
  }

  recoverWastage(scope: KarigarScope, id: string, dto: Parameters<KarigarsRepository['recoverWastage']>[2]) {
    if (dto.fineWeight > dto.netWeight || dto.netWeight > dto.grossWeight) {
      throw new BadRequestError('Weights must satisfy fine weight ≤ net weight ≤ gross weight.')
    }
    return this.repository.recoverWastage(scope, id, dto)
  }

  listEmployeeCandidates(scope: KarigarScope, search?: string) {
    return this.repository.listEmployeeCandidates(scope, search)
  }

  assignEmployeeAsKarigar(scope: KarigarScope, employeeId: string, data: { specialization: string; notes?: string }) {
    return this.repository.assignEmployeeAsKarigar(scope, employeeId, data)
  }

  removeEmployeeKarigarAssignment(scope: KarigarScope, employeeId: string) {
    return this.repository.removeEmployeeKarigarAssignment(scope, employeeId)
  }
}

export const karigarsService = new KarigarsService()
