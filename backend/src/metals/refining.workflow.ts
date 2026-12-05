import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { generateSequenceCode } from '../common/utils/sequence'
import { accountingEngine } from '../accounting/accounting-engine.service'
import {
  ALLOWED_REFINING_TARGET_PURITIES,
  type CancelRefiningBatchDto,
  type CloseRefiningBatchDto,
  type CreateRefiningBatchDto,
  type DispatchRefiningBatchDto,
  type PostRefiningAccountingDto,
  type ReceiveRefinedMetalDto,
  type RefiningWorkflowStatus,
  type TransitionRefiningStatusDto,
} from './metals.types'

const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')
const MAX_PCT = new Prisma.Decimal('9999.99')

export function getMetalFinenessFactor(purity: string, metalType: string = 'GOLD'): Prisma.Decimal {
  const upper = (purity || '').toUpperCase().trim()
  if (upper === '999.9') return new Prisma.Decimal('0.9999')
  if (upper === '999.5') return new Prisma.Decimal('0.9995')
  if (upper === '24K' || upper === '999') return new Prisma.Decimal('0.999')
  if (upper === '995') return new Prisma.Decimal('0.995')
  if (upper === '22K' || upper === '916') return new Prisma.Decimal('0.916')
  if (upper === '20K' || upper === '833') return new Prisma.Decimal('0.833')
  if (upper === '18K' || upper === '750') return new Prisma.Decimal('0.750')
  if (upper === '14K' || upper === '585') return new Prisma.Decimal('0.585')
  if (upper === '9K' || upper === '375') return new Prisma.Decimal('0.375')
  if (upper === '950') return new Prisma.Decimal('0.950')
  if (upper === '925') return new Prisma.Decimal('0.925')
  if (upper === '900') return new Prisma.Decimal('0.900')
  if (upper === '850') return new Prisma.Decimal('0.850')
  if (upper === '800') return new Prisma.Decimal('0.800')

  if (upper.includes('%')) {
    const parsed = parseFloat(upper.replace('%', '').trim())
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 100) {
      return new Prisma.Decimal(parsed).div(100)
    }
  }

  const numericMatch = upper.match(/^(\d{3}(?:\.\d{1,2})?)$/)
  if (numericMatch && numericMatch[1]) {
    const val = new Prisma.Decimal(numericMatch[1])
    if (val.gt(0) && val.lte(1000)) {
      return val.div(1000)
    }
  }

  if (metalType.toUpperCase() === 'SILVER') return new Prisma.Decimal('0.999')
  if (metalType.toUpperCase() === 'PLATINUM') return new Prisma.Decimal('0.950')
  return new Prisma.Decimal('0.916')
}

export function computeFineWeight(
  netWeight: Prisma.Decimal.Value,
  purity: string,
  metalType: string = 'GOLD'
): Prisma.Decimal {
  const factor = getMetalFinenessFactor(purity, metalType)
  const net = new Prisma.Decimal(netWeight)
  return Prisma.Decimal.min(net.mul(factor).toDecimalPlaces(4), MAX_WEIGHT)
}

export function inferMetalFromItem(item: {
  itemType?: string | null
  purity?: string | null
  name?: string | null
}): 'GOLD' | 'SILVER' | 'PLATINUM' {
  const upperType = (item.itemType || '').toUpperCase()
  const upperPurity = (item.purity || '').toUpperCase()
  const upperName = (item.name || '').toUpperCase()

  if (
    upperType.includes('SILVER') ||
    ['925', '999', '900', '800'].includes(upperPurity) && upperName.includes('SILVER') ||
    upperPurity === '925' ||
    upperName.includes('SILVER')
  ) {
    return 'SILVER'
  }
  if (
    upperType.includes('PLATINUM') ||
    upperPurity === '950' ||
    upperPurity === '999.5' ||
    upperName.includes('PLATINUM')
  ) {
    return 'PLATINUM'
  }
  return 'GOLD'
}

export function assertValidTargetPurity(metalType: 'GOLD' | 'SILVER' | 'PLATINUM', purity: string) {
  const allowed = ALLOWED_REFINING_TARGET_PURITIES[metalType]
  if (!allowed.includes(purity.trim())) {
    throw new Error(
      `INVALID_PURITY_FOR_METAL: Purity "${purity}" is not valid for ${metalType}. Allowed purities: ${allowed.join(', ')}`
    )
  }
}

async function generateRefBatchNumber(tx: Prisma.TransactionClient, companyId: string) {
  return generateSequenceCode(
    tx,
    companyId,
    'REF',
    6,
    async (code) => Boolean(await tx.metalRefining.findUnique({ where: { refiningNumber: code }, select: { id: true } }))
  )
}

async function generateReturnNumber(tx: Prisma.TransactionClient, companyId: string) {
  return generateSequenceCode(
    tx,
    companyId,
    'RRET',
    6,
    async (code) => Boolean(await tx.metalRefiningReturn.findUnique({ where: { returnNumber: code }, select: { id: true } }))
  )
}

async function generateSku(tx: Prisma.TransactionClient, companyId: string, prefix: string) {
  return generateSequenceCode(
    tx,
    companyId,
    prefix,
    6,
    async (code) => Boolean(await tx.inventoryItem.findUnique({ where: { sku: code }, select: { id: true } }))
  )
}

async function generateMovementNumber(tx: Prisma.TransactionClient, companyId: string, prefix: string) {
  return generateSequenceCode(
    tx,
    companyId,
    prefix,
    6,
    async (code) => Boolean(await tx.inventoryLedger.findUnique({ where: { movementNumber: code }, select: { id: true } }))
  )
}

async function generateMetalLedgerTxNumber(tx: Prisma.TransactionClient, companyId: string) {
  return generateSequenceCode(
    tx,
    companyId,
    'MLREF',
    6,
    async (code) => Boolean(await tx.metalLedgerReference.findUnique({ where: { transactionNumber: code }, select: { id: true } }))
  )
}

async function ensureRefiningTransitVault(
  tx: Prisma.TransactionClient,
  companyId: string,
  branchId?: string | null
) {
  const existing = await tx.warehouse.findFirst({
    where: {
      companyId,
      name: 'Refining Transit Vault',
      status: 'ACTIVE',
    },
    orderBy: { createdAt: 'asc' },
  })
  if (existing) return existing

  return tx.warehouse.create({
    data: {
      companyId,
      branchId: branchId ?? null,
      name: 'Refining Transit Vault',
      description: 'Virtual custody vault tracking precious metal in transit at external refineries.',
      status: 'ACTIVE',
    },
  })
}

async function syncStockBalanceDelta(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string
    branchId?: string | null
    warehouseId: string
    locationId?: string | null
    productId?: string | null
    qtyDelta: number
    grossDelta: Prisma.Decimal
    netDelta: Prisma.Decimal
    fineDelta: Prisma.Decimal
  }
) {
  if (!params.productId) return

  const existing = await tx.stockBalance.findFirst({
    where: {
      warehouseId: params.warehouseId,
      locationId: params.locationId ?? null,
      productId: params.productId,
    },
  })

  if (existing) {
    const newQty = new Prisma.Decimal(existing.quantityOnHand).add(params.qtyDelta)
    const newAvail = new Prisma.Decimal(existing.quantityAvailable).add(params.qtyDelta)
    const newGross = new Prisma.Decimal(existing.totalGrossWeight).add(params.grossDelta)
    const newNet = new Prisma.Decimal(existing.totalNetWeight).add(params.netDelta)
    const newFine = new Prisma.Decimal(existing.totalFineWeight).add(params.fineDelta)
    await tx.stockBalance.update({
      where: { id: existing.id },
      data: {
        quantityOnHand: Prisma.Decimal.max(0, newQty),
        quantityAvailable: Prisma.Decimal.max(0, newAvail),
        totalGrossWeight: Prisma.Decimal.max(0, newGross),
        totalNetWeight: Prisma.Decimal.max(0, newNet),
        totalFineWeight: Prisma.Decimal.max(0, newFine),
        lastMovementAt: new Date(),
      },
    })
  } else if (params.qtyDelta > 0 || params.netDelta.gt(0)) {
    await tx.stockBalance.create({
      data: {
        companyId: params.companyId,
        branchId: params.branchId ?? null,
        warehouseId: params.warehouseId,
        locationId: params.locationId ?? null,
        productId: params.productId,
        quantityOnHand: new Prisma.Decimal(Math.max(0, params.qtyDelta)),
        quantityReserved: new Prisma.Decimal(0),
        quantityAvailable: new Prisma.Decimal(Math.max(0, params.qtyDelta)),
        totalGrossWeight: Prisma.Decimal.max(0, params.grossDelta),
        totalNetWeight: Prisma.Decimal.max(0, params.netDelta),
        totalFineWeight: Prisma.Decimal.max(0, params.fineDelta),
        lastMovementAt: new Date(),
      },
    })
  }
}

