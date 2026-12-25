import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import QuotationPrintPreview from '../../src/pages/quotations/print/QuotationPrintPreview';
import { printMoney } from '../../src/lib/quotationPrint';
import { sampleQuotation as quotation } from './sampleQuotation';
import './demo.css';

export default function Demo() {
  const [preview, setPreview] = useState(true);
  return <>
    <main className="demo-home">
      <span className="demo-eyebrow">MUSTER HUB · INTERACTIVE DEMO</span>
      <h1>Your quotation,<br />ready to share.</h1>
      <p>A complete sample with 3 rooms, 4 surfaces, fabric selections, motorized and manual tracks, smart controls, pelmets, and installation extras.</p>
      <dl>
        <div><dt>Subtotal</dt><dd>AED {printMoney(quotation.subtotal)}</dd></div>
        <div><dt>Discount · 10%</dt><dd>− AED {printMoney(quotation.discount_amount)}</dd></div>
        <div><dt>VAT · 5%</dt><dd>AED {printMoney(quotation.vat)}</dd></div>
        <div className="demo-total"><dt>Grand total</dt><dd>AED {printMoney(quotation.total)}</dd></div>
      </dl>
      <button type="button" onClick={() => setPreview(true)}>Open quotation preview</button>
      <small>Fictional customer and project. This demo uses the app’s quotation print component and does not save records.</small>
    </main>
    {preview && <QuotationPrintPreview quotation={quotation} onClose={() => setPreview(false)} />}
  </>;
}

createRoot(document.getElementById('root')!).render(<Demo />);
