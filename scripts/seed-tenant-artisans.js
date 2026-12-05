const { PrismaClient } = require('../backend/node_modules/@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const companyId = 'cmur6n8zq0001yrhme2umaf3i';
  const branchId = 'cmur6n96l0003yrhm1xkl1wuo';

  console.log('Seeding external artisan and ongoing job cards for main company...');

  // 1. Find or create External Artisan
  let externalArtisan = await prisma.karigar.findFirst({
    where: {
      companyId,
      artisanType: 'EXTERNAL_ARTISAN',
    },
  });

  if (!externalArtisan) {
    externalArtisan = await prisma.karigar.create({
      data: {
        code: 'EA-0001',
        name: 'Kailash Choksi',
        artisanType: 'EXTERNAL_ARTISAN',
        workshopName: 'Shri Navkar Handcraft Studio',
        phone: '+91 98765 43210',
        address: '24 Zaveri Bazaar, Kalbadevi, Mumbai',
        specialization: 'Diamond Setting & Hand Engraving',
        labourRate: 250,
        labourRateType: 'PER_PIECE',
        paymentType: 'PER_JOB',
        status: 'ACTIVE',
        companyId,
        branchId,
      },
    });
    console.log('Created External Artisan:', externalArtisan.name, externalArtisan.code);
  } else {
    console.log('Found existing External Artisan:', externalArtisan.name, externalArtisan.code);
  }

  // 2. Find Contract Worker Suresh Babu
  const sureshBabu = await prisma.karigar.findFirst({
    where: { companyId, artisanType: 'CONTRACT_WORKER' },
  });
  console.log('Contract Worker:', sureshBabu?.name, sureshBabu?.id);

  // 3. Find or create Job Cards for External Artisan
  // Finished Job Card for Kailash Choksi
  let extFinishedJob = await prisma.jobCard.findFirst({
    where: { karigarId: externalArtisan.id, status: 'COMPLETED' },
  });

  if (!extFinishedJob) {
    extFinishedJob = await prisma.jobCard.create({
      data: {
        jobCardNumber: 'JC-EA-FIN-001',
        operation: 'Hand Setting & Filigree',
        status: 'COMPLETED',
        priority: 'HIGH',
        plannedQuantity: 2,
        completedQuantity: 2,
        issuedWeight: 14.5,
        returnedWeight: 14.2,
        lossWeight: 0.3,
        labourRate: 350,
        labourRateType: 'PER_PIECE',
        labourCost: 700,
        companyId,
        branchId,
        karigarId: externalArtisan.id,
      },
    });
    await prisma.manufacturingProductionOutput.create({
      data: {
        outputNumber: 'OUT-EA-001',
        jobCardId: extFinishedJob.id,
        quantity: 2,
        grossWeight: 14.2,
        netWeight: 14.2,
        qcStatus: 'APPROVED',
        companyId,
        branchId,
      },
    });
    console.log('Created Finished Job Card for External Artisan:', extFinishedJob.jobCardNumber);
  }

  // Ongoing Job Card for Kailash Choksi
  let extOngoingJob = await prisma.jobCard.findFirst({
    where: { karigarId: externalArtisan.id, status: { in: ['IN_PROGRESS', 'ASSIGNED'] } },
  });

  if (!extOngoingJob) {
    extOngoingJob = await prisma.jobCard.create({
      data: {
        jobCardNumber: 'JC-EA-ONG-002',
        operation: 'Diamond Solitaire Pave Setting',
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        plannedQuantity: 1,
        completedQuantity: 0,
        issuedWeight: 8.8,
        returnedWeight: 0,
        lossWeight: 0,
        labourRate: 500,
        labourRateType: 'PER_PIECE',
        labourCost: 500,
        companyId,
        branchId,
        karigarId: externalArtisan.id,
      },
    });
    console.log('Created Ongoing Job Card for External Artisan:', extOngoingJob.jobCardNumber);
  }

  // 4. Ensure Suresh Babu has an Ongoing Job Card
  if (sureshBabu) {
    let sureshOngoing = await prisma.jobCard.findFirst({
      where: { karigarId: sureshBabu.id, status: { in: ['IN_PROGRESS', 'ASSIGNED'] } },
    });

    if (!sureshOngoing) {
      sureshOngoing = await prisma.jobCard.create({
        data: {
          jobCardNumber: 'JC-CW-ONG-001',
          operation: 'Gold Casting & Tree Assembly',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          plannedQuantity: 3,
          completedQuantity: 1,
          issuedWeight: 22.4,
          returnedWeight: 0,
          lossWeight: 0,
          labourRate: 150,
          labourRateType: 'PER_GRAM',
          labourCost: 3360,
          companyId,
          branchId,
          karigarId: sureshBabu.id,
        },
      });
      console.log('Created Ongoing Job Card for Contract Worker Suresh Babu:', sureshOngoing.jobCardNumber);
    }
  }

  console.log('Successfully completed seeding for main company artisans & job cards.');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
