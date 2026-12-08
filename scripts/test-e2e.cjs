const { chromium } = require('playwright');
const { createCanvas } = require('@napi-rs/canvas');
const fs = require('fs');
const path = require('path');

/**
 * Renders a realistic tall thermal receipt image (matching the user's Pine Labs / IOCL scan)
 * with no text layer — forcing 100% real Tesseract OCR extraction on the server!
 */
function createScannedReceiptImage(opts) {
  const width = 620;
  const height = 1050;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#111111';
  ctx.font = 'bold 28px monospace';

  const rows = [
    ['INDIAN OIL RETAIL OUTLET', ''],
    ['Date:', opts.date],
    ['Time:', opts.time],
    ['BayNo:', '3'],
    ['NozzleNo:', '2'],
    ['Product:', 'EBMS'],
    ['PayMode:', 'CREDIT CARD'],
    ['Txn Id:', opts.txnId],
    ['Attendant:', '35'],
    ['TxSt:', `${opts.shortDate} ${opts.time}`],
    ['TxEnd:', `${opts.shortDate} ${opts.time}`],
    ['Rate/Ltr.:', String(opts.rate)],
    ['Volume(Ltr.):', String(opts.volume)],
    ['Amount(Rs.):', String(opts.amount)],
  ];

  let y = 80;
  for (const [label, val] of rows) {
    if (!val) {
      ctx.fillText(label, 50, y);
    } else {
      ctx.fillText(label, 50, y);
      ctx.fillText(val, 310, y);
    }
    y += 64;
  }

  return canvas.toBuffer('image/png');
}

