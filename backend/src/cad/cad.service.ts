import fs from 'fs'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { cadRepository, CadRepository } from './cad.repository'
import type { CreateCadModelDTO, UpdateCadModelDTO, UpdateCadStatusDTO, CadModelListFilters } from './cad.types'
import { NotFoundError, BadRequestError } from '../common/errors/app-error'

export class CadService {
  constructor(private readonly repo: CadRepository = cadRepository) {}

  async listCadModels(filters: CadModelListFilters, tenantScope: Prisma.CadModelWhereInput) {
    return this.repo.findMany(filters, tenantScope)
  }

  async getCadModelById(id: string) {
    const cad = await this.repo.findById(id)
    if (!cad) {
      throw new NotFoundError(`CAD Model with ID "${id}" was not found.`)
    }
    return cad
  }

  async createCadModel(dto: CreateCadModelDTO, companyId: string, branchId?: string | null, userId?: string) {
    if (dto.designId) {
      const design = await prisma.design.findFirst({
        where: { id: dto.designId, companyId },
      })
      if (!design) {
        throw new BadRequestError(`Referenced design "${dto.designId}" was not found or does not belong to your company.`)
      }
    }

    let cadNumber = dto.cadNumber?.trim()
    if (!cadNumber) {
      cadNumber = await this.repo.generateNextCadNumber(companyId)
    } else {
      const existing = await this.repo.findByNumber(companyId, cadNumber)
      if (existing) {
        throw new BadRequestError(`CAD model code "${cadNumber}" already exists in this company.`)
      }
    }

    return this.repo.create({
      ...dto,
      companyId,
      branchId: branchId || dto.branchId,
      createdById: userId,
      cadNumber,
    })
  }

  async updateCadModel(id: string, dto: UpdateCadModelDTO) {
    const existing = await this.getCadModelById(id)
    if (dto.designId) {
      const design = await prisma.design.findFirst({
        where: { id: dto.designId, companyId: existing.companyId },
      })
      if (!design) {
        throw new BadRequestError(`Referenced design "${dto.designId}" was not found or does not belong to your company.`)
      }
    }
    return this.repo.update(id, dto)
  }

  async updateCadStatus(id: string, dto: UpdateCadStatusDTO, approvedBy?: string) {
    await this.getCadModelById(id)
    const approvedAt = dto.status === 'APPROVED' ? new Date() : null
    return this.repo.updateStatus(id, dto.status, dto.approvalNotes, approvedBy, approvedAt)
  }

  async deleteCadModel(id: string) {
    const existing = await this.getCadModelById(id)
    // Delete file from disk if it exists
    if (existing.filePath && fs.existsSync(existing.filePath)) {
      try {
        fs.unlinkSync(existing.filePath)
      } catch (e) {
        console.warn(`Failed to unlink CAD file at ${existing.filePath}:`, e)
      }
    }
    return this.repo.delete(id)
  }
}

export const cadService = new CadService()
