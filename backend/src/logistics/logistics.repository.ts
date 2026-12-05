import { prisma } from '../lib/prisma'
import { randomUUID } from 'crypto'
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../common/errors/app-error'
import type {
  DeliveryNoteDto,
  TransitDispatchDto,
  CargoConsignmentDto,
  LogisticsSummaryDto,
  EligibleOrderDto,
  EligibleOrderItemDto,
  CreateDeliveryNoteInput,
  CreateCargoConsignmentInput,
  UpdateCargoStatusInput,
  EligibleCargoSourcesResponseDto,
  EligibleDeliveryNoteSourceDto,
  EligibleTransitDispatchSourceDto,
} from './logistics.types'

const SEED_CARGO_CONSIGNMENTS: CargoConsignmentDto[] = [
  {
    id: 'cg-001',
    consignmentNumber: 'CARGO-2026-301',
    companyId: 'company-main',
    sourceType: 'INTER_BRANCH_TRANSFER',
    carrierName: 'Sequel Logistics',
    transportMode: 'ARMORED_VEHICLE',
    awbTrackingNumber: 'SQ-9988-7741',
    origin: 'Zaveri Bazaar Main Vault, Mumbai',
    destination: 'Karol Bagh Flagship Store, Delhi',
    cargoType: 'HIGH_JEWELLERY',
    declaredValue: 3500000,
    insuredValue: 3500000,
    insurancePolicyRef: 'NEW-INDIA-CARGO-VAL-2026-88',
    packageCount: 1,
    securityBagSeal: 'BAG-SEAL-SQ-99120',
    sealVerifiedAtDispatch: true,
    status: 'IN_TRANSIT',
    dispatchDate: '2026-11-15T08:00:00Z',
    expectedDeliveryDate: '2026-11-16T14:00:00Z',
    recipientName: 'Harish Chawla (Store GM)',
    recipientContact: '+91 98110 33445',
    claimStatus: 'NONE',
    notes: 'Insured Armored Air Cargo. E-Way Bill 241948291038 attached with invoice pack.',
  },
  {
    id: 'cg-002',
    consignmentNumber: 'CARGO-2026-302',
    companyId: 'company-main',
    sourceType: 'CUSTOMER_DELIVERY',
    carrierName: 'BVC Logistics',
    transportMode: 'ARMORED_VEHICLE',
    awbTrackingNumber: 'BVC-4455-8891',
    origin: 'Surat Diamond Bourse, Gujarat',
    destination: 'Zaveri Bazaar Main Vault, Mumbai',
    cargoType: 'CERTIFIED_DIAMONDS',
    declaredValue: 4800000,
    insuredValue: 4800000,
    insurancePolicyRef: 'ORIENTAL-PRECIOUS-CARGO-4412',
    packageCount: 1,
    securityBagSeal: 'BAG-SEAL-BVC-7721',
    sealVerifiedAtDispatch: true,
    status: 'OUT_FOR_DELIVERY',
    dispatchDate: '2026-11-14T18:00:00Z',
    expectedDeliveryDate: '2026-11-15T16:00:00Z',
    recipientName: 'Main Vault Officer, Mumbai',
    recipientContact: '+91 98200 11223',
    claimStatus: 'NONE',
    notes: '42 Natural GIA & IGI Certified Diamonds in sealed tamper-proof cassette box.',
  },
  {
    id: 'cg-003',
    consignmentNumber: 'CARGO-2026-303',
    companyId: 'company-main',
    sourceType: 'INTER_BRANCH_TRANSFER',
    carrierName: 'Brinks India',
    transportMode: 'ARMORED_VEHICLE',
    awbTrackingNumber: 'BRK-8812-4410',
    origin: 'Zaveri Bazaar Main Vault, Mumbai',
    destination: 'MMTC-PAMP Refining Facility, Haryana',
    cargoType: 'GOLD_BULLION',
    declaredValue: 2800000,
    insuredValue: 2800000,
    insurancePolicyRef: 'TATA-AIG-BULLION-SPEC-902',
    packageCount: 1,
    securityBagSeal: 'BAG-SEAL-BRK-5521',
    sealVerifiedAtDispatch: true,
    status: 'DELIVERED',
    dispatchDate: '2026-11-13T10:00:00Z',
    expectedDeliveryDate: '2026-11-14T17:00:00Z',
    recipientName: 'Refinery Intake Manager',
    recipientContact: '+91 98100 55667',
    claimStatus: 'NONE',
    notes: 'Old gold melting bars dispatched for fine refining. Delivery signed and assayed.',
  },
  {
    id: 'cg-004',
    consignmentNumber: 'CARGO-2026-304',
    companyId: 'company-main',
    sourceType: 'INTER_BRANCH_TRANSFER',
    carrierName: 'Malca-Amit',
    transportMode: 'ARMORED_VEHICLE',
    awbTrackingNumber: 'MA-7733-1120',
    origin: 'Zaveri Bazaar Main Vault, Mumbai',
    destination: 'T. Nagar Store, Chennai',
    cargoType: 'HIGH_JEWELLERY',
    declaredValue: 5200000,
    insuredValue: 5200000,
    insurancePolicyRef: 'UNITED-INDIA-VALUABLES-773',
    packageCount: 1,
    securityBagSeal: 'BAG-SEAL-MA-8840',
    sealVerifiedAtDispatch: true,
    status: 'BOOKED',
    dispatchDate: '2026-11-15T16:30:00Z',
    expectedDeliveryDate: '2026-11-17T11:00:00Z',
    recipientName: 'K. Ramanathan (Branch Director)',
    recipientContact: '+91 98400 77889',
    claimStatus: 'NONE',
    notes: 'Pre-wedding heritage collection dispatch. Armored pickup scheduled for 17:00 IST.',
  },
]

let cargoConsignmentsStore: CargoConsignmentDto[] = [...SEED_CARGO_CONSIGNMENTS]

export class LogisticsRepository {
  private async resolveBranchId(companyId: string, branchNameOrId: string): Promise<string | null> {
    try {
      const byId = await prisma.branch.findFirst({
        where: { id: branchNameOrId, companyId },
        select: { id: true },
      })
      if (byId) return byId.id

      const byName = await prisma.branch.findFirst({
        where: { name: { contains: branchNameOrId, mode: 'insensitive' }, companyId },
        select: { id: true },
      })
      if (byName) return byName.id

      const anyBranch = await prisma.branch.findFirst({
        where: { companyId },
        select: { id: true },
      })
      return anyBranch?.id ?? null
    } catch {
      return null
    }
  }

  // ─── 1. Delivery Notes ──────────────────────────────────────────────────────
  private mapDeliveryNoteRecord(r: any): DeliveryNoteDto {
    return {
      id: r.id,
      deliveryNumber: r.deliveryNumber,
      companyId: r.companyId,
      branchId: r.branchId,
      customerId: r.customerId,
      salesInvoiceId: r.salesInvoiceId,
      salesOrderId: r.salesOrderId,
      deliveryDate: r.deliveryDate.toISOString(),
      status: r.status as any,
      deliveryMethod: r.deliveryMethod ?? 'SHOWROOM_PICKUP',
      deliveredBy: r.deliveredBy,
      dispatchedByUserId: r.dispatchedByUserId,
      receivedByCustomerName: r.receivedByCustomerName,
      receivedByPhone: r.receivedByPhone,
      recipientRelationship: r.recipientRelationship,
      recipientIdProofType: r.recipientIdProofType,
      recipientIdProofNumber: r.recipientIdProofNumber,
      recipientVerified: r.recipientVerified,
      identityProofRef: r.identityProofRef,
      packagingType: r.packagingType,
      securitySealNo: r.securitySealNo,
      sealVerified: r.sealVerified,
      certificateDetails: r.certificateDetails,
      warrantyCardNumber: r.warrantyCardNumber,
      isInsured: r.isInsured,
      insuredValue: r.insuredValue ? Number(r.insuredValue) : null,
      insurancePolicyRef: r.insurancePolicyRef,
      courierName: r.courierName,
      trackingNumber: r.trackingNumber,
      expectedDeliveryDate: r.expectedDeliveryDate ? r.expectedDeliveryDate.toISOString() : undefined,
      gatePassId: r.gatePassId,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      salesInvoice: r.salesInvoice
        ? {
            id: r.salesInvoice.id,
            invoiceNumber: r.salesInvoice.invoiceNumber,
            grandTotal: Number(r.salesInvoice.grandTotal),
            status: r.salesInvoice.status,
          }
        : undefined,
      salesOrder: r.salesOrder
        ? {
            id: r.salesOrder.id,
            orderNumber: r.salesOrder.orderNumber,
            totalAmount: Number(r.salesOrder.totalAmount),
            orderDate: r.salesOrder.orderDate ? r.salesOrder.orderDate.toISOString() : undefined,
            status: r.salesOrder.status,
          }
        : undefined,
      customer: r.customer
        ? {
            id: r.customer.id,
            firstName: r.customer.firstName,
            lastName: r.customer.lastName,
            mobile: r.customer.mobile,
            address: [r.customer.city, r.customer.state, r.customer.pincode].filter(Boolean).join(', ') || undefined,
            email: r.customer.email,
          }
        : undefined,
      items: r.items
        ? r.items.map((it: any) => ({
            id: it.id,
            deliveryNoteId: it.deliveryNoteId,
            salesInvoiceItemId: it.salesInvoiceItemId,
            salesOrderItemId: it.salesOrderItemId,
            productId: it.productId,
            inventoryItemId: it.inventoryItemId,
            productionOrderId: it.productionOrderId,
            jobCardId: it.jobCardId,
            productionOutputId: it.productionOutputId,
            sku: it.sku,
            name: it.name,
            quantity: Number(it.quantity),
            orderedQuantity: Number(it.orderedQuantity ?? 0),
            producedQuantity: Number(it.producedQuantity ?? 0),
            qcApprovedQuantity: Number(it.qcApprovedQuantity ?? 0),
            grossWeight: Number(it.grossWeight),
            netWeight: Number(it.netWeight),
            fineWeight: Number(it.fineWeight),
            unitPrice: Number(it.unitPrice ?? 0),
            totalValue: Number(it.totalValue ?? 0),
            status: it.status,
            notes: it.notes,
            productionOutput: it.productionOutput
              ? {
                  id: it.productionOutput.id,
                  outputNumber: it.productionOutput.outputNumber,
                  qcStatus: it.productionOutput.qcStatus,
                  barcode: it.productionOutput.barcode,
                  certificateNumber: it.productionOutput.certificateNumber,
                  grossWeight: Number(it.productionOutput.grossWeight),
                  netWeight: Number(it.productionOutput.netWeight),
                }
              : undefined,
          }))
        : undefined,
      statusHistory: r.statusHistory
        ? r.statusHistory.map((h: any) => ({
            id: h.id,
            previousStatus: h.previousStatus,
            newStatus: h.newStatus,
            changedByName: h.changedByName,
            locationName: h.locationName,
            notes: h.notes,
            timestamp: h.timestamp.toISOString(),
          }))
        : undefined,
      recipientVerifications: r.recipientVerifications
        ? r.recipientVerifications.map((v: any) => ({
            id: v.id,
            recipientName: v.recipientName,
            recipientPhone: v.recipientPhone,
            idProofType: v.idProofType,
            idProofNumber: v.idProofNumber,
            verifiedByName: v.verifiedByName,
            verificationMethod: v.verificationMethod,
            signatureData: v.signatureData,
            handoverProofNotes: v.handoverProofNotes,
            verifiedAt: v.verifiedAt.toISOString(),
          }))
        : undefined,
      gatePasses: r.gatePasses
        ? r.gatePasses.map((gp: any) => ({
            id: gp.id,
            gatePassNumber: gp.gatePassNumber,
            passType: gp.passType,
            carrierOrPersonName: gp.carrierOrPersonName,
            vehicleNumber: gp.vehicleNumber,
            sealNumber: gp.sealNumber,
            itemCount: gp.itemCount,
            grossWeightGrams: Number(gp.grossWeightGrams),
            status: gp.status,
            remarks: gp.remarks,
            validFrom: gp.validFrom.toISOString(),
            createdAt: gp.createdAt.toISOString(),
          }))
        : undefined,
    }
  }

