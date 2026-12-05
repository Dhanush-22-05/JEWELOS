const { chromium } = require('playwright');
const path = require('path');
const assert = require('node:assert/strict');
const bcrypt = require('D:/JEWELOS/backend/node_modules/bcryptjs');
const { PrismaClient } = require('D:/JEWELOS/backend/node_modules/@prisma/client');

const prisma = new PrismaClient();
const ARTIFACT_DIR = 'C:/Users/acer/.gemini/antigravity/brain/57a93f46-536f-46b1-9cd1-64f5e623902a';
const FRONTEND_URL = 'http://localhost:5174';

const ts = Date.now();
const TEST_EMAIL = `stock.move.e2e.${ts}@jewelos.test`;
const TEST_PASSWORD = 'TestPassword!2026';

async function main() {
  console.log('=====================================================================');
  console.log('   💎 JewelOS — Stock Movement (Scan Product -> Select Warehouse) E2E');
  console.log('=====================================================================');

  const ownerRole = await prisma.role.findFirstOrThrow({ where: { code: 'OWNER' } });
  const company = await prisma.company.findUniqueOrThrow({ where: { id: ownerRole.companyId } });
  const branch =
    (await prisma.branch.findFirst({ where: { companyId: company.id, name: 'Main Branch' } })) ||
    (await prisma.branch.findFirstOrThrow({ where: { companyId: company.id } }));

  const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10);
  const testUser = await prisma.user.create({
    data: {
      email: TEST_EMAIL,
      name: 'Stock Move Verifier',
      password: hashedPassword,
      mustSetPassword: false,
      role: 'OWNER',
      companyMemberships: {
        create: { companyId: company.id, roleId: ownerRole.id },
      },
      branchMemberships: {
        create: { companyId: company.id, branchId: branch.id, roleId: ownerRole.id },
      },
    },
  });

  // Create two active warehouses + bins + one test inventory item
  const sourceWh = await prisma.warehouse.create({
    data: {
      name: `E2E Source Vault ${ts}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  });
  const sourceBin = await prisma.warehouseLocation.create({
    data: {
      warehouseId: sourceWh.id,
      bin: `SRC-BIN-${ts.toString().slice(-4)}`,
      zone: 'VAULT-A',
      rack: 'R1',
      barcode: `BIN-SRC-${ts}`,
      status: 'ACTIVE',
    },
  });

  const destWh = await prisma.warehouse.create({
    data: {
      name: `E2E Destination Showroom ${ts}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  });
  const destBin = await prisma.warehouseLocation.create({
    data: {
      warehouseId: destWh.id,
      bin: `DEST-TRAY-${ts.toString().slice(-4)}`,
      zone: 'DISPLAY-1',
      rack: 'T1',
      barcode: `BIN-DST-${ts}`,
      status: 'ACTIVE',
    },
  });

  const emptyWh = await prisma.warehouse.create({
    data: {
      name: `E2E Empty Vault ${ts}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  });

  const testItem = await prisma.inventoryItem.create({
    data: {
      sku: `SKU-E2E-MOV-${ts}`,
      barcode: `JWL-MOV-${ts}`,
      itemCode: `JWL-MOV-${ts}`,
      name: `E2E 22K Solitaire Bangle ${ts.toString().slice(-4)}`,
      itemType: 'JEWELLERY',
      companyId: company.id,
      branchId: branch.id,
      warehouseId: sourceWh.id,
      locationId: sourceBin.id,
      purity: '22K',
      grossWeight: 18.5,
      netWeight: 18.0,
      fineWeight: 16.488,
      quantity: 1,
      unit: 'PIECE',
      status: 'IN_STOCK',
    },
  });

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // 1. Login
    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(`${FRONTEND_URL}/`, { timeout: 15000 });

    // 2. Navigate to Vault Bins & Storage Locations
    await page.goto(`${FRONTEND_URL}/inventory/locations`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="scan-to-move-btn"]', { timeout: 10000 });
    await page.click('[data-testid="scan-to-move-btn"]');
    await page.waitForSelector('[data-testid="stock-movement-modal"]', { timeout: 5000 });

    // 3. Assert Destination Vault Bin Barcode input & camera button are completely removed
    const binInputCount = await page.locator('[data-testid="move-destination-bin-input"]').count();
    const binCamCount = await page.locator('[data-testid="move-bin-camera-btn"]').count();
    assert.equal(binInputCount, 0, 'Destination bin barcode input must be removed');
    assert.equal(binCamCount, 0, 'Destination bin camera button must be removed');
    console.log('  ✔ Verified destination bin barcode field & camera button are removed');

    // 4. Scan Product Barcode
    await page.fill('[data-testid="move-product-input"]', testItem.barcode);
    await page.press('[data-testid="move-product-input"]', 'Enter');
    await page.waitForSelector('[data-testid="move-scanned-product-card"]', { timeout: 8000 });

    const curWhText = await page.textContent('[data-testid="move-current-warehouse"]');
    const curBinText = await page.textContent('[data-testid="move-current-bin"]');
    assert.ok(curWhText.includes(sourceWh.name), 'Current warehouse must be displayed read-only');
    assert.ok(curBinText.includes(sourceBin.bin), 'Current bin must be displayed read-only');
    console.log(`  ✔ Scanned product read-only location verified: ${curWhText.trim()} / ${curBinText.trim()}`);

    // 5. Verify source warehouse is excluded from destination dropdown
    const optionValues = await page.evaluate(() => {
      const sel = document.querySelector('[data-testid="move-destination-warehouse-select"]');
      return Array.from(sel.options).map((o) => o.value);
    });
    assert.ok(!optionValues.includes(sourceWh.id), 'Source warehouse must be excluded from destination dropdown');
    assert.ok(optionValues.includes(destWh.id), 'Destination warehouse must be listed');
    console.log('  ✔ Verified source warehouse is excluded from destination warehouse dropdown');

    // 6. Selecting warehouse with no active bins prevents move & shows clear feedback
    await page.selectOption('[data-testid="move-destination-warehouse-select"]', emptyWh.id);
    await page.waitForSelector('[data-testid="move-no-bin-alert"]', { timeout: 3000 });
    const confirmDisabled = await page.isDisabled('[data-testid="confirm-move-stock-btn"]');
    assert.equal(confirmDisabled, true, 'Confirm button must be disabled when destination has no active bins');
    console.log('  ✔ Verified warehouse with no active bins prevents move & shows clear alert');

    // 7. Select valid destination warehouse + add notes + take screenshot + confirm
    await page.selectOption('[data-testid="move-destination-warehouse-select"]', destWh.id);
    await page.fill('[data-testid="move-notes-input"]', 'E2E Showroom relocation test');
    await page.waitForTimeout(300);

    const modalShot = path.join(ARTIFACT_DIR, 'browser_evidence_stock_movement_warehouse_only.png');
    await page.screenshot({ path: modalShot, fullPage: false });
    console.log(`  📸 Screenshot saved: ${modalShot}`);

    await page.click('[data-testid="confirm-move-stock-btn"]');
    await page.waitForSelector('[data-testid="move-stock-success"]', { timeout: 8000 });
    const successText = await page.textContent('[data-testid="move-stock-success"]');
    assert.ok(successText.includes(destWh.name), 'Success banner must mention destination warehouse');
    assert.ok(successText.includes(destBin.bin), 'Success banner must mention auto-allocated destination bin');
    console.log(`  ✔ Stock relocated successfully: "${successText.trim()}"`);

    // 8. Verify database & ledger audit trail directly
    const updatedDbItem = await prisma.inventoryItem.findUnique({ where: { id: testItem.id } });
    assert.equal(updatedDbItem.warehouseId, destWh.id, 'DB item warehouseId must be updated');
    assert.equal(updatedDbItem.locationId, destBin.id, 'DB item locationId must be auto-allocated');

    const ledgerEntry = await prisma.inventoryLedger.findFirst({
      where: { inventoryItemId: testItem.id, destWarehouseId: destWh.id },
      orderBy: { createdAt: 'desc' },
    });
    assert.ok(ledgerEntry, 'Ledger entry must be created');
    assert.equal(ledgerEntry.destLocationId, destBin.id);
    assert.match(ledgerEntry.notes, /E2E Showroom relocation test/);
    console.log('  ✔ Database state & audit ledger verified cleanly');
    console.log('\n🎉 ALL E2E STOCK MOVEMENT CHECKS PASSED!');
  } finally {
    if (browser) await browser.close();
    await prisma.inventoryLedger.deleteMany({ where: { inventoryItemId: testItem.id } }).catch(() => {});
    await prisma.securityAuditEvent.deleteMany({ where: { targetId: testItem.id } }).catch(() => {});
    await prisma.securityAuditEvent.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
    await prisma.inventoryItem.deleteMany({ where: { id: testItem.id } }).catch(() => {});
    await prisma.warehouseLocation.deleteMany({ where: { warehouseId: { in: [sourceWh.id, destWh.id, emptyWh.id] } } }).catch(() => {});
    await prisma.warehouse.deleteMany({ where: { id: { in: [sourceWh.id, destWh.id, emptyWh.id] } } }).catch(() => {});
    await prisma.userBranchMembership.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
    await prisma.userCompanyMembership.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: testUser.id } }).catch(() => {});
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ E2E failed:', err);
  process.exit(1);
});
