import { prisma } from '../backend/src/lib/prisma';

async function diagnose() {
  console.log('--- 1. JOB CARDS ---');
  const jobCards = await prisma.jobCard.findMany({
    take: 5,
    include: {
      karigar: true,
      employee: true,
      manufacturingOrder: true,
    }
  });
  console.log('Found', jobCards.length, 'job cards:');
  for (const j of jobCards) {
    console.log({
      id: j.id,
      jobCardNumber: j.jobCardNumber,
      status: j.status,
      companyId: j.companyId,
      branchId: j.branchId,
      karigarId: j.karigarId,
      employeeId: j.employeeId,
      operation: j.operation
    });
  }

  console.log('\n--- 2. KARIGARS ---');
  const karigars = await prisma.karigar.findMany({
    take: 5,
    select: { id: true, code: true, name: true, status: true, companyId: true, branchId: true }
  });
  console.log('Found', karigars.length, 'karigars:', karigars);

  console.log('\n--- 1.1 FIND JOB CARD JC-MVYXF8GS ---');
  const targetCard = await prisma.jobCard.findFirst({
    where: { jobCardNumber: 'JC-MVYXF8GS' },
    include: {
      karigar: true,
      employee: true,
      manufacturingOrder: true,
    }
  });
  console.log('Target JC-MVYXF8GS:', targetCard);

  console.log('\n--- 3. EMPLOYEES ---');
  const employees = await prisma.employee.findMany({
    take: 5,
    select: { id: true, name: true, status: true, companyId: true, branchId: true }
  });
  console.log('Found', employees.length, 'employees:', employees);

  console.log('\n--- 4. MANUFACTURING DASHBOARD METRICS ---');
  const testCompanyId = targetCard ? targetCard.companyId : (jobCards[0]?.companyId ?? 'cmur6n8zq0001yrhme2umaf3i');
  const testBranchId = targetCard ? targetCard.branchId : (jobCards[0]?.branchId ?? 'cmur6n96l0003yrhm1xkl1wuo');
  console.log(`Testing dashboard metrics for companyId: ${testCompanyId}, branchId: ${testBranchId}`);
  try {
    const { manufacturingService } = await import('../backend/src/manufacturing/manufacturing.controller');
    const metrics = await manufacturingService.getDashboardMetrics({ companyId: testCompanyId, branchId: testBranchId ?? undefined });
    console.log('Metrics successfully retrieved for branch:', Object.keys(metrics), metrics);

    console.log('Testing dashboard metrics for company ALL branches (branchId: undefined):');
    const metricsAll = await manufacturingService.getDashboardMetrics({ companyId: testCompanyId, branchId: undefined });
    console.log('Metrics successfully retrieved for all branches:', Object.keys(metricsAll));

    console.log('\n--- 5. LIVE HTTP REQUEST TESTS ---');
    const loginRes = await fetch('http://127.0.0.1:3000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'platform.verifier@jewelos.test',
        password: 'SecurePassword123!',
      }),
    });
    console.log('Login HTTP status:', loginRes.status);
    const loginData: any = await loginRes.json();
    const token = loginData?.data?.accessToken || loginData?.accessToken || loginData?.token;
    console.log('Token acquired:', Boolean(token));

    if (token) {
      const metricsRes = await fetch('http://127.0.0.1:3000/api/v1/manufacturing/metrics', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      console.log('HTTP GET /manufacturing/metrics status:', metricsRes.status);
      const metricsBody = await metricsRes.text();
      console.log('HTTP GET /manufacturing/metrics body:', metricsBody);

      if (targetCard) {
        const assignRes = await fetch(`http://127.0.0.1:3000/api/v1/manufacturing/job-cards/${targetCard.id}/assign`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            employeeId: 'cmuwrpk370001ra6ecg07a5v3',
            notes: 'Testing reassignment via HTTP',
          }),
        });
        console.log(`HTTP POST /manufacturing/job-cards/${targetCard.id}/assign status:`, assignRes.status);
        const assignBody = await assignRes.text();
        console.log('HTTP POST assign body:', assignBody);
      }
    }
  } catch (err: any) {
    console.error('Test failed:', err.message, err.stack);
  }

}

diagnose()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

