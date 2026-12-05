import type { Prisma } from '@prisma/client'

export interface CreateDesignationDto {
  name: string
  description?: string
  status?: string
  companyId: string
  departmentId?: string
}

export interface UpdateDesignationDto {
  name?: string
  description?: string
  status?: string
  departmentId?: string
}

export type DesignationRecord = Prisma.DesignationGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    department: { select: { id: true; name: true } }
    _count: { select: { employees: true } }
  }
}>

