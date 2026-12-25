import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { sampleQuotation } from '../demo/quotation/sampleQuotation.ts';
import { calculateQuotationTotals } from '../src/lib/quotationPricing.ts';
import { amountInWords } from '../src/lib/quotationPrint.ts';

// All app requests are intercepted. No live customer data or records are used.
const origin = 'http://curtain.test';
const output = resolve('.tools/quotation-demo');
const user = { id: 7, full_name: 'Demo Reviewer', email: 'reviewer@example.test', is_staff: true, role: { id: 1, name: 'Admin' } };
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  headless: true, args: ['--no-sandbox'],
  ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}),
});
const errors = [];

async function fixture(quotation, width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 900 : 1080 } });
  await context.addInitScript((account) => {
    localStorage.setItem('accessToken', 'demo-token');
    localStorage.setItem('user', JSON.stringify(account));
  }, user);
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
    if (url.origin !== origin) {
      errors.push(`Unexpected external request: ${url.origin}`);
      return route.abort();
    }
    if (url.pathname.startsWith('/api/')) {
      if (request.method() !== 'GET') {
        errors.push(`Unexpected write: ${request.method()} ${url.pathname}`);
        return route.fulfill({ status: 405 });
      }
      const body = url.pathname === `/api/quotations/${quotation.id}/` ? quotation
        : url.pathname === '/api/auth/me/' ? user : [];
      return route.fulfill({ json: body });
    }
    const file = resolve('dist', url.pathname.startsWith('/assets/') || url.pathname.includes('.')
      ? decodeURIComponent(url.pathname.slice(1)) : 'index.html');
    assert.ok(existsSync(file), `Missing built asset: ${url.pathname}`);
    return route.fulfill({ path: file });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`${origin}/quotations/${quotation.id}`);
  await page.getByRole('button', { name: 'Print quotation', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Ready to print' }).waitFor();
  assert.equal(await page.getByRole('dialog').getByRole('button', { name: 'Print / Save PDF', exact: true }).isEnabled(), true);
  return { page, context, frame: page.frameLocator('iframe[title="Quotation print preview"]') };
}

async function savePdf(f, name) {
  const html = await f.frame.locator('html').evaluate((element) => '<!doctype html>' + element.outerHTML);
  const documentPage = await f.context.newPage();
  await documentPage.setContent(html, { waitUntil: 'load' });
  await documentPage.evaluate(async () => {
    await Promise.all(Array.from(document.images, (image) => image.decode()));
    await document.fonts.ready;
  });
  await documentPage.pdf({ path: resolve(output, name), preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false });
  await documentPage.close();
  return html;
}

async function setOption(f, name, checked) {
  await f.page.getByRole('checkbox', { name: new RegExp(`^${name}`) }).setChecked(checked);
  await f.page.getByRole('status').filter({ hasText: 'Ready to print' }).waitFor();
}

try {
  assert.deepEqual([sampleQuotation.subtotal, sampleQuotation.discount_amount, sampleQuotation.vat, sampleQuotation.total],
    ['5415.60', '541.56', '243.70', '5117.74']);
  const f = await fixture(sampleQuotation);
  try {
    const text = await f.frame.locator('body').innerText();
    for (const expected of ['Sara Ahmed (Demo)', 'Palm Residence', 'Villa 24', 'sara@example.test',
      '25 Dec 2026', '24 Jan 2027', 'Muster Hub Design Team', 'APT-DEMO-024',
      'Living Room', 'Master Bedroom', 'Guest Bedroom', 'MH-LN-102', 'MH-SH-031',
      'Motorized · Somfy RTS motor × 2', 'Stainless brackets × 2', 'Matching tiebacks × 2',
      '520 × 300 cm', '5,415.60', '541.56', '4,874.04', '243.70', '5,117.74',
      amountInWords(sampleQuotation.total), 'Bank transfer details', 'Customer acceptance', 'Payment & terms']) {
      assert.ok(text.includes(expected), `Full-detail quotation contains ${expected}`);
    }
    assert.equal(await f.frame.locator('.surface-row').count(), 4);
    assert.equal(await f.frame.locator('.area-heading').count(), 3);
    assert.equal(await f.frame.locator('img').evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0)), true);
    await f.page.screenshot({ path: resolve(output, 'preview-desktop.png'), fullPage: true });
    const html = await savePdf(f, 'quotation-full-details.pdf');
    let offlineHtml = html;
    for (const [, url, path] of [...html.matchAll(/src="(http:\/\/curtain\.test\/([^"]+))"/g)]) {
      const bytes = await readFile(resolve('dist', decodeURIComponent(path)));
      const type = path.endsWith('.png') ? 'image/png' : 'image/jpeg';
      offlineHtml = offlineHtml.replaceAll(url, `data:${type};base64,${bytes.toString('base64')}`);
    }
    await writeFile(resolve(output, 'quotation-document.html'), offlineHtml);
    assert.ok(html.includes('@page'));

    // Verify the actual toolbar invokes the quotation iframe's print function.
    const title = await f.page.title();
    await f.page.evaluate(() => {
      window.__quotationPrintCalls = 0;
      document.querySelector('.qp-frame').contentWindow.print = () => { window.__quotationPrintCalls += 1; };
    });
    await f.page.getByRole('dialog').getByRole('button', { name: 'Print / Save PDF', exact: true }).click();
    assert.equal(await f.page.evaluate(() => window.__quotationPrintCalls), 1);
    assert.equal(await f.page.title(), title);

    for (const name of ['Item prices', 'Measurements', 'Bank details', 'Company seal']) await setOption(f, name, false);
    for (const selector of ['.amount-heading', '.amount-cell', '.area-total', '.measure-heading', '.measure-cell', '.bank-block', '.company-seal']) {
      assert.equal(await f.frame.locator(selector).count(), 0, `${selector} is omitted when disabled`);
    }
    assert.ok((await f.frame.locator('.grand-total').innerText()).includes('5,117.74'));
    await savePdf(f, 'quotation-minimal-options.pdf');
    await f.page.keyboard.press('Escape');
    await f.page.locator('dialog').waitFor({ state: 'detached' });
    assert.equal(await f.page.getByRole('button', { name: 'Print quotation', exact: true }).evaluate((button) => button === document.activeElement), true);
    console.log('PASS: complete quotation, totals, loaded branding, print action, all four options, and keyboard close');
  } finally { await f.context.close(); }

  for (const width of [390, 320]) {
    const mobile = await fixture(sampleQuotation, width);
    try {
      const sizes = await mobile.page.evaluate(() => ({ viewport: innerWidth, dialog: document.querySelector('dialog').getBoundingClientRect().width }));
      assert.ok(sizes.dialog <= sizes.viewport, `Preview fits a ${width}px viewport`);
      assert.equal(await mobile.frame.locator('html').evaluate((element) => element.scrollWidth <= element.clientWidth + 1), true);
      await mobile.page.screenshot({ path: resolve(output, `preview-mobile-${width}.png`), fullPage: true });
      await setOption(mobile, 'Bank details', false);
      assert.equal(await mobile.frame.locator('.bank-block').count(), 0);
      console.log(`PASS: responsive preview and usable controls at ${width}px`);
    } finally { await mobile.context.close(); }
  }

  const long = structuredClone(sampleQuotation);
  long.id = 'QT-DEMO-LONG';
  long.areas = Array.from({ length: 6 }, (_, level) => sampleQuotation.areas.map((original, index) => ({
    ...structuredClone(original), id: level * 3 + index + 1, display_name: `${original.display_name} · level ${level + 1}`,
    surfaces: original.surfaces.map((item) => ({ ...structuredClone(item), id: level * 4 + item.id, surface_name: `${item.surface_name} · level ${level + 1}` })),
  }))).flat();
  const totals = calculateQuotationTotals(Number(long.subtotal) * 6, 10);
  Object.assign(long, { subtotal: totals.subtotal.toFixed(2), discount_amount: totals.discountAmount.toFixed(2), vat: totals.vat.toFixed(2), total: totals.total.toFixed(2) });
  const longFixture = await fixture(long);
  try {
    assert.equal(await longFixture.frame.locator('.surface-row').count(), 24);
    await savePdf(longFixture, 'quotation-multiple-pages.pdf');
    console.log('PASS: 24 surfaces across 18 room sections export successfully');
  } finally { await longFixture.context.close(); }

  const hidden = { ...structuredClone(sampleQuotation), show_price_breakdown: false };
  const hiddenFixture = await fixture(hidden);
  try {
    assert.equal(await hiddenFixture.page.getByRole('checkbox', { name: /^Item prices/ }).isChecked(), false);
    assert.equal(await hiddenFixture.frame.locator('.amount-cell').count(), 0);
    console.log('PASS: saved quotation preference controls the initial item-price setting');
  } finally { await hiddenFixture.context.close(); }

  // The downloadable demo works from file:// with no server or external requests.
  const offlineContext = await browser.newContext({ viewport: { width: 1440, height: 1080 } });
  try {
    await offlineContext.route(/^https?:/, (route) => { errors.push(`Offline demo requested ${route.request().url()}`); return route.abort(); });
    const offline = await offlineContext.newPage();
    offline.on('pageerror', (error) => errors.push(error.message));
    await offline.goto(pathToFileURL(resolve(output, 'quotation-demo.html')).href);
    await offline.getByRole('status').filter({ hasText: 'Ready to print' }).waitFor();
    await offline.getByRole('checkbox', { name: /^Measurements/ }).uncheck();
    await offline.getByRole('status').filter({ hasText: 'Ready to print' }).waitFor();
    assert.equal(await offline.frameLocator('iframe').locator('.measure-cell').count(), 0);
    await offline.getByRole('button', { name: 'Close quotation preview' }).click();
    await offline.getByRole('button', { name: 'Open quotation preview' }).click();
    await offline.getByRole('status').filter({ hasText: 'Ready to print' }).waitFor();
    console.log('PASS: standalone demo opens, changes options, closes, and reopens offline');
  } finally { await offlineContext.close(); }

  assert.deepEqual(errors, [], 'No browser errors, external requests, or API writes');
  await writeFile(resolve(output, 'verification.json'), JSON.stringify({ passed: true, sampleTotals: {
    subtotal: sampleQuotation.subtotal, discount: sampleQuotation.discount_amount, vat: sampleQuotation.vat, total: sampleQuotation.total,
  }, checks: ['full details', 'print action', 'four options', '320px and 390px', '24-surface PDF', 'saved price preference', 'offline demo'], errors }, null, 2));
  console.log(`Demo files and verification: ${output}`);
} finally { await browser.close(); }
