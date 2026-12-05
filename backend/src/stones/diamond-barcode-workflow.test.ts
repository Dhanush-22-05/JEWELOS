import test from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { StonesRepository } from './stones.repository'
import { TagsRepository } from '../tags/tags.repository'
import { SalesRepository } from '../sales/sales.repository'

test('Complete Diamond Barcode Workflow: creation, tag generation, POS lookup, sale, and Stone Ledger integration', async () => {
  // In-memory data store for the test
  let diamonds: any[] = []
  let inventoryItems: any[] = []
  let inventoryLedgers: any[] = []
  let stoneGemLedgers: any[] = []
  let tags: any[] = []
  let salesInvoices: any[] = []
  let salesPayments: any[] = []
  let customerLedgers: any[] = []

  let counterValue = 1

  const mockDb: any = {
    $transaction: async (fn: any) => fn(mockDb),

    customer: {
      findUnique: async () => null,
    },

    inventoryItemCodeCounter: {
      upsert: async () => ({
        lastValue: counterValue++,
      }),
    },
    inventoryItemCodeReservation: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 1 }),
      update: async () => ({}),
    },

    diamondMaster: {
      findFirst: async ({ where }: any) => {
        return diamonds.find(d => {
          if (where.companyId && d.companyId !== where.companyId) return false
          if (where.status && where.status !== d.status) {
            if (typeof where.status === 'object' && where.status.not && d.status === where.status.not) return false
            if (typeof where.status === 'string' && d.status !== where.status) return false
          }
          if (where.sku && d.sku.toLowerCase() === where.sku.toLowerCase()) return true
          if (where.barcode && d.barcode && d.barcode.toLowerCase() === where.barcode.toLowerCase()) return true
          if (where.id && d.id === where.id) return true
          if (where.OR) {
            return where.OR.some((cond: any) => {
              if (cond.barcode && d.barcode && d.barcode.toLowerCase() === cond.barcode.toLowerCase()) return true
              if (cond.sku && d.sku.toLowerCase() === cond.sku.toLowerCase()) return true
              return false
            })
          }
          return false
        }) || null
      },
      create: async ({ data }: any) => {
        const item = { id: `dia-${Date.now()}-${Math.random()}`, createdAt: new Date(), ...data }
        diamonds.push(item)
        return item
      },
      update: async ({ where, data }: any) => {
        const item = diamonds.find(d => d.id === where.id)
        if (item) Object.assign(item, data)
        return item
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0
        for (const d of diamonds) {
          if (where.id && d.id !== where.id) continue
          if (where.companyId && d.companyId !== where.companyId) continue
          if (where.status && where.status.not && d.status === where.status.not) continue
          if (where.status && typeof where.status === 'string' && d.status !== where.status) continue
          if (where.OR) {
            const matchesOr = where.OR.some((cond: any) => {
              if (cond.barcode && d.barcode && d.barcode.toLowerCase() === cond.barcode.toLowerCase()) return true
              if (cond.sku && d.sku.toLowerCase() === cond.sku.toLowerCase()) return true
              return false
            })
            if (!matchesOr) continue
          }
          Object.assign(d, data)
          count++
        }
        return { count }
      },
    },

    warehouse: {
      findFirst: async () => ({ id: 'wh-main-vault', name: 'Main Vault', code: 'VLT-MAIN' }),
    },

    inventoryItem: {
      findFirst: async ({ where }: any) => {
        return inventoryItems.find(inv => {
          if (where.companyId && inv.companyId !== where.companyId) return false
          if (where.id && inv.id !== where.id) return false
          if (where.status && inv.status !== where.status) return false
          if (where.id) return true
          if (where.sku && inv.sku.toLowerCase() === where.sku.toLowerCase()) return true
          if (where.barcode && inv.barcode && inv.barcode.toLowerCase() === where.barcode.toLowerCase()) return true
          if (where.itemCode && inv.itemCode && inv.itemCode.toLowerCase() === where.itemCode.toLowerCase()) return true
          if (where.OR) {
            return where.OR.some((cond: any) => {
              const val = cond.barcode?.equals || cond.itemCode?.equals || cond.sku?.equals || cond.barcode || cond.itemCode || cond.sku
              if (val) {
                if (inv.barcode && inv.barcode.toLowerCase() === val.toLowerCase()) return true
                if (inv.itemCode && inv.itemCode.toLowerCase() === val.toLowerCase()) return true
                if (inv.sku && inv.sku.toLowerCase() === val.toLowerCase()) return true
              }
              return false
            })
          }
          return false
        }) || null
      },
      findUnique: async ({ where }: any) => {
        return inventoryItems.find(inv => inv.id === where.id) || null
      },
      findMany: async () => inventoryItems,
      create: async ({ data }: any) => {
        const item = {
          id: `inv-${Date.now()}-${Math.random()}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
          tag: null,
          product: null,
          category: null,
          branch: { name: 'Main Branch' },
        }
        inventoryItems.push(item)
        return item
      },
      update: async ({ where, data }: any) => {
        const item = inventoryItems.find(i => i.id === where.id)
        if (item) Object.assign(item, data)
        return item
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0
        for (const i of inventoryItems) {
          if (where.id && i.id !== where.id) continue
          if (where.companyId && i.companyId !== where.companyId) continue
          if (where.status && i.status !== where.status) continue
          if (where.quantity && where.quantity.gte) {
            if (new Prisma.Decimal(i.quantity).lessThan(where.quantity.gte)) continue
          }
          Object.assign(i, data)
          count++
        }
        return { count }
      },
    },

    inventoryLedger: {
      findUnique: async () => null,
      findFirst: async () => null,
      create: async ({ data }: any) => {
        const item = { id: `mov-${Date.now()}-${Math.random()}`, ...data }
        inventoryLedgers.push(item)
        return item
      },
    },

    stoneGemLedgerReference: {
      findFirst: async ({ where }: any) => {
        return stoneGemLedgers.find(s => {
          if (where.companyId && s.companyId !== where.companyId) return false
          if (where.referenceType && s.referenceType !== where.referenceType) return false
          if (where.referenceId && s.referenceId !== where.referenceId) return false
          return false
        }) || null
      },
      create: async ({ data }: any) => {
        const item = { id: `stone-ledger-${Date.now()}-${Math.random()}`, ...data }
        stoneGemLedgers.push(item)
        return item
      },
      findMany: async () => stoneGemLedgers,
    },

    tag: {
      findFirst: async ({ where }: any) => {
        return tags.find(t => {
          if (where.companyId && t.companyId !== where.companyId) return false
          if (where.tagNumber && t.tagNumber.toLowerCase() === (where.tagNumber.equals || where.tagNumber).toLowerCase()) return true
          if (where.inventoryItemId && t.inventoryItemId === where.inventoryItemId) return true
          return false
        }) || null
      },
      findUnique: async ({ where }: any) => {
        return tags.find(t => t.id === where.id || t.tagNumber === where.tagNumber) || null
      },
      create: async ({ data }: any) => {
        const item = { id: `tag-${Date.now()}-${Math.random()}`, createdAt: new Date(), ...data }
        tags.push(item)
        const inv = inventoryItems.find(i => i.id === data.inventoryItemId)
        if (inv) inv.tag = item
        return item
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0
        for (const t of tags) {
          if (where.inventoryItemId && t.inventoryItemId !== where.inventoryItemId) continue
          if (where.companyId && t.companyId !== where.companyId) continue
          Object.assign(t, data)
          count++
        }
        return { count }
      },
    },

    tagCounter: {
      findUnique: async () => null,
      upsert: async () => ({ lastValue: 1 }),
    },

    salesInvoice: {
      create: async ({ data }: any) => {
        const item = { id: `inv-${Date.now()}-${Math.random()}`, createdAt: new Date(), ...data }
        salesInvoices.push(item)
        return item
      },
      update: async ({ where, data }: any) => {
        const item = salesInvoices.find(i => i.id === where.id)
        if (item) Object.assign(item, data)
        return item
      },
      count: async () => salesInvoices.length,
    },

    salesPayment: {
      findUnique: async () => null,
      findFirst: async () => null,
      create: async ({ data }: any) => {
        const item = { id: `pay-${Date.now()}-${Math.random()}`, ...data }
        salesPayments.push(item)
        return item
      },
    },

    customerLedger: {
      findFirst: async () => null,
      create: async ({ data }: any) => {
        const item = { id: `cust-led-${Date.now()}-${Math.random()}`, ...data }
        customerLedgers.push(item)
        return item
      },
    },

    stockBalance: {
      findFirst: async () => null,
      create: async ({ data }: any) => data,
      update: async ({ data }: any) => data,
    },

    ...(() => {
      const accounts = new Map<string, any>()
      const mappings = new Map<string, any>()
      const journals: any[] = []
      return {
        account: {
          count: async () => accounts.size,
          upsert: async ({ where, create }: any) => {
            const key = `${where.companyId_code.companyId}:${where.companyId_code.code}`
            if (!accounts.has(key)) {
              accounts.set(key, { id: `acc-${accounts.size + 1}`, balance: 0, ...create })
            }
            return accounts.get(key)
          },
          findUnique: async ({ where }: any) => {
            if (where.id) return [...accounts.values()].find((a) => a.id === where.id) ?? null
            if (where.companyId_code) {
              return accounts.get(`${where.companyId_code.companyId}:${where.companyId_code.code}`) ?? null
            }
            return null
          },
          findFirst: async ({ where }: any) =>
            [...accounts.values()].find(
              (a) => (!where?.companyId || a.companyId === where.companyId) && (!where?.code || a.code === where.code)
            ) ?? null,
          update: async ({ where, data }: any) => {
            const acc = [...accounts.values()].find((a) => a.id === where.id)
            if (acc && data?.balance?.increment) {
              acc.balance = Number(acc.balance || 0) + Number(data.balance.increment)
            }
            return acc ?? null
          },
        },
        accountMapping: {
          findUnique: async ({ where }: any) =>
            mappings.get(`${where.companyId_mappingKey.companyId}:${where.companyId_mappingKey.mappingKey}`) ?? null,
          create: async ({ data }: any) => {
            const row = { id: `map-${mappings.size + 1}`, ...data }
            mappings.set(`${data.companyId}:${data.mappingKey}`, row)
            return row
          },
        },
        journalEntry: {
          findUnique: async ({ where }: any) => {
            const k = where.companyId_sourceTransactionType_sourceTransactionId
            if (!k) return null
            return (
              journals.find(
                (j) =>
                  j.companyId === k.companyId &&
                  j.sourceTransactionType === k.sourceTransactionType &&
                  j.sourceTransactionId === k.sourceTransactionId
              ) ?? null
            )
          },
          count: async () => journals.length,
          create: async ({ data }: any) => {
            const row = { ...data, lines: data.lines?.create ?? [] }
            journals.push(row)
            return row
          },
        },
      }
    })(),
  }

  const stonesRepo = new StonesRepository(mockDb)
  const tagsRepo = new TagsRepository()
  ;(tagsRepo as any).prisma = mockDb
  // Replace direct prisma reference on tags repo
  ;(globalThis as any).prisma = mockDb

  const companyId = 'company-test-jewel-1'
  const branchId = 'branch-main-1'

  // =========================================================================
  // STEP 1: Create a Certified Diamond in Diamond Inventory
  // =========================================================================
  const createdDiamond = await stonesRepo.createDiamond(
    {
      sku: 'DIA-SOLITAIRE-001',
      shape: 'ROUND',
      cut: 'EXCELLENT',
      color: 'D',
      clarity: 'VVS1',
      carat: 2.05,
      costPrice: 400000,
      sellingPrice: 520000,
      certificateNumber: 'GIA-2489102482',
      certificateIssuer: 'GIA',
    },
    companyId,
    branchId
  )

  // Verify diamond persistence & barcode allocation
  assert.equal(createdDiamond.sku, 'DIA-SOLITAIRE-001')
  assert.ok(createdDiamond.barcode, 'Must generate a unique diamond barcode')
  assert.ok(createdDiamond.barcode.startsWith('DMD-'), 'Barcode must use DMD- prefix')
  const allocatedBarcode = createdDiamond.barcode

  // Verify InventoryItem was automatically created with itemType DIAMOND
  const linkedInvItem = inventoryItems.find(i => i.barcode === allocatedBarcode)
  assert.ok(linkedInvItem, 'InventoryItem must exist with allocated diamond barcode')
  assert.equal(linkedInvItem.itemType, 'DIAMOND')
  assert.equal(linkedInvItem.status, 'IN_STOCK')
  assert.equal(linkedInvItem.grossWeight.toString(), '0.41') // 2.05 ct * 0.2 = 0.41g
  assert.equal(linkedInvItem.fineWeight.toString(), '2.05')
  assert.equal(linkedInvItem.sellingPrice.toString(), '520000')

  // Verify initial opening StoneGemLedgerReference entry
  const openingStoneLedger = stoneGemLedgers.find(s => s.referenceId === createdDiamond.id)
  assert.ok(openingStoneLedger, 'StoneGemLedgerReference opening entry must be recorded')
  assert.equal(openingStoneLedger.transactionType, 'DIAMOND_RECEIPT')
  assert.equal(openingStoneLedger.creditCarat.toString(), '2.05')
  assert.equal(openingStoneLedger.debitCarat.toString(), '0')

  // =========================================================================
  // STEP 2: POS Barcode Resolution (Untagged piece scanning)
  // =========================================================================
  // The user scans the diamond barcode DMD-XXXXXX directly in POS
  const resolvedDirectly = await mockDb.inventoryItem.findFirst({
    where: {
      companyId,
      OR: [
        { barcode: { equals: allocatedBarcode, mode: 'insensitive' } },
        { itemCode: { equals: allocatedBarcode, mode: 'insensitive' } },
        { sku: { equals: allocatedBarcode, mode: 'insensitive' } },
      ],
    },
  })
  assert.ok(resolvedDirectly, 'POS must resolve diamond by stored barcode')
  assert.equal(resolvedDirectly.status, 'IN_STOCK', 'Diamond must be available for sale')
  assert.equal(resolvedDirectly.itemType, 'DIAMOND')

  // =========================================================================
  // STEP 3: Complete Sale via Sales Invoice
  // =========================================================================
  const salesRepo = new SalesRepository()
  ;(salesRepo as any).client = mockDb

  const saleResult = await salesRepo.createSalesInvoice({
    companyId,
    branchId,
    customerId: 'cust-walk-in-1',
    discountAmount: 0,
    items: [
      {
        inventoryItemId: linkedInvItem.id,
        sku: createdDiamond.sku,
        barcode: allocatedBarcode,
        name: `2.05ct ROUND Diamond (D/VVS1)`,
        itemType: 'DIAMOND',
        quantity: 1,
        unitRate: 520000,
        metalRate: 0,
        metalValue: 0,
        makingCharge: 0,
        diamondValue: 520000,
        grossWeight: 0.41,
        netWeight: 0.41,
        fineWeight: 2.05,
        stoneWeight: 2.05,
        taxRate: 3.0,
      },
    ],
    payments: [
      { paymentMode: 'CARD', amount: 535600 },
    ],
  })

  assert.ok(saleResult, 'Sale invoice must be created successfully')
  assert.ok(saleResult.invoiceNumber, 'Must return generated invoice number')

  // =========================================================================
  // STEP 4: Verify Inventory & DiamondMaster status updated to SOLD
  // =========================================================================
  const soldInvItem = inventoryItems.find(i => i.id === linkedInvItem.id)
  assert.equal(soldInvItem?.status, 'SOLD', 'InventoryItem status must be updated to SOLD')

  const soldDiamondMaster = diamonds.find(d => d.id === createdDiamond.id)
  assert.equal(soldDiamondMaster?.status, 'SOLD', 'DiamondMaster status must be updated to SOLD')

  // =========================================================================
  // STEP 5: Verify Stone Ledger SALE Entry linked to Invoice
  // =========================================================================
  const saleStoneLedger = stoneGemLedgers.find(
    s => s.referenceType === 'SALES_INVOICE' && s.referenceId === saleResult.id
  )
  assert.ok(saleStoneLedger, 'StoneGemLedgerReference SALE entry must be created and linked to invoice')
  assert.equal(saleStoneLedger.transactionType, 'DIAMOND_SALE')
  assert.equal(saleStoneLedger.stoneType, 'DIAMOND')
  assert.equal(saleStoneLedger.debitCarat.toString(), '2.05', 'Debit carat must match diamond carat weight')
  assert.equal(saleStoneLedger.creditCarat.toString(), '0')

  // =========================================================================
  // STEP 6: Duplicate Sale Prevention (Double-Selling Protection)
  // =========================================================================
  await assert.rejects(
    async () => {
      await salesRepo.createSalesInvoice({
        companyId,
        branchId,
        customerId: 'cust-walk-in-2',
        discountAmount: 0,
        items: [
          {
            inventoryItemId: linkedInvItem.id,
            sku: createdDiamond.sku,
            barcode: allocatedBarcode,
            name: `2.05ct ROUND Diamond (D/VVS1)`,
            itemType: 'DIAMOND',
            quantity: 1,
            unitRate: 520000,
            metalRate: 0,
            metalValue: 0,
            makingCharge: 0,
            diamondValue: 520000,
            grossWeight: 0.41,
            netWeight: 0.41,
            fineWeight: 2.05,
            stoneWeight: 2.05,
            taxRate: 3.0,
          },
        ],
      })
    },
    {
      message: /is not available for sale|is no longer available for sale/i,
    }
  )
})
