const path = require('path');
const jwt = require(path.join(__dirname, '../backend/node_modules/jsonwebtoken'));

const JWT_SECRET = 'fe2e12156ccbd4dbf10a63dbd7891d791191ac5056ace6da89bde5b375d484a3';
const COMPANY_ID = 'cmur6n8zq0001yrhme2umaf3i';
const BRANCH_ID = 'cmur6n8zv0003yrhm3e3nsq0e';
const USER_ID = 'cmur6n8y50000yrhmwvxmscy1';

// Token version is 2 for user sankardhanush93@gmail.com
const token = jwt.sign(
  {
    userId: USER_ID,
    sub: USER_ID,
    email: 'sankardhanush93@gmail.com',
    role: 'SUPER_ADMIN',
    companyId: COMPANY_ID,
    branchId: BRANCH_ID,
    tokenVersion: 2,
  },
  JWT_SECRET,
  { expiresIn: '2h' }
);

const headers = {
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
};

async function testAll() {
  console.log('--- 1. Testing HR Employees & Performance ---');
  const empRes = await fetch('http://127.0.0.1:3000/api/v1/hr/employees', { headers });
  const empData = await empRes.json();
  const employees = empData.data || empData;
  console.log(`Employees status: ${empRes.status}, count: ${Array.isArray(employees) ? employees.length : 'not array'}`);

  const perfRes = await fetch('http://127.0.0.1:3000/api/v1/hr/performance', { headers });
  const perfData = await perfRes.json();
  const reviews = perfData.data || perfData;
  console.log(`Performance reviews status: ${perfRes.status}, count: ${Array.isArray(reviews) ? reviews.length : 'not array'}`);
  if (Array.isArray(reviews) && reviews.length > 0) {
    console.log(`Sample review: employee=${reviews[0].employee?.firstName} ${reviews[0].employee?.lastName}, branch=${reviews[0].employee?.branch?.name}, rating=${reviews[0].rating}`);
  }

  console.log('\n--- 2. Testing Employee Documents ---');
  const docRes = await fetch('http://127.0.0.1:3000/api/v1/hr/documents', { headers });
  const docData = await docRes.json();
  const docs = docData.data || docData;
  console.log(`Documents status: ${docRes.status}, count: ${Array.isArray(docs) ? docs.length : 'not array'}`);
  if (Array.isArray(docs)) {
    docs.forEach((d, idx) => {
      console.log(`  [${idx + 1}] ${d.source || 'EMPLOYEE'}: ${d.employeeName} | ${d.documentType} | ${d.documentName} | verified=${d.verified}`);
    });
  }

  console.log('\n--- 3. Testing Onboarding Endpoints ---');
  const branchRes = await fetch('http://127.0.0.1:3000/onboarding/branches', { headers });
  const branches = await branchRes.json();
  console.log(`Onboarding branches status: ${branchRes.status}, count: ${Array.isArray(branches) ? branches.length : 'not array'}`);

  const inviteRes = await fetch('http://127.0.0.1:3000/onboarding/invites', { headers });
  const invites = await inviteRes.json();
  console.log(`Onboarding invites status: ${inviteRes.status}, count: ${Array.isArray(invites) ? invites.length : 'not array'}`);

  const appRes = await fetch('http://127.0.0.1:3000/onboarding/applications', { headers });
  const apps = await appRes.json();
  console.log(`Onboarding applications status: ${appRes.status}, count: ${Array.isArray(apps) ? apps.length : 'not array'}`);

  console.log('\n--- ALL LIVE API CHECKS COMPLETED ---');
}

testAll().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
