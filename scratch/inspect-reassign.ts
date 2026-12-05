import { prisma } from '../backend/src/prisma';

async function main() {
  const k = await prisma.karigar.findFirst({ where: { name: { contains: 'Rameshwar' } } });
  console.log('Karigar:', k ? { id: k.id, name: k.name, code: k.code, branchId: k.branchId, companyId: k.companyId, status: k.status } : null);

  const e = await prisma.employee.findFirst({ where: { OR: [{ firstName: { contains: 'Rameshwar' } }, { lastName: { contains: 'Rameshwar' } }] } });
  console.log('Employee:', e ? { id: e.id, name: `${e.firstName} ${e.lastName}`, branchId: e.branchId, companyId: e.companyId, status: e.status } : null);

  const jc = await prisma.manufacturingJobCard.findFirst({ where: { jobCardNumber: { contains: 'MVYXF8GS' } } });
  console.log('JobCard:', jc ? { id: jc.id, number: jc.jobCardNumber, branchId: jc.branchId, companyId: jc.companyId, karigarId: jc.karigarId, employeeId: jc.employeeId } : null);

  const allK = await prisma.karigar.findMany({ select: { id: true, name: true, branchId: true } });
  console.log('All Karigars:', allK);
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });

