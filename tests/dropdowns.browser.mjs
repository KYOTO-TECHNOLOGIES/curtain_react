import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

// Every request is intercepted. These tests never read or change live records.
const origin = 'http://curtain.test';
const user = { id: 7, full_name: 'Selection Tester', email: 'tester@example.test', is_staff: true, role: { id: 1, name: 'Admin' } };
const customer = { id: 2, first_name: 'Test', last_name: 'Customer', full_name: 'Test Customer', phone: '', email: '', is_active: true };
const disabledFeatures = { motor: false, charges: false, pelmet: false, draw: false, images: false };
const scopes = [
  { id: 1, name: 'Carpet', pricing_unit: 'm2', features: disabledFeatures, motor_ids: [], charge_ids: [] },
  { id: 2, name: 'Curtains', pricing_unit: 'm2', features: { ...disabledFeatures, motor: true, charges: true, pelmet: true, draw: true }, motor_ids: [1, 2], charge_ids: [1, 2, 3, 4, 5, 6] },
  { id: 3, name: 'Empty Scope', pricing_unit: 'm', features: disabledFeatures, motor_ids: [], charge_ids: [] },
];
const initialStyles = [
  { id: 10, work_type: 1, work_type_name: 'Carpet', name: 'Loop Pile' },
  { id: 20, work_type: 2, work_type_name: 'Curtains', name: 'Wave' },
  { id: 21, work_type: 2, work_type_name: 'Curtains', name: 'Pinch Pleat' },
];
const initialOptions = [
  { id: 100, model: 10, model_name: 'Loop Pile', work_type: 1, name: 'Wool', price_per_unit: '15', image: null },
  { id: 200, model: 20, model_name: 'Wave', work_type: 2, name: 'Standard Sheer', price_per_unit: '25', image: null },
  { id: 201, model: 20, model_name: 'Wave', work_type: 2, name: 'Premium Sheer', price_per_unit: '42', image: null },
  { id: 210, model: 21, model_name: 'Pinch Pleat', work_type: 2, name: 'Blackout', price_per_unit: '65', image: null },
];
const motors = [{ id: 1, name: 'Basic Motor', price_per_m2: '20', pricing_unit: 'm2' }, { id: 2, name: 'Premium Motor', price_per_m2: '35', pricing_unit: 'flat' }];
const imageDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jz1kAAAAASUVORK5CYII=';
const charges = [
  { id: 1, name: 'Manual Control', kind: 'manual', price: '5', unit: 'flat' },
  { id: 2, name: 'Motorized Control', kind: 'motorized', price: '10', unit: 'flat' },
  { id: 3, name: 'Basic Alexa', kind: 'alexa', price: '30', unit: 'flat' },
  { id: 4, name: 'Premium Alexa', kind: 'alexa', price: '50', unit: 'flat' },
  { id: 5, name: 'Basic Pelmet', kind: 'pelmet', price: '20', unit: 'm' },
  { id: 6, name: 'Premium Pelmet', kind: 'pelmet', price: '40', unit: 'm' },
];
const originalSpec = {
  fabric_type: null, model: 20, catalog_item: 201, fabric_code: 'FAB-1', fabrics: [{ code: 'FAB-1', name: 'Sheer', photo: null }],
  unit_price_per_m2: '42', motor_control_type: 'motorized', motor_type: 2, motor_price_per_unit: '35', motor_quantity: 2,
  motor_pricing_unit: 'unit', selected_charge_ids: [2, 4, 6], charge_lines: [], price_overrides: {},
  smart_integration: true, alexa_quantity: 1, alexa_unit_price: '50', pelmet_enabled: true, pelmet_width_cm: '200',
  pelmet_price_per_metre: '40', addon_amount: '0', addon_label: '', fabric_total: '252', line_item_total: '462',
};
const originalQuote = {
  id: 'QT-TEST', customer: 2, customer_name: 'Test Customer', customer_phone: '', customer_email: '', appointment: null,
  status: 'draft', quote_type: 'b2c', work_type: 2, work_type_name: 'Curtains', valid_until: '2027-02-01', issued_date: '2026-12-06',
  discount_percentage: '0', subtotal: '462', vat: '23.10', total: '485.10', show_price_breakdown: true,
  areas: [{ id: 1, area_type: 'Living Room', display_name: 'Living', sort_order: 0, surfaces: [{
    id: 1, surface_name: 'Window', surface_type: 'window_curtain_path', work_type: 2, work_type_name: 'Curtains',
    width_cm: 200, height_cm: 300, opening_direction: 'two_way', sort_order: 0, spec: originalSpec,
  }] }],
};

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
async function fixture(width = 1280, delayedEndpoint) {
  const context = await browser.newContext({ viewport: { width, height: 1000 } });
  await context.addInitScript((account) => {
    localStorage.setItem('accessToken', 'fixture-token');
    localStorage.setItem('user', JSON.stringify(account));
  }, user);
  const state = { scopes: structuredClone(scopes), styles: structuredClone(initialStyles), options: structuredClone(initialOptions), motors: structuredClone(motors), quote: structuredClone(originalQuote), writes: [], uploads: [], errors: [], requests: [] };
  const gate = deferred();
  const requested = deferred();
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('requestfailed', (request) => state.errors.push(`${request.url()}: ${request.failure()?.errorText}`));
  page.on('pageerror', (error) => state.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') state.errors.push(message.text()); });
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) {
      const file = resolve('dist', url.pathname.startsWith('/assets/') || url.pathname.includes('.') ? url.pathname.slice(1) : 'index.html');
      return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: 'Missing fixture asset' });
    }
    const path = url.pathname.slice('/api/'.length);
    const method = route.request().method();
    state.requests.push(url);
    if (path === delayedEndpoint && method === 'GET') {
      requested.resolve();
      await gate.promise;
    }
    let body = [], status = 200;
    if (method === 'POST' || method === 'PATCH') {
      let data;
      if (route.request().headers()['content-type']?.startsWith('multipart/form-data')) {
        const bytes = route.request().postDataBuffer();
        const form = await new Response(bytes, { headers: { 'Content-Type': route.request().headers()['content-type'] } }).formData();
        const photo = form.get('image');
        state.uploads.push({ size: photo.size, type: photo.type, requestBytes: bytes.length });
        data = { name: form.get('name'), model: Number(form.get('model')), price_per_unit: form.get('price_per_unit'), image: imageDataUrl };
      } else data = route.request().postDataJSON();
      state.writes.push({ path, data });
      if (path === 'catalog/work-types/' || /^catalog\/work-types\/\d+\/$/.test(path)) {
        const id = Number(path.split('/')[2]) || 40;
        body = { ...state.scopes.find((scope) => scope.id === id), motor_ids: [], charge_ids: [], ...data, id };
        state.scopes = [...state.scopes.filter((scope) => scope.id !== id), body];
      } else if (path === 'catalog/styles/' || /^catalog\/styles\/\d+\/$/.test(path)) {
        body = { ...data, id: Number(path.split('/')[2]) || 30, work_type_name: state.scopes.find((scope) => scope.id === data.work_type)?.name };
        state.styles = [...state.styles.filter((style) => style.id !== body.id), body];
      } else if (path === 'catalog/options/' || /^catalog\/options\/\d+\/$/.test(path)) {
        const id = Number(path.split('/')[2]) || 300;
        const style = state.styles.find((style) => style.id === data.model);
        body = { ...state.options.find((option) => option.id === id), ...data, id, model_name: style?.name, work_type: style?.work_type };
        state.options = [...state.options.filter((option) => option.id !== body.id), body];
      } else if (path === 'catalog/motors/' || /^catalog\/motors\/\d+\/$/.test(path)) {
        const id = Number(path.split('/')[2]) || 30;
        body = { ...state.motors.find((motor) => motor.id === id), ...data, id };
        state.motors = [...state.motors.filter((motor) => motor.id !== id), body];
      } else if (path === 'quotations/' || path === 'quotations/QT-TEST/') {
        state.quote = { ...state.quote, ...data, areas: data.areas_data.map((area) => ({ ...area, surfaces: area.surfaces.map((surface) => ({ ...surface, spec: { ...surface.spec, fabric_total: '252', line_item_total: '462' } })) })) };
        body = state.quote;
      } else throw new Error(`Unexpected fixture mutation: ${method} ${path}`);
      status = method === 'POST' ? 201 : 200;
    } else if (path === 'auth/me/' || path === 'users/7/') body = user;
    else if (path === 'users/') body = [user];
    else if (path === 'customers/2/') body = customer;
    else if (path === 'customers/') body = { count: 1, results: [customer] };
    else if (path === 'catalog/work-types/') body = state.scopes;
    else if (path === 'catalog/styles/') body = state.styles;
    else if (path === 'catalog/options/') body = state.options;
    else if (path === 'catalog/motors/') body = state.motors;
    else if (path === 'catalog/charges/') body = charges;
    else if (path === 'quotations/QT-TEST/') body = state.quote;
    else if (path === 'quotations/') body = [state.quote];
    else if (path === 'quotations/stats/') body = { total: 1, by_status: { draft: 1 }, total_value: '485.10' };
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return { page, state, requested: requested.promise, release: gate.resolve, async close() {
    gate.resolve();
    await context.close();
  } };
}

