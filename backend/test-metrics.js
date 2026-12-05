const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function test() {
  const companyId = 'cmur6n8zq0001yrhme2umaf3i';
  const branchId = 'cmur6n96l0003yrhm1xkl1wuo';
  const whereScope = {
    companyId,
    ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
  };
  try {
    console.log('Testing manufacturingOrder.count...');
    const totalOrders = await prisma.manufacturingOrder.count({ where: whereScope });
    console.log('totalOrders:', totalOrders);

    console.log('Testing jobCard.count...');
    const totalJobCards = await prisma.jobCard.count({ where: whereScope });
    console.log('totalJobCards:', totalJobCards);

    console.log('Testing manufacturingProductionOutput.aggregate...');
    const outputs = await prisma.manufacturingProductionOutput.aggregate({
      where: { ...whereScope, qcStatus: 'APPROVED' },
      _sum: { quantity: true, grossWeight: true },
    });
    console.log('outputs:', outputs);

    console.log('Testing manufacturingProductionOutput cost aggregate...');
    const outputCosts = await prisma.manufacturingProductionOutput.aggregate({
      where: whereScope,
      _sum: { totalCost: true },
    });
    console.log('outputCosts:', outputCosts);

    console.log('Testing manufacturingMaterialTransaction.aggregate...');
    const issuedAgg = await prisma.manufacturingMaterialTransaction.aggregate({
      where: { ...whereScope, transactionType: 'PRODUCTION_ISSUE' },
      _sum: { grossWeight: true },
    });
    console.log('issuedAgg:', issuedAgg);

    console.log('Testing manufacturingWastageRecovery.aggregate...');
    const wastageAgg = await prisma.manufacturingWastageRecovery.aggregate({
      where: whereScope,
      _sum: { grossWeight: true, actualRecoveryWeight: true, estimatedValue: true },
    });
    console.log('wastageAgg:', wastageAgg);

    console.log('ALL METRICS QUERIES SUCCEEDED!');
  } catch (err) {
    console.error('ERROR in metrics query:', err);
  } finally {
    await prisma.$disconnect();
  }
}
test();

