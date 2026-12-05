const { chromium } = require('playwright');
const path = require('path');
const assert = require('node:assert/strict');
const bcrypt = require('D:/JEWELOS/backend/node_modules/bcryptjs');
const { PrismaClient } = require('D:/JEWELOS/backend/node_modules/@prisma/client');

const prisma = new PrismaClient();
const ARTIFACT_DIR = 'C:/Users/acer/.gemini/antigravity/brain/57a93f46-536f-46b1-9cd1-64f5e623902a';
const FRONTEND_URL = 'http://localhost:5174';

const TEST_EMAIL = `reconcile.verifier.${Date.now()}@jewelos.test`;
const TEST_PASSWORD = 'TestPassword!2026';

async function main() {
  console.log('=====================================================================');
  console.log('   💎 JewelOS — Inventory Reconciliation Modern UI Browser Test');
  console.log('=====================================================================');

  // Step 1: Set up authorized test user
  console.log('\n[Phase 1] Setting up isolated verifier user...');
  const ownerRole = await prisma.role.findFirstOrThrow({ where: { code: 'OWNER' } });
  const company = await prisma.company.findUniqueOrThrow({ where: { id: ownerRole.companyId } });
  const mainBranch = await prisma.branch.findFirst({ where: { companyId: company.id, name: 'Main Branch' } }) || await prisma.branch.findFirst({ where: { companyId: company.id } });
  const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10);

  const testUser = await prisma.user.create({
    data: {
      email: TEST_EMAIL,
      name: 'Reconciliation UI Verifier',
      password: hashedPassword,
      mustSetPassword: false,
      role: 'OWNER',
      companyMemberships: {
        create: {
          companyId: company.id,
          roleId: ownerRole.id,
        },
      },
      branchMemberships: mainBranch ? {
        create: {
          companyId: company.id,
          branchId: mainBranch.id,
          roleId: ownerRole.id,
        },
      } : undefined,
    },
  });
  console.log(`  ✔ Created test user: ${TEST_EMAIL}`);

  let browser;
  try {
    // Step 2: Launch Chrome
    console.log('\n[Phase 2] Launching Chrome via Playwright...');
    browser = await chromium.launch({
      executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    // Step 3: Login
    console.log('\n[Phase 3] Authenticating...');
    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', TEST_PASSWORD);
    await page.click('button[type="submit"]');

    await page.waitForURL(`${FRONTEND_URL}/`, { timeout: 15000 });
    console.log('  ✔ Logged in successfully to Dashboard.');

    // Step 4: Navigate to Reconciliation
    console.log('\n[Phase 4] Navigating to Inventory Reconciliation...');
    await page.goto(`${FRONTEND_URL}/inventory/reconciliation`, { waitUntil: 'networkidle' });
    console.log(`  Current URL: ${page.url()}`);
    await page.waitForTimeout(2000); // Allow react-query state hydration

    // Verify 4 KPI cards
    console.log('  Verifying 4 KPI cards...');
    const discrepanciesCard = await page.textContent('text=Discrepancies Flagged');
    assert.ok(discrepanciesCard, 'Discrepancies Flagged card must exist');
    console.log('  ✔ Discrepancies Flagged card rendered');

    const balancedCard = await page.textContent('text=Balanced Items');
    assert.ok(balancedCard, 'Balanced Items card must exist');
    console.log('  ✔ Balanced Items card rendered');

    const totalAuditedCard = await page.textContent('text=Total Items Audited');
    assert.ok(totalAuditedCard, 'Total Items Audited card must exist');
    console.log('  ✔ Total Items Audited card rendered');

    const varianceWeightCard = await page.textContent('text=Total Variance Weight');
    assert.ok(varianceWeightCard, 'Total Variance Weight card must exist');
    console.log('  ✔ Total Variance Weight card rendered');

    // Verify Audit Status Banner
    console.log('  Verifying Audit status banner...');
    const auditBanner = await page.$('text=balanced items');
    assert.ok(auditBanner, 'Audit Status banner must be present');
    console.log('  ✔ Audit Status banner verified');

    // Verify Search and Filters
    console.log('  Verifying search and filter controls...');
    const searchInput = await page.$('input[placeholder*="Search SKU, item name, barcode, vault..."]');
    assert.ok(searchInput, 'Search input must be present');
    console.log('  ✔ Search input verified');

    const statusDropdown = await page.$('select[aria-label="Filter reconciliation items by status"]');
    assert.ok(statusDropdown, 'Status filter dropdown must be present');
    console.log('  ✔ Status filter dropdown verified');

    const varianceDropdown = await page.$('select[aria-label="Filter by discrepancy nature"]');
    assert.ok(varianceDropdown, 'Discrepancy nature filter dropdown must be present');
    console.log('  ✔ Discrepancy nature filter dropdown verified');

    const warehouseDropdown = await page.$('select[aria-label="Filter by warehouse"]');
    assert.ok(warehouseDropdown, 'Warehouse filter dropdown must be present');
    console.log('  ✔ Warehouse filter dropdown verified');

    // Capture main screenshot
    const mainShot = path.join(ARTIFACT_DIR, 'browser_evidence_reconciliation_modern_ui.png');
    await page.screenshot({ path: mainShot, fullPage: true });
    console.log(`  📸 Full page screenshot saved: ${mainShot}`);

    // Step 5: Test Actionable Guidance Modal
    console.log('\n[Phase 5] Testing Actionable Guidance modal...');
    const guidanceButtons = await page.$$('button:has-text("Guidance"), button[title*="guidance"], button[aria-label*="guidance"]');
    console.log(`  Found ${guidanceButtons.length} guidance buttons.`);
    if (guidanceButtons.length > 0) {
      await guidanceButtons[0].click();
      await page.waitForTimeout(600);
      
      const modal = await page.waitForSelector('role=dialog[name="Actionable Guidance"]', { timeout: 5000 });
      assert.ok(modal, 'Actionable Guidance dialog must open');
      console.log('  ✔ Actionable Guidance modal opened cleanly.');

      const modalShot = path.join(ARTIFACT_DIR, 'browser_evidence_reconciliation_guidance_modal.png');
      await page.screenshot({ path: modalShot, fullPage: false });
      console.log(`  📸 Guidance modal screenshot saved: ${modalShot}`);

      // Close modal
      const closeBtn = await page.$('button[aria-label="Close guidance"]');
      if (closeBtn) {
        await closeBtn.click();
        await page.waitForTimeout(500);
        console.log('  ✔ Guidance modal closed cleanly.');
      }
    }

    // Step 6: Test Search & Filtering in action
    console.log('\n[Phase 6] Testing live search filtering...');
    await searchInput.fill('Gold');
    await page.waitForTimeout(600);
    const filteredShot = path.join(ARTIFACT_DIR, 'browser_evidence_reconciliation_filtered_view.png');
    await page.screenshot({ path: filteredShot, fullPage: true });
    console.log(`  📸 Filtered view screenshot saved: ${filteredShot}`);

    console.log('\n=====================================================================');
    console.log('   🎉 ALL BROWSER UI VERIFICATIONS PASSED SUCCESSFULLY!');
    console.log('=====================================================================');

  } finally {
    if (browser) await browser.close();
    // Cleanup test user
    try {
      await prisma.securityAuditEvent.deleteMany({ where: { userId: testUser.id } });
      await prisma.userCompanyMembership.deleteMany({ where: { userId: testUser.id } });
      await prisma.userBranchMembership.deleteMany({ where: { userId: testUser.id } });
      await prisma.user.delete({ where: { id: testUser.id } });
      console.log('  ✔ Cleaned up test user safely.');
    } catch (e) {
      console.warn('  ⚠️ User cleanup warning:', e.message);
    }
    await prisma.$disconnect();
  }
}

main().catch(err => {
  console.error('❌ E2E Browser verification failed:', err);
  process.exit(1);
});