async function choose(page, field, option) {
  await field.click();
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}
const selectedText = async (field, text) => {
  await field.filter({ hasText: text }).waitFor();
};

async function catalogSelections(width) {
  const f = await fixture(width);
  try {
    const { page, state } = f;
    await page.goto(`${origin}/catalog`);
    await page.getByRole('tab', { name: /^Options/ }).click();
    await page.getByRole('button', { name: 'Add Option', exact: true }).click();
    const modal = page.locator('.default-modal-card');
    const scope = modal.getByRole('combobox', { name: 'Scope of Work', exact: true });
    const style = modal.getByRole('combobox', { name: 'Style', exact: true });
    assert.equal(await scope.innerText(), 'Choose scope of work');
    assert.equal(await style.isDisabled(), true);
    await choose(page, scope, 'Carpet');
    assert.equal(await style.isDisabled(), false);
    assert.equal(await style.innerText(), 'Choose style');
    await style.click();
    assert.equal(await page.getByRole('option', { name: /Wave/ }).count(), 0);
    await page.getByRole('option', { name: /Loop Pile/ }).click();
    await choose(page, scope, 'Curtains');
    assert.equal(await style.innerText(), 'Choose style', 'Changing scope clears the previous style visibly');
    await style.click();
    assert.equal(await page.getByRole('option', { name: /Loop Pile/ }).count(), 0);
    await page.getByRole('option', { name: /Pinch Pleat/ }).click();
    await choose(page, scope, 'Curtains');
    assert.match(await style.innerText(), /Pinch Pleat/, 'Reselecting the same scope preserves the style');
    await modal.getByRole('textbox').last().fill('New option');
    await modal.getByRole('spinbutton', { name: 'Price Per Unit', exact: true }).fill('75');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.writes.at(-1).data.model, 21);
    await page.getByRole('button', { name: 'Edit Premium Sheer', exact: true }).click();
    await selectedText(modal.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Curtains');
    await selectedText(modal.getByRole('combobox', { name: 'Style', exact: true }), 'Wave');
    await modal.getByRole('textbox').last().fill('Edited premium sheer');
    await modal.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.writes.at(-1).data.model, 20, 'Editing keeps the existing selection without reselecting it');
    await page.getByRole('tab', { name: /^Styles/ }).click();
    await page.getByRole('button', { name: 'Add Style', exact: true }).click();
    assert.equal(await modal.getByRole('combobox', { name: 'Scope of Work', exact: true }).innerText(), 'Select Scope of Work');
    await choose(page, modal.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Carpet');
    await modal.getByRole('textbox').last().fill('New style');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.writes.at(-1).data.work_type, 1);
    console.log(`PASS: catalogue placeholders, dependent filtering, and saved selections at ${width}px`);
    assert.deepEqual(f.state.errors, [], 'No browser errors');
  } finally { await f.close(); }
}