async function runE2ETests() {
  console.log('=== Starting End-to-End Playwright Real OCR & Full Scroll Preview Test ===');

  const chromePath = '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
  const browser = await chromium.launch({
    headless: true,
    executablePath: fs.existsSync(chromePath) ? chromePath : undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('PAGE ERROR:', msg.text());
  });

  console.log('Navigating to http://localhost:3000...');
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 30000 });

  // 1. Open Actual Monthly Bills modal
  console.log('Opening Actual Monthly Bills modal...');
  const uploadBtn = page.locator('button:has-text("Upload / Add Bill")');
  await uploadBtn.waitFor({ state: 'visible', timeout: 5000 });
  await uploadBtn.click();
  await page.waitForTimeout(400);

  // 2. Generate 2 real image scans (Bill #1 = Scanned Document from 19-10-2026, Bill #2 = Adobe Scan from 16-10-2026)
  const tmpDir = path.join(process.cwd(), 'tmp_test_bills');
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir);

  const scan1Path = path.join(tmpDir, 'Scanned Document.png');
  const scan2Path = path.join(tmpDir, 'Adobe Scan 16 Oct 2026.png');

  fs.writeFileSync(
    scan1Path,
    createScannedReceiptImage({
      date: '19-10-2026',
      shortDate: '19-10-26',
      time: '18:15:22',
      txnId: '6101904412',
      rate: '102.22',
      volume: '33.75',
      amount: '3449.93',
    })
  );

  fs.writeFileSync(
    scan2Path,
    createScannedReceiptImage({
      date: '16-10-2026',
      shortDate: '16-10-26',
      time: '09:13:34',
      txnId: '6101608900',
      rate: '102.17',
      volume: '34.97',
      amount: '3572.88',
    })
  );

  // 3. Upload both scanned bills
  const fileInput = page.locator('input[type="file"][multiple]');
  await fileInput.setInputFiles([scan1Path, scan2Path]);
  console.log('Uploaded 2 scanned bills, awaiting real Tesseract OCR extraction...');

  // Wait until "Running OCR..." badge disappears (up to 15s for 2 images)
  await page.waitForFunction(
    () => !document.body.innerText.includes('Running OCR...'),
    null,
    { timeout: 20000 }
  );
  await page.waitForTimeout(500);

  // 4. Verify Tab 1 (Scanned Document.png -> 19/10/2026) and Tab 2 (Adobe Scan 16 Oct 2026.png -> 16/10/2026)
  const tab0 = page.locator('[data-testid="pdf-preview-tab-0"]');
  const tab1 = page.locator('[data-testid="pdf-preview-tab-1"]');
  const tab0Text = await tab0.innerText();
  const tab1Text = await tab1.innerText();
  console.log('Tab 1 text after OCR:', tab0Text.replace(/\s+/g, ' '));
  console.log('Tab 2 text after OCR:', tab1Text.replace(/\s+/g, ' '));

  if (!tab0Text.includes('19/10/2026')) {
    throw new Error(`Expected Tab 1 (Scanned Document) to have OCR date 19/10/2026, got: ${tab0Text}`);
  }
  if (!tab1Text.includes('16/10/2026')) {
    throw new Error(`Expected Tab 2 (Adobe Scan 16 Oct) to have OCR date 16/10/2026, got: ${tab1Text}`);
  }
  if (!tab1Text.includes('3572.88')) {
    throw new Error(`Expected Tab 2 to have OCR amount ₹3572.88 (34.97L @ ₹102.17), got: ${tab1Text}`);
  }
  console.log('SUCCESS: Real Tesseract OCR extracted distinct dates 19/10/2026 and 16/10/2026 and exact amount ₹3572.88!');

  // 5. Switch to Tab 2 and verify Full Preview Scroll (top to bottom)
  await tab1.click();
  await page.waitForTimeout(300);

  const scrollContainer = page.locator('[data-testid="pdf-preview-scroll-container"]');
  const scrollMetricsBefore = await scrollContainer.evaluate((el) => ({
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  console.log('Preview scroll metrics at top:', scrollMetricsBefore);

  if (scrollMetricsBefore.scrollHeight <= scrollMetricsBefore.clientHeight) {
    throw new Error(
      `Expected tall receipt image to be vertically scrollable (scrollHeight ${scrollMetricsBefore.scrollHeight} > clientHeight ${scrollMetricsBefore.clientHeight})`
    );
  }

  // Click "↓ Bottom" button or scroll down to verify smooth bottom scrolling
  const bottomBtn = page.locator('button:has-text("↓ Bottom")');
  await bottomBtn.click();
  await page.waitForTimeout(500);

  const scrollTopAtBottom = await scrollContainer.evaluate((el) => el.scrollTop);
  console.log('Preview scrollTop after scrolling to bottom:', scrollTopAtBottom);
  if (scrollTopAtBottom <= 0) {
    throw new Error('Preview scroll container did not scroll down!');
  }
  console.log('SUCCESS: Preview container smoothly scrolls from top to bottom without clipping!');

  // 6. Verify & Anchor both bills
  const verifyAllBtn = page.locator('button:has-text("Verify & Confirm All")');
  if (await verifyAllBtn.isVisible()) {
    await verifyAllBtn.click();
    await page.waitForTimeout(200);
  }

  const saveBtn = page.locator('button[type="submit"]');
  await saveBtn.click();
  await page.waitForTimeout(1200);

  // 7. Verify Sidebar shows both anchored bills with 16-Sep/Oct and 19-Sep/Oct
  const anchoredCards = page.locator('div[title="Click to preview & edit authentic thermal slip"]');
  const anchoredCount = await anchoredCards.count();
  console.log(`Anchored cards displayed in sidebar: ${anchoredCount}`);
  if (anchoredCount < 2) {
    throw new Error(`Expected 2 anchored cards in sidebar, found ${anchoredCount}`);
  }

  // 8. Verify Daily Kilometers in Expense Log Table are randomized (ZERO stuck at 125 or 138, zero adjacent duplicates)
  const kmInputs = page.locator('table tbody input[type="number"]');
  const kmCount = await kmInputs.count();
  const initialKms = [];
  for (let i = 0; i < kmCount; i++) {
    const val = parseInt(await kmInputs.nth(i).inputValue(), 10);
    initialKms.push(val);
  }
  console.log('Daily Kilometers after anchoring 2 bills:', initialKms.join(', '));

  const stuck125Count = initialKms.filter((k) => k === 125).length;
  const stuck138Count = initialKms.filter((k) => k === 138).length;
  if (stuck125Count > 0 || stuck138Count > 0) {
    throw new Error(`Found stuck kilometers! 125 count=${stuck125Count}, 138 count=${stuck138Count} in [${initialKms.join(', ')}]`);
  }

  // Check adjacent duplicates
  for (let i = 1; i < initialKms.length; i++) {
    if (initialKms[i] === initialKms[i - 1]) {
      throw new Error(`Found adjacent duplicate daily km ${initialKms[i]} at index ${i}: [${initialKms.join(', ')}]`);
    }
  }

  // Click "Randomize KMs" button and verify it produces a new randomized sequence with zero 125/138
  const randomizeKmsBtn = page.locator('[data-testid="randomize-kms-btn"]');
  await randomizeKmsBtn.click();
  await page.waitForTimeout(300);

  const rerandomizedKms = [];
  for (let i = 0; i < kmCount; i++) {
    const val = parseInt(await kmInputs.nth(i).inputValue(), 10);
    rerandomizedKms.push(val);
  }
  console.log('Daily Kilometers after clicking Randomize KMs:', rerandomizedKms.join(', '));
  if (rerandomizedKms.some((k) => k === 125 || k === 138)) {
    throw new Error(`Found 125 or 138 after clicking Randomize KMs: [${rerandomizedKms.join(', ')}]`);
  }
  console.log('SUCCESS: Daily kilometers are organically randomized with zero stuck 125 or 138 values!');

  // 8b. Click "Preview" on the first anchored bill in the sidebar and verify live preview modal opens
  const previewBtn = anchoredCards.first().locator('button:has-text("Preview")');
  await previewBtn.click();
  await page.waitForTimeout(400);
  const modalPreviewText = await page.locator('text=Live POS Slip Preview').isVisible();
  if (!modalPreviewText) {
    throw new Error('Expected Live POS Slip Preview pane inside ReceiptEditModal when clicking Preview on anchored bill');
  }
  console.log('SUCCESS: Clicking Preview on anchored bill opens live side-by-side POS Slip Preview modal!');
  await page.locator('button:has-text("Cancel")').click();
  await page.waitForTimeout(300);

  // 9. Navigate to Step 2 (Invoices) and verify Generated Receipts match Actual Pine Labs Thermal Scan (Font Size 17.5px, Scale, Imprint, POS Rows)
  const step2Btn = page.locator('button:has-text("Invoices (")').first();
  await step2Btn.click();
  await page.waitForTimeout(600);

  const generatedReceipts = page.locator('[data-testid^="thermal-receipt-card-"]');
  const genCount = await generatedReceipts.count();
  console.log(`Generated Pine Labs receipt cards rendered on canvas: ${genCount}`);
  if (genCount === 0) {
    throw new Error('Expected generated Pine Labs receipt cards to be rendered on Step 2 canvas');
  }

  // Inspect first generated receipt's Pine Labs margin imprint, POS rows, font size (17.5px), and tall-condensed scale
  const firstGen = generatedReceipts.first();
  const marginImprint = firstGen.locator('[data-testid="pine-labs-margin-imprint"]');
  const imprintText = (await marginImprint.innerText()).trim();
  console.log('Generated receipt left-margin imprint:', imprintText);
  if (!imprintText.includes('pine labs') || !imprintText.includes('V/09/2026')) {
    throw new Error(`Expected left-margin vertical imprint "pine labs  V/09/2026", got "${imprintText}"`);
  }

  const posRows = firstGen.locator('[data-testid="pos-receipt-row"]');
  const posRowCount = await posRows.count();
  console.log('Generated receipt POS row count:', posRowCount);
  if (posRowCount !== 13) {
    throw new Error(`Expected 13 POS rows (Date through Amount), found ${posRowCount}`);
  }

  const rowTypography = await posRows.first().evaluate((el) => {
    const cs = window.getComputedStyle(el);
    const labelSpan = el.querySelector('span:first-child');
    const valSpan = el.querySelector('span:last-child');
    const labelStyle = labelSpan ? window.getComputedStyle(labelSpan) : null;
    const valStyle = valSpan ? window.getComputedStyle(valSpan) : null;
    return {
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      lineHeight: cs.lineHeight,
      labelTransform: labelStyle ? labelStyle.transform : '',
      valTransform: valStyle ? valStyle.transform : '',
    };
  });
  console.log('Generated receipt computed typography & scale:', rowTypography);

  if (rowTypography.fontSize !== '17.5px') {
    throw new Error(`Expected POS receipt font size 17.5px to match actual scan, got ${rowTypography.fontSize}`);
  }
  if (!rowTypography.labelTransform.includes('0.82') || !rowTypography.labelTransform.includes('1.16')) {
    throw new Error(`Expected tall-condensed scale matrix(0.82, 0, 0, 1.16, 0, 0), got ${rowTypography.labelTransform}`);
  }
  console.log('SUCCESS: Generated receipts match actual Pine Labs thermal scan in font size (17.5px), tall-condensed scale (0.82x1.16), margin imprint, and 13 POS rows!');

  console.log('=== All End-to-End Playwright OCR, Scroll, Randomized KMs & Identical Receipt Preview Tests Passed! ===');
  await browser.close();

  try {
    fs.unlinkSync(scan1Path);
    fs.unlinkSync(scan2Path);
    fs.rmdirSync(tmpDir);
  } catch {}
}

runE2ETests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
