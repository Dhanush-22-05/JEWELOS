import type { Prisma } from '@prisma/client'

export interface CreateEmployeeDto {
  name: string
  phone: string
  email?: string
  dateOfJoining?: string
  status?: string
  companyId: string
  branchId?: string
  departmentId?: string
  designationId?: string
  reportingManagerId?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  emergencyContact?: Record<string, unknown>
  documents?: Record<string, unknown>
  notes?: string
  employmentType?: 'PERMANENT_EMPLOYEE' | 'CONTRACT_WORKER'
  contractAmount?: number | string | null
  contractDetails?: Record<string, unknown> | null
}

export interface UpdateEmployeeDto {
  name?: string
  phone?: string
  email?: string
  dateOfJoining?: string
  status?: string
  branchId?: string
  departmentId?: string
  designationId?: string
  reportingManagerId?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  emergencyContact?: Record<string, unknown>
  documents?: Record<string, unknown>
  notes?: string
  employmentType?: 'PERMANENT_EMPLOYEE' | 'CONTRACT_WORKER'
  contractAmount?: number | string | null
  contractDetails?: Record<string, unknown> | null
}

export type EmployeeRecord = Prisma.EmployeeGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
    department: { select: { id: true; name: true } }
    designation: { select: { id: true; name: true } }
    reportingManager: { select: { id: true; name: true } }
  }
}>

