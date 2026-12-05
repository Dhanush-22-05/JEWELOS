import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors/app-error'
import { calculateFineWeight } from '../inventory/inventory.repository'
import { calculateLabourAmount, calculateWastageAllowance } from './karigars.calculations'
import { accountingEngine } from '../accounting/accounting-engine.service'

export interface KarigarScope {
  companyId: string
  branchId?: string
  userId?: string
}

const newReference = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 8).toUpperCase()}`
const branchWhere = (branchId?: string) => branchId ? { branchId } : {}
const branchOrGlobalWhere = (branchId?: string) => branchId ? { OR: [{ branchId }, { branchId: null }] } : {}

function assertPayloadMatches(previous: Record<string, unknown>, payload: Record<string, unknown>, fields: string[]) {
  if (fields.some(field => String(previous[field] ?? '') !== String(payload[field] ?? ''))) {
    throw new ConflictError('Idempotency key was already used with different request data.')
  }
}

function assertMetalFineWeight(netWeight: number, fineWeight: number, product: { metalType: string | null; purity: string | null }) {
  if (!['GOLD', 'SILVER', 'PLATINUM'].includes((product.metalType ?? '').toUpperCase())) return
  const expected = new Prisma.Decimal(calculateFineWeight(netWeight, product.purity))
  if (new Prisma.Decimal(fineWeight).sub(expected).abs().greaterThan('0.0001')) {
    throw new BadRequestError(`Fine weight must match net weight converted using ${product.purity ?? 'the product purity'}.`)
  }
}

export class KarigarsRepository {
  private mapEmployeeToItem(emp: {
    id: string
    name: string
    phone: string
    status: string
    specialization?: string | null
    address?: string | null
    notes?: string | null
    dateOfJoining?: Date | null
    createdAt: Date
    department?: { name: string } | null
    designation?: { name: string } | null
    salaryStructures?: { id: string }[]
    jobCards: { id: string; issuedWeight: Prisma.Decimal; returnedWeight: Prisma.Decimal }[]
  }) {
    let materialBalance = 0
    for (const jc of emp.jobCards) {
      materialBalance += (jc.issuedWeight ? jc.issuedWeight.toNumber() : 0) - (jc.returnedWeight ? jc.returnedWeight.toNumber() : 0)
    }
    const spec = emp.specialization || emp.designation?.name || 'Jewellery Artisan'
    const deptName = emp.department?.name || 'In-House Workshop'
    return {
      id: emp.id,
      code: `EMP-${emp.id.slice(-6).toUpperCase()}`,
      name: emp.name,
      artisanType: 'PERMANENT_EMPLOYEE' as const,
      workshopName: deptName,
      specialization: spec,
      category: spec,
      phone: emp.phone,
      mobile: emp.phone,
      address: emp.address ?? null,
      contractStartDate: null,
      contractEndDate: null,
      paymentType: null,
      labourRate: 0,
      labourRateType: 'MONTHLY_SALARY',
      status: emp.status,
      notes: emp.notes ?? null,
      joinedDate: (emp.dateOfJoining || emp.createdAt).toISOString(),
      activeJobs: emp.jobCards.length,
      materialBalance,
      fineBalance: 0,
      labourOwed: 0,
      employeeId: emp.id,
      manufacturingAssignment: emp.department?.name ? `${emp.department.name}` : 'Jewellery Manufacturing',
      payrollReference: emp.salaryStructures && emp.salaryStructures.length > 0 ? 'HR Payroll (Configured)' : 'HR Payroll',
      departmentName: emp.department?.name ?? null,
    }
  }

  async list(scope: KarigarScope, options: { search?: string | undefined; status?: string | undefined; artisanType?: string | undefined; page: number; limit: number }) {
    if (options.artisanType === 'PERMANENT_EMPLOYEE') {
      const empWhere: Prisma.EmployeeWhereInput = {
        companyId: scope.companyId,
        isKarigar: true,
        ...branchWhere(scope.branchId),
        ...(options.status ? { status: options.status } : {}),
        ...(options.search ? {
          OR: [
            { name: { contains: options.search, mode: 'insensitive' } },
            { id: { contains: options.search, mode: 'insensitive' } },
            { phone: { contains: options.search } },
            { specialization: { contains: options.search, mode: 'insensitive' } },
            { department: { name: { contains: options.search, mode: 'insensitive' } } },
          ],
        } : {}),
      }
      const [empRecords, total] = await prisma.$transaction([
        prisma.employee.findMany({
          where: empWhere,
          include: {
            jobCards: { where: { status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] } }, select: { id: true, issuedWeight: true, returnedWeight: true } },
            department: { select: { name: true } },
            designation: { select: { name: true } },
            salaryStructures: { select: { id: true } },
          },
          orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
          skip: (options.page - 1) * options.limit,
          take: options.limit,
        }),
        prisma.employee.count({ where: empWhere }),
      ])
      return {
        items: empRecords.map(e => this.mapEmployeeToItem(e)),
        meta: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) },
      }
    }

    const where: Prisma.KarigarWhereInput = {
      companyId: scope.companyId,
      ...branchWhere(scope.branchId),
      ...(options.status ? { status: options.status } : {}),
      ...(options.artisanType ? { artisanType: options.artisanType } : {}),
      ...(options.search ? {
        OR: [
          { name: { contains: options.search, mode: 'insensitive' } },
          { workshopName: { contains: options.search, mode: 'insensitive' } },
          { phone: { contains: options.search } },
          { code: { contains: options.search, mode: 'insensitive' } },
          { specialization: { contains: options.search, mode: 'insensitive' } },
          { employeeId: { contains: options.search, mode: 'insensitive' } },
        ],
      } : {}),
    }

    if (!options.artisanType) {
      // "All Artisans": combine Permanent Employees (isKarigar: true), Contract Workers, and External Artisans
      const empWhere: Prisma.EmployeeWhereInput = {
        companyId: scope.companyId,
        isKarigar: true,
        ...branchWhere(scope.branchId),
        ...(options.status ? { status: options.status } : {}),
        ...(options.search ? {
          OR: [
            { name: { contains: options.search, mode: 'insensitive' } },
            { id: { contains: options.search, mode: 'insensitive' } },
            { phone: { contains: options.search } },
            { specialization: { contains: options.search, mode: 'insensitive' } },
            { department: { name: { contains: options.search, mode: 'insensitive' } } },
          ],
        } : {}),
      }

      const [empRecords, karigarRecords, [settlements, payments]] = await Promise.all([
        prisma.employee.findMany({
          where: empWhere,
          include: {
            jobCards: { where: { status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] } }, select: { id: true, issuedWeight: true, returnedWeight: true } },
            department: { select: { name: true } },
            designation: { select: { name: true } },
            salaryStructures: { select: { id: true } },
          },
          orderBy: [{ name: 'asc' }],
        }),
        prisma.karigar.findMany({
          where,
          include: {
            jobCards: { where: { status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] } }, select: { id: true } },
            materialMoves: { select: { movementType: true, grossWeight: true, fineWeight: true } },
          },
          orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
        }),
        prisma.$transaction([
          prisma.artisanSettlement.findMany({
            where: { companyId: scope.companyId, ...branchWhere(scope.branchId), status: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
            select: { karigarId: true, netPayable: true },
          }),
          prisma.artisanSettlementPayment.findMany({
            where: { companyId: scope.companyId, ...branchWhere(scope.branchId), settlement: { status: { in: ['UNPAID', 'PARTIALLY_PAID'] } } },
            select: { karigarId: true, amount: true },
          }),
        ]),
      ])

      const outstanding = new Map<string, number>()
      for (const settlement of settlements) {
        outstanding.set(settlement.karigarId, (outstanding.get(settlement.karigarId) ?? 0) + settlement.netPayable.toNumber())
      }
      for (const payment of payments) {
        outstanding.set(payment.karigarId, (outstanding.get(payment.karigarId) ?? 0) - payment.amount.toNumber())
      }

      const karigarItems = karigarRecords.map(({ materialMoves, jobCards, ...record }) => {
        let materialBalance = 0
        let fineBalance = 0
        for (const movement of materialMoves) {
          const sign = movement.movementType === 'ISSUE' ? 1 : -1
          materialBalance += sign * movement.grossWeight.toNumber()
          fineBalance += sign * movement.fineWeight.toNumber()
        }
        return {
          ...record,
          activeJobs: jobCards.length,
          materialBalance,
          fineBalance,
          labourOwed: outstanding.get(record.id) ?? 0,
          joinedDate: record.createdAt.toISOString(),
          category: record.specialization,
          mobile: record.phone,
          manufacturingAssignment: record.workshopName || 'Contract Workshop',
          payrollReference: record.artisanType === 'CONTRACT_WORKER' ? 'Contract Labour' : 'Piece Rate Labour',
        }
      })

      const empItems = empRecords.map(e => this.mapEmployeeToItem(e))

      // Deduplicate: If an artisan already has employeeId pointing to an emp item, prefer employee item
      const seenEmpIds = new Set<string>(empItems.map(e => e.employeeId).filter(Boolean) as string[])
      const filteredKarigars = karigarItems.filter(k => !k.employeeId || !seenEmpIds.has(k.employeeId))

      const combined = [...empItems, ...filteredKarigars].sort((a, b) => a.name.localeCompare(b.name))
      const total = combined.length
      const paginated = combined.slice((options.page - 1) * options.limit, options.page * options.limit)

      return {
        items: paginated,
        meta: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) },
      }
    }

    const [records, total] = await prisma.$transaction([
      prisma.karigar.findMany({
        where,
        include: {
          jobCards: { where: { status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] } }, select: { id: true } },
          materialMoves: { select: { movementType: true, grossWeight: true, fineWeight: true } },
        },
        orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
        skip: (options.page - 1) * options.limit,
        take: options.limit,
      }),
      prisma.karigar.count({ where }),
    ])
    const [settlements, payments] = await prisma.$transaction([
      prisma.artisanSettlement.findMany({
        where: { companyId: scope.companyId, ...branchWhere(scope.branchId), status: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
        select: { karigarId: true, netPayable: true },
      }),
      prisma.artisanSettlementPayment.findMany({
        where: { companyId: scope.companyId, ...branchWhere(scope.branchId), settlement: { status: { in: ['UNPAID', 'PARTIALLY_PAID'] } } },
        select: { karigarId: true, amount: true },
      }),
    ])
    const outstanding = new Map<string, number>()
    for (const settlement of settlements) {
      outstanding.set(settlement.karigarId, (outstanding.get(settlement.karigarId) ?? 0) + settlement.netPayable.toNumber())
    }
    for (const payment of payments) {
      outstanding.set(payment.karigarId, (outstanding.get(payment.karigarId) ?? 0) - payment.amount.toNumber())
    }
    return {
      items: records.map(({ materialMoves, jobCards, ...record }) => {
        let materialBalance = 0
        let fineBalance = 0
        for (const movement of materialMoves) {
          const sign = movement.movementType === 'ISSUE' ? 1 : -1
          materialBalance += sign * movement.grossWeight.toNumber()
          fineBalance += sign * movement.fineWeight.toNumber()
        }
        return {
          ...record,
          activeJobs: jobCards.length,
          materialBalance,
          fineBalance,
          labourOwed: outstanding.get(record.id) ?? 0,
          joinedDate: record.createdAt.toISOString(),
          category: record.specialization,
          mobile: record.phone,
          manufacturingAssignment: record.workshopName || (record.artisanType === 'CONTRACT_WORKER' ? 'Contract Bench' : 'External Workshop'),
          payrollReference: record.artisanType === 'CONTRACT_WORKER' ? 'Contract Labour' : 'Piece Rate Labour',
        }
      }),
      meta: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) },
    }
  }

  async getById(id: string, scope: KarigarScope) {
    const karigar = await prisma.karigar.findFirst({
      where: { id, companyId: scope.companyId, ...branchWhere(scope.branchId) },
      include: {
        jobCards: {
          include: {
            manufacturingOrder: { include: { product: { select: { name: true } } } },
            productionOutputs: { where: { qcStatus: 'APPROVED' } },
          },
          orderBy: { createdAt: 'desc' },
        },
        materialMoves: {
          include: { product: true, warehouse: true, issueMovement: true, inventoryLedger: true },
          orderBy: { createdAt: 'desc' },
        },
        settlements: {
          include: { lines: true, payments: true },
          orderBy: { settlementDate: 'desc' },
        },
        wastageLimits: { where: { isActive: true }, orderBy: { createdAt: 'desc' } },
        wastageRecords: { orderBy: { createdAt: 'desc' } },
        repairOrders: {
          include: {
            customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    })
    if (!karigar) {
      const employee = await prisma.employee.findFirst({
        where: { id, companyId: scope.companyId, ...branchWhere(scope.branchId) },
        include: {
          jobCards: {
            include: {
              manufacturingOrder: { include: { product: { select: { name: true } } } },
              productionOutputs: { where: { qcStatus: 'APPROVED' } },
            },
            orderBy: { createdAt: 'desc' },
          },
          department: { select: { name: true } },
          designation: { select: { name: true } },
          salaryStructures: { select: { id: true, basicSalary: true, status: true } },
        },
      })
      if (!employee) throw new NotFoundError('Artisan or Employee was not found.')

      const employeeRepairs = await prisma.repairOrder.findMany({
        where: {
          OR: [
            { assignedKarigarId: employee.id },
            { assignedTo: employee.name },
          ],
        },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
        },
        orderBy: { createdAt: 'desc' },
      })

      let materialBalance = 0
      for (const jc of employee.jobCards) {
        materialBalance += (jc.issuedWeight ? jc.issuedWeight.toNumber() : 0) - (jc.returnedWeight ? jc.returnedWeight.toNumber() : 0)
      }
      const spec = employee.specialization || employee.designation?.name || 'Jewellery Artisan'
      const deptName = employee.department?.name || 'In-House Workshop'

      return {
        id: employee.id,
        code: `EMP-${employee.id.slice(-6).toUpperCase()}`,
        name: employee.name,
        artisanType: 'PERMANENT_EMPLOYEE' as const,
        workshopName: deptName,
        specialization: spec,
        category: spec,
        phone: employee.phone,
        mobile: employee.phone,
        address: employee.address ?? null,
        contractStartDate: null,
        contractEndDate: null,
        paymentType: null,
        labourRate: 0,
        labourRateType: 'MONTHLY_SALARY',
        status: employee.status,
        notes: employee.notes ?? null,
        joinedDate: (employee.dateOfJoining || employee.createdAt).toISOString(),
        activeJobs: employee.jobCards.filter(j => ['PENDING', 'ASSIGNED', 'IN_PROGRESS'].includes(j.status)).length,
        materialBalance,
        fineBalance: 0,
        custodyByMetal: {
          GOLD: { grossWeight: materialBalance, fineWeight: 0 },
          SILVER: { grossWeight: 0, fineWeight: 0 },
          PLATINUM: { grossWeight: 0, fineWeight: 0 },
          DIAMOND: { grossWeight: 0, fineWeight: 0 },
          GEMSTONE: { grossWeight: 0, fineWeight: 0 },
          OTHER: { grossWeight: 0, fineWeight: 0 },
        },
        labourOwed: 0,
        employeeId: employee.id,
        manufacturingAssignment: employee.department?.name ? `${employee.department.name}` : 'Jewellery Manufacturing',
        payrollReference: employee.salaryStructures.length ? 'HR Payroll (Configured)' : 'HR Payroll',
        createdAt: employee.createdAt,
        updatedAt: employee.updatedAt,
        jobCards: employee.jobCards,
        materialMoves: [],
        settlements: [],
        wastageLimits: [],
        wastageRecords: [],
        repairs: employeeRepairs,
      }
    }
    const materialBalance = karigar.materialMoves.reduce((sum, movement) =>
      sum + (movement.movementType === 'ISSUE' ? 1 : -1) * movement.grossWeight.toNumber(), 0)
    const fineBalance = karigar.materialMoves.reduce((sum, movement) =>
      sum + (movement.movementType === 'ISSUE' ? 1 : -1) * movement.fineWeight.toNumber(), 0)
    const labourOwed = karigar.settlements.reduce((sum, settlement) => {
      const paid = settlement.payments.reduce((paidTotal, payment) => paidTotal + payment.amount.toNumber(), 0)
      return sum + settlement.netPayable.toNumber() - paid
    }, 0)
    return {
      ...karigar,
      activeJobs: karigar.jobCards.filter(job => ['PENDING', 'ASSIGNED', 'IN_PROGRESS'].includes(job.status)).length,
      materialBalance,
      fineBalance,
      custodyByMetal: (() => {
        const breakdown: Record<string, { grossWeight: number; fineWeight: number }> = {
          GOLD: { grossWeight: 0, fineWeight: 0 },
          SILVER: { grossWeight: 0, fineWeight: 0 },
          PLATINUM: { grossWeight: 0, fineWeight: 0 },
          DIAMOND: { grossWeight: 0, fineWeight: 0 },
          GEMSTONE: { grossWeight: 0, fineWeight: 0 },
          OTHER: { grossWeight: 0, fineWeight: 0 },
        }
        for (const m of karigar.materialMoves) {
          const sign = m.movementType === 'ISSUE' ? 1 : -1
          const gross = sign * m.grossWeight.toNumber()
          const fine = sign * m.fineWeight.toNumber()
          const metal = (m.product?.metalType || m.product?.productType || 'OTHER').toUpperCase()
          if (!breakdown[metal]) breakdown[metal] = { grossWeight: 0, fineWeight: 0 }
          breakdown[metal].grossWeight += gross
          breakdown[metal].fineWeight += fine
        }
        return breakdown
      })(),
      labourOwed,
      joinedDate: karigar.createdAt,
      category: karigar.specialization,
      mobile: karigar.phone,
      repairs: karigar.repairOrders,
    }
  }

  async create(scope: KarigarScope, data: Omit<Prisma.KarigarUncheckedCreateInput, 'companyId' | 'branchId' | 'code'> & { code?: string | undefined }) {
    try {
      return await prisma.$transaction(async tx => {
        let code = data.code?.trim()
        if (!code) {
          const prefix = data.artisanType === 'EXTERNAL_ARTISAN' ? 'EA' : 'CW'
          const count = await tx.karigar.count({
            where: { companyId: scope.companyId, artisanType: data.artisanType ?? 'CONTRACT_WORKER' },
          })
          const candidate = `${prefix}-${String(count + 1).padStart(4, '0')}`
          const existing = await tx.karigar.findFirst({ where: { companyId: scope.companyId, code: candidate } })
          code = existing ? newReference(prefix) : candidate
        }
        const karigar = await tx.karigar.create({ data: { ...data, companyId: scope.companyId, branchId: scope.branchId ?? null, code } })
        await tx.karigarAuditLog.create({
          data: { companyId: scope.companyId, branchId: scope.branchId ?? null, karigarId: karigar.id, actorUserId: scope.userId ?? null, action: 'CREATED', after: karigar },
        })
        return karigar
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('Karigar code or phone number already exists in this company.')
      }
      throw error
    }
  }

  async update(id: string, scope: KarigarScope, data: Prisma.KarigarUpdateInput) {
    return prisma.$transaction(async tx => {
      const current = await tx.karigar.findFirst({ where: { id, companyId: scope.companyId, ...branchWhere(scope.branchId) } })
      if (!current) {
        const emp = await tx.employee.findFirst({ where: { id, companyId: scope.companyId, ...branchWhere(scope.branchId) } })
        if (emp) {
          const updatedEmp = await tx.employee.update({
            where: { id },
            data: {
              ...(typeof data.specialization === 'string' ? { specialization: data.specialization } : {}),
              ...(typeof data.notes === 'string' ? { notes: data.notes } : {}),
              ...(typeof data.status === 'string' ? { status: data.status } : {}),
            },
          })
          return updatedEmp
        }
        throw new NotFoundError('Karigar was not found.')
      }
      try {
        const updated = await tx.karigar.update({ where: { id }, data })
        await tx.karigarAuditLog.create({
          data: { companyId: scope.companyId, branchId: scope.branchId ?? null, karigarId: id, actorUserId: scope.userId ?? null, action: 'UPDATED', before: current, after: updated },
        })
        return updated
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictError('Karigar code or phone number already exists in this company.')
        }
        throw error
      }
    })
  }

  async lookups(scope: KarigarScope) {
    const [balances, inventoryItems, warehouses, jobCards] = await Promise.all([
      prisma.stockBalance.findMany({
        where: { companyId: scope.companyId, quantityAvailable: { gt: 0 }, ...branchOrGlobalWhere(scope.branchId) },
        include: { product: true, warehouse: true, location: true },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.inventoryItem.findMany({
        where: {
          companyId: scope.companyId, status: 'IN_STOCK', quantity: { gt: 0 },
          warehouseId: { not: null }, productId: { not: null },
          ...branchOrGlobalWhere(scope.branchId),
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.warehouse.findMany({ where: { companyId: scope.companyId, status: 'ACTIVE', ...branchOrGlobalWhere(scope.branchId) }, orderBy: { name: 'asc' } }),
      prisma.jobCard.findMany({
        where: { companyId: scope.companyId, status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED'] }, ...branchWhere(scope.branchId) },
        include: {
          manufacturingOrder: { include: { product: { select: { name: true } } } },
          karigar: true,
          productionOutputs: { where: { qcStatus: 'APPROVED' }, select: { id: true, outputNumber: true, qcStatus: true, quantity: true, grossWeight: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ])
    const stock = balances.flatMap(balance => {
      const sourceItems = inventoryItems.filter(item =>
        item.productId === balance.productId &&
        item.warehouseId === balance.warehouseId &&
        item.locationId === balance.locationId,
      )
      if (!sourceItems.length) {
        return [{
          productId: balance.productId, product: balance.product, warehouseId: balance.warehouseId,
          warehouse: balance.warehouse, locationId: balance.locationId, location: balance.location,
          quantityAvailable: balance.quantityAvailable, grossWeightAvailable: balance.totalGrossWeight,
          netWeightAvailable: balance.totalNetWeight, fineWeightAvailable: balance.totalFineWeight,
        }]
      }
      return sourceItems.map(item => ({
        inventoryItemId: item.id, productId: balance.productId, product: balance.product,
        warehouseId: balance.warehouseId, warehouse: balance.warehouse, locationId: balance.locationId,
        location: balance.location, quantityAvailable: item.quantity, grossWeightAvailable: item.grossWeight,
        netWeightAvailable: item.netWeight, fineWeightAvailable: item.fineWeight,
      }))
    })
    return {
      stock,
      warehouses,
      jobCards,
    }
  }

  async listLedger(scope: KarigarScope, options: { karigarId?: string | undefined; productId?: string | undefined; search?: string | undefined; page: number; limit: number }) {
    const where: Prisma.KarigarMaterialMovementWhereInput = {
      companyId: scope.companyId,
      ...branchWhere(scope.branchId),
      ...(options.karigarId ? { karigarId: options.karigarId } : {}),
      ...(options.productId ? { productId: options.productId } : {}),
      ...(options.search ? { OR: [
        { transactionNumber: { contains: options.search, mode: 'insensitive' } },
        { reference: { contains: options.search, mode: 'insensitive' } },
        { karigar: { name: { contains: options.search, mode: 'insensitive' } } },
        { product: { name: { contains: options.search, mode: 'insensitive' } } },
        { jobCard: { jobCardNumber: { contains: options.search, mode: 'insensitive' } } },
        { manufacturingOrder: { orderNumber: { contains: options.search, mode: 'insensitive' } } },
      ] } : {}),
    }
    const [items, total] = await prisma.$transaction([
      prisma.karigarMaterialMovement.findMany({
        where,
        include: {
          karigar: true,
          product: true,
          warehouse: true,
          issueMovement: true,
          inventoryLedger: true,
          inventoryItem: { select: { id: true, itemCode: true, purity: true, grossWeight: true } },
          jobCard: { select: { id: true, jobCardNumber: true, operation: true } },
          manufacturingOrder: { select: { id: true, orderNumber: true } },
        },
        orderBy: { createdAt: 'desc' }, skip: (options.page - 1) * options.limit, take: options.limit,
      }),
      prisma.karigarMaterialMovement.count({ where }),
    ])
    return { items, meta: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) } }
  }

  async issue(scope: KarigarScope, dto: {
    idempotencyKey: string; karigarId: string; inventoryItemId?: string | undefined; productId: string; warehouseId: string; locationId?: string | undefined; quantity: number; unit: string;
    grossWeight: number; netWeight: number; fineWeight: number; jobCardId?: string; manufacturingOrderId?: string; reference?: string; notes?: string
  }) {
    try {
      return await prisma.$transaction(async tx => {
        const prior = await tx.karigarMaterialMovement.findUnique({ where: { idempotencyKey: dto.idempotencyKey } })
        if (prior) {
          if (prior.companyId !== scope.companyId || (scope.branchId && prior.branchId !== scope.branchId)) {
            throw new ConflictError('Idempotency key is already in use.')
          }
          assertPayloadMatches(prior as unknown as Record<string, unknown>, dto, [
            'karigarId', 'inventoryItemId', 'productId', 'warehouseId', 'locationId', 'jobCardId',
            'manufacturingOrderId', 'quantity', 'unit', 'grossWeight', 'netWeight', 'fineWeight', 'reference', 'notes',
          ])
          return prior
        }
        const karigar = await tx.karigar.findFirstOrThrow({ where: { id: dto.karigarId, companyId: scope.companyId, status: 'ACTIVE', ...branchWhere(scope.branchId) } })
        const product = await tx.product.findFirstOrThrow({ where: { id: dto.productId, status: 'ACTIVE', OR: [{ companyId: scope.companyId }, { companyId: null }] } })
        const warehouse = await tx.warehouse.findFirstOrThrow({ where: { id: dto.warehouseId, companyId: scope.companyId, status: 'ACTIVE', ...branchOrGlobalWhere(scope.branchId) } })
        if (dto.locationId) await tx.warehouseLocation.findFirstOrThrow({ where: { id: dto.locationId, warehouseId: warehouse.id, status: 'ACTIVE' } })
        if (dto.fineWeight > dto.netWeight || dto.netWeight > dto.grossWeight) throw new BadRequestError('Weights must satisfy fine weight ≤ net weight ≤ gross weight.')
        assertMetalFineWeight(dto.netWeight, dto.fineWeight, product)
        if (product.unit && product.unit.toUpperCase() !== dto.unit.toUpperCase()) throw new BadRequestError(`Quantity unit must match product unit (${product.unit}).`)
        if (dto.jobCardId) {
          const job = await tx.jobCard.findFirstOrThrow({ where: { id: dto.jobCardId, companyId: scope.companyId, karigarId: karigar.id, ...branchWhere(scope.branchId) } })
          if (dto.manufacturingOrderId && job.manufacturingOrderId !== dto.manufacturingOrderId) throw new BadRequestError('Job Card does not belong to the selected Manufacturing Order.')
        }
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${scope.companyId}:${dto.warehouseId}:${dto.productId}`}))`
        const balance = await tx.stockBalance.findFirst({
          where: { companyId: scope.companyId, warehouseId: dto.warehouseId, productId: dto.productId, locationId: dto.locationId ?? null, ...branchOrGlobalWhere(scope.branchId) },
        })
        if (!balance || balance.quantityAvailable.lessThan(dto.quantity) ||
            balance.quantityOnHand.lessThan(dto.quantity) || balance.totalGrossWeight.lessThan(dto.grossWeight) ||
            balance.totalNetWeight.lessThan(dto.netWeight) || balance.totalFineWeight.lessThan(dto.fineWeight)) {
          throw new BadRequestError('Insufficient available stock for the requested quantity and weights.')
        }
        const update = await tx.stockBalance.updateMany({
          where: { id: balance.id, quantityAvailable: { gte: dto.quantity }, quantityOnHand: { gte: dto.quantity },
            totalGrossWeight: { gte: dto.grossWeight }, totalNetWeight: { gte: dto.netWeight }, totalFineWeight: { gte: dto.fineWeight } },
          data: { quantityOnHand: { decrement: dto.quantity }, quantityAvailable: { decrement: dto.quantity },
            totalGrossWeight: { decrement: dto.grossWeight }, totalNetWeight: { decrement: dto.netWeight },
            totalFineWeight: { decrement: dto.fineWeight }, lastMovementAt: new Date() },
        })
        if (update.count !== 1) throw new ConflictError('Stock changed while this issue was being recorded; reload the available stock.')
        const sourceItem = dto.inventoryItemId
          ? await tx.inventoryItem.findFirstOrThrow({
            where: {
              id: dto.inventoryItemId, companyId: scope.companyId, productId: product.id,
              warehouseId: warehouse.id, locationId: dto.locationId ?? null, status: 'IN_STOCK',
              ...branchOrGlobalWhere(scope.branchId),
            },
          })
          : null
        if (sourceItem) {
          if (sourceItem.unit.toUpperCase() !== dto.unit.toUpperCase() ||
              sourceItem.quantity.lessThan(dto.quantity) || sourceItem.grossWeight.lessThan(dto.grossWeight) ||
              sourceItem.netWeight.lessThan(dto.netWeight) || sourceItem.fineWeight.lessThan(dto.fineWeight)) {
            throw new BadRequestError('Requested quantity or weight exceeds the selected inventory item balance.')
          }
          const nextQuantity = sourceItem.quantity.sub(dto.quantity)
          const itemUpdate = await tx.inventoryItem.updateMany({
            where: {
              id: sourceItem.id, status: 'IN_STOCK', quantity: sourceItem.quantity,
              grossWeight: sourceItem.grossWeight, netWeight: sourceItem.netWeight, fineWeight: sourceItem.fineWeight,
            },
            data: {
              status: nextQuantity.isZero() ? 'IN_PRODUCTION' : 'IN_STOCK',
              quantity: nextQuantity,
              grossWeight: { decrement: dto.grossWeight },
              netWeight: { decrement: dto.netWeight },
              fineWeight: { decrement: dto.fineWeight },
            },
          })
          if (itemUpdate.count !== 1) throw new ConflictError('Inventory item changed while this issue was being recorded; reload stock.')
        } else if (!dto.inventoryItemId) {
          const itemBackedStock = await tx.inventoryItem.count({
            where: {
              companyId: scope.companyId, productId: product.id, warehouseId: warehouse.id,
              locationId: dto.locationId ?? null, status: 'IN_STOCK', quantity: { gt: 0 },
              ...branchOrGlobalWhere(scope.branchId),
            },
          })
          if (itemBackedStock > 0) throw new BadRequestError('Select a specific inventory item to preserve its stock valuation and traceability.')
        }
        const valuationItems = sourceItem ? [sourceItem] : await tx.inventoryItem.findMany({
          where: {
            companyId: scope.companyId, warehouseId: warehouse.id, locationId: dto.locationId ?? null,
            productId: product.id, status: 'IN_STOCK',
            ...branchOrGlobalWhere(scope.branchId),
          },
        })
        const inventoryValue = valuationItems.reduce(
          (sum, item) => sum.add(item.costPrice.mul(item.quantity)),
          new Prisma.Decimal(0),
        )
        const valuationBasis = valuationItems.reduce(
          (sum, item) => sum.add(item.unit.toUpperCase() === 'GRAM' && item.grossWeight.greaterThan(0)
            ? item.grossWeight
            : item.quantity),
          new Prisma.Decimal(0),
        )
        const unitCost = valuationBasis.greaterThan(0)
          ? inventoryValue.div(valuationBasis)
          : product.costPrice
        const costUnit = (sourceItem?.unit ?? product.unit ?? dto.unit).toUpperCase()
        const costBasis = costUnit === 'GRAM' ? dto.grossWeight : dto.quantity
        const movement = await tx.karigarMaterialMovement.create({
          data: {
            transactionNumber: newReference('KISS'), idempotencyKey: dto.idempotencyKey, companyId: scope.companyId,
            branchId: scope.branchId ?? karigar.branchId, karigarId: karigar.id, productId: product.id, warehouseId: warehouse.id, locationId: dto.locationId ?? null,
            inventoryItemId: sourceItem?.id ?? null,
            jobCardId: dto.jobCardId ?? null, manufacturingOrderId: dto.manufacturingOrderId ?? null, movementType: 'ISSUE',
            quantity: dto.quantity, unit: dto.unit, grossWeight: dto.grossWeight, netWeight: dto.netWeight,
            fineWeight: dto.fineWeight, unitCost, totalCost: unitCost.mul(costBasis), reference: dto.reference ?? null, notes: dto.notes ?? null,
            performedByUserId: scope.userId ?? null,
          },
        })
        const ledger = await tx.inventoryLedger.create({
          data: {
            movementNumber: newReference('MOV-KRG'), companyId: scope.companyId, branchId: movement.branchId,
            sourceWarehouseId: warehouse.id, inventoryItemId: sourceItem?.id ?? null, productId: product.id, quantity: dto.quantity, unit: dto.unit,
            sourceLocationId: dto.locationId ?? null,
            grossWeight: dto.grossWeight, netWeight: dto.netWeight, fineWeight: dto.fineWeight,
            movementType: 'KARIGAR_ISSUE', referenceType: 'KARIGAR_MATERIAL_MOVEMENT', referenceId: movement.id,
            performedByUserId: scope.userId ?? null, reason: 'ISSUE_TO_KARIGAR', notes: dto.notes ?? null,
          },
        })
        return tx.karigarMaterialMovement.update({ where: { id: movement.id }, data: { inventoryLedgerId: ledger.id }, include: { karigar: true, product: true, warehouse: true, inventoryLedger: true } })
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const prior = await prisma.karigarMaterialMovement.findUnique({ where: { idempotencyKey: dto.idempotencyKey } })
        if (prior) {
          if (prior.companyId !== scope.companyId || (scope.branchId && prior.branchId !== scope.branchId)) {
            throw new ConflictError('Idempotency key is already in use.')
          }
          assertPayloadMatches(prior as unknown as Record<string, unknown>, dto, [
            'karigarId', 'inventoryItemId', 'productId', 'warehouseId', 'locationId', 'jobCardId',
            'manufacturingOrderId', 'quantity', 'unit', 'grossWeight', 'netWeight', 'fineWeight', 'reference', 'notes',
          ])
          return prior
        }
      }
      throw error
    }
  }

  async returnMaterial(scope: KarigarScope, dto: {
    idempotencyKey: string; issueMovementId: string; quantity: number; unit: string; grossWeight: number;
    netWeight: number; fineWeight: number; recoverableScrapFineWeight?: number;
    jobCardId?: string; manufacturingOrderId?: string; reference?: string; notes?: string
  }) {
    try {
      return await prisma.$transaction(async tx => {
        const prior = await tx.karigarMaterialMovement.findUnique({ where: { idempotencyKey: dto.idempotencyKey } })
        if (prior) {
          if (prior.companyId !== scope.companyId || (scope.branchId && prior.branchId !== scope.branchId)) {
            throw new ConflictError('Idempotency key is already in use.')
          }
          assertPayloadMatches(prior as unknown as Record<string, unknown>, {
            ...dto,
            fineWeight: new Prisma.Decimal(dto.fineWeight).add(dto.recoverableScrapFineWeight ?? 0),
            recoverableScrapFineWeight: dto.recoverableScrapFineWeight ?? 0,
          }, [
            'issueMovementId', 'quantity', 'unit', 'grossWeight', 'netWeight', 'fineWeight',
            'recoverableScrapFineWeight',
            ...(dto.jobCardId === undefined ? [] : ['jobCardId']),
            ...(dto.manufacturingOrderId === undefined ? [] : ['manufacturingOrderId']),
            'reference', 'notes',
          ])
          return prior
        }
        const issue = await tx.karigarMaterialMovement.findFirstOrThrow({
          where: { id: dto.issueMovementId, companyId: scope.companyId, movementType: 'ISSUE', ...branchWhere(scope.branchId) },
          include: { karigar: true, product: true, warehouse: true },
        })
        if (dto.unit.toUpperCase() !== issue.unit.toUpperCase()) throw new BadRequestError(`Return unit must match the issue unit (${issue.unit}).`)
        const scrapFineWeight = new Prisma.Decimal(dto.recoverableScrapFineWeight ?? 0)
        const totalFineWeight = new Prisma.Decimal(dto.fineWeight).add(scrapFineWeight)
        if (totalFineWeight.greaterThan(dto.netWeight) || dto.netWeight > dto.grossWeight) {
          throw new BadRequestError('Weights must satisfy returned fine weight plus scrap fine weight ≤ net weight ≤ gross weight.')
        }
        assertMetalFineWeight(dto.netWeight, totalFineWeight.toNumber(), issue.product)
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${scope.companyId}:${issue.warehouseId}:${issue.productId}`}))`
        await tx.$queryRaw`SELECT "id" FROM "KarigarMaterialMovement" WHERE "id" = ${issue.id} FOR UPDATE`
        const aggregate = await tx.karigarMaterialMovement.aggregate({
          where: { issueMovementId: issue.id, movementType: { in: ['RETURN', 'LOSS'] } },
          _sum: { quantity: true, grossWeight: true, netWeight: true, fineWeight: true },
        })
        const returnedQty = aggregate._sum.quantity ?? new Prisma.Decimal(0)
        const returnedGross = aggregate._sum.grossWeight ?? new Prisma.Decimal(0)
        const returnedNet = aggregate._sum.netWeight ?? new Prisma.Decimal(0)
        const returnedFine = aggregate._sum.fineWeight ?? new Prisma.Decimal(0)
        if (new Prisma.Decimal(dto.quantity).add(returnedQty).greaterThan(issue.quantity) ||
            new Prisma.Decimal(dto.grossWeight).add(returnedGross).greaterThan(issue.grossWeight) ||
            new Prisma.Decimal(dto.netWeight).add(returnedNet).greaterThan(issue.netWeight) ||
            totalFineWeight.add(returnedFine).greaterThan(issue.fineWeight)) {
          throw new BadRequestError('Return exceeds the unreturned balance of the original issue.')
        }
        const balance = await tx.stockBalance.findFirst({
          where: { companyId: scope.companyId, warehouseId: issue.warehouseId, productId: issue.productId, locationId: issue.locationId },
        })
        if (balance) {
          await tx.stockBalance.update({
            where: { id: balance.id },
            data: { quantityOnHand: { increment: dto.quantity }, quantityAvailable: { increment: dto.quantity },
              totalGrossWeight: { increment: dto.grossWeight }, totalNetWeight: { increment: dto.netWeight },
              totalFineWeight: { increment: totalFineWeight }, lastMovementAt: new Date() },
          })
        } else {
          await tx.stockBalance.create({
            data: { companyId: scope.companyId, branchId: issue.branchId, warehouseId: issue.warehouseId, locationId: issue.locationId,
              productId: issue.productId, quantityOnHand: dto.quantity, quantityAvailable: dto.quantity,
              totalGrossWeight: dto.grossWeight, totalNetWeight: dto.netWeight,               totalFineWeight },
          })
        }
        if (issue.inventoryItemId) {
          const item = await tx.inventoryItem.findFirstOrThrow({
            where: {
              id: issue.inventoryItemId, companyId: scope.companyId, productId: issue.productId,
              warehouseId: issue.warehouseId, locationId: issue.locationId, status: { in: ['IN_PRODUCTION', 'IN_STOCK'] },
            },
          })
          await tx.inventoryItem.update({
            where: { id: item.id },
            data: {
              status: 'IN_STOCK',
              quantity: { increment: dto.quantity },
              grossWeight: { increment: dto.grossWeight },
              netWeight: { increment: dto.netWeight },
              fineWeight: { increment: totalFineWeight },
            },
          })
        }
        const movement = await tx.karigarMaterialMovement.create({
          data: { transactionNumber: newReference('KRET'), idempotencyKey: dto.idempotencyKey, companyId: scope.companyId,
            branchId: issue.branchId, karigarId: issue.karigarId, productId: issue.productId, warehouseId: issue.warehouseId, locationId: issue.locationId,
            inventoryItemId: issue.inventoryItemId,
            issueMovementId: issue.id, jobCardId: dto.jobCardId ?? issue.jobCardId, manufacturingOrderId: dto.manufacturingOrderId ?? issue.manufacturingOrderId,
            movementType: 'RETURN', quantity: dto.quantity, unit: dto.unit, grossWeight: dto.grossWeight, netWeight: dto.netWeight,
            fineWeight: totalFineWeight, recoverableScrapFineWeight: scrapFineWeight, unitCost: issue.unitCost,
            totalCost: issue.unitCost.mul(issue.unit.toUpperCase() === 'GRAM' ? dto.grossWeight : dto.quantity), reference: dto.reference ?? null,
            notes: dto.notes ?? null, performedByUserId: scope.userId ?? null },
        })
        const ledger = await tx.inventoryLedger.create({
          data: { movementNumber: newReference('MOV-KRG'), companyId: scope.companyId, branchId: issue.branchId,
            destWarehouseId: issue.warehouseId, inventoryItemId: issue.inventoryItemId, productId: issue.productId, quantity: dto.quantity, unit: dto.unit,
            destLocationId: issue.locationId,
            grossWeight: dto.grossWeight, netWeight: dto.netWeight, fineWeight: totalFineWeight, movementType: 'KARIGAR_RETURN',
            referenceType: 'KARIGAR_MATERIAL_MOVEMENT', referenceId: movement.id, performedByUserId: scope.userId ?? null,
            reason: 'RETURN_FROM_KARIGAR', notes: dto.notes ?? null },
        })

        const effectiveJobCardId = dto.jobCardId ?? issue.jobCardId
        const effectiveMoId = dto.manufacturingOrderId ?? issue.manufacturingOrderId
        const returnCost = issue.unitCost.mul(issue.unit.toUpperCase() === 'GRAM' ? dto.grossWeight : dto.quantity)

        if (effectiveJobCardId) {
          await tx.jobCard.update({
            where: { id: effectiveJobCardId },
            data: { returnedWeight: { increment: dto.grossWeight } },
          }).catch(() => {})
        }

        if (effectiveMoId) {
          const orderMat = await tx.manufacturingOrderMaterial.findFirst({
            where: { manufacturingOrderId: effectiveMoId, productId: issue.productId },
          }) ?? await tx.manufacturingOrderMaterial.findFirst({
            where: { manufacturingOrderId: effectiveMoId },
          })
          if (orderMat) {
            await tx.manufacturingOrderMaterial.update({
              where: { id: orderMat.id },
              data: {
                returnedQuantity: { increment: dto.quantity },
                returnedWeight: { increment: dto.grossWeight },
                consumedWeight: { decrement: dto.grossWeight },
                totalCost: { decrement: returnCost },
              },
            }).catch(() => {})
          }
          await tx.manufacturingOrder.update({
            where: { id: effectiveMoId },
            data: {
              totalMaterialCost: { decrement: returnCost },
              totalCost: { decrement: returnCost },
            },
          }).catch(() => {})

          await tx.manufacturingMaterialTransaction.create({
            data: {
              transactionNumber: newReference('MMTX-RET'),
              idempotencyKey: `mmtx-ret-${dto.idempotencyKey}`,
              companyId: scope.companyId,
              branchId: issue.branchId,
              manufacturingOrderId: effectiveMoId,
              orderMaterialId: orderMat?.id ?? null,
              jobCardId: effectiveJobCardId,
              inventoryItemId: issue.inventoryItemId,
              warehouseId: issue.warehouseId,
              locationId: issue.locationId,
              inventoryLedgerId: ledger.id,
              transactionType: 'PRODUCTION_RETURN',
              quantity: new Prisma.Decimal(dto.quantity),
              grossWeight: new Prisma.Decimal(dto.grossWeight),
              netWeight: new Prisma.Decimal(dto.netWeight),
              fineWeight: totalFineWeight,
              unitCost: issue.unitCost,
              totalCost: returnCost,
              notes: dto.notes ?? `Karigar return for ${issue.transactionNumber}`,
              performedByUserId: scope.userId ?? null,
            },
          }).catch(() => {})
        }

        if (new Prisma.Decimal(dto.quantity).add(returnedQty).equals(issue.quantity)) {
          await this.createWastageRecordTx(
            tx,
            scope,
            issue.id,
            'Automatically reconciled when the material issue was fully returned.',
            `wastage-${issue.id}`,
            true,
          )
        }

        return tx.karigarMaterialMovement.update({
          where: { id: movement.id },
          data: { inventoryLedgerId: ledger.id },
          include: {
            karigar: true,
            product: true,
            warehouse: true,
            issueMovement: true,
            inventoryLedger: true,
            jobCard: { select: { id: true, jobCardNumber: true, operation: true } },
            manufacturingOrder: { select: { id: true, orderNumber: true } },
          },
        })
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const prior = await prisma.karigarMaterialMovement.findUnique({ where: { idempotencyKey: dto.idempotencyKey } })
        if (prior) {
          if (prior.companyId !== scope.companyId || (scope.branchId && prior.branchId !== scope.branchId)) {
            throw new ConflictError('Idempotency key is already in use.')
          }
          assertPayloadMatches(prior as unknown as Record<string, unknown>, {
            ...dto,
            fineWeight: new Prisma.Decimal(dto.fineWeight).add(dto.recoverableScrapFineWeight ?? 0),
            recoverableScrapFineWeight: dto.recoverableScrapFineWeight ?? 0,
          }, [
            'issueMovementId', 'quantity', 'unit', 'grossWeight', 'netWeight', 'fineWeight',
            'recoverableScrapFineWeight',
            ...(dto.jobCardId === undefined ? [] : ['jobCardId']),
            ...(dto.manufacturingOrderId === undefined ? [] : ['manufacturingOrderId']),
            'reference', 'notes',
          ])
          return prior
        }
      }
      throw error
    }
  }

  async listSettlements(scope: KarigarScope, options: {
    karigarId?: string | undefined
    settlementCategory?: string | undefined
    from?: Date | undefined
    to?: Date | undefined
    page: number
    limit: number
  }) {
    const where: any = {
      companyId: scope.companyId,
      ...branchWhere(scope.branchId),
      ...(options.karigarId ? { karigarId: options.karigarId } : {}),
      ...(options.settlementCategory && options.settlementCategory !== 'ALL' ? { settlementCategory: options.settlementCategory } : {}),
      ...(options.from || options.to ? { settlementDate: { ...(options.from ? { gte: options.from } : {}), ...(options.to ? { lte: options.to } : {}) } } : {}),
    }
    const [items, total] = await prisma.$transaction([
      prisma.artisanSettlement.findMany({
        where,
        include: { karigar: true, lines: { include: { jobCard: true, productionOutput: true } }, payments: true },
        orderBy: { settlementDate: 'desc' },
        skip: (options.page - 1) * options.limit,
        take: options.limit,
      }),
      prisma.artisanSettlement.count({ where }),
    ])
    return { items, meta: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) } }
  }

  async createSettlement(scope: KarigarScope, dto: {
    idempotencyKey: string
    karigarId: string
    settlementDate: Date
    settlementCategory?: 'EXTERNAL_ARTISAN' | 'CONTRACT_WORKER'
    productionOutputIds?: string[]
    jobCardIds?: string[]
    makingCharges?: number
    advanceDeduction?: number
    recoveryDeduction?: number
    qualityDeduction?: number
    wastageDeduction?: number
    contractAmount?: number
    completionPercentage?: number
    milestones?: Array<{ name: string; amount: number; completed?: boolean }>
    notes?: string
  }) {
    try {
      return await prisma.$transaction(async tx => {
        const prior = await tx.artisanSettlement.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
          include: { lines: true, payments: true },
        })
        if (prior) {
          if (prior.companyId !== scope.companyId) throw new ConflictError('Idempotency key is already in use.')
          assertPayloadMatches(prior as unknown as Record<string, unknown>, dto, ['karigarId', 'advanceDeduction', 'recoveryDeduction', 'notes'])
          if (prior.settlementDate.toISOString().slice(0, 10) !== dto.settlementDate.toISOString().slice(0, 10)) {
            throw new ConflictError('Idempotency key was already used with a different settlement date.')
          }
          return prior
        }

        const karigar = await tx.karigar.findFirstOrThrow({
          where: { id: dto.karigarId, companyId: scope.companyId, ...branchWhere(scope.branchId) },
          include: { employee: true },
        })

        // Enforce Category Separation: Permanent employees must not be settled in Artisan Settlement
        if (karigar.employee && karigar.employee.employmentType === 'PERMANENT_EMPLOYEE') {
          throw new BadRequestError('Permanent employees cannot be settled via Artisan Settlement. Permanent employee compensation must be processed via HR Payroll.')
        }

        const category = dto.settlementCategory || (karigar.artisanType === 'CONTRACT_WORKER' && (dto.contractAmount != null || (dto.milestones && dto.milestones.length > 0)) ? 'CONTRACT_WORKER' : 'EXTERNAL_ARTISAN')

        if (category === 'CONTRACT_WORKER') {
          // CONTRACT WORKER SETTLEMENT WORKFLOW
          // Formula: Earned Amount = Contract Amount x Completed Percentage (or milestone sum)
          // Net Payable = Earned Amount - Deductions - Advances - Previous Payments
          let grossAmount = new Prisma.Decimal(0)
          let linesToCreate: Array<{
            description: string
            quantity: Prisma.Decimal
            labourRate: Prisma.Decimal
            amount: Prisma.Decimal
            milestoneName?: string | null
          }> = []

          if (dto.milestones && dto.milestones.length > 0) {
            grossAmount = dto.milestones.reduce((acc, m) => acc.add(new Prisma.Decimal(m.amount.toString())), new Prisma.Decimal(0))
            linesToCreate = dto.milestones.map(m => ({
              description: `Milestone: ${m.name}`,
              quantity: new Prisma.Decimal(1),
              labourRate: new Prisma.Decimal(m.amount.toString()),
              amount: new Prisma.Decimal(m.amount.toString()),
              milestoneName: m.name,
            }))
          } else if (dto.contractAmount != null && dto.completionPercentage != null) {
            const contractAmt = new Prisma.Decimal(dto.contractAmount.toString())
            const pct = new Prisma.Decimal(dto.completionPercentage.toString())
            grossAmount = contractAmt.mul(pct).div(100)
            linesToCreate = [{
              description: `Contract Progress: ${dto.completionPercentage}% of ₹${dto.contractAmount}`,
              quantity: new Prisma.Decimal(1),
              labourRate: grossAmount,
              amount: grossAmount,
              milestoneName: `Progress ${dto.completionPercentage}%`,
            }]
          } else if (dto.contractAmount != null) {
            grossAmount = new Prisma.Decimal(dto.contractAmount.toString())
            linesToCreate = [{
              description: `Contract Amount: ₹${dto.contractAmount}`,
              quantity: new Prisma.Decimal(1),
              labourRate: grossAmount,
              amount: grossAmount,
              milestoneName: 'Contract Total',
            }]
          }

          const advanceDeduction = new Prisma.Decimal((dto.advanceDeduction ?? 0).toString())
          const recoveryDeduction = new Prisma.Decimal((dto.recoveryDeduction ?? 0).toString())
          const qualityDeduction = new Prisma.Decimal((dto.qualityDeduction ?? 0).toString())
          const wastageDeduction = new Prisma.Decimal((dto.wastageDeduction ?? 0).toString())
          const totalDeductions = advanceDeduction.add(recoveryDeduction).add(qualityDeduction).add(wastageDeduction)

          if (totalDeductions.greaterThan(grossAmount)) {
            throw new BadRequestError('Deductions cannot exceed the earned contract amount.')
          }

          const netPayable = grossAmount.sub(totalDeductions)

          const settlement = await tx.artisanSettlement.create({
            data: {
              settlementNumber: newReference('CSET'),
              idempotencyKey: dto.idempotencyKey,
              companyId: scope.companyId,
              branchId: scope.branchId ?? karigar.branchId,
              karigarId: karigar.id,
              settlementDate: dto.settlementDate,
              settlementCategory: 'CONTRACT_WORKER',
              contractAmount: dto.contractAmount != null ? new Prisma.Decimal(dto.contractAmount.toString()) : null,
              completionPercentage: dto.completionPercentage != null ? new Prisma.Decimal(dto.completionPercentage.toString()) : null,
              milestoneDetails: dto.milestones ? (dto.milestones as any) : Prisma.JsonNull,
              grossAmount,
              makingCharges: new Prisma.Decimal(0),
              advanceDeduction,
              recoveryDeduction,
              qualityDeduction,
              wastageDeduction,
              netPayable,
              notes: dto.notes ?? null,
              createdByUserId: scope.userId ?? null,
              lines: {
                create: linesToCreate.map(line => ({
                  description: line.description,
                  quantity: line.quantity,
                  labourRate: line.labourRate,
                  amount: line.amount,
                  milestoneName: line.milestoneName ?? null,
                })),
              },
            },
            include: { karigar: true, lines: true, payments: true },
          })
          return settlement
        }

        // EXTERNAL ARTISAN SETTLEMENT WORKFLOW
        // Formula: Labour Amount = Completed Quantity x Rate Per Piece OR Actual Weight x Rate Per Gram OR Fixed Job Rate
        // Net Payable = Labour Amount + Making Charges - Deductions - Advances - Previous Payments
        const outputIds = dto.productionOutputIds ?? []
        const jobCardIds = dto.jobCardIds ?? []

        if (outputIds.length === 0 && jobCardIds.length === 0) {
          throw new BadRequestError('Please select at least one completed Job Card or QC-approved production output to settle.')
        }

        let linesToCreate: Array<{
          productionOutputId?: string | null
          jobCardId?: string | null
          description: string
          quantity: Prisma.Decimal
          labourRate: Prisma.Decimal
          amount: Prisma.Decimal
        }> = []

        if (outputIds.length > 0) {
          const outputs = await tx.manufacturingProductionOutput.findMany({
            where: {
              id: { in: outputIds },
              companyId: scope.companyId,
              qcStatus: 'APPROVED',
              jobCard: { karigarId: karigar.id, ...branchWhere(scope.branchId) },
            },
            include: {
              jobCard: true,
              artisanSettlementLine: true,
              manufacturingOrder: { include: { product: { select: { name: true } } } },
            },
          })

          if (outputs.length !== outputIds.length) {
            throw new BadRequestError('Every selected output must be QC-approved and assigned to this Karigar.')
          }

          const alreadySettled = outputs.find(o => o.artisanSettlementLine != null)
          if (alreadySettled) {
            throw new ConflictError(`Production output ${alreadySettled.outputNumber} has already been settled.`)
          }

          linesToCreate = outputs.map(output => {
            if (!output.jobCard) throw new BadRequestError('A production output is missing its Job Card.')
            const rate = output.jobCard.labourRate.greaterThan(0) ? output.jobCard.labourRate : karigar.labourRate
            const rateType = output.jobCard.labourRateType ?? karigar.labourRateType
            const amount = calculateLabourAmount(output.quantity, output.grossWeight, rate, rateType)
            return {
              productionOutputId: output.id,
              jobCardId: output.jobCardId,
              rate,
              amount,
              quantity: output.quantity,
              labourRate: rate,
              description: output.manufacturingOrder.product?.name ?? output.outputNumber,
            }
          })
        } else if (jobCardIds.length > 0) {
          const jobCards = await tx.jobCard.findMany({
            where: {
              id: { in: jobCardIds },
              companyId: scope.companyId,
              karigarId: karigar.id,
              ...branchWhere(scope.branchId),
            },
            include: {
              manufacturingOrder: { include: { product: { select: { name: true } } } },
              artisanSettlementLines: true,
            },
          })

          if (jobCards.length !== jobCardIds.length) {
            throw new BadRequestError('Every selected Job Card must belong to this Karigar.')
          }

          const alreadySettled = jobCards.find(jc => jc.artisanSettlementLines.length > 0)
          if (alreadySettled) {
            throw new ConflictError(`Job Card ${alreadySettled.jobCardNumber} has already been settled.`)
          }

          linesToCreate = jobCards.map(jc => {
            const rate = jc.labourRate.greaterThan(0) ? jc.labourRate : karigar.labourRate
            const rateType = jc.labourRateType ?? karigar.labourRateType
            const orderWeight = jc.manufacturingOrder?.actualWeight?.greaterThan(0) ? jc.manufacturingOrder.actualWeight : (jc.manufacturingOrder?.targetWeight ?? new Prisma.Decimal(0))
            const amount = calculateLabourAmount(jc.plannedQuantity, orderWeight, rate, rateType)
            return {
              jobCardId: jc.id,
              productionOutputId: null,
              description: `${jc.manufacturingOrder?.product?.name ?? 'Finished Piece'} (${jc.jobCardNumber})`,
              quantity: jc.plannedQuantity,
              labourRate: rate,
              amount,
            }
          })
        }

        const grossLabour = linesToCreate.reduce((sum, line) => sum.add(line.amount), new Prisma.Decimal(0))
        const makingCharges = new Prisma.Decimal((dto.makingCharges ?? 0).toString())
        const advanceDeduction = new Prisma.Decimal((dto.advanceDeduction ?? 0).toString())
        const recoveryDeduction = new Prisma.Decimal((dto.recoveryDeduction ?? 0).toString())
        const qualityDeduction = new Prisma.Decimal((dto.qualityDeduction ?? 0).toString())
        const wastageDeduction = new Prisma.Decimal((dto.wastageDeduction ?? 0).toString())

        const totalDeductions = advanceDeduction.add(recoveryDeduction).add(qualityDeduction).add(wastageDeduction)
        const grossTotal = grossLabour.add(makingCharges)

        if (totalDeductions.greaterThan(grossTotal)) {
          throw new BadRequestError('Deductions cannot exceed the gross labour and making charges payable.')
        }

        const netPayable = grossTotal.sub(totalDeductions)

        const settlement = await tx.artisanSettlement.create({
          data: {
            settlementNumber: newReference('ASET'),
            idempotencyKey: dto.idempotencyKey,
            companyId: scope.companyId,
            branchId: scope.branchId ?? karigar.branchId,
            karigarId: karigar.id,
            settlementDate: dto.settlementDate,
            settlementCategory: 'EXTERNAL_ARTISAN',
            grossAmount: grossLabour,
            makingCharges,
            advanceDeduction,
            recoveryDeduction,
            qualityDeduction,
            wastageDeduction,
            netPayable,
            notes: dto.notes ?? null,
            createdByUserId: scope.userId ?? null,
            lines: {
              create: linesToCreate.map(line => ({
                productionOutputId: line.productionOutputId ?? null,
                jobCardId: line.jobCardId ?? null,
                description: line.description,
                quantity: line.quantity,
                labourRate: line.labourRate,
                amount: line.amount,
              })),
            },
          },
          include: { karigar: true, lines: true, payments: true },
        })

        const grossTotalNum = grossTotal.toNumber()
        const advanceDedNum = advanceDeduction.toNumber()
        const wastageDedNum = recoveryDeduction.add(qualityDeduction).add(wastageDeduction).toNumber()
        const netPayableNum = netPayable.toNumber()

        if (grossTotalNum > 0) {
          await accountingEngine.postKarigarSettlement({
            id: settlement.id,
            companyId: scope.companyId,
            branchId: settlement.branchId ?? scope.branchId,
            settlementNumber: settlement.settlementNumber,
            karigarId: settlement.karigarId,
            grossMakingCharges: grossTotalNum,
            advanceDeduction: advanceDedNum,
            wastageDeduction: wastageDedNum,
            netPaid: netPayableNum,
            paymentMode: 'BANK',
          }, tx)
        }

        return settlement
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const prior = await prisma.artisanSettlement.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
          include: { lines: true, payments: true },
        })
        if (prior?.companyId === scope.companyId) {
          assertPayloadMatches(prior as unknown as Record<string, unknown>, dto, ['karigarId', 'advanceDeduction', 'recoveryDeduction', 'notes'])
          if (prior.settlementDate.toISOString().slice(0, 10) !== dto.settlementDate.toISOString().slice(0, 10)) {
            throw new ConflictError('Idempotency key was already used with different settlement data.')
          }
          return prior
        }
        throw new ConflictError('One or more production outputs or job cards have already been settled.')
      }
      throw error
    }
  }

  async getEligibleJobCards(scope: KarigarScope, karigarId: string) {
    const karigar = await prisma.karigar.findFirstOrThrow({
      where: { id: karigarId, companyId: scope.companyId, ...branchWhere(scope.branchId) },
    })

    const orConditions: Prisma.JobCardWhereInput[] = [{ karigarId }]
    if (karigar.employeeId) {
      orConditions.push({ employeeId: karigar.employeeId })
    }

    const jobCards = await prisma.jobCard.findMany({
      where: {
        companyId: scope.companyId,
        ...branchWhere(scope.branchId),
        OR: orConditions,
        status: { not: 'CANCELLED' },
      },
      include: {
        manufacturingOrder: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                categoryId: true,
                category: { select: { id: true, name: true } },
              },
            },
          },
        },
        productionOutputs: {
          where: { qcStatus: 'APPROVED' },
          include: { artisanSettlementLine: true },
        },
        artisanSettlementLines: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    return jobCards.map(jc => {
      const unsettledOutputs = jc.productionOutputs.filter(o => !o.artisanSettlementLine)
      const isSettled = jc.artisanSettlementLines.length > 0 || (jc.productionOutputs.length > 0 && unsettledOutputs.length === 0)
      const rate = jc.labourRate.greaterThan(0) ? jc.labourRate : (karigar.labourRate.greaterThan(0) ? karigar.labourRate : new Prisma.Decimal(150))
      const rateType = jc.labourRateType || karigar.labourRateType || 'PER_PIECE'
      const eligibleQty = unsettledOutputs.reduce((sum, o) => sum.add(o.quantity), new Prisma.Decimal(0))
      const eligibleGrossWeight = unsettledOutputs.reduce((sum, o) => sum.add(o.grossWeight), new Prisma.Decimal(0))
      const effectiveQty = eligibleQty.greaterThan(0) ? eligibleQty : (jc.completedQuantity.greaterThan(0) ? jc.completedQuantity : jc.plannedQuantity)
      const orderWeight = jc.manufacturingOrder?.actualWeight?.greaterThan(0) ? jc.manufacturingOrder.actualWeight : (jc.manufacturingOrder?.targetWeight ?? new Prisma.Decimal(0))
      const effectiveWeight = eligibleGrossWeight.greaterThan(0) ? eligibleGrossWeight : (jc.issuedWeight.greaterThan(0) ? jc.issuedWeight : orderWeight)
      const estimatedLabour = calculateLabourAmount(effectiveQty, effectiveWeight, rate, rateType)

      const isFinished = jc.status === 'COMPLETED' || unsettledOutputs.length > 0 || Number(jc.completedQuantity) >= Number(jc.plannedQuantity)
      const isOngoing = !isFinished && (jc.status === 'IN_PROGRESS' || jc.status === 'ASSIGNED' || jc.status === 'PENDING')

      return {
        id: jc.id,
        jobCardNumber: jc.jobCardNumber,
        operation: jc.operation,
        orderNumber: jc.manufacturingOrder?.orderNumber ?? '',
        productName: jc.manufacturingOrder?.product?.name ?? 'Fine Jewellery',
        categoryName: jc.manufacturingOrder?.product?.category?.name ?? 'Gold Jewellery',
        status: jc.status,
        rate: Number(rate),
        labourRate: Number(rate),
        rateType,
        labourRateType: rateType,
        plannedQuantity: Number(jc.plannedQuantity),
        completedQuantity: Number(jc.completedQuantity),
        eligibleQuantity: Number(effectiveQty),
        eligibleWeight: Number(effectiveWeight),
        eligibleGrossWeight: Number(effectiveWeight),
        issuedWeight: Number(jc.issuedWeight),
        returnedWeight: Number(jc.returnedWeight),
        lossWeight: Number(jc.lossWeight),
        estimatedLabour: Number(estimatedLabour),
        dueDate: (jc.manufacturingOrder as any)?.plannedEndDate ? (jc.manufacturingOrder as any).plannedEndDate.toISOString() : null,
        createdAt: jc.createdAt.toISOString(),
        isFinished,
        isOngoing,
        unsettledOutputs: unsettledOutputs.map(o => ({
          id: o.id,
          outputNumber: o.outputNumber,
          quantity: Number(o.quantity),
          grossWeight: Number(o.grossWeight),
        })),
        isSettled,
      }
    })
  }

  async recordPayment(scope: KarigarScope, settlementId: string, dto: {
    idempotencyKey: string; paymentDate: Date; paymentMode: string; amount: number; reference?: string; notes?: string
  }) {
    try {
      return await prisma.$transaction(async tx => {
        const existingPayment = await tx.artisanSettlementPayment.findUnique({ where: { idempotencyKey: dto.idempotencyKey } })
        if (existingPayment) {
          if (existingPayment.companyId !== scope.companyId || existingPayment.settlementId !== settlementId) {
            throw new ConflictError('Idempotency key is already in use.')
          }
          assertPayloadMatches(existingPayment as unknown as Record<string, unknown>, dto, ['amount', 'paymentMode', 'reference', 'notes'])
          if (existingPayment.paymentDate.toISOString().slice(0, 10) !== dto.paymentDate.toISOString().slice(0, 10)) {
            throw new ConflictError('Idempotency key was already used with a different payment date.')
          }
          return existingPayment
        }
        await tx.$queryRaw`SELECT "id" FROM "ArtisanSettlement" WHERE "id" = ${settlementId} AND "companyId" = ${scope.companyId} FOR UPDATE`
        const settlement = await tx.artisanSettlement.findFirst({
          where: { id: settlementId, companyId: scope.companyId, ...branchWhere(scope.branchId) },
        })
        if (!settlement) throw new NotFoundError('Artisan settlement was not found.')
        const paid = await tx.artisanSettlementPayment.aggregate({ where: { settlementId }, _sum: { amount: true } })
        const alreadyPaid = paid._sum.amount ?? new Prisma.Decimal(0)
        const amount = new Prisma.Decimal(dto.amount)
        if (alreadyPaid.add(amount).greaterThan(settlement.netPayable)) throw new BadRequestError('Payment cannot exceed the outstanding payable balance.')
        const payment = await tx.artisanSettlementPayment.create({
          data: { paymentNumber: newReference('APAY'), idempotencyKey: dto.idempotencyKey, companyId: scope.companyId,
            branchId: settlement.branchId, karigarId: settlement.karigarId, settlementId, paymentDate: dto.paymentDate,
            paymentMode: dto.paymentMode, amount, reference: dto.reference ?? null, notes: dto.notes ?? null, paidByUserId: scope.userId ?? null },
        })
        const nextPaid = alreadyPaid.add(amount)
        await tx.artisanSettlement.update({
          where: { id: settlementId },
          data: { status: nextPaid.greaterThanOrEqualTo(settlement.netPayable) ? 'PAID' : 'PARTIALLY_PAID' },
        })
        return payment
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const prior = await prisma.artisanSettlementPayment.findUnique({ where: { idempotencyKey: dto.idempotencyKey } })
        if (prior?.companyId === scope.companyId && prior.settlementId === settlementId) {
          assertPayloadMatches(prior as unknown as Record<string, unknown>, dto, ['amount', 'paymentMode', 'reference', 'notes'])
          if (prior.paymentDate.toISOString().slice(0, 10) !== dto.paymentDate.toISOString().slice(0, 10)) {
            throw new ConflictError('Idempotency key was already used with a different payment date.')
          }
          return prior
        }
      }
      throw error
    }
  }

  async listWastageLimits(scope: KarigarScope) {
    return prisma.artisanWastageLimit.findMany({
      where: { companyId: scope.companyId, ...branchOrGlobalWhere(scope.branchId) },
      include: { karigar: true }, orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    })
  }

  async saveWastageLimit(scope: KarigarScope, id: string | undefined, data: Prisma.ArtisanWastageLimitUncheckedCreateInput) {
    return prisma.$transaction(async tx => {
      const current = id
        ? await tx.artisanWastageLimit.findFirst({
          where: { id, companyId: scope.companyId, ...branchWhere(scope.branchId) },
        })
        : null
      if (id && !current) throw new NotFoundError('Wastage limit was not found.')
      const karigarId = data.karigarId !== undefined ? data.karigarId : current?.karigarId ?? null
      const branchId = current ? current.branchId : scope.branchId ?? null
      const karigar = karigarId
        ? await tx.karigar.findFirstOrThrow({
          where: { id: karigarId, companyId: scope.companyId, ...branchWhere(scope.branchId) },
          select: { artisanType: true },
        })
        : null
      const workerType = data.workerType !== undefined
        ? data.workerType
        : current?.workerType ?? karigar?.artisanType ?? null
      if (karigar && workerType && workerType !== karigar.artisanType) {
        throw new BadRequestError('Worker type must match the selected Karigar / Artisan.')
      }

      const status = data.status ?? (data.isActive !== undefined ? (data.isActive ? 'ACTIVE' : 'INACTIVE') : current?.status ?? 'ACTIVE')
      const normalizedData: Prisma.ArtisanWastageLimitUncheckedCreateInput = {
        ...data,
        karigarId,
        workerType,
        branchId,
        status,
        isActive: status === 'ACTIVE',
        effectiveDate: data.effectiveDate ?? current?.effectiveDate ?? new Date(),
      }
      const materialType = data.materialType !== undefined ? data.materialType : current?.materialType ?? null
      const purity = data.purity !== undefined ? data.purity : current?.purity ?? null
      const workType = data.workType !== undefined ? data.workType : current?.workType ?? null
      const lockKey = [scope.companyId, branchId ?? 'global', karigarId ?? 'all', workerType ?? 'all', materialType ?? 'all', purity ?? 'all', workType ?? 'all'].join('|')
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`
      if (status === 'ACTIVE') {
        const duplicate = await tx.artisanWastageLimit.findFirst({
          where: {
            companyId: scope.companyId,
            branchId,
            karigarId,
            workerType,
            materialType,
            purity,
            workType,
            status: 'ACTIVE',
            isActive: true,
            ...(id ? { id: { not: id } } : {}),
          },
        })
        if (duplicate) throw new ConflictError('An active wastage limit already exists for this artisan, material, purity, work type, and branch.')
      }
      const record = id
        ? await tx.artisanWastageLimit.updateMany({
          where: { id, companyId: scope.companyId, ...branchWhere(scope.branchId) },
          data: normalizedData,
        })
            .then(async result => {
              if (!result.count) throw new NotFoundError('Wastage limit was not found.')
              return tx.artisanWastageLimit.findUniqueOrThrow({ where: { id }, include: { karigar: true } })
            })
        : await tx.artisanWastageLimit.create({
          data: { ...normalizedData, companyId: scope.companyId, branchId },
          include: { karigar: true },
        })
      if (record.karigarId) {
        await tx.karigarAuditLog.create({
          data: { companyId: scope.companyId, branchId: record.branchId, karigarId: record.karigarId,
            actorUserId: scope.userId ?? null, action: id ? 'WASTAGE_LIMIT_UPDATED' : 'WASTAGE_LIMIT_CREATED', after: record },
        })
      }
      return record
    })
  }

  private async createWastageRecordTx(
    tx: Prisma.TransactionClient,
    scope: KarigarScope,
    issueMovementId: string,
    reason: string,
    idempotencyKey: string,
    allowNoLoss: boolean,
  ) {
    const include = {
      karigar: true,
      issueMovement: { include: { product: true, jobCard: true, manufacturingOrder: true } },
      jobCard: true,
      manufacturingOrder: true,
    }
    const priorByKey = await tx.artisanWastageRecord.findUnique({ where: { idempotencyKey }, include })
    if (priorByKey) {
      if (priorByKey.companyId !== scope.companyId || priorByKey.issueMovementId !== issueMovementId) {
        throw new ConflictError('Idempotency key is already in use.')
      }
      return priorByKey
    }
    const issue = await tx.karigarMaterialMovement.findFirstOrThrow({
      where: { id: issueMovementId, companyId: scope.companyId, movementType: 'ISSUE', ...branchWhere(scope.branchId) },
      include: { karigar: true, product: true, jobCard: true },
    })
    await tx.$queryRaw`SELECT "id" FROM "KarigarMaterialMovement" WHERE "id" = ${issue.id} FOR UPDATE`
    const existing = await tx.artisanWastageRecord.findUnique({ where: { issueMovementId: issue.id }, include })
    if (existing) {
      if (existing.idempotencyKey === idempotencyKey) return existing
      throw new ConflictError('Wastage has already been reconciled for this material issue.')
    }
    const returned = await tx.karigarMaterialMovement.aggregate({
      where: { issueMovementId: issue.id, movementType: 'RETURN' },
      _sum: {
        quantity: true,
        grossWeight: true,
        netWeight: true,
        fineWeight: true,
        recoverableScrapFineWeight: true,
      },
    })
    const returnedQuantity = returned._sum.quantity ?? new Prisma.Decimal(0)
    const returnedGrossWeight = returned._sum.grossWeight ?? new Prisma.Decimal(0)
    const returnedNetWeight = returned._sum.netWeight ?? new Prisma.Decimal(0)
    const returnedFineIncludingScrap = returned._sum.fineWeight ?? new Prisma.Decimal(0)
    const recoverableScrapFineWeight = returned._sum.recoverableScrapFineWeight ?? new Prisma.Decimal(0)
    const returnedFineWeight = returnedFineIncludingScrap.sub(recoverableScrapFineWeight)
    const lossQuantity = issue.quantity.sub(returnedQuantity)
    const lossGrossWeight = issue.grossWeight.sub(returnedGrossWeight)
    const lossNetWeight = issue.netWeight.sub(returnedNetWeight)
    const actualLossFineWeight = issue.fineWeight.sub(returnedFineWeight).sub(recoverableScrapFineWeight)
    if ([lossQuantity, lossGrossWeight, lossNetWeight, actualLossFineWeight].some(value => value.isNegative())) {
      throw new ConflictError('The material issue has already been returned beyond its remaining balance.')
    }
    const noLoss = lossQuantity.isZero() && lossGrossWeight.isZero() &&
      lossNetWeight.isZero() && actualLossFineWeight.isZero()
    if (noLoss) {
      if (allowNoLoss) return null
      throw new BadRequestError('There is no outstanding material loss to reconcile.')
    }

    const now = new Date()
    const limits = await tx.artisanWastageLimit.findMany({
      where: {
        companyId: scope.companyId,
        status: 'ACTIVE',
        isActive: true,
        effectiveDate: { lte: now },
        ...branchOrGlobalWhere(scope.branchId),
        OR: [{ karigarId: issue.karigarId }, { karigarId: null }],
        AND: [
          { OR: [{ workerType: issue.karigar.artisanType }, { workerType: null }] },
          { OR: [{ materialType: issue.product.metalType ?? issue.product.productType }, { materialType: null }] },
          { OR: [{ purity: issue.product.purity }, { purity: null }] },
          { OR: [{ workType: issue.jobCard?.operation ?? null }, { workType: null }] },
        ],
      },
      orderBy: { updatedAt: 'desc' },
    })
    const specificity = (limit: typeof limits[number]) =>
      Number(limit.karigarId !== null) + Number(limit.workerType !== null) + Number(limit.materialType !== null) +
      Number(limit.purity !== null) + Number(limit.workType !== null)
    const limit = limits.sort((left, right) =>
      specificity(right) - specificity(left) ||
      Number(right.branchId === scope.branchId) - Number(left.branchId === scope.branchId),
    )[0]
    const { allowedWeight: allowableLossFineWeight, excessWeight: excessLossFineWeight } =
      calculateWastageAllowance(
        issue.fineWeight,
        actualLossFineWeight,
        limit?.allowedPercent ?? new Prisma.Decimal(0),
        limit?.allowedWeight ?? null,
      )
    const legacyAllowance = calculateWastageAllowance(
      issue.grossWeight,
      lossGrossWeight,
      limit?.allowedPercent ?? new Prisma.Decimal(0),
      limit?.allowedWeight ?? null,
    )
    const lossMovement = await tx.karigarMaterialMovement.create({
      data: {
        transactionNumber: newReference('KLOS'),
        idempotencyKey,
        companyId: scope.companyId,
        branchId: issue.branchId,
        karigarId: issue.karigarId,
        productId: issue.productId,
        warehouseId: issue.warehouseId,
        locationId: issue.locationId,
        inventoryItemId: issue.inventoryItemId,
        issueMovementId: issue.id,
        jobCardId: issue.jobCardId,
        manufacturingOrderId: issue.manufacturingOrderId,
        movementType: 'LOSS',
        quantity: lossQuantity,
        unit: issue.unit,
        grossWeight: lossGrossWeight,
        netWeight: lossNetWeight,
        fineWeight: actualLossFineWeight,
        unitCost: issue.unitCost,
        totalCost: issue.unitCost.mul(issue.unit.toUpperCase() === 'GRAM' ? lossGrossWeight : lossQuantity),
        reference: issue.reference,
        notes: reason,
        performedByUserId: scope.userId ?? null,
      },
    })
    const inventoryLedger = await tx.inventoryLedger.create({
      data: {
        movementNumber: newReference('MOV-KRG'),
        companyId: scope.companyId,
        branchId: issue.branchId,
        sourceWarehouseId: issue.warehouseId,
        sourceLocationId: issue.locationId,
        inventoryItemId: issue.inventoryItemId,
        productId: issue.productId,
        quantity: lossQuantity,
        unit: issue.unit,
        grossWeight: lossGrossWeight,
        netWeight: lossNetWeight,
        fineWeight: actualLossFineWeight,
        movementType: 'KARIGAR_LOSS',
        referenceType: 'KARIGAR_MATERIAL_MOVEMENT',
        referenceId: lossMovement.id,
        performedByUserId: scope.userId ?? null,
        reason: 'LOSS_FROM_KARIGAR',
        notes: reason,
      },
    })
    await tx.karigarMaterialMovement.update({
      where: { id: lossMovement.id },
      data: { inventoryLedgerId: inventoryLedger.id },
    })
    const record = await tx.artisanWastageRecord.create({
      data: {
        idempotencyKey,
        companyId: scope.companyId,
        branchId: issue.branchId,
        karigarId: issue.karigarId,
        issueMovementId: issue.id,
        jobCardId: issue.jobCardId,
        manufacturingOrderId: issue.manufacturingOrderId,
        expectedMaterialWeight: issue.grossWeight,
        returnedMaterialWeight: returnedGrossWeight,
        actualLossWeight: lossGrossWeight,
        allowableLossWeight: legacyAllowance.allowedWeight,
        excessLossWeight: legacyAllowance.excessWeight,
        issueFineWeight: issue.fineWeight,
        returnedFineWeight,
        recoverableScrapFineWeight,
        actualLossFineWeight,
        allowableLossFineWeight,
        excessLossFineWeight,
        approvalStatus: excessLossFineWeight.greaterThan(0) ? 'PENDING' : 'APPROVED',
        reason,
        createdByUserId: scope.userId ?? null,
        approvedByUserId: excessLossFineWeight.isZero() ? scope.userId ?? null : null,
        approvedAt: excessLossFineWeight.isZero() ? now : null,
      },
      include,
    })
    await tx.karigarAuditLog.create({
      data: {
        companyId: scope.companyId,
        branchId: issue.branchId,
        karigarId: issue.karigarId,
        actorUserId: scope.userId ?? null,
        action: 'WASTAGE_RECORDED',
        after: record,
      },
    })
    return record
  }

  async listWastageRecords(scope: KarigarScope) {
    return prisma.artisanWastageRecord.findMany({
      where: { companyId: scope.companyId, ...branchWhere(scope.branchId) },
      include: {
        karigar: true,
        issueMovement: { include: { product: true, jobCard: true, manufacturingOrder: true } },
        jobCard: true,
        manufacturingOrder: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async wastageDashboard(scope: KarigarScope) {
    const movementScope = { companyId: scope.companyId, ...branchWhere(scope.branchId) }
    const recordScope = { companyId: scope.companyId, ...branchWhere(scope.branchId) }
    const [issues, returns, losses, totals, pendingReviews, recovery] = await prisma.$transaction([
      prisma.karigarMaterialMovement.aggregate({
        where: { ...movementScope, movementType: 'ISSUE' },
        _sum: { fineWeight: true },
      }),
      prisma.karigarMaterialMovement.aggregate({
        where: {
          ...movementScope,
          movementType: 'RETURN',
          OR: [{ reference: null }, { reference: { not: { startsWith: 'WASTAGE-RECOVERY-' } } }],
        },
        _sum: { fineWeight: true },
      }),
      prisma.karigarMaterialMovement.aggregate({
        where: { ...movementScope, movementType: 'LOSS' },
        _sum: { fineWeight: true },
      }),
      prisma.artisanWastageRecord.aggregate({
        where: recordScope,
        _sum: {
          actualLossFineWeight: true,
          allowableLossFineWeight: true,
          excessLossFineWeight: true,
        },
      }),
      prisma.artisanWastageRecord.count({
        where: { ...recordScope, approvalStatus: 'PENDING' },
      }),
      prisma.artisanWastageRecord.aggregate({
        where: { ...recordScope, approvalStatus: 'RECOVERY_REQUIRED' },
        _sum: { excessLossFineWeight: true, recoveredFineWeight: true },
      }),
    ])
    const issued = issues._sum.fineWeight ?? new Prisma.Decimal(0)
    const returned = returns._sum.fineWeight ?? new Prisma.Decimal(0)
    const lost = losses._sum.fineWeight ?? new Prisma.Decimal(0)
    const recoveryDue = recovery._sum.excessLossFineWeight ?? new Prisma.Decimal(0)
    const recovered = recovery._sum.recoveredFineWeight ?? new Prisma.Decimal(0)
    return {
      materialInCustodyFineWeight: Prisma.Decimal.max(issued.sub(returned).sub(lost), 0).toNumber(),
      actualWastageFineWeight: (totals._sum.actualLossFineWeight ?? new Prisma.Decimal(0)).toNumber(),
      allowedWastageFineWeight: (totals._sum.allowableLossFineWeight ?? new Prisma.Decimal(0)).toNumber(),
      excessWastageFineWeight: (totals._sum.excessLossFineWeight ?? new Prisma.Decimal(0)).toNumber(),
      pendingReviews,
      recoveryOutstandingFineWeight: Prisma.Decimal.max(recoveryDue.sub(recovered), 0).toNumber(),
    }
  }

  async recordWastage(scope: KarigarScope, dto: { idempotencyKey: string; issueMovementId: string; reason: string }) {
    try {
      const prior = await prisma.artisanWastageRecord.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      })
      if (prior) {
        if (prior.companyId !== scope.companyId || (scope.branchId && prior.branchId !== scope.branchId)) {
          throw new ConflictError('Idempotency key is already in use.')
        }
        assertPayloadMatches(prior as unknown as Record<string, unknown>, dto, ['issueMovementId', 'reason'])
        return prisma.artisanWastageRecord.findUniqueOrThrow({
          where: { id: prior.id },
          include: {
            karigar: true,
            issueMovement: { include: { product: true, jobCard: true, manufacturingOrder: true } },
            jobCard: true,
            manufacturingOrder: true,
          },
        })
      }
      const record = await prisma.$transaction(tx =>
        this.createWastageRecordTx(tx, scope, dto.issueMovementId, dto.reason, dto.idempotencyKey, false),
      )
      if (!record) throw new BadRequestError('There is no outstanding material loss to reconcile.')
      return record
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const prior = await prisma.artisanWastageRecord.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        })
        if (prior?.companyId === scope.companyId && (!scope.branchId || prior.branchId === scope.branchId)) {
          assertPayloadMatches(prior as unknown as Record<string, unknown>, dto, ['issueMovementId', 'reason'])
          return prisma.artisanWastageRecord.findUniqueOrThrow({
            where: { id: prior.id },
            include: {
              karigar: true,
              issueMovement: { include: { product: true, jobCard: true, manufacturingOrder: true } },
              jobCard: true,
              manufacturingOrder: true,
            },
          })
        }
        throw new ConflictError('Wastage has already been reconciled for this material issue.')
      }
      throw error
    }
  }

  async approveWastage(scope: KarigarScope, id: string, status: 'APPROVED' | 'REJECTED', reason: string) {
    return prisma.$transaction(async tx => {
      const current = await tx.artisanWastageRecord.findFirst({
        where: { id, companyId: scope.companyId, approvalStatus: 'PENDING', ...branchWhere(scope.branchId) },
      })
      if (!current) throw new NotFoundError('Pending wastage record was not found.')
      const nextStatus = status === 'APPROVED' && (current.excessLossFineWeight ?? current.excessLossWeight).greaterThan(0)
        ? 'RECOVERY_REQUIRED'
        : status
      const update = await tx.artisanWastageRecord.updateMany({
        where: { id, companyId: scope.companyId, approvalStatus: 'PENDING', ...branchWhere(scope.branchId) },
        data: { approvalStatus: nextStatus, reviewReason: reason, approvedByUserId: scope.userId ?? null, approvedAt: new Date() },
      })
      if (!update.count) throw new NotFoundError('Pending wastage record was not found.')
      await tx.karigarAuditLog.create({
        data: { companyId: scope.companyId, branchId: current.branchId, karigarId: current.karigarId,
          actorUserId: scope.userId ?? null, action: `WASTAGE_${status}`, after: { id, reason, status: nextStatus } },
      })
      return tx.artisanWastageRecord.findUniqueOrThrow({
        where: { id },
        include: {
          karigar: true,
          issueMovement: { include: { product: true, jobCard: true, manufacturingOrder: true } },
          jobCard: true,
          manufacturingOrder: true,
        },
      })
    })
  }

  async recoverWastage(scope: KarigarScope, id: string, dto: {
    idempotencyKey: string
    quantity: number
    unit: string
    grossWeight: number
    netWeight: number
    fineWeight: number
    reason: string
  }) {
    return prisma.$transaction(async tx => {
      let current = await tx.artisanWastageRecord.findFirst({
        where: { id, companyId: scope.companyId, ...branchWhere(scope.branchId) },
      })
      if (!current) throw new NotFoundError('Wastage record was not found.')
      await tx.$queryRaw`SELECT "id" FROM "ArtisanWastageRecord" WHERE "id" = ${id} FOR UPDATE`
      current = await tx.artisanWastageRecord.findUniqueOrThrow({ where: { id } })
      if (current.recoveryIdempotencyKey === dto.idempotencyKey && current.approvalStatus === 'RECOVERED') {
        const priorMovement = await tx.karigarMaterialMovement.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        })
        if (!priorMovement || priorMovement.issueMovementId !== current.issueMovementId) {
          throw new ConflictError('Recovery idempotency key is already in use.')
        }
        assertPayloadMatches(priorMovement as unknown as Record<string, unknown>, dto, [
          'quantity', 'unit', 'grossWeight', 'netWeight', 'fineWeight',
        ])
        if (priorMovement.notes !== dto.reason) {
          throw new ConflictError('Idempotency key was already used with different recovery remarks.')
        }
        return tx.artisanWastageRecord.findUniqueOrThrow({
          where: { id },
          include: {
            karigar: true,
            issueMovement: { include: { product: true, jobCard: true, manufacturingOrder: true } },
            jobCard: true,
            manufacturingOrder: true,
          },
        })
      }
      if (current.approvalStatus !== 'RECOVERY_REQUIRED') {
        throw new ConflictError('Only approved wastage awaiting recovery can be marked recovered.')
      }
      const priorMovement = await tx.karigarMaterialMovement.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      })
      if (priorMovement) throw new ConflictError('Recovery idempotency key is already in use.')
      const issue = await tx.karigarMaterialMovement.findFirstOrThrow({
        where: {
          id: current.issueMovementId,
          companyId: scope.companyId,
          movementType: 'ISSUE',
          ...branchWhere(scope.branchId),
        },
        include: { product: true },
      })
      if (dto.unit.toUpperCase() !== issue.unit.toUpperCase()) {
        throw new BadRequestError(`Recovery unit must match the issue unit (${issue.unit}).`)
      }
      if (dto.fineWeight > dto.netWeight || dto.netWeight > dto.grossWeight) {
        throw new BadRequestError('Weights must satisfy fine weight ≤ net weight ≤ gross weight.')
      }
      assertMetalFineWeight(dto.netWeight, dto.fineWeight, issue.product)
      const fineWeight = new Prisma.Decimal(dto.fineWeight)
      const expectedRecovery = current.excessLossFineWeight ?? current.excessLossWeight
      if (!fineWeight.equals(expectedRecovery)) {
        throw new BadRequestError(`Recovered fine weight must equal the approved excess of ${expectedRecovery.toString()} g.`)
      }

      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${scope.companyId}:${issue.warehouseId}:${issue.productId}`}))`
      const balance = await tx.stockBalance.findFirst({
        where: {
          companyId: scope.companyId,
          warehouseId: issue.warehouseId,
          productId: issue.productId,
          locationId: issue.locationId,
        },
      })
      if (balance) {
        await tx.stockBalance.update({
          where: { id: balance.id },
          data: {
            quantityOnHand: { increment: dto.quantity },
            quantityAvailable: { increment: dto.quantity },
            totalGrossWeight: { increment: dto.grossWeight },
            totalNetWeight: { increment: dto.netWeight },
            totalFineWeight: { increment: dto.fineWeight },
            lastMovementAt: new Date(),
          },
        })
      } else {
        await tx.stockBalance.create({
          data: {
            companyId: scope.companyId,
            branchId: issue.branchId,
            warehouseId: issue.warehouseId,
            locationId: issue.locationId,
            productId: issue.productId,
            quantityOnHand: dto.quantity,
            quantityAvailable: dto.quantity,
            totalGrossWeight: dto.grossWeight,
            totalNetWeight: dto.netWeight,
            totalFineWeight: dto.fineWeight,
          },
        })
      }
      if (issue.inventoryItemId) {
        const item = await tx.inventoryItem.findFirstOrThrow({
          where: {
            id: issue.inventoryItemId,
            companyId: scope.companyId,
            productId: issue.productId,
            warehouseId: issue.warehouseId,
            locationId: issue.locationId,
            status: { in: ['IN_PRODUCTION', 'IN_STOCK'] },
          },
        })
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            status: 'IN_STOCK',
            quantity: { increment: dto.quantity },
            grossWeight: { increment: dto.grossWeight },
            netWeight: { increment: dto.netWeight },
            fineWeight: { increment: dto.fineWeight },
          },
        })
      }
      const movement = await tx.karigarMaterialMovement.create({
        data: {
          transactionNumber: newReference('KREC'),
          idempotencyKey: dto.idempotencyKey,
          companyId: scope.companyId,
          branchId: issue.branchId,
          karigarId: issue.karigarId,
          productId: issue.productId,
          warehouseId: issue.warehouseId,
          locationId: issue.locationId,
          inventoryItemId: issue.inventoryItemId,
          issueMovementId: issue.id,
          jobCardId: issue.jobCardId,
          manufacturingOrderId: issue.manufacturingOrderId,
          movementType: 'RETURN',
          quantity: dto.quantity,
          unit: dto.unit,
          grossWeight: dto.grossWeight,
          netWeight: dto.netWeight,
          fineWeight,
          unitCost: issue.unitCost,
          totalCost: issue.unitCost.mul(issue.unit.toUpperCase() === 'GRAM' ? dto.grossWeight : dto.quantity),
          reference: `WASTAGE-RECOVERY-${id}`,
          notes: dto.reason,
          performedByUserId: scope.userId ?? null,
        },
      })
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber: newReference('MOV-KRG'),
          companyId: scope.companyId,
          branchId: issue.branchId,
          destWarehouseId: issue.warehouseId,
          destLocationId: issue.locationId,
          inventoryItemId: issue.inventoryItemId,
          productId: issue.productId,
          quantity: dto.quantity,
          unit: dto.unit,
          grossWeight: dto.grossWeight,
          netWeight: dto.netWeight,
          fineWeight,
          movementType: 'KARIGAR_RETURN',
          referenceType: 'KARIGAR_MATERIAL_MOVEMENT',
          referenceId: movement.id,
          performedByUserId: scope.userId ?? null,
          reason: 'APPROVED_WASTAGE_RECOVERY',
          notes: dto.reason,
        },
      })
      await tx.karigarMaterialMovement.update({
        where: { id: movement.id },
        data: { inventoryLedgerId: ledger.id },
      })
      const recovered = await tx.artisanWastageRecord.update({
        where: { id },
        data: {
          approvalStatus: 'RECOVERED',
          recoveredFineWeight: fineWeight,
          recoveryIdempotencyKey: dto.idempotencyKey,
          recoveryReason: dto.reason,
          recoveredAt: new Date(),
          recoveredByUserId: scope.userId ?? null,
        },
      })
      await tx.karigarAuditLog.create({
        data: {
          companyId: scope.companyId,
          branchId: current.branchId,
          karigarId: current.karigarId,
          actorUserId: scope.userId ?? null,
          action: 'WASTAGE_RECOVERED',
          after: { id, fineWeight, movementId: movement.id, reason: dto.reason },
        },
      })
      return tx.artisanWastageRecord.findUniqueOrThrow({
        where: { id: recovered.id },
        include: {
          karigar: true,
          issueMovement: { include: { product: true, jobCard: true, manufacturingOrder: true } },
          jobCard: true,
          manufacturingOrder: true,
        },
      })
    })
  }

  async listEmployeeCandidates(scope: KarigarScope, search?: string) {
    const where: Prisma.EmployeeWhereInput = {
      companyId: scope.companyId,
      status: 'ACTIVE',
      isKarigar: false,
      ...branchWhere(scope.branchId),
      ...(search ? {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search } },
          { id: { contains: search, mode: 'insensitive' } },
          { department: { name: { contains: search, mode: 'insensitive' } } },
          { designation: { name: { contains: search, mode: 'insensitive' } } },
        ],
      } : {}),
    }
    return prisma.employee.findMany({
      where,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        status: true,
        employmentType: true,
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
      take: 50,
    })
  }

  async assignEmployeeAsKarigar(scope: KarigarScope, employeeId: string, data: { specialization: string; notes?: string }) {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, companyId: scope.companyId, ...branchWhere(scope.branchId) },
    })
    if (!employee) throw new NotFoundError('Employee not found in this company.')

    const updated = await prisma.employee.update({
      where: { id: employeeId },
      data: {
        isKarigar: true,
        specialization: data.specialization || 'Jewellery Artisan',
        ...(data.notes ? { notes: employee.notes ? `${employee.notes}\n${data.notes}` : data.notes } : {}),
      },
      include: {
        jobCards: {
          where: { status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] } },
          select: { id: true, issuedWeight: true, returnedWeight: true },
        },
        department: { select: { name: true } },
        designation: { select: { name: true } },
        salaryStructures: { select: { id: true } },
      },
    })

    return this.mapEmployeeToItem(updated)
  }

  async removeEmployeeKarigarAssignment(scope: KarigarScope, employeeId: string) {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, companyId: scope.companyId, ...branchWhere(scope.branchId) },
    })
    if (!employee) throw new NotFoundError('Employee not found in this company.')

    await prisma.employee.update({
      where: { id: employeeId },
      data: { isKarigar: false },
    })

    return {
      success: true,
      message: 'Permanent employee removed from manufacturing Karigar assignment. Employee record remains preserved in Employee HR.',
    }
  }
}

export const karigarsRepository = new KarigarsRepository()
