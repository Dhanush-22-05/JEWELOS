import { prisma } from '../backend/src/lib/prisma'

async function main() {
  const outputs = await prisma.manufacturingProductionOutput.findMany({
    take: 5,
    include: {
      product: { select: { id: true, name: true, sku: true } },
      manufacturingOrder: {
        include: {
          customer: true,
          salesOrder: true,
          salesOrderItem: true,
          bom: true,
          jobCards: {
            include: {
              karigar: true,
            },
          },
        },
      },
    },
  })
  console.log(`Outputs sample (${outputs.length}):`)
  for (const op of outputs) {
    console.log(`Output: ${op.outputNumber}, QC: ${op.qcStatus}, Qty: ${op.quantity}, GrossWt: ${op.grossWeight}, NetWt: ${op.netWeight}, Product: ${op.product?.name}`)
    console.log(`  Linked MO: ${op.manufacturingOrder?.orderNumber}, SalesOrder: ${op.manufacturingOrder?.salesOrder?.orderNumber ?? 'None'}, Customer: ${op.manufacturingOrder?.customer?.firstName ?? 'None'}`)
    if (op.manufacturingOrder?.jobCards?.length) {
      console.log(`  JobCard: ${op.manufacturingOrder.jobCards[0].jobCardNumber}, Karigar: ${op.manufacturingOrder.jobCards[0].karigar?.name}`)
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect())
