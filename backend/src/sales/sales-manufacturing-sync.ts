import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'

/**
 * Synchronizes the SalesOrder status dynamically based on linked production orders and outputs.
 * Follows the lifecycle:
 * CONFIRMED -> PARTIALLY_IN_PRODUCTION -> IN_PRODUCTION -> PARTIALLY_MANUFACTURED -> MANUFACTURED
 * If all production orders are cancelled, reverts to CONFIRMED.
 */
export async function syncSalesOrderStatusFromManufacturing(
  salesOrderId: string,
  tx?: Prisma.TransactionClient
): Promise<string | null> {
  const db = tx ?? prisma

  const salesOrder = await db.salesOrder.findUnique({
    where: { id: salesOrderId },
    include: {
      items: true,
      manufacturingOrders: {
        where: { status: { not: 'CANCELLED' } },
        include: {
          productionOutputs: {
            where: { qcStatus: { not: 'REJECTED' } },
            select: { quantity: true },
          },
        },
      },
    },
  })

  if (!salesOrder) return null

  // Terminal / delivered statuses should not be overwritten
  if (salesOrder.status === 'CANCELLED' || salesOrder.status === 'DELIVERED') {
    return salesOrder.status
  }

  // Items requiring manufacturing
  const itemsRequiringMfg = salesOrder.items.filter(
    (item) => item.status !== 'CANCELLED' && item.itemType !== 'SERVICE'
  )

  const totalRequiredQuantity = itemsRequiringMfg.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  )

  if (totalRequiredQuantity <= 0) {
    return salesOrder.status
  }

  const activeOrders = salesOrder.manufacturingOrders || []

  const totalAllocatedQuantity = activeOrders.reduce(
    (sum, mo) => sum + Number(mo.quantity || 0),
    0
  )

  const totalManufacturedQuantity = activeOrders.reduce((sum, mo) => {
    const outputsQty = (mo.productionOutputs || []).reduce(
      (oSum, out) => oSum + Number(out.quantity || 0),
      0
    )
    if (mo.status === 'COMPLETED') {
      return sum + Math.max(Number(mo.quantity || 0), outputsQty)
    }
    return sum + outputsQty
  }, 0)

  let newStatus = salesOrder.status

  if (totalManufacturedQuantity >= totalRequiredQuantity && totalRequiredQuantity > 0) {
    newStatus = 'MANUFACTURED'
  } else if (totalManufacturedQuantity > 0) {
    newStatus = 'PARTIALLY_MANUFACTURED'
  } else if (totalAllocatedQuantity >= totalRequiredQuantity && totalRequiredQuantity > 0) {
    newStatus = 'IN_PRODUCTION'
  } else if (totalAllocatedQuantity > 0) {
    newStatus = 'PARTIALLY_IN_PRODUCTION'
  } else {
    // If no active production orders remain, revert from mfg statuses to CONFIRMED
    if (
      [
        'PARTIALLY_IN_PRODUCTION',
        'IN_PRODUCTION',
        'PARTIALLY_MANUFACTURED',
        'MANUFACTURED',
      ].includes(salesOrder.status)
    ) {
      newStatus = 'CONFIRMED'
    }
  }

  if (newStatus !== salesOrder.status) {
    await db.salesOrder.update({
      where: { id: salesOrderId },
      data: { status: newStatus },
    })
  }

  return newStatus
}
