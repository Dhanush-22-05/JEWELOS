import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import type { CreateEmployeeDto, UpdateEmployeeDto, EmployeeRecord } from './employees.types'

const employeeInclude = {
  company: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  designation: { select: { id: true, name: true } },
  reportingManager: { select: { id: true, name: true } },
} as const

export class EmployeesRepository {
  async findMany(
    whereScope: Prisma.EmployeeWhereInput,
    options: {
      skip?: number | undefined
      take?: number | undefined
      search?: string | undefined
      departmentId?: string | undefined
      designationId?: string | undefined
      status?: string | undefined
    } = {}
  ): Promise<{ records: EmployeeRecord[]; total: number }> {
    const where: Prisma.EmployeeWhereInput = {
      ...whereScope,
      ...(options.departmentId ? { departmentId: options.departmentId } : {}),
      ...(options.designationId ? { designationId: options.designationId } : {}),
      ...(options.status ? { status: options.status } : {}),
      ...(options.search ? {
        OR: [
          { name: { contains: options.search, mode: 'insensitive' } },
          { phone: { contains: options.search, mode: 'insensitive' } },
          { email: { contains: options.search, mode: 'insensitive' } },
        ],
      } : {}),
    }

    const [total, records] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        include: employeeInclude,
        orderBy: { name: 'asc' },
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  async findById(id: string, whereScope: Prisma.EmployeeWhereInput = {}): Promise<EmployeeRecord | null> {
    return prisma.employee.findFirst({
      where: { id, ...whereScope },
      include: employeeInclude,
    })
  }

  async create(dto: CreateEmployeeDto): Promise<EmployeeRecord> {
    return prisma.employee.create({
      data: {
        name: dto.name.trim(),
        phone: dto.phone.trim(),
        email: dto.email?.trim() || null,
        dateOfJoining: dto.dateOfJoining ? new Date(`${dto.dateOfJoining}T00:00:00.000Z`) : null,
        status: dto.status || 'ACTIVE',
        companyId: dto.companyId,
        branchId: dto.branchId || null,
        departmentId: dto.departmentId || null,
        designationId: dto.designationId || null,
        reportingManagerId: dto.reportingManagerId || null,
        address: dto.address?.trim() || null,
        city: dto.city?.trim() || null,
        state: dto.state?.trim() || null,
        pincode: dto.pincode?.trim() || null,
        emergencyContact: dto.emergencyContact ? (dto.emergencyContact as Prisma.InputJsonValue) : Prisma.JsonNull,
        documents: dto.documents ? (dto.documents as Prisma.InputJsonValue) : Prisma.JsonNull,
        notes: dto.notes?.trim() || null,
        employmentType: dto.employmentType || 'PERMANENT_EMPLOYEE',
        contractAmount: dto.contractAmount != null ? new Prisma.Decimal(dto.contractAmount.toString()) : null,
        contractDetails: dto.contractDetails ? (dto.contractDetails as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
      include: employeeInclude,
    })
  }

  async update(id: string, dto: UpdateEmployeeDto, whereScope: Prisma.EmployeeWhereInput = {}): Promise<EmployeeRecord> {
    const existing = await this.findById(id, whereScope)
    if (!existing) {
      throw new Error('NOT_FOUND')
    }

    return prisma.employee.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email?.trim() || null } : {}),
        ...(dto.dateOfJoining !== undefined ? { dateOfJoining: dto.dateOfJoining ? new Date(`${dto.dateOfJoining}T00:00:00.000Z`) : null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.branchId !== undefined ? { branchId: dto.branchId || null } : {}),
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId || null } : {}),
        ...(dto.designationId !== undefined ? { designationId: dto.designationId || null } : {}),
        ...(dto.reportingManagerId !== undefined ? { reportingManagerId: dto.reportingManagerId || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.city !== undefined ? { city: dto.city?.trim() || null } : {}),
        ...(dto.state !== undefined ? { state: dto.state?.trim() || null } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode?.trim() || null } : {}),
        ...(dto.emergencyContact !== undefined ? { emergencyContact: dto.emergencyContact as Prisma.InputJsonValue } : {}),
        ...(dto.documents !== undefined ? { documents: dto.documents as Prisma.InputJsonValue } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.employmentType !== undefined ? { employmentType: dto.employmentType } : {}),
        ...(dto.contractAmount !== undefined ? { contractAmount: dto.contractAmount != null ? new Prisma.Decimal(dto.contractAmount.toString()) : null } : {}),
        ...(dto.contractDetails !== undefined ? { contractDetails: dto.contractDetails as Prisma.InputJsonValue } : {}),
      },
      include: employeeInclude,
    })
  }
}

export const employeesRepository = new EmployeesRepository()