async function lockAndValidateInventoryItem(
  tx: Prisma.TransactionClient,
  inventoryItemId: string,
  companyId: string
) {
  // Acquire PostgreSQL row-level FOR UPDATE lock to serialize concurrent dispatches from the same stock lot
  const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "InventoryItem" WHERE id = ${inventoryItemId} AND "companyId" = ${companyId} FOR UPDATE
  `
  if (!lockedRows || lockedRows.length === 0) {
    throw new Error('ITEM_NOT_FOUND: Selected stock item was not found in this company.')
  }

  const item = await tx.inventoryItem.findUnique({
    where: { id: inventoryItemId },
    include: {
      warehouse: { select: { id: true, name: true } },
      location: { select: { id: true, bin: true } },
    },
  })
  if (!item) {
    throw new Error('ITEM_NOT_FOUND: Selected stock item was not found in this company.')
  }
  return item
}

function computeTotalRefiningCost(params: {
  serviceCharge?: number | undefined
  labourCharges?: number | undefined
  transportCharges?: number | undefined
  otherExpenses?: number | undefined
  taxAmount?: number | undefined
  totalRefiningCost?: number | undefined
}): Prisma.Decimal {
  const partsSum = new Prisma.Decimal(params.serviceCharge || 0)
    .add(params.labourCharges || 0)
    .add(params.transportCharges || 0)
    .add(params.otherExpenses || 0)
    .add(params.taxAmount || 0)
  if (partsSum.gt(0)) {
    return partsSum.toDecimalPlaces(2)
  }
  return new Prisma.Decimal(params.totalRefiningCost || 0).toDecimalPlaces(2)
}

async function postRefiningAccountingInTx(
  tx: Prisma.TransactionClient,
  batch: any,
  dto: PostRefiningAccountingDto
) {
  const serviceCharge = new Prisma.Decimal(dto.serviceCharge ?? batch.serviceCharge ?? 0).toDecimalPlaces(2)
  const labourCharges = new Prisma.Decimal(dto.labourCharges ?? batch.labourCharges ?? 0).toDecimalPlaces(2)
  const transportCharges = new Prisma.Decimal(dto.transportCharges ?? batch.transportCharges ?? 0).toDecimalPlaces(2)
  const otherExpenses = new Prisma.Decimal(dto.otherExpenses ?? batch.otherExpenses ?? 0).toDecimalPlaces(2)
  const taxAmount = new Prisma.Decimal(dto.taxAmount ?? batch.taxAmount ?? 0).toDecimalPlaces(2)

  const computedTotal = serviceCharge
    .add(labourCharges)
    .add(transportCharges)
    .add(otherExpenses)
    .add(taxAmount)
  const finalTotal = computedTotal.gt(0)
    ? computedTotal.toDecimalPlaces(2)
    : new Prisma.Decimal(dto.totalRefiningCost ?? batch.totalRefiningCost ?? 0).toDecimalPlaces(2)

  const paymentStatus = dto.paymentStatus ?? batch.paymentStatus ?? 'UNPAID'

  // Update batch expense fields regardless
  await tx.metalRefining.update({
    where: { id: batch.id },
    data: {
      serviceCharge,
      chargeMethod: dto.chargeMethod ?? batch.chargeMethod ?? 'FIXED',
      refiningRate: new Prisma.Decimal(dto.refiningRate ?? batch.refiningRate ?? 0),
      labourCharges,
      transportCharges,
      otherExpenses,
      taxAmount,
      totalRefiningCost: finalTotal,
      vendorInvoiceNumber: dto.vendorInvoiceNumber ?? batch.vendorInvoiceNumber,
      paymentStatus,
      paymentReference: dto.paymentReference ?? batch.paymentReference,
    },
  })

  if (finalTotal.lte(0)) {
    return { alreadyPosted: false, journalEntry: null, supplierLedger: null, totalRefiningCost: 0 }
  }

  if (batch.accountingPosted && batch.journalEntryId) {
    const existingJe = await tx.journalEntry.findUnique({
      where: { id: batch.journalEntryId },
      include: { lines: true },
    })
    const existingSl = batch.supplierLedgerId
      ? await tx.supplierLedger.findUnique({ where: { id: batch.supplierLedgerId } })
      : null
    return {
      alreadyPosted: true,
      journalEntry: existingJe,
      supplierLedger: existingSl,
      totalRefiningCost: finalTotal.toNumber(),
    }
  }

  const lines: Array<{
    accountCode: string
    mappingKey: string
    type: 'DEBIT' | 'CREDIT'
    amount: number
    narration: string
    branchId: string | null
    partyType?: 'SUPPLIER' | 'EXPENSE'
    partyId?: string | null
  }> = []

  const directRefiningCost = serviceCharge.add(labourCharges).add(otherExpenses)
  if (directRefiningCost.gt(0)) {
    lines.push({
      accountCode: '5020',
      mappingKey: 'EXPENSE_KARIGAR_LABOUR',
      type: 'DEBIT',
      amount: directRefiningCost.toNumber(),
      narration: `Refining service & processing charges (${batch.refiningNumber})`,
      branchId: batch.branchId ?? null,
      partyType: 'EXPENSE',
    })
  }

  if (transportCharges.gt(0)) {
    lines.push({
      accountCode: '6055',
      mappingKey: 'EXPENSE_FREIGHT_LOGISTICS',
      type: 'DEBIT',
      amount: transportCharges.toNumber(),
      narration: `Refining secured courier / transport (${batch.refiningNumber})`,
      branchId: batch.branchId ?? null,
      partyType: 'EXPENSE',
    })
  }

  if (taxAmount.gt(0)) {
    lines.push({
      accountCode: '1060',
      mappingKey: 'GST_INPUT_CGST',
      type: 'DEBIT',
      amount: taxAmount.toNumber(),
      narration: `GST Input Tax Credit on refining invoice (${batch.vendorInvoiceNumber || batch.refiningNumber})`,
      branchId: batch.branchId ?? null,
    })
  }

  // Fallback if only totalRefiningCost was specified
  const sumDebits = lines.reduce((acc, l) => acc.add(l.amount), new Prisma.Decimal(0))
  if (sumDebits.lt(finalTotal)) {
    lines.push({
      accountCode: '5020',
      mappingKey: 'EXPENSE_KARIGAR_LABOUR',
      type: 'DEBIT',
      amount: finalTotal.sub(sumDebits).toDecimalPlaces(2).toNumber(),
      narration: `Refining charges (${batch.refiningNumber})`,
      branchId: batch.branchId ?? null,
      partyType: 'EXPENSE',
    })
  }

  // Credit side: Accounts Payable if UNPAID/PARTIAL, Bank if PAID
  if (paymentStatus === 'PAID') {
    lines.push({
      accountCode: '1020',
      mappingKey: 'BANK_DEFAULT',
      type: 'CREDIT',
      amount: finalTotal.toNumber(),
      narration: `Refining settlement paid (${batch.paymentReference || batch.refiningNumber})`,
      branchId: batch.branchId ?? null,
      ...(batch.supplierId ? { partyType: 'SUPPLIER' as const, partyId: batch.supplierId } : {}),
    })
  } else {
    lines.push({
      accountCode: '2010',
      mappingKey: 'AP_SUPPLIERS',
      type: 'CREDIT',
      amount: finalTotal.toNumber(),
      narration: `Refinery payable (${batch.refinerVendorName || 'Refinery'} | Inv: ${batch.vendorInvoiceNumber || batch.refiningNumber})`,
      branchId: batch.branchId ?? null,
      ...(batch.supplierId ? { partyType: 'SUPPLIER' as const, partyId: batch.supplierId } : {}),
    })
  }

  const journalEntry = await accountingEngine.postJournalEntry(
    {
      companyId: batch.companyId,
      branchId: batch.branchId ?? null,
      sourceModule: 'MANUFACTURING',
      sourceTransactionType: 'REFINING_EXPENSE',
      sourceTransactionId: batch.id,
      referenceNo: dto.vendorInvoiceNumber || batch.vendorInvoiceNumber || batch.refiningNumber,
      narration: `Refining Expenses for ${batch.refiningNumber} (${batch.refinerVendorName || 'Refinery'})`,
      lines,
      createdById: dto.userId ?? batch.createdById ?? null,
      metadata: {
        refiningNumber: batch.refiningNumber,
        supplierId: batch.supplierId,
        paymentStatus,
      },
    },
    tx
  )

  let supplierLedger = await tx.supplierLedger.findFirst({
    where: {
      companyId: batch.companyId,
      referenceType: 'METAL_REFINING',
      referenceId: batch.id,
    },
  })

  if (!supplierLedger && batch.supplierId) {
    const lastEntry = await tx.supplierLedger.findFirst({
      where: { companyId: batch.companyId, supplierId: batch.supplierId },
      orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
    })
    const prevBal = lastEntry ? new Prisma.Decimal(lastEntry.balanceAmount) : new Prisma.Decimal(0)
    const creditAmt = finalTotal
    const debitAmt = paymentStatus === 'PAID' ? finalTotal : new Prisma.Decimal(0)
    const newBal = prevBal.add(creditAmt).sub(debitAmt).toDecimalPlaces(2)

    const txnNo = await generateSequenceCode(
      tx,
      batch.companyId,
      'SLG',
      6,
      async (code) => Boolean(await tx.supplierLedger.findUnique({ where: { transactionNumber: code }, select: { id: true } }))
    )

    supplierLedger = await tx.supplierLedger.create({
      data: {
        transactionNumber: txnNo,
        companyId: batch.companyId,
        branchId: batch.branchId ?? null,
        supplierId: batch.supplierId,
        transactionType: 'REFINING_INVOICE',
        referenceType: 'METAL_REFINING',
        referenceId: batch.id,
        transactionDate: new Date(),
        debitAmount: debitAmt,
        creditAmount: creditAmt,
        balanceAmount: newBal,
        notes: `Refining expense invoice ${dto.vendorInvoiceNumber || batch.vendorInvoiceNumber || batch.refiningNumber} (${paymentStatus})`,
      },
    })
  }

  await tx.metalRefining.update({
    where: { id: batch.id },
    data: {
      accountingPosted: true,
      journalEntryId: journalEntry.id,
      supplierLedgerId: supplierLedger?.id ?? null,
    },
  })

  return {
    alreadyPosted: false,
    journalEntry,
    supplierLedger,
    totalRefiningCost: finalTotal.toNumber(),
  }
}

async function executeDispatchInTx(
  tx: Prisma.TransactionClient,
  batch: any,
  dispatchMeta: {
    sealNumber?: string | undefined
    challanNumber?: string | undefined
    courierDetails?: string | undefined
    dispatchedAt?: string | undefined
    dispatchedById?: string | undefined
    dispatchedByName?: string | undefined
    authorizedById?: string | undefined
    authorizedByName?: string | undefined
    dispatchNotes?: string | undefined
    actorId?: string | undefined
    actorName?: string | undefined
  }
) {
  const inputItems = await tx.metalRefiningInputItem.findMany({
    where: { refiningId: batch.id },
    orderBy: { createdAt: 'asc' },
  })
  if (inputItems.length === 0) {
    throw new Error('NO_INPUT_ITEMS: Refining batch has no source stock items selected for dispatch.')
  }

  const transitVault = await ensureRefiningTransitVault(tx, batch.companyId, batch.branchId)
  const dispatchedAt = dispatchMeta.dispatchedAt ? new Date(dispatchMeta.dispatchedAt) : new Date()

  let totalNetDispatched = new Prisma.Decimal(0)
  let totalGrossDispatched = new Prisma.Decimal(0)
  let totalFineDispatched = new Prisma.Decimal(0)

  for (const row of inputItems) {
    const item = await lockAndValidateInventoryItem(tx, row.inventoryItemId, batch.companyId)
    if (item.status !== 'IN_STOCK') {
      throw new Error(
        `ITEM_NOT_AVAILABLE: Stock item ${item.itemCode} is ${item.status} and is no longer eligible for dispatch.`
      )
    }
    if (item.warehouse?.name === 'Refining Transit Vault') {
      throw new Error(`INVALID_SOURCE_VAULT: Stock item ${item.itemCode} is already in Refining Transit Vault.`)
    }

    const availNet = new Prisma.Decimal(item.netWeight || 0)
    const availGross = new Prisma.Decimal(item.grossWeight || 0)
    const availFine = new Prisma.Decimal(item.fineWeight || 0)
    const reqNet = new Prisma.Decimal(row.dispatchedNetWeight)
    const sourceWarehouseId = item.warehouseId
    if (!sourceWarehouseId) {
      throw new Error(`WAREHOUSE_MISSING: Item ${item.itemCode} is missing a source warehouse assignment.`)
    }

    if (reqNet.lte(0)) {
      throw new Error(`INVALID_WEIGHT: Requested dispatch weight for ${item.itemCode} must be greater than zero.`)
    }
    if (reqNet.gt(availNet)) {
      throw new Error(
        `INSUFFICIENT_STOCK: Item ${item.itemCode} has ${availNet.toFixed(4)}g available, but ${reqNet.toFixed(4)}g was requested.`
      )
    }

    const ratio = availNet.gt(0) ? reqNet.div(availNet) : new Prisma.Decimal(1)
    const reqGross = new Prisma.Decimal(row.dispatchedGrossWeight).gt(0)
      ? Prisma.Decimal.min(new Prisma.Decimal(row.dispatchedGrossWeight), availGross)
      : availGross.mul(ratio).toDecimalPlaces(4)
    const reqFine = computeFineWeight(reqNet, item.purity || row.purity, batch.metalType)

    if (reqNet.gte(availNet)) {
      await tx.inventoryItem.update({
        where: { id: item.id },
        data: {
          status: 'REFINED',
          netWeight: new Prisma.Decimal(0),
          grossWeight: new Prisma.Decimal(0),
          fineWeight: new Prisma.Decimal(0),
        },
      })
    } else {
      await tx.inventoryItem.update({
        where: { id: item.id },
        data: {
          netWeight: availNet.sub(reqNet).toDecimalPlaces(4),
          grossWeight: Prisma.Decimal.max(0, availGross.sub(reqGross)).toDecimalPlaces(4),
          fineWeight: Prisma.Decimal.max(0, availFine.sub(reqFine)).toDecimalPlaces(4),
        },
      })
    }

    await syncStockBalanceDelta(tx, {
      companyId: batch.companyId,
      branchId: item.branchId ?? batch.branchId ?? null,
      warehouseId: sourceWarehouseId,
      locationId: item.locationId,
      productId: item.productId,
      qtyDelta: reqNet.gte(availNet) ? -1 : 0,
      grossDelta: reqGross.neg(),
      netDelta: reqNet.neg(),
      fineDelta: reqFine.neg(),
    })

    const moveNoOut = await generateMovementNumber(tx, batch.companyId, 'LEDGER-REF-OUT')
    await tx.inventoryLedger.create({
      data: {
        movementNumber: moveNoOut,
        companyId: batch.companyId,
        branchId: batch.branchId ?? item.branchId ?? null,
        sourceWarehouseId,
        destWarehouseId: transitVault.id,
        inventoryItemId: item.id,
        quantity: new Prisma.Decimal(1),
        unit: 'PIECE',
        grossWeight: reqGross,
        netWeight: reqNet,
        fineWeight: reqFine,
        movementType: 'TRANSFER',
        referenceType: 'STOCK_REFINING',
        referenceId: batch.id,
        reason: `Dispatched to Refinery ${batch.refinerVendorName || ''} (${batch.refiningNumber} / ${item.itemCode})`,
      },
    })

    const metalTxOut = await generateMetalLedgerTxNumber(tx, batch.companyId)
    await tx.metalLedgerReference.create({
      data: {
        transactionNumber: metalTxOut,
        companyId: batch.companyId,
        branchId: batch.branchId ?? item.branchId ?? null,
        transactionType: 'REFINING',
        metalType: batch.metalType,
        purity: item.purity || row.purity,
        debitWeight: reqNet,
        creditWeight: new Prisma.Decimal(0),
        fineWeight: reqFine,
        referenceType: 'METAL_REFINING_DISPATCH',
        referenceId: batch.id,
        warehouseId: sourceWarehouseId,
        notes: `Dispatch Out ${batch.refiningNumber} (${item.itemCode}) -> Transit`,
      },
    })

    totalNetDispatched = totalNetDispatched.add(reqNet)
    totalGrossDispatched = totalGrossDispatched.add(reqGross)
    totalFineDispatched = totalFineDispatched.add(reqFine)
  }

  // Create Transit Custody InventoryItem in Refining Transit Vault
  const transitSku = await generateSku(tx, batch.companyId, 'REFT-SKU')
  const transitItem = await tx.inventoryItem.create({
    data: {
      sku: transitSku,
      itemCode: `REFT-${batch.refiningNumber}`,
      batchLot: batch.refiningNumber,
      name: `In-Refining ${batch.metalType} Transit (${batch.refiningNumber})`,
      itemType: `${batch.metalType}_BULLION`,
      companyId: batch.companyId,
      branchId: batch.branchId ?? null,
      warehouseId: transitVault.id,
      purity: batch.inputPurity,
      grossWeight: totalGrossDispatched.toDecimalPlaces(4),
      netWeight: totalNetDispatched.toDecimalPlaces(4),
      fineWeight: totalFineDispatched.toDecimalPlaces(4),
      quantity: new Prisma.Decimal(1),
      unit: 'PIECE',
      status: 'IN_REFINING',
    },
  })

  const moveNoIn = await generateMovementNumber(tx, batch.companyId, 'LEDGER-REF-TRN')
  const transitLedger = await tx.inventoryLedger.create({
    data: {
      movementNumber: moveNoIn,
      companyId: batch.companyId,
      branchId: batch.branchId ?? null,
      destWarehouseId: transitVault.id,
      inventoryItemId: transitItem.id,
      quantity: new Prisma.Decimal(1),
      unit: 'PIECE',
      grossWeight: totalGrossDispatched.toDecimalPlaces(4),
      netWeight: totalNetDispatched.toDecimalPlaces(4),
      fineWeight: totalFineDispatched.toDecimalPlaces(4),
      movementType: 'RECEIPT',
      referenceType: 'STOCK_REFINING',
      referenceId: batch.id,
      reason: `Entered Refining Transit Vault (${batch.refiningNumber})`,
    },
  })

  const metalTxIn = await generateMetalLedgerTxNumber(tx, batch.companyId)
  await tx.metalLedgerReference.create({
    data: {
      transactionNumber: metalTxIn,
      companyId: batch.companyId,
      branchId: batch.branchId ?? null,
      transactionType: 'REFINING',
      metalType: batch.metalType,
      purity: batch.inputPurity,
      debitWeight: new Prisma.Decimal(0),
      creditWeight: totalNetDispatched.toDecimalPlaces(4),
      fineWeight: totalFineDispatched.toDecimalPlaces(4),
      referenceType: 'METAL_REFINING_TRANSIT',
      referenceId: batch.id,
      inventoryLedgerId: transitLedger.id,
      warehouseId: transitVault.id,
      notes: `Refining Transit Custody (${batch.refiningNumber})`,
    },
  })

  const updated = await tx.metalRefining.update({
    where: { id: batch.id },
    data: {
      status: 'DISPATCHED',
      transitWarehouseId: transitVault.id,
      transitInventoryItemId: transitItem.id,
      sealNumber: dispatchMeta.sealNumber ?? batch.sealNumber,
      challanNumber: dispatchMeta.challanNumber ?? batch.challanNumber,
      courierDetails: dispatchMeta.courierDetails ?? batch.courierDetails,
      dispatchedAt,
      dispatchDate: batch.dispatchDate ?? dispatchedAt,
      dispatchedById: dispatchMeta.dispatchedById ?? batch.dispatchedById,
      dispatchedByName: dispatchMeta.dispatchedByName ?? batch.dispatchedByName,
      authorizedById: dispatchMeta.authorizedById ?? batch.authorizedById,
      authorizedByName: dispatchMeta.authorizedByName ?? batch.authorizedByName,
      dispatchNotes: dispatchMeta.dispatchNotes ?? batch.dispatchNotes,
      outstandingNetWeight: totalNetDispatched.toDecimalPlaces(4),
      outstandingFineWeight: totalFineDispatched.toDecimalPlaces(4),
    },
  })

  await tx.metalRefiningStatusLog.create({
    data: {
      refiningId: batch.id,
      fromStatus: batch.status,
      toStatus: 'DISPATCHED',
      action: 'DISPATCH',
      remarks: dispatchMeta.dispatchNotes || `Dispatched ${totalNetDispatched.toFixed(4)}g to refinery (Challan: ${dispatchMeta.challanNumber || batch.challanNumber || 'N/A'})`,
      actorId: dispatchMeta.actorId ?? dispatchMeta.dispatchedById ?? null,
      actorName: dispatchMeta.actorName ?? dispatchMeta.dispatchedByName ?? 'System',
    },
  })

  return updated
}

export class RefiningWorkflowService {
  async createRefiningBatch(dto: CreateRefiningBatchDto) {
    assertValidTargetPurity(dto.metalType, dto.targetPurity)

    if (dto.branchId) {
      const branch = await prisma.branch.findFirst({
        where: { id: dto.branchId, companyId: dto.companyId },
        select: { id: true },
      })
      if (!branch) {
        throw new Error('BRANCH_MISMATCH: Specified branch does not belong to the active company.')
      }
    }

    return prisma.$transaction(async (tx) => {
      if (dto.idempotencyKey) {
        const existing = await tx.metalRefining.findFirst({
          where: { companyId: dto.companyId, idempotencyKey: dto.idempotencyKey },
          include: { inputItems: true, returns: true, statusLogs: true, documents: true, supplier: true, warehouse: true },
        })
        if (existing) {
          return { refining: existing, isDuplicate: true }
        }
      }

      // Resolve supplier without duplicating vendor records
      let supplierId = dto.supplierId || null
      let vendorName = dto.refinerVendorName?.trim() || null
      let vendorAddress = dto.refinerAddress?.trim() || null
      let vendorContactPerson = dto.refinerContactPerson?.trim() || null
      let vendorContactNumber = dto.refinerContactNumber?.trim() || null
      let vendorEmail = dto.refinerEmail?.trim() || null
      let vendorGstin = dto.refinerGstin?.trim() || null

      if (supplierId) {
        const sup = await tx.supplier.findFirst({
          where: { id: supplierId, OR: [{ companyId: dto.companyId }, { companyId: null }] },
        })
        if (!sup) {
          throw new Error('SUPPLIER_NOT_FOUND: Selected refinery vendor does not exist for this company.')
        }
        vendorName = vendorName || sup.name
        vendorAddress = vendorAddress || sup.address
        vendorContactPerson = vendorContactPerson || sup.contactPerson
        vendorContactNumber = vendorContactNumber || sup.phone
        vendorEmail = vendorEmail || sup.email
        vendorGstin = vendorGstin || sup.gstin
      } else if (vendorName) {
        const matched = await tx.supplier.findFirst({
          where: {
            OR: [{ companyId: dto.companyId }, { companyId: null }],
            name: { equals: vendorName, mode: 'insensitive' },
          },
        })
        if (matched) {
          supplierId = matched.id
          vendorName = matched.name
          vendorAddress = vendorAddress || matched.address
          vendorContactPerson = vendorContactPerson || matched.contactPerson
          vendorContactNumber = vendorContactNumber || matched.phone
          vendorEmail = vendorEmail || matched.email
          vendorGstin = vendorGstin || matched.gstin
        }
      }

      // Validate and lock each selected input item
      const seenItemIds = new Set<string>()
      const resolvedInputRows: Array<{
        inventoryItemId: string
        itemCode: string
        barcode: string | null
        batchLot: string | null
        metalType: string
        purity: string
        availableGrossWeight: Prisma.Decimal
        availableNetWeight: Prisma.Decimal
        availableFineWeight: Prisma.Decimal
        dispatchedGrossWeight: Prisma.Decimal
        dispatchedNetWeight: Prisma.Decimal
        dispatchedFineWeight: Prisma.Decimal
        warehouseId: string
        warehouseName: string
        locationId: string | null
        binCode: string | null
        stockStatus: string
        isPartial: boolean
      }> = []

      let totalInputGross = new Prisma.Decimal(0)
      let totalInputNet = new Prisma.Decimal(0)
      let totalInputFine = new Prisma.Decimal(0)
      const puritiesSeen = new Set<string>()

      for (const reqItem of dto.inputItems) {
        if (seenItemIds.has(reqItem.inventoryItemId)) {
          throw new Error('DUPLICATE_ITEM: Duplicate stock batch selected.')
        }
        seenItemIds.add(reqItem.inventoryItemId)

        const item = await lockAndValidateInventoryItem(tx, reqItem.inventoryItemId, dto.companyId)
        if (dto.branchId && item.branchId && item.branchId !== dto.branchId) {
          throw new Error(`BRANCH_MISMATCH: Item ${item.itemCode} belongs to a different branch.`)
        }
        if (item.status !== 'IN_STOCK') {
          throw new Error(`ITEM_NOT_AVAILABLE: Item ${item.itemCode} is ${item.status} and cannot be refined.`)
        }
        if (item.warehouse?.name === 'Refining Transit Vault') {
          throw new Error(`INVALID_SOURCE_VAULT: Item ${item.itemCode} is already in Refining Transit Vault.`)
        }

        const itemMetal = inferMetalFromItem(item)
        if (itemMetal !== dto.metalType) {
          throw new Error(
            `METAL_MISMATCH: Item ${item.itemCode} is ${itemMetal}, but batch metal type is ${dto.metalType}.`
          )
        }

        const availNet = new Prisma.Decimal(item.netWeight || 0)
        const availGross = new Prisma.Decimal(item.grossWeight || 0)
        const availFine = new Prisma.Decimal(item.fineWeight || 0)
        const reqNet = new Prisma.Decimal(reqItem.dispatchedNetWeight)

        if (reqNet.lte(0)) {
          throw new Error(`INVALID_WEIGHT: Dispatch weight for ${item.itemCode} must be positive.`)
        }
        if (reqNet.gt(availNet)) {
          throw new Error(
            `INSUFFICIENT_STOCK: Item ${item.itemCode} has ${availNet.toFixed(4)}g available, requested ${reqNet.toFixed(4)}g.`
          )
        }

        const ratio = availNet.gt(0) ? reqNet.div(availNet) : new Prisma.Decimal(1)
        const reqGross =
          reqItem.dispatchedGrossWeight !== undefined && reqItem.dispatchedGrossWeight > 0
            ? new Prisma.Decimal(reqItem.dispatchedGrossWeight)
            : availGross.mul(ratio).toDecimalPlaces(4)
        const purity = item.purity || (dto.metalType === 'SILVER' ? '925' : dto.metalType === 'PLATINUM' ? '950' : '22K')
        const reqFine = computeFineWeight(reqNet, purity, dto.metalType)

        puritiesSeen.add(purity)
        totalInputGross = totalInputGross.add(reqGross)
        totalInputNet = totalInputNet.add(reqNet)
        totalInputFine = totalInputFine.add(reqFine)

        const itemWarehouseId = item.warehouseId || dto.warehouseId
        if (!itemWarehouseId) {
          throw new Error(`WAREHOUSE_MISSING: Stock item ${item.itemCode} has no warehouse assigned.`)
        }

        resolvedInputRows.push({
          inventoryItemId: item.id,
          itemCode: item.itemCode,
          barcode: item.barcode ?? null,
          batchLot: item.batchLot ?? null,
          metalType: dto.metalType,
          purity,
          availableGrossWeight: availGross,
          availableNetWeight: availNet,
          availableFineWeight: availFine,
          dispatchedGrossWeight: reqGross,
          dispatchedNetWeight: reqNet,
          dispatchedFineWeight: reqFine,
          warehouseId: itemWarehouseId,
          warehouseName: item.warehouse?.name || 'Vault',
          locationId: item.locationId ?? null,
          binCode: item.location?.bin ?? null,
          stockStatus: item.status,
          isPartial: reqNet.lt(availNet),
        })
      }

      const primaryWarehouseId = dto.warehouseId || resolvedInputRows[0]!.warehouseId
      const effectiveInputPurity =
        puritiesSeen.size === 1
          ? Array.from(puritiesSeen)[0]!
          : `${totalInputNet.gt(0) ? totalInputFine.div(totalInputNet).mul(100).toFixed(2) : '91.60'}%`

      const targetFactor = getMetalFinenessFactor(dto.targetPurity, dto.metalType)
      const expectedRecoveryPct = new Prisma.Decimal(dto.expectedRecoveryPct ?? 99.5).toDecimalPlaces(2)
      const expectedFineWeight =
        dto.expectedFineWeight !== undefined && dto.expectedFineWeight > 0
          ? new Prisma.Decimal(dto.expectedFineWeight).toDecimalPlaces(4)
          : totalInputFine.mul(expectedRecoveryPct).div(100).toDecimalPlaces(4)
      const expectedOutputWeight =
        dto.expectedOutputWeight !== undefined && dto.expectedOutputWeight > 0
          ? new Prisma.Decimal(dto.expectedOutputWeight).toDecimalPlaces(4)
          : targetFactor.gt(0)
          ? expectedFineWeight.div(targetFactor).toDecimalPlaces(4)
          : totalInputNet.toDecimalPlaces(4)
      const expectedLossWeight =
        dto.expectedLossWeight !== undefined
          ? new Prisma.Decimal(dto.expectedLossWeight).toDecimalPlaces(4)
          : Prisma.Decimal.max(0, totalInputFine.sub(expectedFineWeight)).toDecimalPlaces(4)

      const totalRefiningCost = computeTotalRefiningCost({
        serviceCharge: dto.serviceCharge,
        labourCharges: dto.labourCharges,
        transportCharges: dto.transportCharges,
        otherExpenses: dto.otherExpenses,
        taxAmount: dto.taxAmount,
        totalRefiningCost: dto.totalRefiningCost,
      })

      const refiningNumber = await generateRefBatchNumber(tx, dto.companyId)
      const initialWorkflowStatus: RefiningWorkflowStatus =
        dto.dispatchNow || dto.initialStatus === 'DISPATCHED'
          ? 'DRAFT'
          : dto.initialStatus === 'PENDING_APPROVAL'
          ? 'PENDING_APPROVAL'
          : 'DRAFT'

      const batch = await tx.metalRefining.create({
        data: {
          refiningNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          batchType: 'WORKFLOW',
          refiningDate: dto.refiningDate ? new Date(dto.refiningDate) : new Date(),
          dispatchDate: dto.dispatchDate ? new Date(dto.dispatchDate) : null,
          expectedReturnDate: dto.expectedReturnDate ? new Date(dto.expectedReturnDate) : null,
          metalType: dto.metalType,
          refiningPurpose: dto.refiningPurpose ?? null,
          priority: dto.priority ?? 'NORMAL',
          createdById: dto.createdById ?? null,
          createdByName: dto.createdByName ?? null,
          inputPurity: effectiveInputPurity,
          inputGrossWeight: totalInputGross.toDecimalPlaces(4),
          inputNetWeight: totalInputNet.toDecimalPlaces(4),
          inputFineWeight: totalInputFine.toDecimalPlaces(4),
          targetPurity: dto.targetPurity,
          processType: dto.processType ?? null,
          expectedOutputWeight,
          expectedFineWeight,
          expectedRecoveryPct,
          expectedLossWeight,
          outputGrossWeight: new Prisma.Decimal(0),
          outputNetWeight: new Prisma.Decimal(0),
          outputFineWeight: new Prisma.Decimal(0),
          outstandingNetWeight: totalInputNet.toDecimalPlaces(4),
          outstandingFineWeight: totalInputFine.toDecimalPlaces(4),
          recoveryPercentage: new Prisma.Decimal(0), // Never assume 100% recovery
          refiningLossWeight: new Prisma.Decimal(0),
          physicalWeightDiff: new Prisma.Decimal(0),
          supplierId,
          refinerVendorName: vendorName,
          refinerAddress: vendorAddress,
          refinerContactPerson: vendorContactPerson,
          refinerContactNumber: vendorContactNumber,
          refinerEmail: vendorEmail,
          refinerGstin: vendorGstin,
          refineryReferenceNumber: dto.refineryReferenceNumber ?? null,
          refineryOrderNumber: dto.refineryOrderNumber ?? null,
          warehouseId: primaryWarehouseId,
          sealNumber: dto.sealNumber ?? null,
          challanNumber: dto.challanNumber ?? null,
          courierDetails: dto.courierDetails ?? null,
          dispatchedById: dto.dispatchedById ?? null,
          dispatchedByName: dto.dispatchedByName ?? null,
          authorizedById: dto.authorizedById ?? null,
          authorizedByName: dto.authorizedByName ?? null,
          dispatchNotes: dto.dispatchNotes ?? null,
          serviceCharge: new Prisma.Decimal(dto.serviceCharge ?? 0).toDecimalPlaces(2),
          chargeMethod: dto.chargeMethod ?? 'FIXED',
          refiningRate: new Prisma.Decimal(dto.refiningRate ?? 0),
          labourCharges: new Prisma.Decimal(dto.labourCharges ?? 0).toDecimalPlaces(2),
          transportCharges: new Prisma.Decimal(dto.transportCharges ?? 0).toDecimalPlaces(2),
          otherExpenses: new Prisma.Decimal(dto.otherExpenses ?? 0).toDecimalPlaces(2),
          taxAmount: new Prisma.Decimal(dto.taxAmount ?? 0).toDecimalPlaces(2),
          totalRefiningCost,
          vendorInvoiceNumber: dto.vendorInvoiceNumber ?? null,
          paymentStatus: dto.paymentStatus ?? 'UNPAID',
          paymentReference: dto.paymentReference ?? null,
          idempotencyKey: dto.idempotencyKey ?? null,
          status: initialWorkflowStatus,
          notes: dto.notes ?? null,
          inputItems: {
            create: resolvedInputRows,
          },
        },
      })

      await tx.metalRefiningStatusLog.create({
        data: {
          refiningId: batch.id,
          fromStatus: null,
          toStatus: initialWorkflowStatus,
          action: 'CREATE_BATCH',
          remarks: `Created refining batch ${refiningNumber} with ${resolvedInputRows.length} stock lot(s) totaling ${totalInputNet.toFixed(4)}g (${totalInputFine.toFixed(4)}g fine).`,
          actorId: dto.createdById ?? null,
          actorName: dto.createdByName ?? 'System',
        },
      })

      if (dto.documentIds && dto.documentIds.length > 0) {
        await tx.metalRefiningDocument.updateMany({
          where: { id: { in: dto.documentIds } },
          data: { refiningId: batch.id },
        })
      }

      if (dto.dispatchNow || dto.initialStatus === 'DISPATCHED') {
        await executeDispatchInTx(tx, batch, {
          sealNumber: dto.sealNumber,
          challanNumber: dto.challanNumber,
          courierDetails: dto.courierDetails,
          dispatchedAt: dto.dispatchedAt,
          dispatchedById: dto.dispatchedById,
          dispatchedByName: dto.dispatchedByName,
          authorizedById: dto.authorizedById,
          authorizedByName: dto.authorizedByName,
          dispatchNotes: dto.dispatchNotes,
          actorId: dto.createdById,
          actorName: dto.createdByName,
        })
      }

      const fullBatch = await tx.metalRefining.findUnique({
        where: { id: batch.id },
        include: {
          warehouse: { select: { id: true, name: true } },
          supplier: true,
          inputItems: true,
          returns: { include: { receivingWarehouse: { select: { id: true, name: true } }, receivingLocation: true } },
          statusLogs: { orderBy: { createdAt: 'asc' } },
          documents: { orderBy: { createdAt: 'asc' } },
        },
      })

      return { refining: fullBatch, isDuplicate: false }
    })
  }

  async dispatchRefiningBatch(refiningId: string, dto: DispatchRefiningBatchDto) {
    return prisma.$transaction(async (tx) => {
      const batch = await tx.metalRefining.findFirst({
        where: { id: refiningId, companyId: dto.companyId },
      })
      if (!batch) {
        throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
      }

      if (dto.idempotencyKey && batch.status === 'DISPATCHED' && batch.notes?.includes(`[DISP_IDEM:${dto.idempotencyKey}]`)) {
        return { refining: batch, isDuplicate: true }
      }

      const dispatchableStatuses = new Set(['DRAFT', 'APPROVED', 'READY_FOR_DISPATCH'])
      if (!dispatchableStatuses.has(batch.status)) {
        if (batch.status === 'DISPATCHED') {
          throw new Error('ALREADY_DISPATCHED: This refining batch has already been dispatched.')
        }
        throw new Error(`INVALID_STATUS_TRANSITION: Cannot dispatch batch from status "${batch.status}".`)
      }

      const updated = await executeDispatchInTx(tx, batch, {
        sealNumber: dto.sealNumber,
        challanNumber: dto.challanNumber,
        courierDetails: dto.courierDetails,
        dispatchedAt: dto.dispatchedAt,
        dispatchedById: dto.dispatchedById,
        dispatchedByName: dto.dispatchedByName,
        authorizedById: dto.authorizedById,
        authorizedByName: dto.authorizedByName,
        dispatchNotes: dto.dispatchNotes,
        actorId: dto.dispatchedById,
        actorName: dto.dispatchedByName,
      })

      if (dto.idempotencyKey) {
        await tx.metalRefining.update({
          where: { id: batch.id },
          data: {
            notes: [updated.notes, `[DISP_IDEM:${dto.idempotencyKey}]`].filter(Boolean).join(' '),
          },
        })
      }

      const full = await tx.metalRefining.findUnique({
        where: { id: batch.id },
        include: {
          warehouse: { select: { id: true, name: true } },
          supplier: true,
          inputItems: true,
          returns: true,
          statusLogs: { orderBy: { createdAt: 'asc' } },
          documents: { orderBy: { createdAt: 'asc' } },
        },
      })
      return { refining: full, isDuplicate: false }
    })
  }

  async receiveRefinedMetal(refiningId: string, dto: ReceiveRefinedMetalDto) {
    return prisma.$transaction(async (tx) => {
      // Lock batch row to serialize concurrent return submissions
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "MetalRefining" WHERE id = ${refiningId} AND "companyId" = ${dto.companyId} FOR UPDATE
      `
      if (!locked || locked.length === 0) {
        throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
      }

      const batch = await tx.metalRefining.findUnique({
        where: { id: refiningId },
        include: { returns: true, documents: true },
      })
      if (!batch) {
        throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
      }

      if (dto.idempotencyKey) {
        const existingReturn = await tx.metalRefiningReturn.findFirst({
          where: { refiningId: batch.id, idempotencyKey: dto.idempotencyKey },
          include: { outputItem: true, receivingWarehouse: true, receivingLocation: true },
        })
        if (existingReturn) {
          const full = await tx.metalRefining.findUnique({
            where: { id: batch.id },
            include: { inputItems: true, returns: true, statusLogs: true, documents: true, supplier: true, warehouse: true },
          })
          return { refining: full, returnRecord: existingReturn, outputItem: existingReturn.outputItem, isDuplicate: true }
        }
      }

      const receivableStatuses = new Set([
        'DISPATCHED',
        'RECEIVED_AT_REFINERY',
        'REFINING_IN_PROGRESS',
        'PARTIALLY_RETURNED',
        'RETURNED',
        'QUALITY_VERIFICATION',
        'RECONCILIATION_PENDING',
      ])
      if (!receivableStatuses.has(batch.status)) {
        throw new Error(
          `INVALID_RECEIVE_STATE: Cannot receive metal while batch is in "${batch.status}" status. Dispatch the batch first.`
        )
      }

      const metalType = batch.metalType as 'GOLD' | 'SILVER' | 'PLATINUM'
      assertValidTargetPurity(metalType, dto.actualPurity)

      const receivingWh = await tx.warehouse.findFirst({
        where: { id: dto.receivingWarehouseId, companyId: dto.companyId, status: 'ACTIVE' },
      })
      if (!receivingWh) {
        throw new Error('WAREHOUSE_NOT_FOUND: Receiving warehouse not found or inactive.')
      }
      if (receivingWh.name === 'Refining Transit Vault') {
        throw new Error('INVALID_RECEIVING_VAULT: Cannot receive refined metal back into Refining Transit Vault.')
      }

      if (dto.receivingLocationId) {
        const bin = await tx.warehouseLocation.findFirst({
          where: { id: dto.receivingLocationId, warehouseId: dto.receivingWarehouseId },
        })
        if (!bin) {
          throw new Error('BIN_NOT_FOUND: Selected receiving bin does not belong to the selected warehouse.')
        }
      }

      const retGross = new Prisma.Decimal(dto.returnedGrossWeight).toDecimalPlaces(4)
      const retNet = new Prisma.Decimal(dto.returnedNetWeight).toDecimalPlaces(4)
      if (retGross.lte(0) || retNet.lte(0)) {
        throw new Error('INVALID_WEIGHT: Returned gross and net weights must be positive.')
      }
      if (retNet.gt(retGross)) {
        throw new Error('INVALID_WEIGHT: Returned net weight cannot exceed returned gross weight.')
      }

      const retFine = computeFineWeight(retNet, dto.actualPurity, metalType)
      const newOutGross = new Prisma.Decimal(batch.outputGrossWeight).add(retGross).toDecimalPlaces(4)
      const newOutNet = new Prisma.Decimal(batch.outputNetWeight).add(retNet).toDecimalPlaces(4)
      const newOutFine = new Prisma.Decimal(batch.outputFineWeight).add(retFine).toDecimalPlaces(4)

      const inputFine = new Prisma.Decimal(batch.inputFineWeight)
      const inputNet = new Prisma.Decimal(batch.inputNetWeight)

      const rawRecoveryPct = inputFine.gt(0) ? newOutFine.div(inputFine).mul(100) : new Prisma.Decimal(0)
      const recoveryPct = Prisma.Decimal.min(rawRecoveryPct, MAX_PCT).toDecimalPlaces(2)
      const fineLoss = inputFine.gt(newOutFine) ? inputFine.sub(newOutFine).toDecimalPlaces(4) : new Prisma.Decimal(0)

      // Critical Guardrail: Do not silently accept recovery above 100%.
      if (rawRecoveryPct.gt(new Prisma.Decimal(100))) {
        const hasAssayDoc =
          batch.documents.some((d) => d.documentType === 'ASSAY_CERTIFICATE') || Boolean(dto.assayDocumentUploaded)
        const hasExplanation = Boolean(dto.anomalyExplanation && dto.anomalyExplanation.trim().length >= 10)
        if (!dto.recoveryAnomalyOverride || !hasAssayDoc || !hasExplanation) {
          throw new Error(
            `ASSAY_EVIDENCE_REQUIRED: Fine metal recovery would reach ${rawRecoveryPct.toFixed(2)}% (>100.00%). Upload an Assay Certificate, check authorized investigation override, and enter a detailed explanation (>= 10 chars).`
          )
        }
      }

      const returnNumber = await generateReturnNumber(tx, dto.companyId)
      const seqNum = (batch.returns.length || 0) + 1
      const autoItemCode = `${batch.refiningNumber}-RET-${String(seqNum).padStart(2, '0')}`
      const formLabel = (dto.returnedMetalForm || 'BAR').toUpperCase()
      const outputSku = await generateSku(tx, dto.companyId, 'REF-SKU')

      const outputItem = await tx.inventoryItem.create({
        data: {
          sku: outputSku,
          itemCode: autoItemCode,
          batchLot: batch.refiningNumber,
          name: `Refined ${metalType} ${formLabel} (${dto.actualPurity}) - ${batch.refiningNumber}`,
          itemType: `${metalType}_BULLION`,
          companyId: dto.companyId,
          branchId: dto.branchId ?? batch.branchId ?? null,
          warehouseId: dto.receivingWarehouseId,
          locationId: dto.receivingLocationId ?? null,
          purity: dto.actualPurity,
          grossWeight: retGross,
          netWeight: retNet,
          fineWeight: retFine,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          status: 'IN_STOCK',
          metadata: {
            refiningId: batch.id,
            refiningNumber: batch.refiningNumber,
            returnNumber,
            metalType,
            purity: dto.actualPurity,
            returnedMetalForm: formLabel,
            recoveryPercentage: Number(recoveryPct),
            refiningLossWeight: Number(fineLoss),
            referenceType: 'STOCK_REFINING',
            referenceId: batch.id,
            referenceNumber: batch.refiningNumber,
          },
        },
      })

      const moveInNo = await generateMovementNumber(tx, dto.companyId, 'LEDGER-RRET')
      const invLedger = await tx.inventoryLedger.create({
        data: {
          movementNumber: moveInNo,
          companyId: dto.companyId,
          branchId: dto.branchId ?? batch.branchId ?? null,
          sourceWarehouseId: batch.transitWarehouseId ?? null,
          destWarehouseId: dto.receivingWarehouseId,
          destLocationId: dto.receivingLocationId ?? null,
          inventoryItemId: outputItem.id,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          grossWeight: retGross,
          netWeight: retNet,
          fineWeight: retFine,
          movementType: 'RECEIPT',
          referenceType: 'STOCK_REFINING',
          referenceId: batch.id,
          performedByUserId: dto.receivedById ?? null,
          reason: `Refined ${metalType} Return Receipt (${returnNumber} / ${batch.refiningNumber})`,
          notes: `Form: ${formLabel} | Loss: ${Number(fineLoss).toFixed(4)}g | Recovery: ${Number(recoveryPct).toFixed(2)}%`,
        },
      })

      // Settle physical weight out of Refining Transit Vault so reconciliation stays 0-discrepancy
      if (batch.transitInventoryItemId) {
        const transitItem = await tx.inventoryItem.findUnique({ where: { id: batch.transitInventoryItemId } })
        if (transitItem && transitItem.status === 'IN_REFINING') {
          const curTransitNet = new Prisma.Decimal(transitItem.netWeight || 0)
          const curTransitGross = new Prisma.Decimal(transitItem.grossWeight || 0)
          const curTransitFine = new Prisma.Decimal(transitItem.fineWeight || 0)

          const consumedTransitNet = Prisma.Decimal.min(curTransitNet, retNet).toDecimalPlaces(4)
          const consumedTransitGross = Prisma.Decimal.min(curTransitGross, retGross).toDecimalPlaces(4)
          const consumedTransitFine = Prisma.Decimal.min(curTransitFine, retFine).toDecimalPlaces(4)

          const nextTransitNet = curTransitNet.sub(consumedTransitNet).toDecimalPlaces(4)
          const nextTransitGross = curTransitGross.sub(consumedTransitGross).toDecimalPlaces(4)
          const nextTransitFine = curTransitFine.sub(consumedTransitFine).toDecimalPlaces(4)

          await tx.inventoryItem.update({
            where: { id: transitItem.id },
            data: {
              netWeight: nextTransitNet,
              grossWeight: nextTransitGross,
              fineWeight: nextTransitFine,
              status: nextTransitNet.lte(0) ? 'REFINED' : 'IN_REFINING',
            },
          })

          if (consumedTransitNet.gt(0) && batch.transitWarehouseId) {
            const txDebit = await generateMetalLedgerTxNumber(tx, dto.companyId)
            await tx.metalLedgerReference.create({
              data: {
                transactionNumber: txDebit,
                companyId: dto.companyId,
                branchId: batch.branchId ?? null,
                transactionType: 'REFINING',
                metalType: batch.metalType,
                purity: batch.inputPurity,
                debitWeight: consumedTransitNet,
                creditWeight: new Prisma.Decimal(0),
                fineWeight: consumedTransitFine,
                referenceType: 'METAL_REFINING_RETURN',
                referenceId: batch.id,
                warehouseId: batch.transitWarehouseId,
                notes: `Refined Return Transit Release (${returnNumber} / ${batch.refiningNumber})`,
              },
            })
          }
        }
      }

      const txCredit = await generateMetalLedgerTxNumber(tx, dto.companyId)
      await tx.metalLedgerReference.create({
        data: {
          transactionNumber: txCredit,
          companyId: dto.companyId,
          branchId: dto.branchId ?? batch.branchId ?? null,
          transactionType: 'REFINING',
          metalType: batch.metalType,
          purity: dto.actualPurity,
          debitWeight: new Prisma.Decimal(0),
          creditWeight: retNet,
          fineWeight: retFine,
          referenceType: 'METAL_REFINING_RETURN',
          referenceId: batch.id,
          inventoryLedgerId: invLedger.id,
          warehouseId: dto.receivingWarehouseId,
          notes: `Refined Return Inward (${returnNumber} -> ${autoItemCode})`,
        },
      })

      const returnRecord = await tx.metalRefiningReturn.create({
        data: {
          returnNumber,
          refiningId: batch.id,
          companyId: dto.companyId,
          branchId: dto.branchId ?? batch.branchId ?? null,
          refineryReceiptNumber: dto.refineryReceiptNumber ?? null,
          actualReturnDate: dto.actualReturnDate ? new Date(dto.actualReturnDate) : new Date(),
          returnedGrossWeight: retGross,
          returnedNetWeight: retNet,
          actualPurity: dto.actualPurity,
          returnedFineWeight: retFine,
          returnedMetalForm: formLabel,
          outputInventoryItemId: outputItem.id,
          outputItemCode: autoItemCode,
          receivingWarehouseId: dto.receivingWarehouseId,
          receivingLocationId: dto.receivingLocationId ?? null,
          receivedById: dto.receivedById ?? null,
          receivedByName: dto.receivedByName ?? null,
          verifiedById: dto.verifiedById ?? null,
          verifiedByName: dto.verifiedByName ?? null,
          returnType: dto.returnType ?? 'STANDARD',
          recoveryAnomalyOverride: Boolean(dto.recoveryAnomalyOverride),
          anomalyExplanation: dto.anomalyExplanation ?? null,
          idempotencyKey: dto.idempotencyKey ?? null,
          returnNotes: dto.returnNotes ?? null,
        },
      })

      const physDiff = inputNet.sub(newOutNet).toDecimalPlaces(4)
      const outNetBal = Prisma.Decimal.max(0, inputNet.sub(newOutNet)).toDecimalPlaces(4)
      const outFineBal = Prisma.Decimal.max(0, inputFine.sub(newOutFine)).toDecimalPlaces(4)

      // Determine return milestone status; NEVER auto-mark COMPLETED without reconciliation/closure approval
      const expectedFine = new Prisma.Decimal(batch.expectedFineWeight || 0)
      const tolerance = new Prisma.Decimal('0.01')
      const meetsExpected =
        Boolean(dto.markAllReturned) ||
        (expectedFine.gt(0) && newOutFine.add(tolerance).gte(expectedFine)) ||
        outFineBal.lte(new Prisma.Decimal('0.005'))
      const nextStatus: RefiningWorkflowStatus = meetsExpected ? 'RETURNED' : 'PARTIALLY_RETURNED'

      await tx.metalRefining.update({
        where: { id: batch.id },
        data: {
          outputGrossWeight: newOutGross,
          outputNetWeight: newOutNet,
          outputFineWeight: newOutFine,
          outstandingNetWeight: outNetBal,
          outstandingFineWeight: outFineBal,
          recoveryPercentage: recoveryPct,
          refiningLossWeight: fineLoss,
          physicalWeightDiff: physDiff,
          status: nextStatus,
        },
      })

      await tx.metalRefiningStatusLog.create({
        data: {
          refiningId: batch.id,
          fromStatus: batch.status,
          toStatus: nextStatus,
          action: dto.returnType === 'ADJUSTMENT' ? 'RECEIVE_ADJUSTMENT' : 'RECEIVE_RETURN',
          remarks: `Returned fine: ${Number(batch.outputFineWeight).toFixed(4)}g → ${newOutFine.toFixed(4)}g | Recovery: ${Number(batch.recoveryPercentage).toFixed(2)}% → ${recoveryPct.toFixed(2)}% | Received ${retNet.toFixed(4)}g net (${dto.actualPurity}) as ${autoItemCode}.${dto.anomalyExplanation ? ` Investigation: ${dto.anomalyExplanation}` : ''}`,
          actorId: dto.receivedById ?? null,
          actorName: dto.receivedByName ?? 'System',
        },
      })

      const full = await tx.metalRefining.findUnique({
        where: { id: batch.id },
        include: {
          warehouse: { select: { id: true, name: true } },
          supplier: true,
          inputItems: true,
          returns: {
            include: {
              outputItem: true,
              receivingWarehouse: { select: { id: true, name: true } },
              receivingLocation: true,
            },
            orderBy: { createdAt: 'asc' },
          },
          statusLogs: { orderBy: { createdAt: 'asc' } },
          documents: { orderBy: { createdAt: 'asc' } },
        },
      })

      return { refining: full, returnRecord, outputItem, isDuplicate: false }
    })
  }

  async transitionStatus(refiningId: string, dto: TransitionRefiningStatusDto) {
    if (dto.targetStatus === 'COMPLETED') {
      throw new Error('USE_CLOSE_ENDPOINT: Use batch closure reconciliation endpoint to mark a refining batch COMPLETED.')
    }
    if (dto.targetStatus === 'DISPATCHED') {
      throw new Error('USE_DISPATCH_ENDPOINT: Use dispatch endpoint to dispatch metal and record stock movements.')
    }
    if (dto.targetStatus === 'CANCELLED') {
      throw new Error('USE_CANCEL_ENDPOINT: Use cancellation endpoint to reverse transit stock safely.')
    }

    return prisma.$transaction(async (tx) => {
      const batch = await tx.metalRefining.findFirst({
        where: { id: refiningId, companyId: dto.companyId },
      })
      if (!batch) {
        throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
      }

      const allowedMap: Record<string, string[]> = {
        DRAFT: ['PENDING_APPROVAL', 'APPROVED', 'READY_FOR_DISPATCH', 'REJECTED'],
        PENDING_APPROVAL: ['APPROVED', 'REJECTED'],
        APPROVED: ['READY_FOR_DISPATCH', 'REJECTED'],
        READY_FOR_DISPATCH: ['APPROVED', 'REJECTED'],
        DISPATCHED: ['RECEIVED_AT_REFINERY', 'REFINING_IN_PROGRESS'],
        RECEIVED_AT_REFINERY: ['REFINING_IN_PROGRESS'],
        REFINING_IN_PROGRESS: ['QUALITY_VERIFICATION', 'RECONCILIATION_PENDING'],
        PARTIALLY_RETURNED: ['QUALITY_VERIFICATION', 'RECONCILIATION_PENDING'],
        RETURNED: ['QUALITY_VERIFICATION', 'RECONCILIATION_PENDING'],
        QUALITY_VERIFICATION: ['RECONCILIATION_PENDING'],
        RECONCILIATION_PENDING: ['QUALITY_VERIFICATION'],
      }

      const validNext = allowedMap[batch.status] || []
      if (!validNext.includes(dto.targetStatus)) {
        throw new Error(
          `INVALID_STATUS_TRANSITION: Cannot transition from "${batch.status}" to "${dto.targetStatus}".`
        )
      }

      const updated = await tx.metalRefining.update({
        where: { id: batch.id },
        data: {
          status: dto.targetStatus,
          ...(dto.targetStatus === 'REJECTED' ? { rejectionReason: dto.remarks ?? 'Rejected by approver' } : {}),
          ...(dto.targetStatus === 'APPROVED'
            ? {
                authorizedById: dto.actorId ?? batch.authorizedById,
                authorizedByName: dto.actorName ?? batch.authorizedByName,
              }
            : {}),
        },
      })

      await tx.metalRefiningStatusLog.create({
        data: {
          refiningId: batch.id,
          fromStatus: batch.status,
          toStatus: dto.targetStatus,
          action: `STATUS_${dto.targetStatus}`,
          remarks: dto.remarks ?? null,
          actorId: dto.actorId ?? null,
          actorName: dto.actorName ?? 'System',
        },
      })

      return updated
    })
  }

  async closeRefiningBatch(refiningId: string, dto: CloseRefiningBatchDto) {
    return prisma.$transaction(async (tx) => {
      const batch = await tx.metalRefining.findFirst({
        where: { id: refiningId, companyId: dto.companyId },
        include: { returns: true },
      })
      if (!batch) {
        throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
      }

      if (batch.status === 'COMPLETED') {
        return { refining: batch, isDuplicate: true }
      }

      const closable = new Set([
        'DISPATCHED',
        'RECEIVED_AT_REFINERY',
        'REFINING_IN_PROGRESS',
        'PARTIALLY_RETURNED',
        'RETURNED',
        'QUALITY_VERIFICATION',
        'RECONCILIATION_PENDING',
      ])
      if (!closable.has(batch.status)) {
        throw new Error(`CANNOT_CLOSE_BATCH: Batch in status "${batch.status}" cannot be closed/reconciled.`)
      }

      const expectedFine = new Prisma.Decimal(batch.expectedFineWeight || 0)
      const actualOutFine = new Prisma.Decimal(batch.outputFineWeight || 0)
      const outstandingFine = new Prisma.Decimal(batch.outstandingFineWeight || 0)
      const hasShortfall =
        batch.returns.length === 0 ||
        batch.status === 'PARTIALLY_RETURNED' ||
        (expectedFine.gt(0) && expectedFine.sub(actualOutFine).gt(new Prisma.Decimal('0.05'))) ||
        outstandingFine.gt(new Prisma.Decimal('0.05'))

      if (hasShortfall && (!dto.lossExplanation || dto.lossExplanation.trim().length < 5)) {
        throw new Error(
          'CLOSURE_EXPLANATION_REQUIRED: Expected returns are not fully reconciled or a refining shortfall exists. An authorized user must provide a reconciliation/loss explanation (min 5 characters) to close this batch.'
        )
      }

      // Settle remaining transit balance (removed alloys / chemical burn loss) cleanly in inventory & ledger
      if (batch.transitInventoryItemId) {
        const transitItem = await tx.inventoryItem.findUnique({ where: { id: batch.transitInventoryItemId } })
        if (transitItem && transitItem.status === 'IN_REFINING') {
          const remNet = new Prisma.Decimal(transitItem.netWeight || 0)
          const remFine = new Prisma.Decimal(transitItem.fineWeight || 0)

          await tx.inventoryItem.update({
            where: { id: transitItem.id },
            data: {
              status: 'REFINED',
              netWeight: new Prisma.Decimal(0),
              grossWeight: new Prisma.Decimal(0),
              fineWeight: new Prisma.Decimal(0),
            },
          })

          if (remNet.gt(0) && batch.transitWarehouseId) {
            const txSettle = await generateMetalLedgerTxNumber(tx, dto.companyId)
            await tx.metalLedgerReference.create({
              data: {
                transactionNumber: txSettle,
                companyId: dto.companyId,
                branchId: batch.branchId ?? null,
                transactionType: 'REFINING',
                metalType: batch.metalType,
                purity: batch.inputPurity,
                debitWeight: remNet,
                creditWeight: new Prisma.Decimal(0),
                fineWeight: remFine,
                referenceType: 'METAL_REFINING_CLOSURE',
                referenceId: batch.id,
                warehouseId: batch.transitWarehouseId,
                notes: `Refining Closure Alloy/Loss Settlement (${batch.refiningNumber}): ${dto.lossExplanation || 'Reconciled'}`,
              },
            })
          }
        }
      }

      const closedAt = new Date()
      const updated = await tx.metalRefining.update({
        where: { id: batch.id },
        data: {
          status: 'COMPLETED',
          outstandingNetWeight: new Prisma.Decimal(0),
          outstandingFineWeight: new Prisma.Decimal(0),
          lossExplanation: dto.lossExplanation ?? batch.lossExplanation,
          closureApprovedById: dto.closureApprovedById ?? batch.authorizedById,
          closureApprovedByName: dto.closureApprovedByName ?? batch.authorizedByName ?? 'Supervisor',
          closedAt,
        },
      })

      await tx.metalRefiningStatusLog.create({
        data: {
          refiningId: batch.id,
          fromStatus: batch.status,
          toStatus: 'COMPLETED',
          action: 'CLOSE_AND_RECONCILE',
          remarks: `Batch reconciled & closed. Final recovery: ${batch.recoveryPercentage}%, Fine loss: ${batch.refiningLossWeight}g.${dto.lossExplanation ? ` Explanation: ${dto.lossExplanation}` : ''}`,
          actorId: dto.closureApprovedById ?? null,
          actorName: dto.closureApprovedByName ?? 'Supervisor',
        },
      })

      if (dto.postAccounting !== false && new Prisma.Decimal(batch.totalRefiningCost || 0).gt(0) && !batch.accountingPosted) {
        await postRefiningAccountingInTx(tx, updated, {
          companyId: dto.companyId,
          branchId: batch.branchId ?? undefined,
          userId: dto.closureApprovedById,
        })
      }

      const full = await tx.metalRefining.findUnique({
        where: { id: batch.id },
        include: {
          warehouse: { select: { id: true, name: true } },
          supplier: true,
          inputItems: true,
          returns: { include: { receivingWarehouse: { select: { id: true, name: true } }, receivingLocation: true } },
          statusLogs: { orderBy: { createdAt: 'asc' } },
          documents: { orderBy: { createdAt: 'asc' } },
        },
      })
      return { refining: full, isDuplicate: false }
    })
  }

  async cancelRefiningBatch(refiningId: string, dto: CancelRefiningBatchDto) {
    return prisma.$transaction(async (tx) => {
      const batch = await tx.metalRefining.findFirst({
        where: { id: refiningId, companyId: dto.companyId },
        include: { inputItems: true, returns: true },
      })
      if (!batch) {
        throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
      }
      if (batch.status === 'COMPLETED' || batch.status === 'CANCELLED') {
        throw new Error(`CANNOT_CANCEL_BATCH: Batch in status "${batch.status}" cannot be cancelled.`)
      }
      if (batch.returns.length > 0) {
        throw new Error(
          'CANCEL_BLOCKED_HAS_RETURNS: This batch already has returned metal stock entries and cannot be cancelled cleanly. Close or adjust with an explanation instead.'
        )
      }

      const dispatchedStates = new Set(['DISPATCHED', 'RECEIVED_AT_REFINERY', 'REFINING_IN_PROGRESS'])
      if (dispatchedStates.has(batch.status)) {
        // Restore source inventory & remove transit custody cleanly
        for (const row of batch.inputItems) {
          const item = await lockAndValidateInventoryItem(tx, row.inventoryItemId, batch.companyId)
          const reqNet = new Prisma.Decimal(row.dispatchedNetWeight)
          const reqGross = new Prisma.Decimal(row.dispatchedGrossWeight)
          const reqFine = new Prisma.Decimal(row.dispatchedFineWeight)

          const wasFullyRemoved = item.status === 'REFINED' && new Prisma.Decimal(item.netWeight || 0).eq(0)
          await tx.inventoryItem.update({
            where: { id: item.id },
            data: {
              status: 'IN_STOCK',
              netWeight: new Prisma.Decimal(item.netWeight || 0).add(reqNet).toDecimalPlaces(4),
              grossWeight: new Prisma.Decimal(item.grossWeight || 0).add(reqGross).toDecimalPlaces(4),
              fineWeight: new Prisma.Decimal(item.fineWeight || 0).add(reqFine).toDecimalPlaces(4),
            },
          })

          await syncStockBalanceDelta(tx, {
            companyId: batch.companyId,
            branchId: item.branchId ?? batch.branchId ?? null,
            warehouseId: item.warehouseId || row.warehouseId,
            locationId: item.locationId,
            productId: item.productId,
            qtyDelta: wasFullyRemoved ? 1 : 0,
            grossDelta: reqGross,
            netDelta: reqNet,
            fineDelta: reqFine,
          })

          const moveRev = await generateMovementNumber(tx, dto.companyId, 'LEDGER-REF-REV')
          await tx.inventoryLedger.create({
            data: {
              movementNumber: moveRev,
              companyId: batch.companyId,
              branchId: batch.branchId ?? item.branchId ?? null,
              sourceWarehouseId: batch.transitWarehouseId ?? null,
              destWarehouseId: item.warehouseId,
              inventoryItemId: item.id,
              quantity: new Prisma.Decimal(1),
              unit: 'PIECE',
              grossWeight: reqGross,
              netWeight: reqNet,
              fineWeight: reqFine,
              movementType: 'RETURN',
              referenceType: 'STOCK_REFINING_CANCEL',
              referenceId: batch.id,
              reason: `Controlled Refining Cancellation Reversal (${batch.refiningNumber}): ${dto.cancelReason}`,
            },
          })

          const metalTxCredit = await generateMetalLedgerTxNumber(tx, dto.companyId)
          await tx.metalLedgerReference.create({
            data: {
              transactionNumber: metalTxCredit,
              companyId: batch.companyId,
              branchId: batch.branchId ?? item.branchId ?? null,
              transactionType: 'METAL_RETURN',
              metalType: batch.metalType,
              purity: item.purity || row.purity,
              debitWeight: new Prisma.Decimal(0),
              creditWeight: reqNet,
              fineWeight: reqFine,
              referenceType: 'METAL_REFINING_CANCEL',
              referenceId: batch.id,
              warehouseId: item.warehouseId,
              notes: `Reversal Back to Source (${batch.refiningNumber} / ${item.itemCode})`,
            },
          })
        }

        if (batch.transitInventoryItemId) {
          const transitItem = await tx.inventoryItem.findUnique({ where: { id: batch.transitInventoryItemId } })
          if (transitItem) {
            const trNet = new Prisma.Decimal(transitItem.netWeight || 0)
            const trFine = new Prisma.Decimal(transitItem.fineWeight || 0)
            await tx.inventoryItem.update({
              where: { id: transitItem.id },
              data: {
                status: 'CANCELLED',
                netWeight: new Prisma.Decimal(0),
                grossWeight: new Prisma.Decimal(0),
                fineWeight: new Prisma.Decimal(0),
              },
            })
            if (trNet.gt(0) && batch.transitWarehouseId) {
              const metalTxDebit = await generateMetalLedgerTxNumber(tx, dto.companyId)
              await tx.metalLedgerReference.create({
                data: {
                  transactionNumber: metalTxDebit,
                  companyId: batch.companyId,
                  branchId: batch.branchId ?? null,
                  transactionType: 'REFINING',
                  metalType: batch.metalType,
                  purity: batch.inputPurity,
                  debitWeight: trNet,
                  creditWeight: new Prisma.Decimal(0),
                  fineWeight: trFine,
                  referenceType: 'METAL_REFINING_CANCEL',
                  referenceId: batch.id,
                  warehouseId: batch.transitWarehouseId,
                  notes: `Transit Reversal on Cancellation (${batch.refiningNumber})`,
                },
              })
            }
          }
        }
      }

      if (batch.accountingPosted && batch.journalEntryId) {
        await accountingEngine.reverseJournalEntry(
          {
            companyId: dto.companyId,
            sourceTransactionType: 'REFINING_EXPENSE',
            sourceTransactionId: batch.id,
            reason: `Refining batch ${batch.refiningNumber} cancelled: ${dto.cancelReason}`,
            userId: dto.actorId,
          },
          tx
        )
      }

      const cancelled = await tx.metalRefining.update({
        where: { id: batch.id },
        data: {
          status: 'CANCELLED',
          cancelReason: dto.cancelReason,
          cancelledAt: new Date(),
          outstandingNetWeight: new Prisma.Decimal(0),
          outstandingFineWeight: new Prisma.Decimal(0),
        },
      })

      await tx.metalRefiningStatusLog.create({
        data: {
          refiningId: batch.id,
          fromStatus: batch.status,
          toStatus: 'CANCELLED',
          action: 'CANCEL_BATCH',
          remarks: dto.cancelReason,
          actorId: dto.actorId ?? null,
          actorName: dto.actorName ?? 'System',
        },
      })

      return cancelled
    })
  }

  async postRefiningAccounting(refiningId: string, dto: PostRefiningAccountingDto) {
    return prisma.$transaction(async (tx) => {
      const batch = await tx.metalRefining.findFirst({
        where: { id: refiningId, companyId: dto.companyId },
      })
      if (!batch) {
        throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
      }
      if (batch.status === 'CANCELLED') {
        throw new Error('CANNOT_POST_CANCELLED: Cannot post refining expenses for a cancelled batch.')
      }
      return postRefiningAccountingInTx(tx, batch, dto)
    })
  }

  async getBatchDetails(companyId: string, idOrNumber: string) {
    const batch = await prisma.metalRefining.findFirst({
      where: {
        companyId,
        OR: [{ id: idOrNumber }, { refiningNumber: idOrNumber }],
      },
      include: {
        warehouse: { select: { id: true, name: true } },
        supplier: true,
        inputItems: {
          include: {
            warehouse: { select: { id: true, name: true } },
            location: { select: { id: true, bin: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        returns: {
          include: {
            outputItem: { select: { id: true, sku: true, itemCode: true, status: true, netWeight: true, fineWeight: true } },
            receivingWarehouse: { select: { id: true, name: true } },
            receivingLocation: { select: { id: true, bin: true } },
            documents: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        statusLogs: { orderBy: { createdAt: 'asc' } },
        documents: { orderBy: { createdAt: 'asc' } },
      },
    })
    if (!batch) {
      throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
    }

    const [rawStockMovements, metalLedgerEntries] = await Promise.all([
      prisma.inventoryLedger.findMany({
        where: { companyId, referenceId: batch.id },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.metalLedgerReference.findMany({
        where: { companyId, referenceId: batch.id },
        include: {
          warehouse: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ])

    const warehouseIds = Array.from(
      new Set(
        rawStockMovements
          .flatMap((sm) => [sm.sourceWarehouseId, sm.destWarehouseId])
          .filter((id): id is string => Boolean(id))
      )
    )
    const itemIds = Array.from(
      new Set(
        rawStockMovements
          .map((sm) => sm.inventoryItemId)
          .filter((id): id is string => Boolean(id))
      )
    )

    const [warehouses, items] = await Promise.all([
      warehouseIds.length > 0
        ? prisma.warehouse.findMany({
            where: { companyId, id: { in: warehouseIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      itemIds.length > 0
        ? prisma.inventoryItem.findMany({
            where: { companyId, id: { in: itemIds } },
            select: { id: true, itemCode: true, purity: true },
          })
        : Promise.resolve([]),
    ])

    const warehouseMap = new Map(warehouses.map((w) => [w.id, w]))
    const itemMap = new Map(items.map((item) => [item.id, item]))

    const stockMovements = rawStockMovements.map((sm) => ({
      ...sm,
      sourceWarehouse: sm.sourceWarehouseId
        ? (warehouseMap.get(sm.sourceWarehouseId) ?? null)
        : null,
      destWarehouse: sm.destWarehouseId
        ? (warehouseMap.get(sm.destWarehouseId) ?? null)
        : null,
      inventoryItem: sm.inventoryItemId
        ? (itemMap.get(sm.inventoryItemId) ?? null)
        : null,
    }))

    return {
      ...batch,
      stockMovements,
      metalLedgerEntries,
    }
  }

  async attachDocument(params: {
    companyId: string
    refiningId: string
    returnId?: string | undefined
    documentType: string
    fileName: string
    storedName: string
    mimeType: string
    fileSize: number
    fileUrl: string
    uploadedById?: string | undefined
    uploadedByName?: string | undefined
  }) {
    const batch = await prisma.metalRefining.findFirst({
      where: { id: params.refiningId, companyId: params.companyId },
      select: { id: true },
    })
    if (!batch) {
      throw new Error('REFINING_BATCH_NOT_FOUND: Refining batch not found.')
    }
    return prisma.metalRefiningDocument.create({
      data: {
        refiningId: params.refiningId,
        returnId: params.returnId ?? null,
        documentType: params.documentType,
        fileName: params.fileName,
        storedName: params.storedName,
        mimeType: params.mimeType,
        fileSize: params.fileSize,
        fileUrl: params.fileUrl,
        uploadedById: params.uploadedById ?? null,
        uploadedByName: params.uploadedByName ?? null,
      },
    })
  }

  async getDocumentForDownload(companyId: string, storedName: string) {
    const safeBase = storedName.split(/[/\\]/).pop() || ''
    if (!safeBase || safeBase !== storedName) {
      throw new Error('INVALID_FILENAME: Malformed document filename.')
    }
    const doc = await prisma.metalRefiningDocument.findFirst({
      where: {
        storedName: safeBase,
        refining: { companyId },
      },
    })
    if (!doc) {
      throw new Error('DOCUMENT_NOT_FOUND: Requested refining document was not found or access is denied.')
    }
    return doc
  }

  async getRefiningReports(
    companyId: string,
    branchId?: string,
    filters?: {
      metalType?: string | undefined
      supplierId?: string | undefined
      status?: string | undefined
      search?: string | undefined
    }
  ) {
    const where: Prisma.MetalRefiningWhereInput = {
      companyId,
      ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
      ...(filters?.metalType ? { metalType: filters.metalType } : {}),
      ...(filters?.supplierId ? { supplierId: filters.supplierId } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.search
        ? {
            OR: [
              { refiningNumber: { contains: filters.search, mode: 'insensitive' } },
              { refinerVendorName: { contains: filters.search, mode: 'insensitive' } },
              { challanNumber: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const batches = await prisma.metalRefining.findMany({
      where,
      include: {
        warehouse: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true, phone: true, gstin: true } },
        inputItems: true,
        returns: {
          include: {
            receivingWarehouse: { select: { id: true, name: true } },
            receivingLocation: { select: { id: true, bin: true } },
          },
          orderBy: { actualReturnDate: 'desc' },
        },
        statusLogs: { orderBy: { createdAt: 'desc' } },
        documents: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    const outstandingStatuses = new Set([
      'DISPATCHED',
      'RECEIVED_AT_REFINERY',
      'REFINING_IN_PROGRESS',
      'PARTIALLY_RETURNED',
      'QUALITY_VERIFICATION',
      'RECONCILIATION_PENDING',
    ])

    let activeCount = 0
    let completedCount = 0
    let outstandingNetWeight = new Prisma.Decimal(0)
    let outstandingFineWeight = new Prisma.Decimal(0)
    let totalDispatchedFine = new Prisma.Decimal(0)
    let totalReturnedFine = new Prisma.Decimal(0)
    let totalLossWeight = new Prisma.Decimal(0)
    let totalExpenses = new Prisma.Decimal(0)

    const vendorPerfMap = new Map<
      string,
      {
        vendorKey: string
        supplierId: string | null
        vendorName: string
        batchCount: number
        completedCount: number
        activeCount: number
        dispatchedFine: Prisma.Decimal
        returnedFine: Prisma.Decimal
        lossFine: Prisma.Decimal
        totalCost: Prisma.Decimal
      }
    >()

    const returnsAudit: any[] = []
    const outstandingBatches: any[] = []
    const expenseLedger: any[] = []

    for (const b of batches) {
      if (b.status !== 'CANCELLED' && b.status !== 'REJECTED') {
        if (b.status === 'COMPLETED') {
          completedCount += 1
        } else {
          activeCount += 1
        }
        if (outstandingStatuses.has(b.status)) {
          outstandingBatches.push(b)
          outstandingNetWeight = outstandingNetWeight.add(b.outstandingNetWeight || 0)
          outstandingFineWeight = outstandingFineWeight.add(b.outstandingFineWeight || 0)
        }
        if (b.status !== 'DRAFT' && b.status !== 'PENDING_APPROVAL') {
          totalDispatchedFine = totalDispatchedFine.add(b.inputFineWeight || 0)
        }
        totalReturnedFine = totalReturnedFine.add(b.outputFineWeight || 0)
        totalLossWeight = totalLossWeight.add(b.refiningLossWeight || 0)
        totalExpenses = totalExpenses.add(b.totalRefiningCost || 0)
      }

      const vName = b.refinerVendorName || b.supplier?.name || 'Unassigned Refinery'
      const vKey = b.supplierId || vName.toUpperCase()
      const vp = vendorPerfMap.get(vKey) || {
        vendorKey: vKey,
        supplierId: b.supplierId ?? null,
        vendorName: vName,
        batchCount: 0,
        completedCount: 0,
        activeCount: 0,
        dispatchedFine: new Prisma.Decimal(0),
        returnedFine: new Prisma.Decimal(0),
        lossFine: new Prisma.Decimal(0),
        totalCost: new Prisma.Decimal(0),
      }
      if (b.status !== 'CANCELLED' && b.status !== 'REJECTED') {
        vp.batchCount += 1
        if (b.status === 'COMPLETED') vp.completedCount += 1
        else vp.activeCount += 1
        vp.dispatchedFine = vp.dispatchedFine.add(b.inputFineWeight || 0)
        vp.returnedFine = vp.returnedFine.add(b.outputFineWeight || 0)
        vp.lossFine = vp.lossFine.add(b.refiningLossWeight || 0)
        vp.totalCost = vp.totalCost.add(b.totalRefiningCost || 0)
      }
      vendorPerfMap.set(vKey, vp)

      for (const r of b.returns) {
        returnsAudit.push({
          ...r,
          refiningNumber: b.refiningNumber,
          metalType: b.metalType,
          inputPurity: b.inputPurity,
          targetPurity: b.targetPurity,
          refinerVendorName: vName,
          batchRecoveryPct: Number(b.recoveryPercentage),
        })
      }

      if (new Prisma.Decimal(b.totalRefiningCost || 0).gt(0) || b.vendorInvoiceNumber) {
        expenseLedger.push({
          id: b.id,
          refiningNumber: b.refiningNumber,
          refiningDate: b.refiningDate,
          metalType: b.metalType,
          vendorName: vName,
          vendorInvoiceNumber: b.vendorInvoiceNumber,
          serviceCharge: Number(b.serviceCharge),
          chargeMethod: b.chargeMethod,
          labourCharges: Number(b.labourCharges),
          transportCharges: Number(b.transportCharges),
          otherExpenses: Number(b.otherExpenses),
          taxAmount: Number(b.taxAmount),
          totalRefiningCost: Number(b.totalRefiningCost),
          paymentStatus: b.paymentStatus,
          paymentReference: b.paymentReference,
          accountingPosted: b.accountingPosted,
          journalEntryId: b.journalEntryId,
          supplierLedgerId: b.supplierLedgerId,
        })
      }
    }

    const avgRecoveryPct = totalDispatchedFine.gt(0)
      ? totalReturnedFine.div(totalDispatchedFine).mul(100).toDecimalPlaces(2).toNumber()
      : 0

    const refineryPerformance = Array.from(vendorPerfMap.values()).map((vp) => ({
      supplierId: vp.supplierId,
      vendorName: vp.vendorName,
      batchCount: vp.batchCount,
      completedCount: vp.completedCount,
      activeCount: vp.activeCount,
      dispatchedFineWeight: vp.dispatchedFine.toDecimalPlaces(4).toNumber(),
      returnedFineWeight: vp.returnedFine.toDecimalPlaces(4).toNumber(),
      lossFineWeight: vp.lossFine.toDecimalPlaces(4).toNumber(),
      avgRecoveryPercentage: vp.dispatchedFine.gt(0)
        ? vp.returnedFine.div(vp.dispatchedFine).mul(100).toDecimalPlaces(2).toNumber()
        : 0,
      totalCost: vp.totalCost.toDecimalPlaces(2).toNumber(),
    }))

    return {
      summary: {
        totalBatches: batches.length,
        activeBatches: activeCount,
        completedBatches: completedCount,
        outstandingNetWeight: outstandingNetWeight.toDecimalPlaces(4).toNumber(),
        outstandingFineWeight: outstandingFineWeight.toDecimalPlaces(4).toNumber(),
        totalDispatchedFine: totalDispatchedFine.toDecimalPlaces(4).toNumber(),
        totalReturnedFine: totalReturnedFine.toDecimalPlaces(4).toNumber(),
        avgRecoveryPercentage: avgRecoveryPct,
        totalLossWeight: totalLossWeight.toDecimalPlaces(4).toNumber(),
        totalExpenses: totalExpenses.toDecimalPlaces(2).toNumber(),
      },
      batches,
      outstandingBatches,
      returnsAudit,
      refineryPerformance,
      expenseLedger,
    }
  }
}

export const refiningWorkflowService = new RefiningWorkflowService()