async function quotationSelections(delayedEndpoint) {
  const f = await fixture(1280, delayedEndpoint);
  try {
    const { page, state } = f;
    await page.goto(`${origin}/quotations/QT-TEST/edit`);
    await f.requested;
    await page.getByRole('button', { name: 'Expand Living', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Save Quotation', exact: true }).isDisabled(), true);
    f.release();
    const card = page.locator('.qbc-surface-card').first();
    for (const [label, text] of [
      ['Scope of Work', 'Curtains'], ['Style', 'Wave'], ['Option', 'Premium Sheer'], ['Control', 'Motorized'],
      ['Control Charge', 'Motorized Control'], ['Motor Type', 'Premium Motor'], ['Motor Price Basis', 'Per motor'],
      ['Opening Direction', '2 Way'], ['Smart Integration Option', 'Premium Alexa'], ['Pelmet Option', 'Premium Pelmet'],
    ]) await selectedText(card.getByRole('combobox', { name: label, exact: true }), text);
    await choose(page, card.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Curtains');
    await choose(page, card.getByRole('combobox', { name: 'Style', exact: true }), 'Wave');
    await selectedText(card.getByRole('combobox', { name: 'Option', exact: true }), 'Premium Sheer');
    const style = card.getByRole('combobox', { name: 'Style', exact: true });
    await style.focus();
    await style.press('Enter');
    await page.getByRole('option', { name: 'Wave', exact: true }).waitFor();
    await style.press('Enter');
    await selectedText(card.getByRole('combobox', { name: 'Option', exact: true }), 'Premium Sheer');
    await page.getByRole('button', { name: 'Save Quotation', exact: true }).click();
    await page.waitForURL('**/quotations/QT-TEST');
    let spec = state.writes.at(-1).data.areas_data[0].surfaces[0].spec;
    for (const key of ['model', 'catalog_item', 'motor_control_type', 'motor_type', 'motor_quantity', 'motor_pricing_unit', 'smart_integration', 'pelmet_enabled']) {
      assert.equal(spec[key], originalSpec[key], `Untouched ${key} is preserved when ${delayedEndpoint} loads late`);
    }
    assert.deepEqual(spec.selected_charge_ids, [2, 4, 6]);
    assert.equal(spec.unit_price_per_m2, '42');
    console.log(`PASS: saved quotation dropdowns and prices apply without reselecting; delayed ${delayedEndpoint}`);

    await page.goto(`${origin}/quotations/QT-TEST/edit`);
    await page.getByRole('button', { name: 'Expand Living', exact: true }).click();
    if (delayedEndpoint === 'catalog/options/') {
      await card.getByRole('button', { name: 'Add Fabric', exact: true }).click();
      await card.getByRole('button', { name: 'Add Fabric', exact: true }).click();
      assert.equal(await card.getByRole('button', { name: 'Add Fabric', exact: true }).isDisabled(), true);
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        await card.locator('.surface-fabric-card').first().scrollIntoViewIfNeeded();
        const clipped = await card.locator('.surface-fabric-card').evaluateAll((fabrics) => fabrics.some((fabric) => {
          const bounds = fabric.getBoundingClientRect(), parent = fabric.closest('.qbc-surface-card').getBoundingClientRect();
          const inputs = [...fabric.querySelectorAll('input:not([type="file"])')];
          return bounds.right > parent.right + 1 || bounds.left < parent.left - 1
            || inputs.some((input) => input.getBoundingClientRect().right > bounds.right + 1);
        }));
        assert.equal(clipped, false, `Three fabric cards fit inside the surface at ${width}px`);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      }
      await page.setViewportSize({ width: 1280, height: 1000 });
      console.log('PASS: three fabric cards and their fields fit narrow mobile screens');
    }
    await choose(page, card.getByRole('combobox', { name: 'Style', exact: true }), 'Pinch Pleat');
    await selectedText(card.getByRole('combobox', { name: 'Option', exact: true }), 'Blackout');
    await choose(page, card.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Carpet');
    await selectedText(card.getByRole('combobox', { name: 'Style', exact: true }), 'Loop Pile');
    await selectedText(card.getByRole('combobox', { name: 'Option', exact: true }), 'Wool');
    assert.equal(await card.getByRole('combobox', { name: 'Control', exact: true }).count(), 0);
    await choose(page, card.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Empty Scope');
    await selectedText(card.getByRole('combobox', { name: 'Style', exact: true }), 'No styles available');
    await selectedText(card.getByRole('combobox', { name: 'Option', exact: true }), 'No options available');
    await choose(page, card.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Curtains');
    await selectedText(card.getByRole('combobox', { name: 'Style', exact: true }), 'Wave');
    await selectedText(card.getByRole('combobox', { name: 'Option', exact: true }), 'Standard Sheer');
    await page.getByRole('button', { name: 'Save Quotation', exact: true }).click();
    await page.waitForURL('**/quotations/QT-TEST');
    spec = state.writes.at(-1).data.areas_data[0].surfaces[0].spec;
    assert.equal(spec.model, 20);
    assert.equal(spec.catalog_item, 200);
    assert.equal(spec.unit_price_per_m2, '25');
    assert.equal(spec.motor_type, null);
    console.log('PASS: quotation scope/style changes immediately update options, pricing, features, and submitted IDs');
    assert.deepEqual(f.state.errors, [], 'No browser errors');
  } finally { await f.close(); }
}

async function quotationCreationAndFilters() {
  const f = await fixture();
  try {
    const { page, state } = f;
    await page.goto(`${origin}/quotations/create?customer=2`);
    await page.getByRole('button', { name: 'Add New Area', exact: true }).click();
    await page.getByRole('textbox', { name: 'Area Type', exact: true }).fill('Living Room');
    await page.getByLabel(/^Area Name/).fill('New room');
    await page.getByRole('button', { name: 'Add Area', exact: true }).click();
    await page.getByRole('button', { name: 'Add surface to New room', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Add Surface', exact: true });
    const type = modal.getByRole('textbox', { name: 'Type', exact: true });
    assert.equal(await type.inputValue(), '');
    await type.fill('Corner balcony / East opening');
    await modal.getByRole('textbox', { name: 'Name', exact: true }).fill('New window');
    await modal.getByLabel('Width (cm)').fill('200');
    await modal.getByLabel('Height (cm)').fill('300');
    await modal.getByRole('button', { name: 'Add Surface', exact: true }).click();
    const card = page.locator('.qbc-surface-card').first();
    const scope = card.getByRole('combobox', { name: 'Scope of Work', exact: true });
    assert.equal(await scope.innerText(), 'Select scope of work');
    assert.equal(await card.getByRole('combobox', { name: 'Style', exact: true }).isDisabled(), true);
    assert.equal(await card.getByRole('combobox', { name: 'Option', exact: true }).isDisabled(), true);
    await choose(page, scope, 'Carpet');
    await selectedText(card.getByRole('combobox', { name: 'Style', exact: true }), 'Loop Pile');
    await selectedText(card.getByRole('combobox', { name: 'Option', exact: true }), 'Wool');
    await page.getByRole('button', { name: 'Save Quotation', exact: true }).click();
    await page.waitForURL('**/quotations/QT-TEST');
    const surface = state.writes.at(-1).data.areas_data[0].surfaces[0];
    assert.equal(surface.surface_type, 'Corner balcony / East opening');
    assert.equal(surface.work_type, 1);
    assert.equal(surface.spec.model, 10);
    assert.equal(surface.spec.catalog_item, 100);
    assert.equal(surface.spec.unit_price_per_m2, '15');
    console.log('PASS: new quotation uses real defaults and saves automatic style/option selections without extra clicks');
    await page.goto(`${origin}/quotations`);
    const filter = page.getByRole('combobox', { name: 'Filter quotations by type', exact: true });
    await selectedText(filter, 'All Types');
    const filtered = page.waitForRequest((request) => new URL(request.url()).searchParams.get('quote_type') === 'b2b');
    await choose(page, filter, /B2B \(Business\)/);
    await filtered;
    await selectedText(filter, 'B2B (Business)');
    const status = page.getByRole('combobox', { name: /^Filter quotations by Status/ }).first();
    const statusRequest = page.waitForRequest((request) => new URL(request.url()).searchParams.get('status') === 'draft');
    await choose(page, status, /^Draft/);
    await statusRequest;
    await selectedText(status, 'Draft');
    const cleared = page.waitForRequest((request) => new URL(request.url()).pathname === '/api/quotations/' && !new URL(request.url()).searchParams.has('status'));
    await page.getByRole('button', { name: /Clear status filter, currently Draft/ }).first().click();
    await cleared;
    await selectedText(status, 'Status');
    const rows = page.getByRole('combobox', { name: 'Rows per page', exact: true });
    const pageSizeRequest = page.waitForRequest((request) => new URL(request.url()).searchParams.get('limit') === '20');
    await choose(page, rows, /^20/);
    await pageSizeRequest;
    await selectedText(rows, '20');
    console.log('PASS: quotation filters apply on the first selection');
    assert.deepEqual(f.state.errors, [], 'No browser errors');
  } finally { await f.close(); }
}

async function motorPricingUnits() {
  const f = await fixture();
  try {
    const { page, state } = f;
    await page.goto(`${origin}/catalog`);
    await page.getByRole('tab', { name: /^Motors/ }).click();
    await page.getByRole('button', { name: 'Add Motor', exact: true }).click();
    const modal = page.locator('.default-modal-card');
    await modal.getByRole('textbox').fill('Flat test motor');
    await choose(page, modal.getByRole('combobox', { name: 'Motor Charge Type', exact: true }), 'Flat Charge');
    await modal.getByRole('spinbutton').fill('45');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.writes.at(-1).data.pricing_unit, 'flat');
    await page.getByRole('button', { name: 'Edit Flat test motor', exact: true }).click();
    await selectedText(modal.getByRole('combobox', { name: 'Motor Charge Type', exact: true }), 'Flat Charge');
    await choose(page, modal.getByRole('combobox', { name: 'Motor Charge Type', exact: true }), 'Per Meter (m²)');
    await modal.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.writes.at(-1).data.pricing_unit, 'm2');

    await page.goto(`${origin}/quotations/QT-TEST/edit`);
    await page.getByRole('button', { name: 'Expand Living', exact: true }).click();
    const card = page.locator('.qbc-surface-card').first();
    await choose(page, card.getByRole('combobox', { name: 'Motor Type', exact: true }), /Basic Motor/);
    await selectedText(card.getByRole('combobox', { name: 'Motor Price Basis', exact: true }), 'Per m²');
    await choose(page, card.getByRole('combobox', { name: 'Motor Type', exact: true }), /Premium Motor/);
    await selectedText(card.getByRole('combobox', { name: 'Motor Price Basis', exact: true }), 'Flat per motor');
    await card.getByLabel('Motor Qty', { exact: true }).fill('3');
    await card.locator('.qbc-total-value strong').filter({ hasText: '497.00' }).waitFor();
    await page.getByRole('button', { name: 'Save Quotation', exact: true }).click();
    await page.waitForURL('**/quotations/QT-TEST');
    const spec = state.writes.at(-1).data.areas_data[0].surfaces[0].spec;
    assert.equal(spec.motor_type, 2);
    assert.equal(spec.motor_pricing_unit, 'unit');
    assert.equal(spec.motor_quantity, 3);
    console.log('PASS: motor pricing unit persists in the catalogue and applies to quotation quantities and totals');
    assert.deepEqual(state.errors, []);
  } finally { await f.close(); }
}

async function optionImages() {
  const previous = scopes[1].features;
  scopes[1].features = { ...previous, images: true };
  const f = await fixture();
  try {
    const { page, state } = f;
    await page.goto(`${origin}/catalog`);
    await page.getByRole('tab', { name: /^Options/ }).click();
    await page.getByRole('button', { name: 'Add Option', exact: true }).click();
    const modal = page.locator('.default-modal-card');
    await choose(page, modal.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Carpet');
    assert.equal(await modal.getByLabel('Option Image', { exact: true }).count(), 0);
    await choose(page, modal.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Curtains');
    await choose(page, modal.getByRole('combobox', { name: 'Style', exact: true }), /Wave/);
    await modal.getByRole('textbox').last().fill('Image option');
    await modal.getByRole('spinbutton', { name: 'Price Per Unit', exact: true }).fill('55');
    const data = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 700; canvas.height = 700;
      const context = canvas.getContext('2d'), pixels = context.createImageData(700, 700);
      let seed = 42;
      for (let index = 0; index < pixels.data.length; index += 4) {
        for (let color = 0; color < 3; color++) { seed = (seed * 1664525 + 1013904223) >>> 0; pixels.data[index + color] = seed >>> 24; }
        pixels.data[index + 3] = 255;
      }
      context.putImageData(pixels, 0, 0);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    const buffer = Buffer.from(data, 'base64');
    assert.ok(buffer.length > 1024 * 1024);
    await modal.getByLabel('Option Image', { exact: true }).setInputFiles({ name: 'option.png', mimeType: 'image/png', buffer });
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.uploads.length, 1);
    assert.equal(state.uploads[0].type, 'image/jpeg');
    assert.ok(state.uploads[0].requestBytes < 1024 * 1024, 'Resized option photo fits the existing server upload limit');
    await page.goto(`${origin}/quotations/QT-TEST/edit`);
    await page.getByRole('button', { name: 'Expand Living', exact: true }).click();
    const card = page.locator('.qbc-surface-card').first();
    await choose(page, card.getByRole('combobox', { name: 'Option', exact: true }), /Image option/);
    await card.locator('.scx-selected-thumb').waitFor();
    await choose(page, card.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Carpet');
    assert.equal(await card.locator('.scx-selected-thumb').count(), 0);
    await page.goto(`${origin}/catalog`);
    await page.getByRole('tab', { name: /^Options/ }).click();
    await page.getByRole('button', { name: 'Edit Image option', exact: true }).click();
    await modal.getByRole('img', { name: 'Image option', exact: true }).waitFor();
    await modal.getByRole('button', { name: 'Remove', exact: true }).click();
    await modal.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.writes.at(-1).data.image, null);
    console.log('PASS: scope-gated option images upload, preview, reopen, and remove; large photos fit the proxy limit');
    assert.deepEqual(state.errors, []);
  } finally { await f.close(); scopes[1].features = previous; }
}

async function flatScopePricing() {
  const f = await fixture();
  try {
    const { page, state } = f;
    await page.goto(`${origin}/catalog`);
    await page.getByRole('tab', { name: /^Scopes of Work/ }).click();
    await page.getByRole('button', { name: 'Add Scope of Work', exact: true }).click();
    const modal = page.locator('.default-modal-card');
    await modal.getByRole('textbox').fill('Sofa');
    await choose(page, modal.getByRole('combobox', { name: 'Pricing Unit', exact: true }), 'Flat (flat)');
    await modal.locator('label.catalog-toggle-tile').filter({ hasText: 'Opening Direction' }).click();
    assert.equal(await modal.getByRole('checkbox', { name: /Opening Direction/ }).isChecked(), false);
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.writes.at(-1).data.pricing_unit, 'flat');
    assert.equal(state.writes.at(-1).data.features.images, true);
    assert.equal(state.writes.at(-1).data.features.draw, false);
    await page.getByRole('button', { name: 'Edit Sofa', exact: true }).click();
    await selectedText(modal.getByRole('combobox', { name: 'Pricing Unit', exact: true }), 'Flat (flat)');
    await modal.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(state.writes.at(-1).data.pricing_unit, 'flat');

    await page.getByRole('tab', { name: /^Styles/ }).click();
    await page.getByRole('button', { name: 'Add Style', exact: true }).click();
    await choose(page, modal.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Sofa');
    await modal.getByRole('textbox').fill('Sofa style');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    await page.getByRole('tab', { name: /^Options/ }).click();
    await page.getByRole('button', { name: 'Add Option', exact: true }).click();
    await choose(page, modal.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Sofa');
    await choose(page, modal.getByRole('combobox', { name: 'Style', exact: true }), /Sofa style/);
    await modal.getByRole('textbox').fill('Sofa option');
    await modal.getByRole('spinbutton', { name: 'Price Per Unit', exact: true }).fill('125');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });

    await page.goto(`${origin}/quotations/create?customer=2`);
    await page.getByRole('button', { name: 'Add New Area', exact: true }).click();
    await page.getByRole('textbox', { name: 'Area Type', exact: true }).fill('Living Room');
    await page.getByLabel(/^Area Name/).fill('Sofa room');
    await page.getByRole('button', { name: 'Add Area', exact: true }).click();
    for (const [index, width, height] of [[0, '200', '300'], [1, '600', '700']]) {
      await page.getByRole('button', { name: 'Add surface to Sofa room', exact: true }).click();
      const surfaceModal = page.getByRole('dialog', { name: 'Add Surface', exact: true });
      await surfaceModal.getByRole('textbox', { name: 'Name', exact: true }).fill(`Sofa ${index + 1}`);
      await surfaceModal.getByRole('textbox', { name: 'Type', exact: true }).fill('Sofa');
      await surfaceModal.getByLabel('Width (cm)').fill(width);
      await surfaceModal.getByLabel('Height (cm)').fill(height);
      await surfaceModal.getByRole('button', { name: 'Add Surface', exact: true }).click();
      const card = page.locator('.qbc-surface-card').nth(index);
      await choose(page, card.getByRole('combobox', { name: 'Scope of Work', exact: true }), 'Sofa');
      await selectedText(card.getByRole('combobox', { name: 'Option', exact: true }), 'Sofa option');
      const fabricBreakdown = card.getByLabel('Surface price breakdown').locator('div').filter({ has: page.locator('dt', { hasText: 'Sofa style · Sofa option' }) });
      await fabricBreakdown.getByText('(1 × AED 125.00)', { exact: true }).waitFor();
      assert.equal((await fabricBreakdown.locator('dd').innerText()).trim(), 'AED 125.00');
      await card.locator('.qbc-total-value strong').filter({ hasText: '125.00' }).waitFor();
    }
    await page.getByRole('button', { name: 'Save Quotation', exact: true }).click();
    await page.waitForURL('**/quotations/QT-TEST');
    const payload = state.writes.at(-1).data;
    assert.equal(payload.work_type, 40);
    assert.deepEqual(payload.areas_data[0].surfaces.map((surface) => [surface.work_type, surface.spec.catalog_item, surface.spec.unit_price_per_m2]), [[40, 300, '125'], [40, 300, '125']]);
    assert.deepEqual(state.errors, []);
    console.log('PASS: flat Sofa scope saves and reopens; quotations apply one option price per surface at different dimensions');
  } finally { await f.close(); }
}

try {
  const only = process.env.DROPDOWN_CASE;
  if (!only || only === 'catalog') {
    await catalogSelections(1280);
    await catalogSelections(390);
  }
  if (!only || only === 'quotation') {
    await quotationSelections('catalog/options/');
    await quotationSelections('catalog/styles/');
  }
  if (!only || only === 'create') await quotationCreationAndFilters();
  if (!only || only === 'motor') await motorPricingUnits();
  if (!only || only === 'images') await optionImages();
  if (!only || only === 'flat') await flatScopePricing();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