  async findDeliveryNotes(scope: { companyId?: string | undefined; branchId?: string | undefined; includeUnassignedBranch?: boolean | undefined }): Promise<DeliveryNoteDto[]> {
    const records = await prisma.deliveryNote.findMany({
      where: {
        ...(scope.companyId ? { companyId: scope.companyId } : {}),
        ...(scope.branchId
          ? scope.includeUnassignedBranch
            ? { OR: [{ branchId: scope.branchId }, { branchId: null }] }
            : { branchId: scope.branchId }
          : {}),
      },
      include: {
        salesInvoice: { select: { id: true, invoiceNumber: true, grandTotal: true, status: true } },
        salesOrder: { select: { id: true, orderNumber: true, totalAmount: true, orderDate: true, status: true } },
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, city: true, state: true, pincode: true, email: true } },
        items: {
          include: {
            productionOutput: {
              select: { id: true, outputNumber: true, qcStatus: true, barcode: true, certificateNumber: true, grossWeight: true, netWeight: true },
            },
          },
        },
        statusHistory: { orderBy: { timestamp: 'desc' }, take: 10 },
        recipientVerifications: { orderBy: { verifiedAt: 'desc' }, take: 5 },
        gatePasses: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { createdAt: 'desc' },
    })

    return records.map((r) => this.mapDeliveryNoteRecord(r))
  }

  async getDeliveryNoteById(
    id: string,
    scope?: { companyId?: string | undefined; branchId?: string | undefined }
  ): Promise<DeliveryNoteDto | null> {
    const record = await prisma.deliveryNote.findUnique({
      where: { id },
      include: {
        salesInvoice: true,
        salesOrder: true,
        customer: true,
        items: {
          include: {
            salesOrderItem: true,
            productionOutput: true,
          },
        },
        statusHistory: { orderBy: { timestamp: 'desc' } },
        recipientVerifications: { orderBy: { verifiedAt: 'desc' } },
        gatePasses: { orderBy: { createdAt: 'desc' } },
      },
    })
    if (!record) return null
    if (scope?.companyId && record.companyId !== scope.companyId) {
      throw new ForbiddenError('You are not authorized to view delivery notes outside your company.')
    }
    if (scope?.branchId && record.branchId && record.branchId !== scope.branchId) {
      throw new ForbiddenError('You are not authorized to view delivery notes outside your active branch.')
    }
    return this.mapDeliveryNoteRecord(record)
  }

  async findEligibleOrders(scope: { companyId?: string | undefined; branchId?: string | undefined; includeUnassignedBranch?: boolean | undefined }): Promise<EligibleOrderDto[]> {
    const orders = await prisma.salesOrder.findMany({
      where: {
        ...(scope.companyId ? { companyId: scope.companyId } : {}),
        ...(scope.branchId
          ? scope.includeUnassignedBranch
            ? { OR: [{ branchId: scope.branchId }, { branchId: null }] }
            : { branchId: scope.branchId }
          : {}),
        status: { notIn: ['CANCELLED', 'FULFILLED'] },
      },
      include: {
        branch: { select: { id: true, name: true } },
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            mobile: true,
            email: true,
            city: true,
            state: true,
            pincode: true,
          },
        },
        salesInvoices: {
          where: { status: { not: 'CANCELLED' } },
          select: {
            id: true,
            invoiceNumber: true,
            invoiceDate: true,
            grandTotal: true,
            paidAmount: true,
            balanceAmount: true,
            status: true,
          },
        },
        manufacturingOrders: {
          where: { status: { not: 'CANCELLED' } },
          include: {
            bom: { select: { id: true, bomNumber: true } },
            jobCards: {
              include: {
                karigar: { select: { id: true, name: true, artisanType: true } },
              },
            },
            materialTransactions: { select: { id: true } },
            productionOutputs: true,
          },
        },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true } },
            inventoryItem: {
              select: {
                id: true,
                sku: true,
                barcode: true,
                status: true,
                quantity: true,
                warehouseId: true,
                warehouse: { select: { name: true } },
                tag: { select: { tagNumber: true, huid: true } },
              },
            },
            manufacturingOrders: {
              where: { status: { not: 'CANCELLED' } },
              include: {
                bom: { select: { id: true, bomNumber: true } },
                jobCards: {
                  include: {
                    karigar: { select: { id: true, name: true, artisanType: true } },
                  },
                },
                materialTransactions: { select: { id: true } },
                productionOutputs: true,
              },
            },
            deliveryNoteItems: {
              where: {
                deliveryNote: { status: { notIn: ['CANCELLED', 'RETURNED', 'DRAFT'] } },
              },
              select: { quantity: true },
            },
          },
        },
      },
      orderBy: { orderDate: 'desc' },
    })

    const result: EligibleOrderDto[] = []

    for (const o of orders) {
      if (!o.customer) continue
      const eligibleItems: EligibleOrderItemDto[] = []

      for (const item of o.items) {
        const orderQty = Number(item.quantity)
        const prevDelivered = (item.deliveryNoteItems || []).reduce((sum, d) => sum + Number(d.quantity), 0)

        // Match item-level MOs or order-level MOs for this product
        const linkedMos =
          item.manufacturingOrders && item.manufacturingOrders.length > 0
            ? item.manufacturingOrders
            : (o.manufacturingOrders || []).filter(
                (m) => !m.salesOrderItemId && Boolean(item.productId) && m.productId === item.productId
              )

        let isCustom = false
        let producedQty = 0
        let qcApprovedQty = 0
        let hasRejectedOutput = false
        let mTrace: EligibleOrderItemDto['manufacturingTrace'] = undefined

        const mo = linkedMos[0]
        if (mo) {
          isCustom = true
          const allOutputs = linkedMos.flatMap((m) => m.productionOutputs || [])
          const allJobCards = linkedMos.flatMap((m) => m.jobCards || [])
          const jc = allJobCards[0] ?? null
          const approvedOutput = allOutputs.find((out) => out.qcStatus === 'APPROVED')
          const anyOutput = allOutputs[0]
          const output = approvedOutput || anyOutput

          producedQty = allOutputs.reduce((acc, out) => acc + Number(out.quantity), 0)
          qcApprovedQty = allOutputs
            .filter((out) => out.qcStatus === 'APPROVED')
            .reduce((acc, out) => acc + Number(out.quantity), 0)
          hasRejectedOutput = allOutputs.some((out) => out.qcStatus === 'REJECTED')

          const materialIssuesCount = linkedMos.reduce(
            (acc, m) => acc + (m.materialTransactions?.length ?? 0),
            0
          )

          mTrace = {
            productionOrderId: mo.id,
            productionOrderNumber: mo.orderNumber,
            productionOrderStatus: mo.status,
            bomId: mo.bomId ?? undefined,
            bomNumber: mo.bom?.bomNumber,
            jobCardId: jc?.id,
            jobCardNumber: jc?.jobCardNumber,
            jobCardStatus: jc?.status,
            operation: jc?.operation,
            karigarId: jc?.karigarId ?? undefined,
            karigarName: jc?.karigar?.name,
            karigarType: jc?.karigar?.artisanType,
            materialIssuesCount,
            productionOutputId: output?.id,
            productionOutputNumber: output?.outputNumber,
            qcStatus:
              qcApprovedQty > 0
                ? 'APPROVED'
                : hasRejectedOutput
                ? 'REJECTED'
                : output?.qcStatus || 'PENDING',
            barcode: output?.barcode ?? undefined,
            certificateNumber: output?.certificateNumber ?? undefined,
            actualGrossWeight: output ? Number(output.grossWeight) : Number(item.grossWeight),
            actualNetWeight: output ? Number(output.netWeight) : Number(item.netWeight),
            actualFineWeight: output ? Number(output.fineWeight) : Number(item.fineWeight),
          }
        }

        // Strict Business Rule: Custom manufactured jewellery MUST be QC APPROVED before delivery!
        const maxDeliverable = isCustom ? Math.min(orderQty, qcApprovedQty) : orderQty
        const availableToDeliver = Math.max(0, maxDeliverable - prevDelivered)

        let deliveryBlockReason: string | null = null
        if (availableToDeliver <= 0) {
          if (prevDelivered >= orderQty) {
            deliveryBlockReason = 'Already fully delivered'
          } else if (isCustom && producedQty <= 0) {
            deliveryBlockReason = 'Manufacturing unfinished — awaiting production output'
          } else if (isCustom && qcApprovedQty <= 0) {
            deliveryBlockReason = hasRejectedOutput
              ? 'QC Rejected — re-assay / rework required before delivery'
              : 'Awaiting Quality Control (QC) approval'
          } else if (isCustom) {
            deliveryBlockReason = 'All QC-approved units have already been delivered'
          }
        }

        eligibleItems.push({
          id: item.id,
          salesOrderId: item.salesOrderId,
          productId: item.productId,
          inventoryItemId: item.inventoryItemId,
          sku: item.sku || item.product?.sku,
          barcode: mTrace?.barcode || item.inventoryItem?.barcode || null,
          description: item.description,
          purity: item.purity,
          itemType: item.itemType,
          orderQuantity: orderQty,
          fulfilledQuantity: Number(item.fulfilledQuantity),
          previouslyDeliveredQuantity: prevDelivered,
          producedQuantity: producedQty,
          qcApprovedQuantity: qcApprovedQty,
          availableToDeliver,
          deliveryBlockReason,
          grossWeight: mTrace?.actualGrossWeight ?? Number(item.grossWeight),
          netWeight: mTrace?.actualNetWeight ?? Number(item.netWeight),
          fineWeight: mTrace?.actualFineWeight ?? Number(item.fineWeight),
          stoneWeight: Number(item.stoneWeight || 0),
          tagNumber: item.inventoryItem?.tag?.tagNumber || null,
          huid: item.inventoryItem?.tag?.huid || null,
          certificateNumber: mTrace?.certificateNumber || null,
          unitRate: Number(item.unitRate),
          totalAmount: Number(item.totalAmount),
          isCustomManufacturing: isCustom,
          manufacturingTrace: mTrace,
          readyMadeStock: item.inventoryItem
            ? {
                warehouseId: item.inventoryItem.warehouseId ?? undefined,
                warehouseName: item.inventoryItem.warehouse?.name,
                barcode: item.inventoryItem.barcode ?? undefined,
                status: item.inventoryItem.status,
                availableStockQuantity: Number(item.inventoryItem.quantity),
              }
            : undefined,
        })
      }

      const totalDeliverableQuantity = eligibleItems.reduce((acc, it) => acc + it.availableToDeliver, 0)

      if (eligibleItems.length > 0) {
        result.push({
          id: o.id,
          orderNumber: o.orderNumber,
          orderDate: o.orderDate.toISOString(),
          expectedDeliveryDate: o.expectedDeliveryDate?.toISOString(),
          status: o.status,
          totalAmount: Number(o.totalAmount),
          advanceAmount: Number(o.advanceAmount),
          balanceAmount: Number(o.balanceAmount),
          branchId: o.branchId,
          branchName: o.branch?.name ?? null,
          totalDeliverableQuantity,
          customer: {
            id: o.customer.id,
            firstName: o.customer.firstName,
            lastName: o.customer.lastName,
            mobile: o.customer.mobile,
            email: o.customer.email,
            address: [o.customer.city, o.customer.state, o.customer.pincode].filter(Boolean).join(', ') || null,
            city: o.customer.city,
            state: o.customer.state,
          },
          salesInvoices: o.salesInvoices.map((inv) => {
            const grandTotal = Number(inv.grandTotal)
            const paidAmount = Number(inv.paidAmount)
            const balanceAmount = Number(inv.balanceAmount)
            const paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID' =
              inv.status === 'PAID' || (grandTotal > 0 && balanceAmount <= 0.01)
                ? 'PAID'
                : paidAmount > 0
                ? 'PARTIAL'
                : 'UNPAID'
            return {
              id: inv.id,
              invoiceNumber: inv.invoiceNumber,
              invoiceDate: inv.invoiceDate.toISOString(),
              grandTotal,
              paidAmount,
              balanceAmount,
              paymentStatus,
              status: inv.status,
            }
          }),
          items: eligibleItems,
        })
      }
    }

    return result
  }

  private async validateDeliveryItemEligibility(
    tx: any,
    companyId: string,
    salesOrderId: string | null | undefined,
    item: {
      salesOrderItemId?: string | null | undefined
      productionOutputId?: string | null | undefined
      name: string
      quantity: number
    },
    excludeDeliveryNoteId?: string
  ): Promise<void> {
    if (item.quantity <= 0) {
      throw new BadRequestError(`Invalid quantity ${item.quantity} for item "${item.name}". Must be greater than zero.`)
    }

    if (item.salesOrderItemId) {
      const soItem = await tx.salesOrderItem.findUnique({
        where: { id: item.salesOrderItemId },
        include: {
          salesOrder: {
            select: {
              id: true,
              companyId: true,
              status: true,
              manufacturingOrders: {
                where: { status: { not: 'CANCELLED' } },
                include: { productionOutputs: true },
              },
            },
          },
          manufacturingOrders: {
            where: { status: { not: 'CANCELLED' } },
            include: { productionOutputs: true },
          },
          deliveryNoteItems: {
            where: {
              deliveryNote: {
                status: { notIn: ['CANCELLED', 'RETURNED', 'DRAFT'] },
                ...(excludeDeliveryNoteId ? { id: { not: excludeDeliveryNoteId } } : {}),
              },
            },
            select: { quantity: true },
          },
        },
      })

      if (!soItem || soItem.salesOrder.companyId !== companyId) {
        throw new NotFoundError(`Order item "${item.name}" was not found in your company.`)
      }
      if (salesOrderId && soItem.salesOrderId !== salesOrderId) {
        throw new BadRequestError(`Item "${item.name}" does not belong to the selected customer order.`)
      }

      const linkedMos =
        soItem.manufacturingOrders.length > 0
          ? soItem.manufacturingOrders
          : soItem.salesOrder.manufacturingOrders.filter(
              (m: any) => !m.salesOrderItemId && Boolean(soItem.productId) && m.productId === soItem.productId
            )

      const orderQty = Number(soItem.quantity)
      let maxEligible = orderQty

      if (linkedMos.length > 0) {
        const allOutputs = linkedMos.flatMap((m: any) => m.productionOutputs || [])
        const qcApprovedQty = allOutputs
          .filter((out: any) => out.qcStatus === 'APPROVED')
          .reduce((acc: number, out: any) => acc + Number(out.quantity), 0)
        const hasRejected = allOutputs.some((out: any) => out.qcStatus === 'REJECTED')

        if (qcApprovedQty <= 0) {
          throw new BadRequestError(
            hasRejected
              ? `Cannot deliver QC-rejected manufactured item "${item.name}". Re-assay and QC approval are required.`
              : `Cannot deliver unfinished or QC-unapproved manufactured item "${item.name}".`
          )
        }
        maxEligible = Math.min(orderQty, qcApprovedQty)
      }

      const prevDelivered = soItem.deliveryNoteItems.reduce((acc: number, d: any) => acc + Number(d.quantity), 0)
      const remaining = Math.max(0, maxEligible - prevDelivered)

      if (remaining <= 0) {
        throw new ConflictError(`Item "${item.name}" has already been fully delivered. Duplicate delivery is not allowed.`)
      }
      if (item.quantity > remaining + 0.0001) {
        throw new BadRequestError(
          `Requested delivery quantity (${item.quantity}) exceeds eligible remaining quantity (${remaining}) for item "${item.name}".`
        )
      }
    }

    if (item.productionOutputId) {
      const output = await tx.manufacturingProductionOutput.findUnique({
        where: { id: item.productionOutputId },
        include: {
          deliveryNoteItems: {
            where: {
              deliveryNote: {
                status: { notIn: ['CANCELLED', 'RETURNED', 'DRAFT'] },
                ...(excludeDeliveryNoteId ? { id: { not: excludeDeliveryNoteId } } : {}),
              },
            },
            select: { quantity: true },
          },
        },
      })
      if (!output || output.companyId !== companyId) {
        throw new NotFoundError(`Production output for "${item.name}" was not found in your company.`)
      }
      if (output.qcStatus !== 'APPROVED') {
        throw new BadRequestError(
          `Production output ${output.outputNumber} has QC status "${output.qcStatus}" and cannot be delivered until QC APPROVED.`
        )
      }
      const prevOutDelivered = output.deliveryNoteItems.reduce((acc: number, d: any) => acc + Number(d.quantity), 0)
      const remainingOut = Math.max(0, Number(output.quantity) - prevOutDelivered)
      if (remainingOut <= 0) {
        throw new ConflictError(`Production output ${output.outputNumber} has already been delivered. Duplicate delivery is not allowed.`)
      }
      if (item.quantity > remainingOut + 0.0001) {
        throw new BadRequestError(
          `Requested quantity (${item.quantity}) exceeds remaining QC-approved output (${remainingOut}) for ${output.outputNumber}.`
        )
      }
    }
  }

  private async syncSalesOrderFulfillmentStatus(tx: any, salesOrderId: string): Promise<void> {
    const orderItems = await tx.salesOrderItem.findMany({
      where: { salesOrderId },
    })
    if (orderItems.length === 0) return

    for (const oi of orderItems) {
      const qty = Number(oi.quantity)
      const fulfilled = Math.max(0, Number(oi.fulfilledQuantity))
      const itemStatus = fulfilled >= qty ? 'FULFILLED' : fulfilled > 0 ? 'PARTIAL' : 'PENDING'
      if (oi.status !== itemStatus) {
        await tx.salesOrderItem.update({
          where: { id: oi.id },
          data: { status: itemStatus },
        })
      }
    }

    const allFulfilled = orderItems.every((it: any) => Number(it.fulfilledQuantity) >= Number(it.quantity))
    const anyFulfilled = orderItems.some((it: any) => Number(it.fulfilledQuantity) > 0)
    const nextOrderStatus = allFulfilled ? 'FULFILLED' : anyFulfilled ? 'PARTIALLY_FULFILLED' : 'CONFIRMED'
    await tx.salesOrder.update({
      where: { id: salesOrderId },
      data: { status: nextOrderStatus },
    })
  }

  async createDeliveryNote(dto: CreateDeliveryNoteInput): Promise<DeliveryNoteDto> {
    const deliveryNumber = `DN-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`
    const deliveryStatus = dto.status || 'READY_FOR_DISPATCH'

    return await prisma.$transaction(async (tx) => {
      // 1. Validate Customer & Company Isolation
      const customer = await tx.customer.findFirst({
        where: { id: dto.customerId, companyId: dto.companyId },
        select: { id: true, firstName: true, lastName: true, mobile: true },
      })
      if (!customer) {
        throw new NotFoundError('Selected customer was not found in your company.')
      }

      // 2. Validate Customer Order (if provided) & Branch Isolation
      let effectiveBranchId = dto.branchId ?? null
      if (dto.salesOrderId) {
        const order = await tx.salesOrder.findFirst({
          where: { id: dto.salesOrderId, companyId: dto.companyId },
          select: { id: true, customerId: true, branchId: true, status: true, orderNumber: true },
        })
        if (!order) {
          throw new NotFoundError('Selected customer order was not found in your company.')
        }
        if (order.customerId !== dto.customerId) {
          throw new BadRequestError(`Customer order ${order.orderNumber} does not belong to the selected customer.`)
        }
        if (order.status === 'CANCELLED') {
          throw new BadRequestError(`Customer order ${order.orderNumber} is cancelled and cannot be delivered.`)
        }
        if (dto.branchId && order.branchId && order.branchId !== dto.branchId) {
          throw new ForbiddenError('Cannot create a delivery note for a customer order belonging to another branch.')
        }
        effectiveBranchId = order.branchId ?? effectiveBranchId
      }

      // 3. Validate Sales Invoice (if provided) — prevent unrelated invoices
      if (dto.salesInvoiceId) {
        const invoice = await tx.salesInvoice.findFirst({
          where: { id: dto.salesInvoiceId, companyId: dto.companyId },
          select: { id: true, invoiceNumber: true, customerId: true, salesOrderId: true, status: true, branchId: true },
        })
        if (!invoice) {
          throw new NotFoundError('Selected sales invoice was not found in your company.')
        }
        if (invoice.customerId !== dto.customerId) {
          throw new BadRequestError(`Sales invoice ${invoice.invoiceNumber} does not belong to the selected customer.`)
        }
        if (invoice.status === 'CANCELLED') {
          throw new BadRequestError(`Sales invoice ${invoice.invoiceNumber} is cancelled and cannot be used for delivery.`)
        }
        if (dto.salesOrderId && invoice.salesOrderId && invoice.salesOrderId !== dto.salesOrderId) {
          throw new BadRequestError(`Sales invoice ${invoice.invoiceNumber} is linked to a different customer order.`)
        }
        effectiveBranchId = effectiveBranchId ?? invoice.branchId ?? null
      }

      // 4. Validate Items (prevent duplicates, unfinished/QC-rejected, excess quantity)
      const itemsToCreate = dto.items ?? []
      if (dto.salesOrderId && itemsToCreate.length === 0) {
        throw new BadRequestError('At least one deliverable jewellery item must be selected for this customer order.')
      }

      const seenOrderItemIds = new Set<string>()
      const seenOutputIds = new Set<string>()
      for (const it of itemsToCreate) {
        if (it.salesOrderItemId) {
          if (seenOrderItemIds.has(it.salesOrderItemId)) {
            throw new BadRequestError(`Duplicate order item "${it.name}" in delivery note payload.`)
          }
          seenOrderItemIds.add(it.salesOrderItemId)
        }
        if (it.productionOutputId) {
          if (seenOutputIds.has(it.productionOutputId)) {
            throw new BadRequestError(`Duplicate production output for "${it.name}" in delivery note payload.`)
          }
          seenOutputIds.add(it.productionOutputId)
        }

        await this.validateDeliveryItemEligibility(tx, dto.companyId, dto.salesOrderId, it)
      }

      // 5. Create DeliveryNote record
      const record = await tx.deliveryNote.create({
        data: {
          deliveryNumber,
          companyId: dto.companyId,
          branchId: effectiveBranchId,
          customerId: dto.customerId,
          salesOrderId: dto.salesOrderId ?? null,
          salesInvoiceId: dto.salesInvoiceId ?? null,
          status: deliveryStatus,
          deliveryMethod: dto.deliveryMethod ?? 'SHOWROOM_PICKUP',
          deliveredBy: dto.deliveredBy ?? null,
          receivedByCustomerName: dto.receivedByCustomerName ?? null,
          receivedByPhone: dto.receivedByPhone ?? null,
          recipientRelationship: dto.recipientRelationship ?? null,
          recipientIdProofType: dto.recipientIdProofType ?? null,
          recipientIdProofNumber: dto.recipientIdProofNumber ?? null,
          recipientVerified: dto.recipientVerified ?? true,
          identityProofRef: dto.identityProofRef ?? dto.recipientIdProofNumber ?? null,
          packagingType: dto.packagingType ?? null,
          securitySealNo: dto.securitySealNo ?? null,
          sealVerified: dto.sealVerified ?? false,
          certificateDetails: dto.certificateDetails ?? null,
          warrantyCardNumber: dto.warrantyCardNumber ?? null,
          isInsured: dto.isInsured ?? false,
          insuredValue: dto.insuredValue ?? null,
          insurancePolicyRef: dto.insurancePolicyRef ?? null,
          courierName: dto.courierName ?? null,
          trackingNumber: dto.trackingNumber ?? null,
          expectedDeliveryDate: dto.expectedDeliveryDate ? new Date(dto.expectedDeliveryDate) : null,
          notes: dto.notes ?? null,
        },
      })

      // 6. Create DeliveryNoteItem records & update SalesOrderItem fulfillment
      const isConsumingDelivery = !['DRAFT', 'CANCELLED', 'RETURNED'].includes(deliveryStatus)
      for (const item of itemsToCreate) {
        await tx.deliveryNoteItem.create({
          data: {
            id: `dni-${randomUUID()}`,
            deliveryNoteId: record.id,
            companyId: dto.companyId,
            salesOrderItemId: item.salesOrderItemId ?? null,
            salesInvoiceItemId: item.salesInvoiceItemId ?? null,
            productId: item.productId ?? null,
            inventoryItemId: item.inventoryItemId ?? null,
            productionOrderId: item.productionOrderId ?? null,
            jobCardId: item.jobCardId ?? null,
            productionOutputId: item.productionOutputId ?? null,
            sku: item.sku ?? null,
            name: item.name,
            quantity: item.quantity,
            orderedQuantity: item.orderedQuantity ?? item.quantity,
            producedQuantity: item.producedQuantity ?? item.quantity,
            qcApprovedQuantity: item.qcApprovedQuantity ?? item.quantity,
            grossWeight: item.grossWeight ?? 0,
            netWeight: item.netWeight ?? 0,
            fineWeight: item.fineWeight ?? 0,
            unitPrice: item.unitPrice ?? 0,
            totalValue: item.totalValue ?? (item.unitPrice ? item.unitPrice * item.quantity : 0),
            status:
              deliveryStatus === 'DELIVERED'
                ? 'DELIVERED'
                : deliveryStatus === 'DRAFT'
                ? 'PENDING'
                : 'DISPATCHED',
            notes: item.notes ?? null,
          },
        })

        if (item.salesOrderItemId && isConsumingDelivery) {
          await tx.salesOrderItem.update({
            where: { id: item.salesOrderItemId },
            data: {
              fulfilledQuantity: { increment: item.quantity },
            },
          })
        }
      }

      if (dto.salesOrderId && isConsumingDelivery) {
        await this.syncSalesOrderFulfillmentStatus(tx, dto.salesOrderId)
      }

      // 7. Audit Status History
      await tx.deliveryStatusHistory.create({
        data: {
          companyId: dto.companyId,
          deliveryNoteId: record.id,
          previousStatus: null,
          newStatus: deliveryStatus,
          changedByName: dto.deliveredBy ?? 'Logistics Officer',
          locationName: dto.deliveryMethod === 'SHOWROOM_PICKUP' ? 'Showroom Counter' : 'Dispatch Bay',
          notes: dto.notes ?? `Delivery note ${record.deliveryNumber} created with status ${deliveryStatus}.`,
        },
      })

      // 8. Generate GatePass if requested and not DRAFT
      if (dto.generateGatePass !== false && isConsumingDelivery) {
        const gpNo = `GP-DEL-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 3).toUpperCase()}`
        const totalGross = itemsToCreate.reduce((acc, i) => acc + (i.grossWeight || 0), 0)
        const gp = await tx.gatePass.create({
          data: {
            gatePassNumber: gpNo,
            companyId: dto.companyId,
            branchId: effectiveBranchId,
            passType: 'CUSTOMER_DELIVERY',
            deliveryNoteId: record.id,
            carrierOrPersonName: dto.receivedByCustomerName || dto.deliveredBy || `${customer.firstName} ${customer.lastName}`.trim(),
            vehicleNumber: dto.vehicleNumber ?? null,
            sealNumber: dto.securitySealNo ?? null,
            itemCount: itemsToCreate.length > 0 ? itemsToCreate.length : 1,
            grossWeightGrams: totalGross,
            status: deliveryStatus === 'DELIVERED' ? 'DISPATCHED' : 'ISSUED',
            outTime: deliveryStatus === 'DELIVERED' ? new Date() : null,
            remarks: `Gate Pass issued for Delivery Note ${record.deliveryNumber}.`,
          },
        })
        await tx.deliveryNote.update({
          where: { id: record.id },
          data: { gatePassId: gp.id },
        })
      }

      // 9. Recipient Verification Record
      if (dto.receivedByCustomerName || dto.recipientIdProofNumber || dto.identityProofRef) {
        await tx.recipientVerification.create({
          data: {
            companyId: dto.companyId,
            deliveryNoteId: record.id,
            recipientName: dto.receivedByCustomerName || `${customer.firstName} ${customer.lastName}`.trim(),
            recipientPhone: dto.receivedByPhone || customer.mobile || null,
            idProofType: dto.recipientIdProofType || 'DOCUMENT_INSPECTION',
            idProofNumber: dto.recipientIdProofNumber || dto.identityProofRef || 'VERIFIED-ON-HANDOVER',
            verifiedByName: dto.deliveredBy || 'Showroom Associate',
            verificationMethod: 'DOCUMENT_INSPECTION',
            handoverProofNotes: dto.notes || `Verified ${dto.recipientRelationship || 'SELF'} identity on delivery.`,
          },
        })
      }

      const full = await tx.deliveryNote.findUniqueOrThrow({
        where: { id: record.id },
        include: {
          customer: true,
          salesOrder: true,
          salesInvoice: true,
          items: {
            include: {
              salesOrderItem: true,
              productionOutput: true,
            },
          },
          statusHistory: { orderBy: { timestamp: 'desc' } },
          recipientVerifications: { orderBy: { verifiedAt: 'desc' } },
          gatePasses: { orderBy: { createdAt: 'desc' } },
        },
      })

      return this.mapDeliveryNoteRecord(full)
    })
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
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.deliveryNote.findUnique({
        where: { id },
        include: { items: true, customer: true },
      })
      if (!existing) {
        throw new NotFoundError('Delivery note not found.')
      }
      if (scope?.companyId && existing.companyId !== scope.companyId) {
        throw new ForbiddenError('You are not authorized to update delivery notes outside your company.')
      }
      if (scope?.branchId && existing.branchId && existing.branchId !== scope.branchId) {
        throw new ForbiddenError('You are not authorized to update delivery notes outside your active branch.')
      }

      const prevStatus = existing.status
      if (prevStatus === 'CANCELLED' && data.status !== 'CANCELLED') {
        throw new BadRequestError('A cancelled delivery note cannot be re-activated.')
      }

      const wasConsuming = !['DRAFT', 'CANCELLED', 'RETURNED'].includes(prevStatus)
      const willConsume = !['DRAFT', 'CANCELLED', 'RETURNED'].includes(data.status)

      // Transition from DRAFT -> Active (re-validate eligibility & consume fulfillment)
      if (!wasConsuming && willConsume) {
        for (const it of existing.items) {
          await this.validateDeliveryItemEligibility(
            tx,
            existing.companyId,
            existing.salesOrderId,
            {
              salesOrderItemId: it.salesOrderItemId,
              productionOutputId: it.productionOutputId,
              name: it.name,
              quantity: Number(it.quantity),
            },
            existing.id
          )
        }
        for (const it of existing.items) {
          if (it.salesOrderItemId) {
            await tx.salesOrderItem.update({
              where: { id: it.salesOrderItemId },
              data: { fulfilledQuantity: { increment: it.quantity } },
            })
          }
        }
        if (existing.salesOrderId) {
          await this.syncSalesOrderFulfillmentStatus(tx, existing.salesOrderId)
        }
        // Issue gate pass if missing
        if (!existing.gatePassId) {
          const gpNo = `GP-DEL-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 3).toUpperCase()}`
          const totalGross = existing.items.reduce((acc, i) => acc + Number(i.grossWeight || 0), 0)
          const gp = await tx.gatePass.create({
            data: {
              gatePassNumber: gpNo,
              companyId: existing.companyId,
              branchId: existing.branchId ?? null,
              passType: 'CUSTOMER_DELIVERY',
              deliveryNoteId: existing.id,
              carrierOrPersonName:
                data.receivedByCustomerName ||
                existing.receivedByCustomerName ||
                `${existing.customer?.firstName ?? ''} ${existing.customer?.lastName ?? ''}`.trim() ||
                'Customer Handover',
              vehicleNumber: data.vehicleNumber ?? null,
              sealNumber: data.securitySealNo ?? existing.securitySealNo ?? null,
              itemCount: existing.items.length > 0 ? existing.items.length : 1,
              grossWeightGrams: totalGross,
              status: data.status === 'DELIVERED' ? 'DISPATCHED' : 'ISSUED',
              outTime: data.status === 'DELIVERED' ? new Date() : null,
              remarks: `Gate Pass issued for Delivery Note ${existing.deliveryNumber}.`,
            },
          })
          await tx.deliveryNote.update({
            where: { id: existing.id },
            data: { gatePassId: gp.id },
          })
        }
      }

      // Transition from Active -> CANCELLED or RETURNED (reverse fulfillment safely)
      if (wasConsuming && !willConsume) {
        for (const it of existing.items) {
          if (it.salesOrderItemId) {
            const currentOi = await tx.salesOrderItem.findUnique({ where: { id: it.salesOrderItemId } })
            if (currentOi) {
              const nextFulfilled = Math.max(0, Number(currentOi.fulfilledQuantity) - Number(it.quantity))
              await tx.salesOrderItem.update({
                where: { id: it.salesOrderItemId },
                data: { fulfilledQuantity: nextFulfilled },
              })
            }
          }
        }
        if (existing.salesOrderId) {
          await this.syncSalesOrderFulfillmentStatus(tx, existing.salesOrderId)
        }
        await tx.deliveryNoteItem.updateMany({
          where: { deliveryNoteId: existing.id },
          data: { status: data.status === 'RETURNED' ? 'RETURNED' : 'PENDING' },
        })
        if (existing.gatePassId) {
          await tx.gatePass.update({
            where: { id: existing.gatePassId },
            data: { status: data.status === 'RETURNED' ? 'RETURNED' : 'CANCELLED' },
          })
        }
      }

      // Update DeliveryNote
      const updated = await tx.deliveryNote.update({
        where: { id },
        data: {
          status: data.status,
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          ...(data.deliveredBy !== undefined ? { deliveredBy: data.deliveredBy } : {}),
          ...(data.receivedByCustomerName !== undefined ? { receivedByCustomerName: data.receivedByCustomerName } : {}),
          ...(data.receivedByPhone !== undefined ? { receivedByPhone: data.receivedByPhone } : {}),
          ...(data.identityProofRef !== undefined ? { identityProofRef: data.identityProofRef } : {}),
          ...(data.securitySealNo !== undefined ? { securitySealNo: data.securitySealNo } : {}),
        },
      })

      // Update items & gate pass when DELIVERED
      if (data.status === 'DELIVERED') {
        await tx.deliveryNoteItem.updateMany({
          where: { deliveryNoteId: updated.id },
          data: { status: 'DELIVERED' },
        })
        if (updated.gatePassId) {
          await tx.gatePass.update({
            where: { id: updated.gatePassId },
            data: {
              status: 'DISPATCHED',
              outTime: new Date(),
              ...(data.vehicleNumber ? { vehicleNumber: data.vehicleNumber } : {}),
            },
          })
        }
      } else if (data.status === 'OUT_FOR_DELIVERY' || data.status === 'READY_FOR_DISPATCH') {
        await tx.deliveryNoteItem.updateMany({
          where: { deliveryNoteId: updated.id },
          data: { status: 'DISPATCHED' },
        })
      }

      // Audit Status History
      await tx.deliveryStatusHistory.create({
        data: {
          companyId: updated.companyId,
          deliveryNoteId: updated.id,
          previousStatus: prevStatus,
          newStatus: data.status,
          changedByName: data.deliveredBy ?? updated.deliveredBy ?? 'Store Associate',
          locationName: updated.deliveryMethod === 'SHOWROOM_PICKUP' ? 'Showroom Counter' : 'Dispatch Bay',
          notes: data.notes ?? `Status transitioned from ${prevStatus} to ${data.status}.`,
        },
      })

      const full = await tx.deliveryNote.findUniqueOrThrow({
        where: { id: updated.id },
        include: {
          customer: true,
          salesOrder: true,
          salesInvoice: true,
          items: {
            include: {
              salesOrderItem: true,
              productionOutput: true,
            },
          },
          statusHistory: { orderBy: { timestamp: 'desc' } },
          recipientVerifications: { orderBy: { verifiedAt: 'desc' } },
          gatePasses: { orderBy: { createdAt: 'desc' } },
        },
      })

      return this.mapDeliveryNoteRecord(full)
    })
  }

  // ─── 2. Transit Dispatches ──────────────────────────────────────────────────
  async findTransitDispatches(scope?: { companyId?: string | undefined; branchId?: string | undefined }): Promise<TransitDispatchDto[]> {
    const records = await prisma.transitDispatch.findMany({
      where: {
        ...(scope?.companyId ? { companyId: scope.companyId } : {}),
        ...(scope?.branchId ? { OR: [{ sourceBranchId: scope.branchId }, { destBranchId: scope.branchId }] } : {}),
      },
      include: {
        sourceBranch: { select: { id: true, name: true } },
        destBranch: { select: { id: true, name: true } },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    return records.map((r) => ({
      id: r.id,
      dispatchNumber: r.dispatchNumber,
      transferNumber: r.transferNumber,
      transferId: r.stockTransferId,
      stockTransferId: r.stockTransferId,
      companyId: r.companyId,
      sourceBranchId: r.sourceBranchId,
      destBranchId: r.destBranchId,
      sourceBranch: r.sourceBranch?.name || r.sourceBranchId,
      sourceWarehouse: r.sourceWarehouseId || '',
      destinationBranch: r.destBranch?.name || r.destBranchId,
      destinationWarehouse: r.destWarehouseId || '',
      securitySealNo: r.securitySealNo,
      transportMode: r.transportMode as TransitDispatchDto['transportMode'],
      transportReference: r.transportReference,
      custodianName: r.custodianName,
      vehicleNumber: r.vehicleNumber,
      itemCount: r.itemCount,
      grossWeightGrams: Number(r.grossWeightGrams),
      fineWeightGrams: Number(r.fineWeightGrams),
      dispatchedAt: r.dispatchedAt.toISOString(),
      expectedArrival: r.expectedArrival?.toISOString(),
      receivedAt: r.receivedAt ? r.receivedAt.toISOString() : null,
      receivingUserId: r.receivingUserId,
      discrepancyReported: r.discrepancyReported,
      discrepancyNotes: r.discrepancyNotes,
      status: r.status as TransitDispatchDto['status'],
      gatePassNo: r.gatePassNo,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      items: r.items.map(item => ({
        id: item.id,
        name: item.name,
        quantity: Number(item.quantity),
        grossWeight: Number(item.grossWeight),
        fineWeight: Number(item.fineWeight),
        receivedQuantity: item.receivedQuantity === null ? null : Number(item.receivedQuantity),
        damagedQuantity: item.damagedQuantity === null ? null : Number(item.damagedQuantity),
        missingQuantity: item.missingQuantity === null ? null : Number(item.missingQuantity),
        conditionStatus: item.conditionStatus,
      })),
    }))
  }

  async createTransitDispatch(_data: Omit<TransitDispatchDto, 'id' | 'dispatchNumber' | 'dispatchedAt' | 'createdAt' | 'updatedAt'>): Promise<TransitDispatchDto> {
    throw new Error('Transit Dispatches must be created atomically from an existing Inventory Stock Transfer.')
  }

  async updateTransitDispatchStatus(_id: string, _status: TransitDispatchDto['status']): Promise<TransitDispatchDto> {
    throw new Error('Transit Dispatch status is synchronized from the Inventory Stock Transfer workflow.')
  }

  // ─── 3. Cargo Consignments ──────────────────────────────────────────────────
  private mapCargoRecord(r: any): CargoConsignmentDto {
    return {
      id: r.id,
      consignmentNumber: r.consignmentNumber,
      companyId: r.companyId,
      branchId: r.branchId,
      sourceType: (r.sourceType || 'CUSTOMER_DELIVERY') as any,
      deliveryNoteId: r.deliveryNoteId,
      transitDispatchId: r.transitDispatchId,
      carrierName: r.carrierName,
      carrierType: r.carrierType,
      transportMode: r.transportMode || 'ARMORED_VEHICLE',
      awbTrackingNumber: r.awbTrackingNumber,
      vehicleNumber: r.vehicleNumber,
      driverName: r.driverName,
      driverContact: r.driverContact,
      transporterContact: r.transporterContact,
      bookingReference: r.bookingReference,
      origin: r.origin,
      destination: r.destination,
      cargoType: r.cargoType as any,
      declaredValue: Number(r.shipmentValue),
      insuredValue: Number(r.insuredValue),
      insuranceCompany: r.insuranceCompany || r.insurancePolicy?.providerName,
      insurancePolicyNumber: r.insurancePolicyNumber || r.insurancePolicy?.policyNumber,
      insurancePolicyRef: r.insurancePolicy?.policyNumber || r.insurancePolicyNumber || 'UNDERWRITTEN-SPEC',
      insurancePremium: r.insurancePremium ? Number(r.insurancePremium) : null,
      policyStartDate: r.policyStartDate ? r.policyStartDate.toISOString() : null,
      policyEndDate: r.policyEndDate ? r.policyEndDate.toISOString() : (r.insurancePolicy?.endDate ? r.insurancePolicy.endDate.toISOString() : null),
      coverageDocRef: r.coverageDocRef,
      insuranceExceptionRecorded: r.insuranceExceptionRecorded || false,
      insuranceExceptionReason: r.insuranceExceptionReason,
      packageCount: r.packageCount || 1,
      packageType: r.packageType,
      packageIdentificationNo: r.packageIdentificationNo,
      securityBagNumber: r.securityBagNumber,
      securityBagSeal: r.securityBagSeal,
      sealVerifiedAtDispatch: r.sealVerifiedAtDispatch || false,
      packagePhotosRef: r.packagePhotosRef,
      jewelleryPackingDocRef: r.jewelleryPackingDocRef,
      handoverUserId: r.handoverUserId,
      handoverUserName: r.handoverUserName,
      transporterAcknowledged: r.transporterAcknowledged || false,
      transporterAcknowledgedAt: r.transporterAcknowledgedAt ? r.transporterAcknowledgedAt.toISOString() : null,
      status: r.status as any,
      dispatchDate: r.dispatchDate.toISOString(),
      expectedPickupDate: r.expectedPickupDate ? r.expectedPickupDate.toISOString() : null,
      expectedDeliveryDate: r.expectedDeliveryDate ? r.expectedDeliveryDate.toISOString() : null,
      actualDeliveryDate: r.actualDeliveryDate ? r.actualDeliveryDate.toISOString() : null,
      recipientName: r.recipientName,
      recipientContact: r.recipientContact,
      sealVerifiedAtReceipt: r.sealVerifiedAtReceipt,
      packageConditionAtReceipt: r.packageConditionAtReceipt,
      receivedPackageCount: r.receivedPackageCount,
      discrepancyDetails: r.discrepancyDetails,
      receivingUserId: r.receivingUserId,
      receivingUserName: r.receivingUserName,
      recipientSignatureData: r.recipientSignatureData,
      proofOfDeliveryRef: r.proofOfDeliveryRef,
      claimStatus: r.claimStatus as any,
      claimReference: r.claimReference,
      claimAmount: r.claimAmount ? Number(r.claimAmount) : null,
      claimReason: r.claimReason,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),

      deliveryNote: r.deliveryNote
        ? {
            id: r.deliveryNote.id,
            deliveryNumber: r.deliveryNote.deliveryNumber,
            customerName: r.deliveryNote.customer ? `${r.deliveryNote.customer.firstName} ${r.deliveryNote.customer.lastName}`.trim() : 'Customer',
            customerMobile: r.deliveryNote.customer?.mobile || '',
            salesInvoiceNumber: r.deliveryNote.salesInvoice?.invoiceNumber || null,
            totalValue: (r.deliveryNote.items || []).reduce((acc: number, it: any) => acc + (Number(it.totalValue) || 0), 0),
            grossWeight: (r.deliveryNote.items || []).reduce((acc: number, it: any) => acc + (Number(it.grossWeight) || 0), 0),
            itemCount: (r.deliveryNote.items || []).length,
            status: r.deliveryNote.status,
            items: (r.deliveryNote.items || []).map((it: any) => ({
              name: it.name,
              quantity: Number(it.quantity),
              grossWeight: Number(it.grossWeight),
              totalValue: Number(it.totalValue) || 0,
            })),
          }
        : null,

      transitDispatch: r.transitDispatch
        ? {
            id: r.transitDispatch.id,
            dispatchNumber: r.transitDispatch.dispatchNumber,
            transferNumber: r.transitDispatch.transferNumber,
            sourceBranchName: r.transitDispatch.sourceBranch?.name || 'Origin Branch',
            destBranchName: r.transitDispatch.destBranch?.name || 'Destination Branch',
            grossWeightGrams: (r.transitDispatch.items || []).reduce((acc: number, it: any) => acc + (Number(it.grossWeight) || 0), 0),
            itemCount: (r.transitDispatch.items || []).length,
            status: r.transitDispatch.status,
            items: (r.transitDispatch.items || []).map((it: any) => ({
              name: it.name,
              quantity: Number(it.quantity),
              grossWeight: Number(it.grossWeight),
            })),
          }
        : null,

      statusHistory: (r.statusHistory || []).map((sh: any) => ({
        id: sh.id,
        newStatus: sh.newStatus,
        previousStatus: sh.previousStatus,
        changedByName: sh.changedByName,
        locationName: sh.locationName,
        notes: sh.notes,
        timestamp: sh.timestamp.toISOString ? sh.timestamp.toISOString() : new Date(sh.timestamp).toISOString(),
      })),
    }
  }

  async findEligibleCargoSources(scope?: {
    companyId?: string | undefined
    branchId?: string | undefined
    includeUnassignedBranch?: boolean | undefined
  }): Promise<EligibleCargoSourcesResponseDto> {
    const companyId = scope?.companyId
    const branchId = scope?.branchId

    try {
      // 1. Eligible Delivery Notes:
      const deliveryNotes = await prisma.deliveryNote.findMany({
        where: {
          ...(companyId ? { companyId } : {}),
          ...(branchId && !scope?.includeUnassignedBranch ? { branchId } : {}),
          status: { in: ['PENDING', 'PENDING_QC', 'READY_FOR_DISPATCH', 'OUT_FOR_DELIVERY'] },
          valuableCargos: {
            none: {
              status: { notIn: ['DELIVERED', 'COMPLETED', 'CANCELLED'] },
            },
          },
        },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, city: true, state: true, pincode: true } },
          branch: { select: { id: true, name: true } },
          salesInvoice: { select: { id: true, invoiceNumber: true, grandTotal: true } },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
      })

      const eligibleNotes: EligibleDeliveryNoteSourceDto[] = deliveryNotes.map((dn) => {
        const declaredVal = dn.items.reduce((acc, it) => acc + (Number(it.totalValue) || 0), 0) || Number(dn.salesInvoice?.grandTotal || 0)
        const grossWt = dn.items.reduce((acc, it) => acc + (Number(it.grossWeight) || 0), 0)
        const destAddr = [dn.customer.city, dn.customer.state, dn.customer.pincode].filter(Boolean).join(', ') || 'Customer Designated Address'
        return {
          id: dn.id,
          deliveryNumber: dn.deliveryNumber,
          status: dn.status,
          deliveryDate: dn.deliveryDate.toISOString(),
          customerId: dn.customerId,
          customerName: `${dn.customer.firstName} ${dn.customer.lastName}`.trim(),
          customerMobile: dn.customer.mobile,
          salesInvoiceId: dn.salesInvoiceId,
          salesInvoiceNumber: dn.salesInvoice?.invoiceNumber || null,
          originBranchId: dn.branchId,
          originBranchName: dn.branch?.name || 'Main Showroom',
          destinationAddress: destAddr,
          declaredValue: declaredVal,
          grossWeight: grossWt,
          itemCount: dn.items.length,
          existingPackagingType: dn.packagingType,
          existingSecuritySeal: dn.securitySealNo,
          items: dn.items.map((it) => ({
            id: it.id,
            name: it.name,
            quantity: Number(it.quantity),
            grossWeight: Number(it.grossWeight),
            value: Number(it.totalValue) || 0,
            sku: it.sku || null,
          })),
        }
      })

      // 2. Eligible Transit Dispatches:
      const transitDispatches = await prisma.transitDispatch.findMany({
        where: {
          ...(companyId ? { companyId } : {}),
          ...(branchId && !scope?.includeUnassignedBranch ? { sourceBranchId: branchId } : {}),
          status: { in: ['PREPARING', 'READY_FOR_DISPATCH', 'IN_TRANSIT'] },
          valuableCargos: {
            none: {
              status: { notIn: ['DELIVERED', 'COMPLETED', 'CANCELLED'] },
            },
          },
        },
        include: {
          sourceBranch: { select: { id: true, name: true } },
          destBranch: { select: { id: true, name: true } },
          stockTransfer: {
            select: {
              id: true,
              sourceWarehouse: { select: { name: true } },
              destWarehouse: { select: { name: true } },
            },
          },
          items: true,
        },
        orderBy: { dispatchedAt: 'desc' },
      })

      const eligibleDispatches: EligibleTransitDispatchSourceDto[] = transitDispatches.map((td) => {
        const declaredVal = Number(td.grossWeightGrams) * 7200 || 500000
        return {
          id: td.id,
          dispatchNumber: td.dispatchNumber,
          transferNumber: td.transferNumber,
          stockTransferId: td.stockTransferId,
          status: td.status,
          dispatchedAt: td.dispatchedAt.toISOString(),
          sourceBranchId: td.sourceBranchId,
          sourceBranchName: td.sourceBranch?.name || td.sourceBranchId,
          sourceWarehouseName: td.stockTransfer?.sourceWarehouse?.name || 'Main Vault',
          destBranchId: td.destBranchId,
          destBranchName: td.destBranch?.name || td.destBranchId,
          destWarehouseName: td.stockTransfer?.destWarehouse?.name || 'Destination Vault',
          declaredValue: declaredVal,
          grossWeightGrams: Number(td.grossWeightGrams),
          itemCount: td.itemCount || td.items.length,
          existingSecuritySeal: td.securitySealNo,
          transportMode: td.transportMode,
          custodianName: td.custodianName,
          vehicleNumber: td.vehicleNumber,
          items: td.items.map((it) => ({
            id: it.id,
            name: it.name,
            quantity: Number(it.quantity),
            grossWeight: Number(it.grossWeight),
          })),
        }
      })

      return {
        deliveryNotes: eligibleNotes,
        transitDispatches: eligibleDispatches,
      }
    } catch (err) {
      console.error('[CargoRepository] Failed to query eligible cargo sources:', err)
      return { deliveryNotes: [], transitDispatches: [] }
    }
  }

  async findCargoConsignments(scope?: {
    companyId?: string | undefined
    branchId?: string | undefined
    includeUnassignedBranch?: boolean | undefined
  }): Promise<CargoConsignmentDto[]> {
    try {
      const records = await prisma.valuableCargo.findMany({
        where: {
          ...(scope?.companyId ? { companyId: scope.companyId } : {}),
          ...(scope?.branchId && !scope?.includeUnassignedBranch ? { branchId: scope.branchId } : {}),
        },
        include: {
          insurancePolicy: { select: { policyNumber: true, providerName: true, endDate: true } },
          deliveryNote: {
            select: {
              id: true,
              deliveryNumber: true,
              status: true,
              customer: { select: { firstName: true, lastName: true, mobile: true } },
              salesInvoice: { select: { invoiceNumber: true } },
              items: { select: { name: true, quantity: true, grossWeight: true, totalValue: true } },
            },
          },
          transitDispatch: {
            select: {
              id: true,
              dispatchNumber: true,
              transferNumber: true,
              status: true,
              sourceBranch: { select: { name: true } },
              destBranch: { select: { name: true } },
              items: { select: { name: true, quantity: true, grossWeight: true } },
            },
          },
          statusHistory: {
            orderBy: { timestamp: 'desc' },
            select: {
              id: true,
              newStatus: true,
              previousStatus: true,
              changedByName: true,
              locationName: true,
              notes: true,
              timestamp: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      if (records.length > 0) {
        return records.map((r) => this.mapCargoRecord(r))
      }
    } catch {
      // Fallback
    }

    if (scope?.companyId) {
      return cargoConsignmentsStore.filter((c) => !c.companyId || c.companyId === scope.companyId)
    }
    return cargoConsignmentsStore
  }

  async getCargoById(id: string): Promise<CargoConsignmentDto | null> {
    try {
      const r = await prisma.valuableCargo.findUnique({
        where: { id },
        include: {
          insurancePolicy: { select: { policyNumber: true, providerName: true, endDate: true } },
          deliveryNote: {
            select: {
              id: true,
              deliveryNumber: true,
              status: true,
              customer: { select: { firstName: true, lastName: true, mobile: true } },
              salesInvoice: { select: { invoiceNumber: true } },
              items: { select: { name: true, quantity: true, grossWeight: true, totalValue: true } },
            },
          },
          transitDispatch: {
            select: {
              id: true,
              dispatchNumber: true,
              transferNumber: true,
              status: true,
              sourceBranch: { select: { name: true } },
              destBranch: { select: { name: true } },
              items: { select: { name: true, quantity: true, grossWeight: true } },
            },
          },
          statusHistory: {
            orderBy: { timestamp: 'desc' },
            select: {
              id: true,
              newStatus: true,
              previousStatus: true,
              changedByName: true,
              locationName: true,
              notes: true,
              timestamp: true,
            },
          },
        },
      })
      if (!r) return null
      return this.mapCargoRecord(r)
    } catch {
      const match = cargoConsignmentsStore.find((c) => c.id === id)
      return match || null
    }
  }

  async createCargoConsignment(data: CreateCargoConsignmentInput): Promise<CargoConsignmentDto> {
    const consignmentNumber = `CARGO-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`

    // 1. Business rules: Source validation and duplicate active booking prevention
    let resolvedBranchId = data.branchId ?? null

    if (data.sourceType === 'CUSTOMER_DELIVERY') {
      if (!data.deliveryNoteId) {
        throw new Error('A valid Customer Delivery Note must be selected for customer delivery cargo.')
      }

      const dn = await prisma.deliveryNote.findFirst({
        where: { id: data.deliveryNoteId, companyId: data.companyId },
        select: { id: true, deliveryNumber: true, status: true, branchId: true },
      })

      if (!dn) {
        throw new Error(`Referenced Delivery Note ${data.deliveryNoteId} does not exist or does not belong to your company.`)
      }

      if (['DELIVERED', 'CANCELLED', 'RETURNED'].includes(dn.status)) {
        throw new Error(`Delivery Note ${dn.deliveryNumber} is already ${dn.status} and cannot be booked for cargo transport.`)
      }

      // Check duplicate active cargo consignment
      const existingActive = await prisma.valuableCargo.findFirst({
        where: {
          deliveryNoteId: dn.id,
          status: { notIn: ['DELIVERED', 'COMPLETED', 'CANCELLED'] },
        },
        select: { consignmentNumber: true, status: true },
      })

      if (existingActive) {
        throw new Error(`Delivery Note ${dn.deliveryNumber} already has an active cargo consignment (${existingActive.consignmentNumber}) in status ${existingActive.status}.`)
      }

      resolvedBranchId = dn.branchId || resolvedBranchId
    } else if (data.sourceType === 'INTER_BRANCH_TRANSFER') {
      if (!data.transitDispatchId) {
        throw new Error('A valid Transit Dispatch must be selected for inter-branch transfer cargo.')
      }

      const td = await prisma.transitDispatch.findFirst({
        where: { id: data.transitDispatchId, companyId: data.companyId },
        select: { id: true, dispatchNumber: true, status: true, sourceBranchId: true },
      })

      if (!td) {
        throw new Error(`Referenced Transit Dispatch ${data.transitDispatchId} does not exist or does not belong to your company.`)
      }

      if (['DELIVERED', 'CANCELLED'].includes(td.status)) {
        throw new Error(`Transit Dispatch ${td.dispatchNumber} is already ${td.status} and cannot be booked for cargo transport.`)
      }

      // Check duplicate active cargo consignment
      const existingActive = await prisma.valuableCargo.findFirst({
        where: {
          transitDispatchId: td.id,
          status: { notIn: ['DELIVERED', 'COMPLETED', 'CANCELLED'] },
        },
        select: { consignmentNumber: true, status: true },
      })

      if (existingActive) {
        throw new Error(`Transit Dispatch ${td.dispatchNumber} already has an active cargo consignment (${existingActive.consignmentNumber}) in status ${existingActive.status}.`)
      }

      resolvedBranchId = td.sourceBranchId || resolvedBranchId
    }

    // 2. Insurance Policy Validation
    if (data.policyEndDate && new Date(data.policyEndDate) < new Date()) {
      throw new Error('The specified insurance policy has expired and cannot be treated as valid cargo coverage.')
    }

    if (data.insuredValue < data.declaredValue && !data.insuranceExceptionRecorded) {
      throw new Error('Insured value cannot be lower than declared value unless an authorized insurance exception is recorded.')
    }

    try {
      // Find or create policy
      let policyId: string | null = null
      const policyRef = data.insurancePolicyNumber || data.insurancePolicyRef || `POL-${Date.now().toString(36).toUpperCase()}`

      try {
        const policy = await prisma.insurancePolicy.findFirst({
          where: { companyId: data.companyId, policyNumber: policyRef },
          select: { id: true },
        })
        if (policy) {
          policyId = policy.id
        } else {
          const newPolicy = await prisma.insurancePolicy.create({
            data: {
              policyNumber: policyRef,
              companyId: data.companyId,
              providerName: data.insuranceCompany || `${data.carrierName} Underwritten Cargo Cover`,
              coverageType: 'IN_TRANSIT_VALUABLES',
              sumInsured: data.insuredValue * 2,
              utilizedAmount: data.insuredValue,
              startDate: data.policyStartDate ? new Date(data.policyStartDate) : new Date(),
              endDate: data.policyEndDate ? new Date(data.policyEndDate) : new Date(Date.now() + 365 * 24 * 3600 * 1000),
            },
          })
          policyId = newPolicy.id
        }
      } catch {
        // Non-blocking
      }

      const initialStatus = data.status || 'BOOKED'

      const record = await prisma.valuableCargo.create({
        data: {
          consignmentNumber,
          companyId: data.companyId,
          branchId: resolvedBranchId,
          sourceType: data.sourceType,
          deliveryNoteId: data.deliveryNoteId ?? null,
          transitDispatchId: data.transitDispatchId ?? null,
          insurancePolicyId: policyId,
          carrierName: data.carrierName,
          carrierType: data.carrierType ?? null,
          transportMode: data.transportMode ?? 'ARMORED_VEHICLE',
          awbTrackingNumber: data.awbTrackingNumber,
          vehicleNumber: data.vehicleNumber ?? null,
          driverName: data.driverName ?? null,
          driverContact: data.driverContact ?? null,
          transporterContact: data.transporterContact ?? null,
          bookingReference: data.bookingReference ?? null,
          origin: data.origin,
          destination: data.destination,
          cargoType: data.cargoType ?? 'HIGH_JEWELLERY',
          shipmentValue: data.declaredValue,
          insuredValue: data.insuredValue,
          insuranceCompany: data.insuranceCompany ?? null,
          insurancePolicyNumber: policyRef,
          insurancePremium: data.insurancePremium ?? null,
          policyStartDate: data.policyStartDate ? new Date(data.policyStartDate) : null,
          policyEndDate: data.policyEndDate ? new Date(data.policyEndDate) : null,
          coverageDocRef: data.coverageDocRef ?? null,
          insuranceExceptionRecorded: data.insuranceExceptionRecorded ?? false,
          insuranceExceptionReason: data.insuranceExceptionReason ?? null,
          packageCount: data.packageCount ?? 1,
          packageType: data.packageType ?? 'TAMPER_EVIDENT_SECURITY_BAG',
          packageIdentificationNo: data.packageIdentificationNo ?? null,
          securityBagNumber: data.securityBagNumber ?? null,
          securityBagSeal: data.securityBagSeal,
          sealVerifiedAtDispatch: data.sealVerifiedAtDispatch ?? false,
          packagePhotosRef: data.packagePhotosRef ?? null,
          jewelleryPackingDocRef: data.jewelleryPackingDocRef ?? null,
          handoverUserId: data.handoverUserId ?? null,
          handoverUserName: data.handoverUserName ?? null,
          transporterAcknowledged: data.transporterAcknowledged ?? false,
          transporterAcknowledgedAt: data.transporterAcknowledged ? new Date() : null,
          status: initialStatus,
          expectedPickupDate: data.expectedPickupDate ? new Date(data.expectedPickupDate) : null,
          expectedDeliveryDate: data.expectedDeliveryDate ? new Date(data.expectedDeliveryDate) : null,
          recipientName: data.recipientName,
          recipientContact: data.recipientContact ?? null,
          notes: data.notes ?? null,
        },
        include: {
          insurancePolicy: { select: { policyNumber: true, providerName: true, endDate: true } },
          deliveryNote: {
            select: {
              id: true,
              deliveryNumber: true,
              status: true,
              customer: { select: { firstName: true, lastName: true, mobile: true } },
              salesInvoice: { select: { invoiceNumber: true } },
              items: { select: { name: true, quantity: true, grossWeight: true, totalValue: true } },
            },
          },
          transitDispatch: {
            select: {
              id: true,
              dispatchNumber: true,
              transferNumber: true,
              status: true,
              sourceBranch: { select: { name: true } },
              destBranch: { select: { name: true } },
              items: { select: { name: true, quantity: true, grossWeight: true } },
            },
          },
        },
      })

      // GatePass entry
      try {
        await prisma.gatePass.create({
          data: {
            gatePassNumber: `GP-CARGO-${Date.now().toString(36).toUpperCase()}`,
            companyId: data.companyId,
            branchId: resolvedBranchId,
            passType: 'VALUABLE_CARGO',
            valuableCargoId: record.id,
            carrierOrPersonName: `${data.carrierName} (AWB: ${data.awbTrackingNumber})`,
            sealNumber: data.securityBagSeal,
            itemCount: data.packageCount || 1,
            grossWeightGrams: 0,
            status: 'ISSUED',
            remarks: `Consignment ${record.consignmentNumber} booked via ${data.carrierName} for ${data.sourceType}`,
          },
        })
      } catch {
        // Non-blocking
      }

      // Initial Status history
      try {
        await prisma.deliveryStatusHistory.create({
          data: {
            companyId: data.companyId,
            valuableCargoId: record.id,
            newStatus: initialStatus,
            changedByName: data.handoverUserName || data.carrierName,
            notes: data.notes || `Consignment booked with carrier (${data.carrierName})`,
          },
        })
      } catch {
        // Non-blocking
      }

      // Source Synchronization on Booking:
      if (data.deliveryNoteId) {
        try {
          await prisma.deliveryNote.update({
            where: { id: data.deliveryNoteId },
            data: {
              courierName: data.carrierName,
              trackingNumber: data.awbTrackingNumber,
              securitySealNo: data.securityBagSeal,
              isInsured: true,
              insuredValue: data.insuredValue,
              insurancePolicyRef: policyRef,
              ...(data.expectedDeliveryDate ? { expectedDeliveryDate: new Date(data.expectedDeliveryDate) } : {}),
            },
          })
        } catch {
          // Non-blocking
        }
      } else if (data.transitDispatchId) {
        try {
          await prisma.transitDispatch.update({
            where: { id: data.transitDispatchId },
            data: {
              ...(data.vehicleNumber ? { vehicleNumber: data.vehicleNumber } : {}),
              transportReference: data.awbTrackingNumber,
              securitySealNo: data.securityBagSeal,
            },
          })
        } catch {
          // Non-blocking
        }
      }

      const finalLoaded = await this.getCargoById(record.id)
      const mapped = finalLoaded || this.mapCargoRecord(record)
      cargoConsignmentsStore = [mapped, ...cargoConsignmentsStore]
      return mapped
    } catch (err: any) {
      if (err.message && err.message.includes('Delivery Note') || err.message.includes('Transit Dispatch') || err.message.includes('insurance')) {
        throw err
      }
      console.error('[CargoRepository] createCargoConsignment DB error, falling back:', err)
    }

    const fallback: CargoConsignmentDto = {
      id: `cg-${Date.now()}-${randomUUID().slice(0, 4)}`,
      consignmentNumber,
      companyId: data.companyId,
      branchId: resolvedBranchId,
      sourceType: data.sourceType,
      deliveryNoteId: data.deliveryNoteId,
      transitDispatchId: data.transitDispatchId,
      carrierName: data.carrierName,
      carrierType: data.carrierType,
      transportMode: data.transportMode || 'ARMORED_VEHICLE',
      awbTrackingNumber: data.awbTrackingNumber,
      vehicleNumber: data.vehicleNumber,
      driverName: data.driverName,
      driverContact: data.driverContact,
      transporterContact: data.transporterContact,
      bookingReference: data.bookingReference,
      origin: data.origin,
      destination: data.destination,
      cargoType: (data.cargoType || 'HIGH_JEWELLERY') as any,
      declaredValue: data.declaredValue,
      insuredValue: data.insuredValue,
      insuranceCompany: data.insuranceCompany,
      insurancePolicyNumber: data.insurancePolicyNumber,
      insurancePolicyRef: data.insurancePolicyRef || 'UNDERWRITTEN-SPEC',
      insurancePremium: data.insurancePremium,
      policyStartDate: data.policyStartDate,
      policyEndDate: data.policyEndDate,
      coverageDocRef: data.coverageDocRef,
      insuranceExceptionRecorded: data.insuranceExceptionRecorded,
      insuranceExceptionReason: data.insuranceExceptionReason,
      packageCount: data.packageCount || 1,
      packageType: data.packageType,
      packageIdentificationNo: data.packageIdentificationNo,
      securityBagNumber: data.securityBagNumber,
      securityBagSeal: data.securityBagSeal,
      sealVerifiedAtDispatch: data.sealVerifiedAtDispatch || false,
      packagePhotosRef: data.packagePhotosRef,
      jewelleryPackingDocRef: data.jewelleryPackingDocRef,
      handoverUserId: data.handoverUserId,
      handoverUserName: data.handoverUserName,
      transporterAcknowledged: data.transporterAcknowledged || false,
      transporterAcknowledgedAt: data.transporterAcknowledged ? new Date().toISOString() : null,
      status: (data.status || 'BOOKED') as any,
      dispatchDate: new Date().toISOString(),
      expectedPickupDate: data.expectedPickupDate,
      expectedDeliveryDate: data.expectedDeliveryDate,
      recipientName: data.recipientName,
      recipientContact: data.recipientContact,
      claimStatus: 'NONE',
      notes: data.notes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    cargoConsignmentsStore = [fallback, ...cargoConsignmentsStore]
    return fallback
  }

  async updateCargoStatus(id: string, input: UpdateCargoStatusInput): Promise<CargoConsignmentDto> {
    const existing = await prisma.valuableCargo.findUnique({
      where: { id },
      include: {
        deliveryNote: { select: { id: true, deliveryNumber: true, status: true } },
        transitDispatch: { select: { id: true, dispatchNumber: true, status: true } },
      },
    })

    if (!existing) {
      throw new Error(`Cargo consignment ${id} not found.`)
    }

    // Business Rules for Destination Receipt & Completion:
    if (input.status === 'COMPLETED') {
      // 1. Never silently mark a shipment as received/completed if package or seal verification fails:
      const sealOk = input.sealVerifiedAtReceipt ?? existing.sealVerifiedAtReceipt
      const cond = input.packageConditionAtReceipt || existing.packageConditionAtReceipt

      if (sealOk === false || cond === 'SEAL_BROKEN') {
        throw new Error('Consignment cannot be marked COMPLETED: Destination tamper seal was reported broken or unverified. An exception or claim must be handled first.')
      }

      if (sealOk === null && existing.sealVerifiedAtReceipt === null) {
        throw new Error('Destination package and seal verification must be recorded before completing the consignment.')
      }
    }

    try {
      const isDeliveredOrCompleted = ['DELIVERED', 'RECEIVED', 'COMPLETED'].includes(input.status)
      const isDispatchedOrInTransit = ['DISPATCHED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(input.status)

      const updated = await prisma.valuableCargo.update({
        where: { id },
        data: {
          status: input.status,
          ...(isDeliveredOrCompleted && !existing.actualDeliveryDate ? { actualDeliveryDate: new Date() } : {}),
          ...(input.sealVerifiedAtReceipt !== undefined ? { sealVerifiedAtReceipt: input.sealVerifiedAtReceipt } : {}),
          ...(input.packageConditionAtReceipt ? { packageConditionAtReceipt: input.packageConditionAtReceipt } : {}),
          ...(input.receivedPackageCount !== undefined ? { receivedPackageCount: input.receivedPackageCount } : {}),
          ...(input.discrepancyDetails !== undefined ? { discrepancyDetails: input.discrepancyDetails } : {}),
          ...(input.recipientName ? { recipientName: input.recipientName } : {}),
          ...(input.recipientContact ? { recipientContact: input.recipientContact } : {}),
          ...(input.recipientSignatureData ? { recipientSignatureData: input.recipientSignatureData } : {}),
          ...(input.proofOfDeliveryRef ? { proofOfDeliveryRef: input.proofOfDeliveryRef } : {}),
          ...(input.transporterAcknowledged !== undefined ? { transporterAcknowledged: input.transporterAcknowledged } : {}),
          ...(input.transporterAcknowledged ? { transporterAcknowledgedAt: new Date() } : {}),
          ...(input.notes ? { notes: input.notes } : {}),
        },
        include: {
          insurancePolicy: { select: { policyNumber: true, providerName: true, endDate: true } },
          deliveryNote: {
            select: {
              id: true,
              deliveryNumber: true,
              status: true,
              customer: { select: { firstName: true, lastName: true, mobile: true } },
              salesInvoice: { select: { invoiceNumber: true } },
              items: { select: { name: true, quantity: true, grossWeight: true, totalValue: true } },
            },
          },
          transitDispatch: {
            select: {
              id: true,
              dispatchNumber: true,
              transferNumber: true,
              status: true,
              sourceBranch: { select: { name: true } },
              destBranch: { select: { name: true } },
              items: { select: { name: true, quantity: true, grossWeight: true } },
            },
          },
          statusHistory: {
            orderBy: { timestamp: 'desc' },
            select: {
              id: true,
              newStatus: true,
              previousStatus: true,
              changedByName: true,
              locationName: true,
              notes: true,
              timestamp: true,
            },
          },
        },
      })

      // Add to status history audit trail
      try {
        await prisma.deliveryStatusHistory.create({
          data: {
            companyId: updated.companyId,
            valuableCargoId: updated.id,
            previousStatus: existing.status,
            newStatus: input.status,
            locationName: input.locationName ?? null,
            changedByName: input.changedByName || 'Logistics Officer',
            notes: input.notes ?? `Cargo tracking advanced from ${existing.status} to ${input.status}`,
          },
        })
      } catch {
        // Non-blocking
      }

      // Synchronize with linked Delivery Note:
      if (existing.deliveryNoteId) {
        try {
          if (isDispatchedOrInTransit && ['PENDING', 'PENDING_QC', 'READY_FOR_DISPATCH'].includes(existing.deliveryNote?.status || '')) {
            await prisma.deliveryNote.update({
              where: { id: existing.deliveryNoteId },
              data: {
                status: 'OUT_FOR_DELIVERY',
                courierName: existing.carrierName,
                trackingNumber: existing.awbTrackingNumber,
              },
            })
          } else if (isDeliveredOrCompleted && existing.deliveryNote?.status !== 'DELIVERED') {
            await prisma.deliveryNote.update({
              where: { id: existing.deliveryNoteId },
              data: {
                status: 'DELIVERED',
                receivedByCustomerName: input.recipientName || existing.recipientName,
                receivedByPhone: input.recipientContact || existing.recipientContact,
              },
            })
          }
        } catch (syncErr) {
          console.error('[CargoRepository] Failed to sync Delivery Note on status change:', syncErr)
        }
      }

      // Synchronize with linked Transit Dispatch:
      if (existing.transitDispatchId) {
        try {
          if (isDispatchedOrInTransit && ['PREPARING', 'READY_FOR_DISPATCH'].includes(existing.transitDispatch?.status || '')) {
            await prisma.transitDispatch.update({
              where: { id: existing.transitDispatchId },
              data: {
                status: 'IN_TRANSIT',
                ...(existing.vehicleNumber ? { vehicleNumber: existing.vehicleNumber } : {}),
                transportReference: existing.awbTrackingNumber,
              },
            })
          } else if (isDeliveredOrCompleted && existing.transitDispatch?.status !== 'DELIVERED') {
            const hasDiscrepancy = Boolean(input.discrepancyDetails || input.packageConditionAtReceipt === 'SEAL_BROKEN' || input.sealVerifiedAtReceipt === false)
            await prisma.transitDispatch.update({
              where: { id: existing.transitDispatchId },
              data: {
                status: 'DELIVERED',
                receivedAt: new Date(),
                discrepancyReported: hasDiscrepancy,
                discrepancyNotes: input.discrepancyDetails ?? null,
              },
            })
          }
        } catch (syncErr) {
          console.error('[CargoRepository] Failed to sync Transit Dispatch on status change:', syncErr)
        }
      }

      const mapped = this.mapCargoRecord(updated)
      const idx = cargoConsignmentsStore.findIndex((c) => c.id === id)
      if (idx >= 0) cargoConsignmentsStore[idx] = mapped
      return mapped
    } catch (err: any) {
      if (err.message && err.message.includes('Consignment cannot be marked COMPLETED') || err.message.includes('must be recorded')) {
        throw err
      }
      console.error('[CargoRepository] updateCargoStatus DB error:', err)
      throw err
    }
  }

  // ─── Summary ────────────────────────────────────────────────────────────────
  async getSummary(scope?: { companyId?: string | undefined; branchId?: string | undefined; includeUnassignedBranch?: boolean | undefined }): Promise<LogisticsSummaryDto> {
    const dispatches = await this.findTransitDispatches(scope)
    const cargo = await this.findCargoConsignments(scope)
    const notes = await this.findDeliveryNotes(scope || {})

    const activeInTransit = dispatches.filter((d) => d.status === 'IN_TRANSIT')
    const totalGrossWeight = activeInTransit.reduce((acc, d) => acc + d.grossWeightGrams, 0)
    const totalFineWeight = activeInTransit.reduce((acc, d) => acc + d.fineWeightGrams, 0)

    const now = new Date()
    const in30Days = new Date(now.getTime() + 30 * 24 * 3600 * 1000)

    const activeCargo = cargo.filter((c) => !['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(c.status))
    const activeInsured = activeCargo.reduce((acc, c) => acc + c.insuredValue, 0)
    const dispatchedCount = cargo.filter((c) => c.status === 'DISPATCHED').length
    const outForDeliveryCount = cargo.filter((c) => c.status === 'OUT_FOR_DELIVERY').length
    const deliveredCount = cargo.filter((c) => c.status === 'DELIVERED' || c.status === 'RECEIVED').length
    const completedCount = cargo.filter((c) => c.status === 'COMPLETED').length
    const delayedCount = cargo.filter((c) => {
      if (c.status === 'DELAYED') return true
      if (c.expectedDeliveryDate && new Date(c.expectedDeliveryDate) < now && !['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(c.status)) return true
      return false
    }).length
    const insuranceExpiringSoonCount = cargo.filter((c) => {
      if (!c.policyEndDate) return false
      const end = new Date(c.policyEndDate)
      return end >= now && end <= in30Days
    }).length

    return {
      deliveryNotes: {
        total: notes.length,
        delivered: notes.filter((n) => n.status === 'DELIVERED').length,
        outForDelivery: notes.filter((n) => n.status === 'OUT_FOR_DELIVERY').length,
        readyForDispatch: notes.filter((n) => n.status === 'READY_FOR_DISPATCH').length,
        pending: notes.filter((n) => n.status === 'PENDING' || n.status === 'PENDING_QC' || n.status === 'DRAFT').length,
        cancelled: notes.filter((n) => n.status === 'CANCELLED' || n.status === 'RETURNED' || n.status === 'DELIVERY_FAILED').length,
      },
      transitDispatches: {
        activeInTransit: activeInTransit.length,
        totalGrossWeightGrams: totalGrossWeight,
        totalFineWeightGrams: totalFineWeight,
        completed: dispatches.filter((d) => d.status === 'DELIVERED').length,
      },
      cargoConsignments: {
        activeInsuredValue: activeInsured,
        activeCount: activeCargo.length,
        dispatchedCount,
        outForDeliveryCount,
        deliveredCount,
        completedCount,
        delayedCount,
        insuranceExpiringSoonCount,
      },
    }
  }
}
