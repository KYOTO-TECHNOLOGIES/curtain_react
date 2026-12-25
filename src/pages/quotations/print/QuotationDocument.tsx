import type { QuotationDetail, Surface } from '../../../api/quotations';
import { amountInWords, moneyInFils, printDate, printMoney } from '../../../lib/quotationPrint';
import logo from '../../../assets/quotation/muster-hub-logo.png';
import seal from '../../../assets/quotation/muster-hub-seal.jpg';
import { quotationBranding as brand } from './branding';

export interface QuotationPrintOptions {
  showPrices: boolean;
  showBank: boolean;
  showSeal: boolean;
  showMeasurements: boolean;
}

function assetUrl(path: string) {
  return new URL(path, window.location.href).href;
}

function SurfaceDescription({ surface, workType }: { surface: Surface; workType?: string }) {
  const spec = surface.spec;
  if (!spec) return <strong>{surface.surface_name || surface.surface_type}</strong>;
  const style = [...new Set([surface.work_type_name || workType, spec.fabric_type_name, spec.model_name, spec.catalog_item_name].filter(Boolean))];
  const fabrics = spec.fabrics?.length
    ? spec.fabrics.map((fabric) => [...new Set([fabric.code, fabric.name].filter(Boolean))].join(' · ')).filter(Boolean)
    : [spec.fabric_code].filter(Boolean);
  const charges = spec.charge_lines?.length ? spec.charge_lines : spec.selected_charges || [];
  const extras = charges.map((charge) => {
    const quantity = spec.charge_lines?.find((line) => line.id === charge.id)?.quantity;
    return charge.name ? `${charge.name}${quantity && quantity > 1 ? ` × ${quantity}` : ''}` : '';
  }).filter(Boolean);
  if (spec.smart_integration && !charges.some((charge) => charge.kind === 'alexa')) {
    extras.push(`Smart integration${spec.alexa_quantity ? ` × ${spec.alexa_quantity}` : ''}`);
  }
  if (spec.pelmet_enabled && !charges.some((charge) => charge.kind === 'pelmet')) {
    extras.push(`Pelmet${Number(spec.pelmet_width_cm) > 0 ? ` · ${Number(spec.pelmet_width_cm)} cm` : ''}`);
  }
  if (spec.addon_label && Number(spec.addon_amount) > 0) extras.push(spec.addon_label);

  return <>
    <strong className="item-name">{surface.surface_name || surface.surface_type}</strong>
    {style.length > 0 && <div className="item-detail">{style.join(' · ')}</div>}
    {fabrics.length > 0 && <div className="item-detail">Fabric: {fabrics.join(' / ')}</div>}
    {spec.motor_control_type === 'motorized' && <div className="item-detail">Motorized · {spec.motor_type_name || 'Motor'} × {spec.motor_quantity || 1}</div>}
    {extras.length > 0 && <div className="item-detail">{extras.join(' · ')}</div>}
    {surface.special_requirements && <div className="item-note">{surface.special_requirements}</div>}
  </>;
}

