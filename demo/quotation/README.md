The demo uses the production `QuotationPrintPreview` component with a fictional customer and a quotation calculated by the production pricing helpers. It never reads or updates customer records.

From `curtain_react`, use Node 22.12 or later:

```sh
node demo/quotation/build.mjs
node --experimental-strip-types tests/quotationPrint.browser.mjs
```

The build writes a standalone interactive HTML file to `.tools/quotation-demo/quotation-demo.html`. Open it in a browser, change the four print options, and click **Print / Save PDF**. Select **Save as PDF**, A4 portrait, and turn off browser headers and footers.

The browser check uses the built application in `dist` and writes the full-detail sample PDF, a minimal-options PDF, a longer quotation PDF, and desktop/mobile screenshots to `.tools/quotation-demo/`. Run `npm run build` before the browser check. Playwright must have a Chromium browser installed.

Sample: 3 rooms, 4 surfaces; subtotal AED 5,415.60; 10% discount AED 541.56; VAT AED 243.70; grand total AED 5,117.74.
