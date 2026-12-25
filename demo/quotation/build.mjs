import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const root = dirname(fileURLToPath(import.meta.url));
const output = resolve(root, '../../.tools/quotation-demo');
const bundle = resolve(output, 'bundle');
await mkdir(output, { recursive: true });
await build({
  configFile: false, root, base: './', publicDir: false, plugins: [react()],
  build: { outDir: bundle, emptyOutDir: true, assetsInlineLimit: Infinity, cssCodeSplit: false },
});
let html = await readFile(resolve(bundle, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g)];
assert.equal(scripts.length, 1, 'The offline demo must contain a single JavaScript bundle');
for (const [tag, source] of scripts) {
  const script = (await readFile(resolve(bundle, source), 'utf8')).replace(/<\/script/gi, '<\\/script');
  assert.ok(!/\bimport\s*\(/.test(script), 'The offline demo must not load external chunks');
  html = html.replace(tag, () => `<script type="module">${script}</script>`);
}
for (const [tag, source] of [...html.matchAll(/<link\b[^>]*href="([^"]+\.css)"[^>]*>/g)]) {
  const css = await readFile(resolve(bundle, source), 'utf8');
  html = html.replace(tag, () => `<style>${css}</style>`);
}
await writeFile(resolve(output, 'quotation-demo.html'), html);
await rm(bundle, { recursive: true });
console.log(`Standalone interactive demo: ${resolve(output, 'quotation-demo.html')}`);