export default function QuotationDocument({ quotation: q, options }: {
  quotation: QuotationDetail;
  options: QuotationPrintOptions;
}) {
  const subtotal = moneyInFils(q.subtotal);
  const discount = moneyInFils(q.discount_amount) ?? 0;
  const net = subtotal === null ? null : (subtotal - discount) / 100;
  const columnCount = 2 + Number(options.showMeasurements) + Number(options.showPrices);
  const itemCount = q.areas?.reduce((count, area) => count + area.surfaces.length, 0) || 0;
  let itemNumber = 0;

  return <article className="quotation-document">
    <header className="document-header">
      <div className="brand-lockup">
        <img className="brand-logo" src={assetUrl(logo)} alt="Muster Hub — Decore of your dreams" />
      </div>
      <div className="document-heading">
        <div className="document-eyebrow">MADE FOR YOUR SPACE</div>
        <h1>Quotation</h1>
        <div className="document-reference">{q.id}</div>
        <span className={`document-status status-${q.status}`}>{q.status}</span>
      </div>
    </header>

    <section className="document-parties" aria-label="Quotation information">
      <div className="client-details">
        <div className="section-label">PREPARED EXCLUSIVELY FOR</div>
        <h2>{q.customer_name || 'Customer'}</h2>
        {q.customer_company_name && <div className="client-company">{q.customer_company_name}</div>}
        {q.customer_address && <div className="client-address">{q.customer_address}</div>}
        <div className="client-contact">{[q.customer_phone, q.customer_email].filter(Boolean).join(' · ')}</div>
      </div>
      <dl className="quotation-dates">
        <div><dt>Issue date</dt><dd>{printDate(q.issued_date || q.created_at)}</dd></div>
        <div><dt>Valid until</dt><dd>{printDate(q.valid_until)}</dd></div>
        {q.prepared_by_name && <div><dt>Prepared by</dt><dd>{q.prepared_by_name}</dd></div>}
        {q.appointment_id && <div><dt>Appointment</dt><dd>{q.appointment_id}</dd></div>}
      </dl>
    </section>

    <div className="items-caption"><span>YOUR SELECTED FINISHES</span><span>{itemCount} {itemCount === 1 ? 'item' : 'items'} · All amounts in AED</span></div>
    <table className="quotation-items">
      <thead><tr>
        <th className="item-number">No.</th>
        <th>Description</th>
        {options.showMeasurements && <th className="measure-heading">Measurements</th>}
        {options.showPrices && <th className="amount-heading">Amount (AED)</th>}
      </tr></thead>
      <tbody>
        {q.areas?.map((area, areaIndex) => {
          const amounts = area.surfaces.map((surface) => moneyInFils(surface.spec?.line_item_total));
          const areaTotal = area.subtotal ?? (amounts.every((amount) => amount !== null)
            ? amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0) / 100 : null);
          return <AreaRows key={area.id ?? areaIndex} title={area.display_name || area.area_type} columnCount={columnCount}>
            {area.surfaces.map((surface, surfaceIndex) => <tr className="surface-row" key={surface.id ?? surfaceIndex}>
              <td className="item-number">{String(++itemNumber).padStart(2, '0')}</td>
              <td><SurfaceDescription surface={surface} workType={q.work_type_name} /></td>
              {options.showMeasurements && <td className="measure-cell">
                <div>{Number(surface.width_cm) || 0} × {Number(surface.height_cm) || 0} cm</div>
                {surface.calculated_area_m2 && <span>{Number(surface.calculated_area_m2).toLocaleString('en-AE', { maximumFractionDigits: 2 })} m²</span>}
              </td>}
              {options.showPrices && <td className="amount-cell">{printMoney(surface.spec?.line_item_total)}</td>}
            </tr>)}
            {options.showPrices && area.surfaces.length > 1 && <tr className="area-total"><td colSpan={columnCount - 1}>{area.display_name || area.area_type} subtotal</td><td>{printMoney(areaTotal)}</td></tr>}
          </AreaRows>;
        })}
        {itemCount === 0 && <tr><td className="empty-items" colSpan={columnCount}>No items have been added to this quotation.</td></tr>}
      </tbody>
    </table>

    <section className="document-summary" aria-label="Quotation totals">
      <div className="amount-words">
        <div className="section-label">AMOUNT IN WORDS</div>
        <p>{amountInWords(q.total)}</p>
        <span>Thank you for choosing Muster Hub.</span>
      </div>
      <div className="totals-panel">
        <dl>
          <div><dt>Subtotal</dt><dd>{printMoney(q.subtotal)}</dd></div>
          {discount > 0 && <>
            <div className="discount-line"><dt>Discount{Number(q.discount_percentage) > 0 ? ` (${Number(q.discount_percentage)}%)` : ''}</dt><dd>−{printMoney(q.discount_amount)}</dd></div>
            <div><dt>Amount after discount</dt><dd>{printMoney(net)}</dd></div>
          </>}
          <div><dt>VAT (5%)</dt><dd>{printMoney(q.vat)}</dd></div>
        </dl>
        <div className="grand-total"><span>Grand total <small>AED</small></span><strong>{printMoney(q.total)}</strong></div>
      </div>
    </section>

    <section className={`document-details ${options.showBank ? '' : 'without-bank'}`}>
      <div className="terms-block">
        <h3>Payment & terms</h3>
        <ul>
          <li><strong>Payment:</strong> 100% advance payment.</li>
          <li>Additional materials are chargeable.</li>
          <li><strong>Warranty:</strong> Manufacturing defects only. Misuse, improper handling, and normal wear and tear are excluded.</li>
          <li><strong>Validity:</strong> Until {printDate(q.valid_until)}.</li>
        </ul>
      </div>
      {options.showBank && <div className="bank-block" aria-label="Bank account details">
        <h3>Bank transfer details <span>ADCB</span></h3>
        <p className="beneficiary">{brand.beneficiary}</p>
        <dl>
          <div><dt>Bank</dt><dd>{brand.bank}</dd></div>
          <div><dt>Branch</dt><dd>{brand.branch}</dd></div>
          <div><dt>Account no.</dt><dd className="bank-identifier">{brand.account}</dd></div>
          <div><dt>IBAN</dt><dd className="bank-identifier">{brand.iban}</dd></div>
        </dl>
        <p className="payment-reference">Payment reference: {q.id}</p>
      </div>}
    </section>

    <section className="document-acceptance">
      <div className="customer-acceptance">
        <h3>Customer acceptance</h3>
        <p>I confirm acceptance of this quotation and its terms.</p>
        <div className="signature-fields"><div>Name <span /></div><div>Signature <span /></div><div>Date <span /></div></div>
      </div>
      <div className="company-acceptance">
        {options.showSeal ? <img className="company-seal" src={assetUrl(seal)} alt="Muster Hub company seal and authorised signature" /> : <div className="unsigned-company-line" />}
        <strong>For Muster Hub Furniture Trading LLC</strong>
        <span>Authorised signatory</span>
      </div>
    </section>
    <p className="estimate-note">This quotation is an estimate of the goods and services described above and is not a tax invoice.</p>
    <footer className="document-footer">
      <strong>{brand.company}</strong>
      <p>{brand.office}</p>
      <p>Warehouse: {brand.warehouse}</p>
      <p>{brand.phone} · {brand.secondPhone} · {brand.email} · {brand.website}</p>
    </footer>
  </article>;
}

function AreaRows({ title, columnCount, children }: {
  title: string;
  columnCount: number;
  children: React.ReactNode;
}) {
  return <><tr className="area-heading"><td colSpan={columnCount}>{title}</td></tr>{children}</>;
}
