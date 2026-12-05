import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { ConflictError } from '../common/errors/app-error'
import type { SupplierDto, SupplierRecord } from './suppliers.types'

const supplierInclude = {
  company: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
} as const

export class SuppliersRepository {
  async findMany(whereScope: Prisma.SupplierWhereInput, options: { skip?: number | undefined; take?: number | undefined; search?: string | undefined } = {}): Promise<{ records: SupplierRecord[]; total: number }> {
    const where: Prisma.SupplierWhereInput = {
      ...whereScope,
      ...(options.search ? {
        OR: [
          { name: { contains: options.search, mode: 'insensitive' } },
          { phone: { contains: options.search, mode: 'insensitive' } },
          { gstin: { contains: options.search, mode: 'insensitive' } },
        ],
      } : {}),
    }

    const [total, records] = await Promise.all([
      prisma.supplier.count({ where }),
      prisma.supplier.findMany({
        where,
        include: supplierInclude,
        orderBy: { createdAt: 'desc' },
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  async findById(id: string, whereScope: Prisma.SupplierWhereInput = {}): Promise<SupplierRecord | null> {
    return prisma.supplier.findFirst({
      where: { id, ...whereScope },
      include: supplierInclude,
    })
  }

  async create(dto: SupplierDto): Promise<SupplierRecord> {
    const cleanName = dto.name.trim()
    const cleanGstin = dto.gstin?.trim().toUpperCase() || null

    const dupConditions: Prisma.SupplierWhereInput[] = [
      { name: { equals: cleanName, mode: 'insensitive' } },
    ]
    if (cleanGstin) {
      dupConditions.push({ gstin: { equals: cleanGstin, mode: 'insensitive' } })
    }

    const existing = await prisma.supplier.findFirst({
      where: {
        ...(dto.companyId ? { OR: [{ companyId: dto.companyId }, { companyId: null }] } : { companyId: null }),
        AND: [{ OR: dupConditions }],
      },
      select: { id: true, name: true, gstin: true },
    })

    if (existing) {
      throw new ConflictError(
        `Duplicate vendor record: "${existing.name}" already exists${existing.gstin ? ` (GSTIN: ${existing.gstin})` : ''}.`,
        'DUPLICATE_SUPPLIER',
        { existingId: existing.id, existingName: existing.name }
      )
    }

    return prisma.supplier.create({
      data: {
        name: cleanName,
        businessName: dto.businessName?.trim() || null,
        contactPerson: dto.contactPerson?.trim() || null,
        phone: dto.phone.trim(),
        alternatePhone: dto.alternatePhone?.trim() || null,
        email: dto.email?.trim() || null,
        address: dto.address?.trim() || null,
        city: dto.city?.trim() || null,
        state: dto.state?.trim() || null,
        country: dto.country?.trim() || 'India',
        pincode: dto.pincode?.trim() || null,
        gstin: cleanGstin,
        panNo: dto.panNo?.trim().toUpperCase() || null,
        supplierType: dto.supplierType || 'WHOLESALER',
        status: dto.status || 'ACTIVE',
        paymentTerms: dto.paymentTerms?.trim() || null,
        creditLimit: dto.creditLimit !== undefined ? new Prisma.Decimal(dto.creditLimit) : new Prisma.Decimal(0),
        bankDetails: dto.bankDetails ? (dto.bankDetails as Prisma.InputJsonValue) : Prisma.JsonNull,
        notes: dto.notes?.trim() || null,
        companyId: dto.companyId || null,
        branchId: dto.branchId || null,
      },
      include: supplierInclude,
    })
  }

  async update(id: string, dto: Partial<SupplierDto>, whereScope: Prisma.SupplierWhereInput = {}): Promise<SupplierRecord> {
    const existing = await this.findById(id, whereScope)
    if (!existing) {
      throw new Error('NOT_FOUND')
    }

    return prisma.supplier.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.businessName !== undefined ? { businessName: dto.businessName?.trim() || null } : {}),
        ...(dto.contactPerson !== undefined ? { contactPerson: dto.contactPerson?.trim() || null } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.alternatePhone !== undefined ? { alternatePhone: dto.alternatePhone?.trim() || null } : {}),
        ...(dto.email !== undefined ? { email: dto.email?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.city !== undefined ? { city: dto.city?.trim() || null } : {}),
        ...(dto.state !== undefined ? { state: dto.state?.trim() || null } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode?.trim() || null } : {}),
        ...(dto.gstin !== undefined ? { gstin: dto.gstin?.trim().toUpperCase() || null } : {}),
        ...(dto.panNo !== undefined ? { panNo: dto.panNo?.trim().toUpperCase() || null } : {}),
        ...(dto.supplierType !== undefined ? { supplierType: dto.supplierType } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.paymentTerms !== undefined ? { paymentTerms: dto.paymentTerms?.trim() || null } : {}),
        ...(dto.creditLimit !== undefined ? { creditLimit: new Prisma.Decimal(dto.creditLimit) } : {}),
        ...(dto.bankDetails !== undefined ? { bankDetails: dto.bankDetails as Prisma.InputJsonValue } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
      include: supplierInclude,
    })
  }

  // ─── Supplier Ledger ────────────────────────────────────────────────────────
  async findLedger(
    whereScope: Prisma.SupplierLedgerWhereInput = {},
    options: {
      supplierId?: string | undefined
      search?: string | undefined
      skip?: number | undefined
      take?: number | undefined
    } = {}
  ) {
    const where: Prisma.SupplierLedgerWhereInput = {
      ...whereScope,
      ...(options.supplierId ? { supplierId: options.supplierId } : {}),
      ...(options.search
        ? {
            OR: [
              { transactionNumber: { contains: options.search, mode: 'insensitive' } },
              { notes: { contains: options.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const [total, records] = await Promise.all([
      prisma.supplierLedger.count({ where }),
      prisma.supplierLedger.findMany({
        where,
        include: {
          supplier: { select: { id: true, name: true, phone: true, businessName: true, gstin: true } },
        },
        orderBy: { transactionDate: 'desc' },
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  async getLedgerSummary(whereScope: Prisma.SupplierLedgerWhereInput = {}) {
    const companyId = typeof whereScope.companyId === 'string' ? whereScope.companyId : undefined
    const allSuppliers = await prisma.supplier.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
      },
      select: { id: true, name: true, phone: true, businessName: true, status: true },
      orderBy: { name: 'asc' },
    })

    const summaries = await Promise.all(
      allSuppliers.map(async (s) => {
        const lastEntry = await prisma.supplierLedger.findFirst({
          where: { supplierId: s.id, ...whereScope },
          orderBy: { transactionDate: 'desc' },
        })
        const aggregates = await prisma.supplierLedger.aggregate({
          where: { supplierId: s.id, ...whereScope },
          _sum: { debitAmount: true, creditAmount: true },
          _count: { id: true },
        })

        const totalDebit = Number(aggregates._sum.debitAmount || 0)
        const totalCredit = Number(aggregates._sum.creditAmount || 0)
        const currentBalance = lastEntry ? Number(lastEntry.balanceAmount) : totalCredit - totalDebit

        return {
          supplierId: s.id,
          supplierName: s.name,
          businessName: s.businessName,
          phone: s.phone,
          status: s.status,
          totalDebit,
          totalCredit,
          currentBalance,
          transactionCount: aggregates._count.id,
          lastTransactionDate: lastEntry?.transactionDate || null,
        }
      })
    )

    const totalPayable = summaries.reduce((acc, curr) => acc + (curr.currentBalance > 0 ? curr.currentBalance : 0), 0)
    const totalAdvance = summaries.reduce((acc, curr) => acc + (curr.currentBalance < 0 ? Math.abs(curr.currentBalance) : 0), 0)

    return {
      suppliers: summaries,
      totalPayable,
      totalAdvance,
      netBalance: totalPayable - totalAdvance,
    }
  }

  // ─── Vendor Rate Contracts ──────────────────────────────────────────────────
  async findContracts(
    whereScope: Prisma.VendorRateContractWhereInput = {},
    options: {
      supplierId?: string | undefined
      status?: string | undefined
      metalType?: string | undefined
      search?: string | undefined
      skip?: number | undefined
      take?: number | undefined
    } = {}
  ) {
    const where: Prisma.VendorRateContractWhereInput = {
      ...whereScope,
      ...(options.supplierId ? { supplierId: options.supplierId } : {}),
      ...(options.status ? { status: options.status } : {}),
      ...(options.metalType ? { metalType: options.metalType } : {}),
      ...(options.search
        ? {
            OR: [
              { contractNumber: { contains: options.search, mode: 'insensitive' } },
              { title: { contains: options.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const [total, records] = await Promise.all([
      prisma.vendorRateContract.count({ where }),
      prisma.vendorRateContract.findMany({
        where,
        include: {
          supplier: { select: { id: true, name: true, phone: true, businessName: true, gstin: true } },
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  async findContractById(id: string, whereScope: Prisma.VendorRateContractWhereInput = {}) {
    return prisma.vendorRateContract.findFirst({
      where: { id, ...whereScope },
      include: {
        supplier: { select: { id: true, name: true, phone: true, businessName: true, gstin: true } },
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }

  async createContract(dto: any) {
    const count = await prisma.vendorRateContract.count()
    const contractNumber = `VRC-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`

    return prisma.vendorRateContract.create({
      data: {
        contractNumber,
        title: dto.title.trim(),
        metalType: dto.metalType || 'GOLD',
        purity: dto.purity?.trim() || null,
        rateType: dto.rateType || 'FIXED_RATE',
        rateValue: new Prisma.Decimal(dto.rateValue || 0),
        mcPerGram: dto.mcPerGram !== undefined && dto.mcPerGram !== null ? new Prisma.Decimal(dto.mcPerGram) : null,
        wastagePercent: dto.wastagePercent !== undefined && dto.wastagePercent !== null ? new Prisma.Decimal(dto.wastagePercent) : null,
        minOrderQty: dto.minOrderQty !== undefined && dto.minOrderQty !== null ? new Prisma.Decimal(dto.minOrderQty) : null,
        maxOrderQty: dto.maxOrderQty !== undefined && dto.maxOrderQty !== null ? new Prisma.Decimal(dto.maxOrderQty) : null,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        status: dto.status || 'ACTIVE',
        terms: dto.terms?.trim() || null,
        notes: dto.notes?.trim() || null,
        companyId: dto.companyId,
        branchId: dto.branchId || null,
        supplierId: dto.supplierId,
      },
      include: {
        supplier: { select: { id: true, name: true, phone: true, businessName: true, gstin: true } },
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }

  async updateContract(id: string, dto: any, whereScope: Prisma.VendorRateContractWhereInput = {}) {
    const existing = await this.findContractById(id, whereScope)
    if (!existing) {
      throw new Error('NOT_FOUND')
    }

    return prisma.vendorRateContract.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.metalType !== undefined ? { metalType: dto.metalType } : {}),
        ...(dto.purity !== undefined ? { purity: dto.purity?.trim() || null } : {}),
        ...(dto.rateType !== undefined ? { rateType: dto.rateType } : {}),
        ...(dto.rateValue !== undefined ? { rateValue: new Prisma.Decimal(dto.rateValue) } : {}),
        ...(dto.mcPerGram !== undefined ? { mcPerGram: dto.mcPerGram !== null ? new Prisma.Decimal(dto.mcPerGram) : null } : {}),
        ...(dto.wastagePercent !== undefined ? { wastagePercent: dto.wastagePercent !== null ? new Prisma.Decimal(dto.wastagePercent) : null } : {}),
        ...(dto.minOrderQty !== undefined ? { minOrderQty: dto.minOrderQty !== null ? new Prisma.Decimal(dto.minOrderQty) : null } : {}),
        ...(dto.maxOrderQty !== undefined ? { maxOrderQty: dto.maxOrderQty !== null ? new Prisma.Decimal(dto.maxOrderQty) : null } : {}),
        ...(dto.startDate !== undefined ? { startDate: new Date(dto.startDate) } : {}),
        ...(dto.endDate !== undefined ? { endDate: new Date(dto.endDate) } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.terms !== undefined ? { terms: dto.terms?.trim() || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
      include: {
        supplier: { select: { id: true, name: true, phone: true, businessName: true, gstin: true } },
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }
}

export const suppliersRepository = new SuppliersRepository()

