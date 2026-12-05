import { LogisticsRepository } from './logistics.repository'
import type {
  DeliveryNoteDto,
  TransitDispatchDto,
  CargoConsignmentDto,
  LogisticsSummaryDto,
  EligibleOrderDto,
  CreateDeliveryNoteInput,
  CreateCargoConsignmentInput,
  UpdateCargoStatusInput,
  EligibleCargoSourcesResponseDto,
} from './logistics.types'

export class LogisticsService {
  constructor(private repo: LogisticsRepository = new LogisticsRepository()) {}

  // 1. Delivery Notes
  async getDeliveryNotes(scope: { companyId?: string | undefined; branchId?: string | undefined; includeUnassignedBranch?: boolean | undefined }): Promise<DeliveryNoteDto[]> {
    return this.repo.findDeliveryNotes(scope)
  }

  async getDeliveryNoteById(
    id: string,
    scope?: { companyId?: string | undefined; branchId?: string | undefined }
  ): Promise<DeliveryNoteDto | null> {
    return this.repo.getDeliveryNoteById(id, scope)
  }

  async getEligibleOrders(scope: { companyId?: string | undefined; branchId?: string | undefined; includeUnassignedBranch?: boolean | undefined }): Promise<EligibleOrderDto[]> {
    return this.repo.findEligibleOrders(scope)
  }

  async createDeliveryNote(dto: CreateDeliveryNoteInput): Promise<DeliveryNoteDto> {
    return this.repo.createDeliveryNote(dto)
  }

  async updateDeliveryNoteStatus(
    id: string,
    data: {
      status: string
      notes?: string | undefined
      deliveredBy?: string | undefined
      receivedByCustomerName?: string | undefined
      receivedByPhone?: string | undefined
      identityProofRef?: string | undefined
      securitySealNo?: string | undefined
      vehicleNumber?: string | null | undefined
    },
    scope?: { companyId?: string | undefined; branchId?: string | undefined }
  ): Promise<DeliveryNoteDto> {
    return this.repo.updateDeliveryNoteStatus(id, data, scope)
  }

  // 2. Transit Dispatches
  async getTransitDispatches(scope?: { companyId?: string | undefined; branchId?: string | undefined }): Promise<TransitDispatchDto[]> {
    return this.repo.findTransitDispatches(scope)
  }

  async createTransitDispatch(data: Omit<TransitDispatchDto, 'id' | 'dispatchNumber' | 'dispatchedAt' | 'createdAt' | 'updatedAt'>): Promise<TransitDispatchDto> {
    return this.repo.createTransitDispatch(data)
  }

  async updateTransitDispatchStatus(id: string, status: TransitDispatchDto['status']): Promise<TransitDispatchDto> {
    return this.repo.updateTransitDispatchStatus(id, status)
  }

  // 3. Cargo Consignments
  async getEligibleCargoSources(scope?: { companyId?: string | undefined; branchId?: string | undefined; includeUnassignedBranch?: boolean | undefined }): Promise<EligibleCargoSourcesResponseDto> {
    return this.repo.findEligibleCargoSources(scope)
  }

  async getCargoConsignments(scope?: { companyId?: string | undefined; branchId?: string | undefined; includeUnassignedBranch?: boolean | undefined }): Promise<CargoConsignmentDto[]> {
    return this.repo.findCargoConsignments(scope)
  }

  async getCargoById(id: string): Promise<CargoConsignmentDto | null> {
    return this.repo.getCargoById(id)
  }

  async createCargoConsignment(data: CreateCargoConsignmentInput): Promise<CargoConsignmentDto> {
    return this.repo.createCargoConsignment(data)
  }

  async updateCargoStatus(id: string, input: UpdateCargoStatusInput): Promise<CargoConsignmentDto> {
    return this.repo.updateCargoStatus(id, input)
  }

  // Summary Metrics
  async getSummary(scope?: { companyId?: string | undefined; branchId?: string | undefined; includeUnassignedBranch?: boolean | undefined }): Promise<LogisticsSummaryDto> {
    return this.repo.getSummary(scope)
  }
}
