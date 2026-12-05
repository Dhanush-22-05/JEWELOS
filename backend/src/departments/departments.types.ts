import type { Prisma } from '@prisma/client'

export interface CreateDepartmentDto {
  name: string
  description?: string
  status?: string
  companyId: string
}

export interface UpdateDepartmentDto {
  name?: string
  description?: string
  status?: string
}

export type DepartmentRecord = Prisma.DepartmentGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    designations: { select: { id: true; name: true } }
    _count: { select: { employees: true } }
  }
}>

