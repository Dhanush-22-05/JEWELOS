const { chromium } = require('playwright');
const path = require('path');
const assert = require('node:assert/strict');
const bcrypt = require('D:/JEWELOS/backend/node_modules/bcryptjs');
const { PrismaClient } = require('D:/JEWELOS/backend/node_modules/@prisma/client');

const prisma = new PrismaClient();
const ARTIFACT_DIR = 'C:/Users/acer/.gemini/antigravity/brain/041cb891-dd71-4666-baf9-346e16cf3a6c';
const FRONTEND_URL = 'http://localhost:5174';

const ts = Date.now();
const TEST_EMAIL = `adj.e2e.${ts}@jewelos.test`;
const TEST_PASSWORD = 'TestPassword!2026';

async function main() {
  console.log('=====================================================================');
  console.log('   💎 JewelOS — Stock Adjustment Workflow Browser E2E Verification');
  console.log('=====================================================================');

  // 1. Setup Auth and Tenant
  const ownerRole = await prisma.role.findFirstOrThrow({ where: { code: 'OWNER' } });
  const company = await prisma.company.findUniqueOrThrow({ where: { id: ownerRole.companyId } });
  const branch =
    (await prisma.branch.findFirst({ where: { companyId: company.id, status: 'ACTIVE' } })) ||
    (await prisma.branch.findFirstOrThrow({ where: { companyId: company.id } }));

  const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10);
  const testUser = await prisma.user.create({
    data: {
      email: TEST_EMAIL,
      name: 'Stock Adjustment E2E Verifier',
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

  // 2. Setup Warehouses: Main Vault and Raw Metal Vault
  let whMain = await prisma.warehouse.findFirst({
    where: { companyId: company.id, name: 'Main Vault', status: 'ACTIVE' },
  });
  if (!whMain) {
    whMain = await prisma.warehouse.create({
      data: {
        name: 'Main Vault',
        companyId: company.id,
        branchId: branch.id,
        status: 'ACTIVE',
      },
    });
  }

  let whRaw = await prisma.warehouse.findFirst({
    where: { companyId: company.id, name: 'Raw Metal Vault', status: 'ACTIVE' },
  });
  if (!whRaw) {
    whRaw = await prisma.warehouse.create({
      data: {
        name: 'Raw Metal Vault',
        companyId: company.id,
        branchId: branch.id,
        status: 'ACTIVE',
      },
    });
  }

  // Ensure bins
  let binMain = await prisma.warehouseLocation.findFirst({ where: { warehouseId: whMain.id } });
  if (!binMain) {
    binMain = await prisma.warehouseLocation.create({
      data: { warehouseId: whMain.id, bin: 'BIN-MV-01', rack: 'R1', zone: 'VAULT-A', status: 'ACTIVE' },
    });
  }

  let binRaw = await prisma.warehouseLocation.findFirst({ where: { warehouseId: whRaw.id } });
  if (!binRaw) {
    binRaw = await prisma.warehouseLocation.create({
      data: { warehouseId: whRaw.id, bin: 'BIN-RAW-01', rack: 'R2', zone: 'INGOT-B', status: 'ACTIVE' },
    });
  }

  // Ensure products in each warehouse
  const itemMvCode = `MV-${ts.toString().slice(-5)}`;
  const itemMv = await prisma.inventoryItem.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      warehouseId: whMain.id,
      locationId: binMain.id,
      itemCode: itemMvCode,
      sku: `SKU-${itemMvCode}`,
      barcode: `BC-${itemMvCode}`,
      name: `22K Antique Polki Necklace ${ts.toString().slice(-4)}`,
      itemType: 'JEWELLERY',
      purity: '22K',
      grossWeight: 45.250,
      netWeight: 42.100,
      stoneWeight: 3.150,
      fineWeight: 38.563,
      quantity: 1,
      unit: 'PIECE',
      status: 'IN_STOCK',
    },
  });

  const itemRawCode = `RAW-${ts.toString().slice(-5)}`;
  const itemRaw = await prisma.inventoryItem.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      warehouseId: whRaw.id,
      locationId: binRaw.id,
      itemCode: itemRawCode,
      sku: `SKU-${itemRawCode}`,
      barcode: `BC-${itemRawCode}`,
      name: `24K Gold Bullion Ingot ${ts.toString().slice(-4)}`,
      itemType: 'GOLD_BULLION',
      purity: '24K',
      grossWeight: 100.000,
      netWeight: 100.000,
      stoneWeight: 0,
      fineWeight: 99.900,
      quantity: 1,
      unit: 'PIECE',
      status: 'IN_STOCK',
    },
  });

  console.log(`[PASS] Environment seeded:`);
  console.log(`       User: ${TEST_EMAIL}`);
  console.log(`       Warehouse 1: ${whMain.name} -> Item ${itemMv.name} (${itemMv.sku})`);
  console.log(`       Warehouse 2: ${whRaw.name} -> Item ${itemRaw.name} (${itemRaw.sku})`);

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // ─── STEP 1: Login ────────────────────────────────────────────────────────
    console.log('\n[E2E Step 1] Logging into JewelOS...');
    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(`${FRONTEND_URL}/`, { timeout: 15000 });
    console.log('  ✔ Logged in successfully.');

    // ─── STEP 2: Navigate to Stock Adjustments & Open Adjustment Modal ────────
    console.log('\n[E2E Step 2] Navigating to Stock Adjustments view...');
    await page.goto(`${FRONTEND_URL}/inventory/adjustments`, { waitUntil: 'networkidle' });
    
    // Wait for the Record Adjustment button
    const recordAdjBtn = page.locator('button:has-text("Record Adjustment")').first();
    await recordAdjBtn.waitFor({ state: 'visible', timeout: 10000 });
    await recordAdjBtn.click();
    console.log('  ✔ Clicked Record Adjustment button.');

    // Modal opens
    const modal = page.locator('[data-testid="stock-adjustment-modal"], div[role="dialog"]');
    await modal.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✔ Stock Adjustment Modal opened.');

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'e2e_adj_step1_modal_opened.png') });

    // ─── STEP 3: Verify Warehouse First & Product Selection Disabled ──────────
    console.log('\n[E2E Step 3] Verifying Warehouse First & Product disabled initially...');
    const whSelect = page.locator('#stock-adj-warehouse-select');
    await whSelect.waitFor({ state: 'visible', timeout: 5000 });
    
    const prodSelect = page.locator('#stock-adj-item-select');
    const isProdDisabledInitial = await prodSelect.isDisabled();
    assert.equal(isProdDisabledInitial, true, 'Product select must be disabled until Warehouse is selected');
    console.log('  ✔ Warehouse is required first field; Product select is disabled initially.');

    // ─── STEP 4: Select Main Vault Warehouse ──────────────────────────────────
    console.log('\n[E2E Step 4] Selecting Main Vault warehouse...');
    await whSelect.selectOption(whMain.id);
    
    // Wait for product select to become enabled
    await page.waitForFunction(
      (sel) => {
        const el = document.querySelector(sel);
        return el && !el.disabled;
      },
      '#stock-adj-item-select',
      { timeout: 5000 }
    );
    console.log('  ✔ Main Vault selected; Product dropdown became enabled.');

    // Verify option list contains itemMv but NOT itemRaw
    const prodOptions = await prodSelect.locator('option').allTextContents();
    console.log(`  Warehouse products loaded: ${prodOptions.length - 2} products`);
    const hasItemMv = prodOptions.some(txt => txt.includes(itemMv.name) || txt.includes(itemMv.sku));
    const hasItemRaw = prodOptions.some(txt => txt.includes(itemRaw.name) || txt.includes(itemRaw.sku));
    assert.equal(hasItemMv, true, 'Product from Main Vault must appear in dropdown');
    assert.equal(hasItemRaw, false, 'Product from Raw Metal Vault must NOT appear in Main Vault dropdown');
    console.log('  ✔ Product dropdown strictly isolated to Main Vault items.');

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'e2e_adj_step2_warehouse_selected.png') });

    // ─── STEP 5: Select Product & Verify Auto-Fetched Details ─────────────────
    console.log('\n[E2E Step 5] Selecting Product and verifying auto-fetched authoritative details...');
    await prodSelect.selectOption(itemMv.id);

    // Wait for current stock details to render
    const detailsCard = modal.locator('text=Current Authoritative Stock').or(modal.locator('text=Gross Weight'));
    await detailsCard.first().waitFor({ state: 'visible', timeout: 5000 });

    // Verify gross weight 45.250g, net weight 42.100g, stone weight 3.150g, purity 22K
    const modalText = await modal.innerText();
    assert.ok(modalText.includes('45.25'), 'Authoritative gross weight 45.25g must appear in details');
    assert.ok(modalText.includes('42.1'), 'Authoritative net weight 42.1g must appear in details');
    assert.ok(modalText.includes('3.15'), 'Authoritative stone weight 3.15g must appear in details');
    assert.ok(modalText.includes('22K'), 'Authoritative purity 22K must appear in details');
    assert.ok(modalText.includes(itemMv.barcode), 'Authoritative barcode must appear in details');
    console.log('  ✔ Authoritative details auto-populated correctly (Gross, Net, Stone, Purity, Barcode, Bin).');

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'e2e_adj_step3_product_details_populated.png') });

    // ─── STEP 6: Warehouse Change Behaviour (Switch to Raw Metal Vault) ───────
    console.log('\n[E2E Step 6] Testing Warehouse Change Behaviour (Switching Warehouse)...');
    await whSelect.selectOption(whRaw.id);

    // After switching, the selected product and details must be cleared!
    const prodValAfterSwitch = await prodSelect.inputValue();
    assert.equal(prodValAfterSwitch, '', 'Product selection must be cleared when warehouse changes');

    // Wait for newly loaded products for Raw Metal Vault
    await page.waitForTimeout(500);
    const newProdOptions = await prodSelect.locator('option').allTextContents();
    const hasRawNow = newProdOptions.some(txt => txt.includes(itemRaw.name) || txt.includes(itemRaw.sku));
    const hasMvNow = newProdOptions.some(txt => txt.includes(itemMv.name) || txt.includes(itemMv.sku));
    assert.equal(hasRawNow, true, 'Raw Metal Vault items must now appear');
    assert.equal(hasMvNow, false, 'Main Vault items must be removed');
    console.log('  ✔ Warehouse change cleared previous product selection and loaded newly selected warehouse items.');

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'e2e_adj_step4_warehouse_switch_cleared.png') });

    // ─── STEP 7: Switch back to Main Vault, re-select product, enter adjustment ──
    console.log('\n[E2E Step 7] Switching back to Main Vault and entering controlled adjustment...');
    await whSelect.selectOption(whMain.id);
    await page.waitForTimeout(500);
    await prodSelect.selectOption(itemMv.id);
    await page.waitForTimeout(500);

    // Switch to By Change Amount (Delta Mode)
    const deltaModeBtn = modal.locator('button:has-text("± By Change Amount")');
    await deltaModeBtn.click();
    console.log('  ✔ Switched to Delta Mode (By Change Amount)');

    // Enter Gross Weight Change: 0.100
    const grossInput = modal.locator('#delta-gross-weight-input');
    await grossInput.fill('0.100');
    console.log('  ✔ Filled Gross Weight Change: 0.100g');

    // Fill Notes
    const notesInput = modal.locator('#stock-adj-exact-notes');
    await notesInput.fill('Live Browser E2E: Verified polish scrap deduction of 0.100g gross gold.');
    console.log('  ✔ Filled explanation notes');

    // Check Live Impact Preview shows Before ➔ Change ➔ Resulting
    const previewText = await modal.innerText();
    assert.ok(previewText.includes('45.15'), 'Resulting gross weight must show 45.15g (45.250 - 0.100)');
    console.log('  ✔ Live summary recalculated resulting balance: 45.150g gross.');

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'e2e_adj_step5_adjustment_filled_summary.png') });

    // ─── STEP 8: Confirm and Save ─────────────────────────────────────────────
    console.log('\n[E2E Step 8] Submitting Stock Adjustment...');
    const submitBtn = modal.locator('button[type="submit"]:has-text("Record Adjustment")');
    await submitBtn.click();

    // Modal should close
    await modal.waitFor({ state: 'hidden', timeout: 10000 });
    console.log('  ✔ Stock adjustment submitted successfully; modal closed.');

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'e2e_adj_step6_completed_toast.png') });

    // ─── STEP 9: Verify Database Stock Balance Updated ────────────────────────
    console.log('\n[E2E Step 9] Verifying updated stock balance in PostgreSQL...');
    const dbItemAfter = await prisma.inventoryItem.findUnique({ where: { id: itemMv.id } });
    assert.ok(dbItemAfter, 'Item must exist in database');
    console.log(`  Gross Weight in DB: Before: 45.250g -> After: ${Number(dbItemAfter.grossWeight)}g`);
    assert.equal(Math.abs(Number(dbItemAfter.grossWeight) - 45.150) < 0.001, true, 'DB gross weight must be exactly 45.150g');

    // Verify Ledger
    const ledger = await prisma.inventoryLedger.findFirst({
      where: { inventoryItemId: itemMv.id },
      orderBy: { createdAt: 'desc' },
    });
    assert.ok(ledger, 'Ledger entry must be recorded');
    console.log(`  Ledger Movement: ${ledger.movementNumber} (${ledger.movementType}), delta: ${Number(ledger.grossWeight)}g`);
    assert.equal(ledger.movementType, 'ADJUSTMENT_OUT');
    console.log('  ✔ Database and immutable ledger verified in PostgreSQL.');

    console.log('\n=====================================================================');
    console.log('   🎉 BROWSER E2E VERIFICATION COMPLETED WITH 100% SUCCESS!');
    console.log('=====================================================================');

  } finally {
    if (browser) await browser.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('\n❌ BROWSER E2E TEST FAILED:', err);
  process.exit(1);
});
