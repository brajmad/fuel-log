const { chromium } = require('playwright');

(async () => {
  const issues = [];
  const log = (msg) => console.log(msg);
  const warn = (category, msg) => {
    const entry = `[ISSUE - ${category}] ${msg}`;
    issues.push(entry);
    console.error(entry);
  };

  const browser = await chromium.launch({
    headless: true,
    executablePath:
      '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
  });

  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(`PAGEERROR: ${err.message}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('favicon')) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  log('=== 1. Initial Load & Layout Audit (1600x1000) ===');
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const layoutAudit = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const table = document.querySelector('table');
    const tableWrap = table ? table.parentElement : null;
    const tableScrollOverflow = tableWrap ? tableWrap.scrollWidth > tableWrap.clientWidth + 2 : false;
    const headers = Array.from(document.querySelectorAll('table thead th')).map((th) => ({
      text: th.textContent.trim(),
      rect: th.getBoundingClientRect().toJSON(),
    }));
    const wrapRect = tableWrap ? tableWrap.getBoundingClientRect().toJSON() : null;
    return { docOverflow, tableScrollOverflow, headers, wrapRect };
  });

  log(`Table columns (${layoutAudit.headers.length}): ${layoutAudit.headers.map((h) => h.text).join(' | ')}`);
  if (layoutAudit.docOverflow) warn('LAYOUT', 'Document has horizontal scrollbar at 1600px width');
  if (layoutAudit.tableScrollOverflow) warn('LAYOUT', 'ExpenseLogTable overflows horizontally inside its container at 1600px width');

  const totalsCheck = await page.evaluate(() => {
    const tfoot = document.querySelector('table tfoot');
    const tfootText = tfoot ? tfoot.textContent.replace(/\s+/g, ' ').trim() : '';
    const kpiBar = document.querySelector('main > div > div:first-child');
    const kpiText = kpiBar ? kpiBar.textContent.replace(/\s+/g, ' ').trim() : '';
    return { tfootText, kpiText };
  });
  log(`KPI Bar: ${totalsCheck.kpiText.slice(0, 140)}...`);
  log(`Table Footer: ${totalsCheck.tfootText.slice(0, 140)}...`);

  log('\n=== 2. Month Switch (Sep -> Oct -> Nov) ===');
  const nextBtn = page.locator('button[title="Next Month"]').first();
  const prevBtn = page.locator('button[title="Previous Month"]').first();
  await nextBtn.click();
  await page.waitForTimeout(350);
  await nextBtn.click();
  await page.waitForTimeout(450);

  const monthHeading = await page.locator('text=November 2026').first().isVisible();
  if (!monthHeading) warn('MONTH', 'Failed to switch to November 2026');
  else log('Switched to November 2026 successfully.');

  log('\n=== 3. Previous Month Carryover Validator Modal Audit (0L + Positive + Persistence) ===');
  await page.locator('button:has-text("Upload / Check Log")').click();
  await page.waitForTimeout(350);

  const modal = page.locator('div.fixed').filter({ hasText: 'Previous Month Fuel Log' });
  // Verify 4th field (Vehicle Efficiency) is automatically calculated from sidebar Mileage Band (11-12 -> 11.50 km/L)
  const autoEffText = await modal.locator('[data-testid="auto-efficiency-value"]').textContent().catch(() => '');
  log('Auto-calculated Vehicle Efficiency field: ' + autoEffText.replace(/\s+/g, ' ').trim());
  if (!autoEffText.includes('11.50 km/L') || !autoEffText.includes('Auto')) {
    warn('CARRYOVER_AUTO_EFF', `Expected 4th field to auto-calculate 11.50 km/L (midpoint of 11-12 band), got: "${autoEffText}"`);
  }

  // Capture existing daily KMs BEFORE clicking Apply so we verify Apply doesn't scramble valid KMs
  const kmsBeforeApply = await page.evaluate(() =>
    Array.from(document.querySelectorAll('table tbody tr')).map((r) => r.querySelectorAll('td')[2]?.querySelector('input')?.value || r.querySelectorAll('td')[2]?.textContent?.trim())
  );

  const inputs = modal.locator('input');
  await inputs.nth(0).fill('2026-10-23');
  await inputs.nth(1).fill('26.34');
  await inputs.nth(2).fill('346');
  await page.waitForTimeout(300);

  const modalTextBeforeApply = await modal.textContent();
  log('Carryover Modal Result snippet: ' + modalTextBeforeApply.slice(modalTextBeforeApply.indexOf('Audit Reconciliation'), modalTextBeforeApply.indexOf('Cancel')));

  if (!modalTextBeforeApply.includes('0 L (~0 km)')) {
    warn('CARRYOVER_CALC', 'Expected 0 L (~0 km) for 26.34 L and 346 km @ 11.50 km/L');
  }
  if (!modalTextBeforeApply.includes('02-Nov-2026')) {
    warn('CARRYOVER_CALC', 'When carryover is 0 L (~0 km), expected first refill recommendation 02-Nov-2026 (first working day of Nov 2026)');
  }

  // Apply 0L carryover
  await modal.locator('button:has-text("Apply Carryover")').click();
  await page.waitForTimeout(450);

  const sidebarCarryoverText = await page.locator('text=Prev Month Fuel Carryover').locator('..').locator('..').textContent();
  log('Sidebar Carryover Card after applying 0L / 0km: ' + sidebarCarryoverText.replace(/\s+/g, ' ').trim());
  if (!sidebarCarryoverText.includes('0.0 L (~0 km)')) {
    warn('CARRYOVER_APPLY', `Sidebar did NOT update to 0.0 L (~0 km)! Got: ${sidebarCarryoverText.replace(/\s+/g, ' ').trim()}`);
  }
  if (!sidebarCarryoverText.includes('23-Oct-2026')) {
    warn('CARRYOVER_APPLY', 'Sidebar did NOT save/display closing bill date 23-Oct-2026!');
  }

  const getBilledRows = async () =>
    page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr'));
      const allDates = rows.map((r) => r.querySelectorAll('td')[0]?.textContent?.trim());
      const billed = rows
        .map((r, idx) => ({
          idx,
          date: r.querySelectorAll('td')[0]?.textContent?.trim(),
          billDate: r.querySelectorAll('td')[3]?.textContent?.trim(),
          amount: r.querySelectorAll('td')[5]?.textContent?.trim(),
        }))
        .filter((x) => x.billDate && x.billDate !== '—' && x.billDate !== '-');
      return { firstDay: allDates[0], billed };
    });

  const billRowsAfterZero = await getBilledRows();
  log(`First active day: ${billRowsAfterZero.firstDay} | Billed days after 0L carryover: ${JSON.stringify(billRowsAfterZero.billed.map((b) => b.billDate + '=' + b.amount))}`);
  if (billRowsAfterZero.billed.length === 0 || billRowsAfterZero.billed[0].idx !== 0) {
    warn('CARRYOVER_ENGINE', `With 0L carryover, expected first bill on index 0 (${billRowsAfterZero.firstDay}), got ${JSON.stringify(billRowsAfterZero.billed[0])}`);
  }

  // Check bill amounts are naturally varied (not 5 identical amounts!)
  const uniqueAmounts = new Set(billRowsAfterZero.billed.map((b) => b.amount));
  if (uniqueAmounts.size < 3) {
    warn('BILL_VARIETY', `Generated bills look robotically identical: ${JSON.stringify(billRowsAfterZero.billed.map((b) => b.amount))}`);
  }

  // Verify daily KMs were NOT unnecessarily scrambled if they were already in the valid mileage band
  const kmsAfterApply = await page.evaluate(() =>
    Array.from(document.querySelectorAll('table tbody tr')).map((r) => r.querySelectorAll('td')[2]?.querySelector('input')?.value || r.querySelectorAll('td')[2]?.textContent?.trim())
  );
  if (JSON.stringify(kmsBeforeApply) !== JSON.stringify(kmsAfterApply)) {
    log('Note: Daily KMs adjusted during rebalance to stay within mileage band.');
  } else {
    log('Verified: Existing valid daily KMs were preserved intact when applying carryover.');
  }

  // Reopen modal immediately -> check values persisted
  await page.locator('button:has-text("Upload / Check Log")').click();
  await page.waitForTimeout(350);
  const reopenedVals = {
    date: await modal.locator('input').nth(0).inputValue(),
    litres: await modal.locator('input').nth(1).inputValue(),
    kms: await modal.locator('input').nth(2).inputValue(),
    autoEff: (await modal.locator('[data-testid="auto-efficiency-value"]').textContent().catch(() => '')).trim(),
  };
  log('Reopened Carryover Modal values: ' + JSON.stringify(reopenedVals));
  if (reopenedVals.date !== '2026-10-23' || reopenedVals.litres !== '26.34' || reopenedVals.kms !== '346' || !reopenedVals.autoEff.includes('11.50')) {
    warn('CARRYOVER_PERSIST', `Carryover modal lost user values on reopen! Got: ${JSON.stringify(reopenedVals)}`);
  }
  await modal.locator('button:has-text("Cancel")').click();
  await page.waitForTimeout(250);

  // Page Reload Persistence Check
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const sidebarAfterReload = await page.locator('text=Prev Month Fuel Carryover').locator('..').locator('..').textContent();
  if (!sidebarAfterReload.includes('0.0 L (~0 km)') || !sidebarAfterReload.includes('23-Oct-2026')) {
    warn('CARRYOVER_RELOAD', `Carryover did not survive page reload! Got: ${sidebarAfterReload.replace(/\s+/g, ' ').trim()}`);
  } else {
    log('Page reload preserved 0.0 L (~0 km) and 23-Oct-2026 in sidebar.');
  }

  // Month Switch Round-trip Persistence Check (Nov -> Oct -> Nov)
  await prevBtn.click();
  await page.waitForTimeout(350);
  await nextBtn.click();
  await page.waitForTimeout(400);
  const sidebarAfterMonthRoundTrip = await page.locator('text=Prev Month Fuel Carryover').locator('..').locator('..').textContent();
  if (!sidebarAfterMonthRoundTrip.includes('0.0 L (~0 km)') || !sidebarAfterMonthRoundTrip.includes('23-Oct-2026')) {
    warn('CARRYOVER_MONTH_SWITCH', `Returning to November lost saved carryover! Got: ${sidebarAfterMonthRoundTrip.replace(/\s+/g, ' ').trim()}`);
  } else {
    log('Month round-trip (Nov -> Oct -> Nov) preserved saved November carryover.');
  }

  // Test Positive Carryover (33.5 L, 80 km @ 11.50 km/L -> 26.54 L / ~305 km) and verify 100% modal-to-table date parity!
  await page.locator('button:has-text("Upload / Check Log")').click();
  await page.waitForTimeout(350);
  await inputs.nth(0).fill('2026-10-29');
  await inputs.nth(1).fill('33.5');
  await inputs.nth(2).fill('80');
  await page.waitForTimeout(250);
  const positivePreviewMatch = (await modal.textContent()).match(/First November Refill:\s*(\d{2}-Nov)/);
  const expectedPositiveFirstDate = positivePreviewMatch ? positivePreviewMatch[1] : null;
  await modal.locator('button:has-text("Apply Carryover")').click();
  await page.waitForTimeout(450);

  const billRowsAfterPositive = await getBilledRows();
  log(`Positive carryover modal preview=${expectedPositiveFirstDate} | Table billed days: ${JSON.stringify(billRowsAfterPositive.billed.map((b) => b.billDate))}`);
  if (billRowsAfterPositive.billed.length === 0 || billRowsAfterPositive.billed[0].idx < 2) {
    warn('CARRYOVER_POSITIVE', `Expected positive ~305km carryover to delay first bill to index >= 2, got ${JSON.stringify(billRowsAfterPositive.billed[0])}`);
  }
  if (expectedPositiveFirstDate && billRowsAfterPositive.billed[0]?.billDate !== expectedPositiveFirstDate) {
    warn('CARRYOVER_PARITY', `Modal promised first refill ${expectedPositiveFirstDate}, but table scheduled ${billRowsAfterPositive.billed[0]?.billDate}!`);
  }

  // Restore 0L carryover so Compliance check also verifies 0L messaging accurately
  await page.locator('button:has-text("Upload / Check Log")').click();
  await page.waitForTimeout(300);
  await inputs.nth(0).fill('2026-10-23');
  await inputs.nth(1).fill('26.34');
  await inputs.nth(2).fill('346');
  await page.waitForTimeout(200);
  await modal.locator('button:has-text("Apply Carryover")').click();
  await page.waitForTimeout(400);

  log('\n=== 4. Price Search Modal (Star Icons in Regular & Premium Rate Inputs) ===');
  const sparkBtns = page.locator('button[title*="AI Live Pump"]');
  const sparkCount = await sparkBtns.count();
  log(`Found ${sparkCount} star/sparkle buttons in rate inputs`);
  if (sparkCount < 2) {
    warn('PRICE_MODAL', `Expected 2 sparkle buttons (Regular + Premium), found ${sparkCount}`);
  } else {
    // Test Premium star icon first
    await sparkBtns.nth(1).click();
    await page.waitForTimeout(350);
    const premModalVisible = await page.locator('text=AI Live Pump & Price Sync').isVisible();
    if (!premModalVisible) warn('PRICE_MODAL', 'Premium 95 star icon did not open PriceSearchModal');
    else {
      await page.locator('button:has-text("Cancel")').first().click();
      await page.waitForTimeout(250);
    }

    // Test Regular star icon + apply Delhi rates
    await sparkBtns.nth(0).click();
    await page.waitForTimeout(350);
    const regModalVisible = await page.locator('text=AI Live Pump & Price Sync').isVisible();
    if (!regModalVisible) {
      warn('PRICE_MODAL', 'Regular E20 star icon did not open PriceSearchModal');
    } else {
      await page.locator('button:has-text("Delhi")').click();
      await page.waitForTimeout(900);
      await page.locator('button:has-text("Apply Rates & Sync Audit")').click();
      await page.waitForTimeout(450);
      log('Applied Delhi live rates via PriceSearchModal.');
    }
  }

  log('\n=== 5. Bill Strategy, Saturdays Toggle & Table Controls ===');
  await page.locator('button:has-text("4 Fuel Bills")').click();
  await page.waitForTimeout(350);
  const bills4 = (await getBilledRows()).billed.length;
  log(`4-Bill Strategy -> table rows with bills: ${bills4}`);
  if (bills4 !== 4) warn('BILL_STRATEGY', `Expected 4 billed rows for 4-Bill Strategy, got ${bills4}`);

  await page.locator('button:has-text("5 Fuel Bills")').click();
  await page.waitForTimeout(350);
  const bills5 = (await getBilledRows()).billed.length;
  log(`5-Bill Strategy -> table rows with bills: ${bills5}`);
  if (bills5 !== 5) warn('BILL_STRATEGY', `Expected 5 billed rows for 5-Bill Strategy, got ${bills5}`);

  // Test Saturday Travel toggle (starts checked or unchecked, verify toggling changes row count cleanly and toggles back)
  const satCheckbox = page.locator('text=Saturday Travel').locator('..').locator('input[type="checkbox"]');
  const satInitialChecked = await satCheckbox.isChecked();
  const daysBeforeSat = await page.locator('table tbody tr').count();
  await satCheckbox.click({ force: true });
  await page.waitForTimeout(400);
  const daysAfterSat = await page.locator('table tbody tr').count();
  log(`Saturday toggle (initially ${satInitialChecked ? 'ON' : 'OFF'}): ${daysBeforeSat} rows -> ${daysAfterSat} rows`);
  if (satInitialChecked && daysAfterSat >= daysBeforeSat) {
    warn('SATURDAYS', `Disabling Saturday travel did not remove Saturday rows (${daysBeforeSat} -> ${daysAfterSat})`);
  } else if (!satInitialChecked && daysAfterSat <= daysBeforeSat) {
    warn('SATURDAYS', `Enabling Saturday travel did not add Saturday rows (${daysBeforeSat} -> ${daysAfterSat})`);
  }
  await satCheckbox.click({ force: true });
  await page.waitForTimeout(350);
  const daysRestoredSat = await page.locator('table tbody tr').count();
  if (daysRestoredSat !== daysBeforeSat) {
    warn('SATURDAYS', `Re-toggling Saturday travel did not restore row count (${daysBeforeSat} -> ${daysRestoredSat})`);
  }

  // Test Randomize KMs
  await page.locator('button:has-text("Randomize KMs")').click();
  await page.waitForTimeout(350);

  // Test toggling a day OFF and back ON
  const firstPowerBtn = page.locator('table tbody tr').first().locator('button').first();
  await firstPowerBtn.click();
  await page.waitForTimeout(300);
  const offBadgeVisible = await page.locator('text=1 Toggled Off').isVisible();
  if (!offBadgeVisible) warn('TABLE_TOGGLE', 'Toggling first day OFF did not show "1 Toggled Off" badge');
  await firstPowerBtn.click();
  await page.waitForTimeout(300);

  log('\n=== 6. Step 2: Invoices on Canvas, Logos, JPEG Paper Textures & Modals ===');
  await page.locator('button:has-text("Proceed to Invoices")').first().click();
  await page.waitForTimeout(900);

  const canvasAudit = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img')).map((img) => ({
      alt: img.alt,
      testId: img.getAttribute('data-testid') || '',
      src: img.getAttribute('src')?.slice(0, 90),
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    }));
    const brokenImgs = imgs.filter((i) => !i.complete || i.naturalWidth === 0);
    const textureImgs = imgs.filter((i) => i.testId === 'active-paper-texture-img');
    const logoImgs = imgs.filter((i) => (i.src || '').includes('/assets/logos/') || (i.alt || '').toLowerCase().includes('logo') || (i.alt || '').toLowerCase().includes('branding'));
    return {
      totalImgs: imgs.length,
      brokenImgs,
      textureCount: textureImgs.length,
      logoCount: logoImgs.length,
    };
  });
  log(`Canvas images: ${canvasAudit.totalImgs} total, ${canvasAudit.brokenImgs.length} broken | Paper texture <img> layers: ${canvasAudit.textureCount} | Brand logos: ${canvasAudit.logoCount}`);
  if (canvasAudit.brokenImgs.length > 0) {
    warn('ASSETS', `Broken images on Step 2 Canvas: ${JSON.stringify(canvasAudit.brokenImgs)}`);
  }
  if (canvasAudit.textureCount < 5) {
    warn('TEXTURES', `Expected 5 photographic paper texture <img> layers on Step 2 receipts, found ${canvasAudit.textureCount}`);
  }
  if (canvasAudit.logoCount < 5) {
    warn('LOGOS', `Expected 5 brand logo images on Step 2 receipts, found ${canvasAudit.logoCount}`);
  }

  // Test Receipt Edit Modal (open, modify station name, save, verify)
  const editReceiptBtn = page.locator('button[title="Edit slip details"]').first();
  if ((await editReceiptBtn.count()) > 0) {
    await editReceiptBtn.click();
    await page.waitForTimeout(400);
    const editModal = page.locator('div.fixed').filter({ hasText: 'Live POS Slip Preview' }).first();
    const editModalVisible = await editModal.isVisible().catch(() => false);
    if (!editModalVisible) {
      warn('RECEIPT_EDIT', 'Clicking Edit slip details button did not open ReceiptEditModal');
    } else {
      const invoiceInput = editModal.locator('form input[type="text"]').first();
      await invoiceInput.fill('K-9988');
      await editModal.locator('button[type="submit"]').click();
      await page.waitForTimeout(450);
      const updatedVisible = await page.locator('text=9988').first().isVisible().catch(() => false);
      if (!updatedVisible) {
        warn('RECEIPT_EDIT', 'Saving edit in ReceiptEditModal did not reflect on receipt card');
      } else {
        log('ReceiptEditModal edit & save verified (invoice updated to K-9988).');
      }
    }
  } else {
    warn('RECEIPT_EDIT', 'Edit slip details button not found on Step 2 Canvas');
  }

  // Open Assets Modal and check Textures + Pump Branding tabs
  await page.locator('button:has-text("Assets")').first().click();
  await page.waitForTimeout(450);
  const texturesTabText = await page.locator('text=Saved Paper Textures').first().textContent().catch(() => '');
  log(`Assets Modal - Textures tab: ${texturesTabText}`);
  if (!texturesTabText.includes('(8)')) {
    warn('ASSETS_MODAL', `Expected 8 saved paper textures, got: ${texturesTabText}`);
  }
  await page.locator('button:has-text("Pump Branding")').click();
  await page.waitForTimeout(350);
  const logosLoaded = await page.evaluate(() => {
    const modalEl = document.querySelector('div.fixed');
    const imgs = modalEl ? Array.from(modalEl.querySelectorAll('img')) : [];
    return imgs.map((i) => ({ alt: i.alt, ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth }));
  });
  log(`Assets Modal - Pump Branding logos (${logosLoaded.length}): ${JSON.stringify(logosLoaded)}`);
  if (logosLoaded.length < 4 || logosLoaded.some((l) => !l.ok)) {
    warn('ASSETS_MODAL', `Logos missing or broken in Assets modal: ${JSON.stringify(logosLoaded)}`);
  }
  await page.locator('button:has-text("Done")').click();
  await page.waitForTimeout(250);

  // Open Compliance Inspector Modal
  await page.locator('button:has-text("Audit Checks")').first().click();
  await page.waitForTimeout(350);
  const complianceCard = page.locator('div.rounded-lg').filter({ hasText: 'Previous Month Carryover Continuity' }).first();
  const complianceText = await complianceCard.textContent().catch(() => '');
  log('Compliance Inspector Carryover Check: ' + complianceText.replace(/\s+/g, ' ').trim());
  if (complianceText.includes('Refill delayed to')) {
    warn('COMPLIANCE', 'Compliance Inspector still says "Refill delayed to" when carryover is 0L!');
  }
  if (!complianceText.includes('02-Nov')) {
    warn('COMPLIANCE', 'Compliance Inspector carryover check did not reference actual first fill date 02-Nov!');
  }
  const complianceHeader = await page.locator('text=Enterprise Audit').locator('..').locator('..').textContent().catch(() => '');
  log('Compliance Inspector Header: ' + complianceHeader.replace(/\s+/g, ' ').trim());
  await page.locator('button:has-text("Close")').first().click();
  await page.waitForTimeout(250);

  // Open Standalone HTML Viewer and close cleanly
  const htmlBtn = page.locator('button:has-text("HTML")').first();
  if ((await htmlBtn.count()) > 0) {
    await htmlBtn.click();
    await page.waitForTimeout(350);
    const htmlVisible = await page.locator('text=Standalone HTML').first().isVisible().catch(() => false);
    log(`Standalone HTML viewer opened: ${htmlVisible}`);
    await page.locator('button[title="Close code viewer"]').click();
    await page.waitForTimeout(250);
  }

  log('\n=== 7. Laptop Viewport (1280x800) Table Visibility Check ===');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('button:has-text("Logs")').first().click();
  await page.waitForTimeout(450);
  const laptopAudit = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const table = document.querySelector('table');
    const wrap = table ? table.parentElement : null;
    const overflowPx = wrap ? wrap.scrollWidth - wrap.clientWidth : 0;
    const colWidths = Array.from(document.querySelectorAll('table thead th')).map((th) => ({
      name: th.textContent.trim(),
      width: Math.round(th.getBoundingClientRect().width),
    }));
    return { docOverflow, overflowPx, tableWidth: table?.scrollWidth, wrapWidth: wrap?.clientWidth, colWidths };
  });
  log(`1280px table metrics: ${JSON.stringify(laptopAudit)}`);
  if (laptopAudit.docOverflow) {
    warn('RESPONSIVE_1280', 'Document overflows horizontally at 1280px laptop viewport');
  }
  if (laptopAudit.overflowPx > 4) {
    warn('RESPONSIVE_1280', `At 1280px laptop width, table overflows horizontally by ${laptopAudit.overflowPx}px (table=${laptopAudit.tableWidth}px vs container=${laptopAudit.wrapWidth}px)`);
  }

  // Report Console Errors & Failed Requests
  if (consoleErrors.length > 0) {
    warn('CONSOLE', `${consoleErrors.length} console errors:\n  - ${consoleErrors.join('\n  - ')}`);
  }
  if (failedRequests.length > 0) {
    warn('NETWORK', `${failedRequests.length} failed requests:\n  - ${failedRequests.join('\n  - ')}`);
  }

  log('\n================ AUDIT SUMMARY ================');
  if (issues.length === 0) {
    log('ZERO ISSUES FOUND!');
  } else {
    log(`FOUND ${issues.length} ISSUES:`);
    issues.forEach((i, idx) => log(`${idx + 1}. ${i}`));
  }

  await browser.close();
  process.exit(issues.length > 0 ? 1 : 0);
})();
