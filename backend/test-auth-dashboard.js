const http = require('http');

function postJson(url, payload, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const bodyStr = JSON.stringify(payload);
    const req = http.request({
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyStr),
        ...headers
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request({
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        ...headers
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function test() {
  console.log('1. Attempting login as sankardhanush93@gmail.com...');
  const loginRes = await postJson('http://localhost:3000/api/v1/auth/login', {
    email: 'sankardhanush93@gmail.com',
    password: 'Dhanush*05'
  });

  console.log('Login status:', loginRes.status);
  const token = loginRes.body?.data?.accessToken || loginRes.body?.accessToken;
  const user = loginRes.body?.data?.user || loginRes.body?.user;
  if (!token) {
    console.error('No token in login response:', loginRes.body);
    return;
  }

  const activeBranchId = user?.branchId;
  console.log('Got access token, activeBranchId:', activeBranchId);

  const authHeaders = {
    'Authorization': `Bearer ${token}`,
    ...(activeBranchId ? { 'x-branch-id': activeBranchId } : {})
  };

  console.log('\n2. Testing GET /api/v1/manufacturing/metrics...');
  const metricsRes = await getJson('http://localhost:3000/api/v1/manufacturing/metrics', authHeaders);
  console.log('Metrics status:', metricsRes.status);
  console.log('Metrics response:', JSON.stringify(metricsRes.body, null, 2));

  console.log('\n3. Testing GET /api/v1/manufacturing/orders...');
  const ordersRes = await getJson('http://localhost:3000/api/v1/manufacturing/orders', authHeaders);
  console.log('Orders status:', ordersRes.status);
  console.log('Orders count:', ordersRes.body?.data?.length);

  console.log('\n4. Testing GET /api/v1/karigars (Karigar Directory)...');
  const karigarsRes = await getJson('http://localhost:3000/api/v1/karigars', authHeaders);
  console.log('Karigars status:', karigarsRes.status);
  console.log('Karigars response count:', karigarsRes.body?.data?.items?.length || karigarsRes.body?.data?.length);

  console.log('\n5. Testing GET /api/v1/karigars/settlements (Artisan Settlement)...');
  const settlementsRes = await getJson('http://localhost:3000/api/v1/karigars/settlements', authHeaders);
  console.log('Settlements status:', settlementsRes.status);
  console.log('Settlements response:', JSON.stringify(settlementsRes.body, null, 2));
}

test().catch(console.error);
