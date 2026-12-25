import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { Check, FileText, Loader2, Printer, X } from 'lucide-react';
import type { QuotationDetail } from '../../../api/quotations';
import QuotationDocument, { type QuotationPrintOptions } from './QuotationDocument';
import documentStyles from './document.css?raw';
import './quotationPrint.css';

const pageWidth = 794;

export default function QuotationPrintPreview({ quotation, onClose }: {
  quotation: QuotationDetail;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(1123);
  const [ready, setReady] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState<QuotationPrintOptions>({
    showPrices: quotation.show_price_breakdown !== false,
    showBank: true,
    showSeal: true,
    showMeasurements: true,
  });

  const html = useMemo(() => '<!doctype html>' + renderToStaticMarkup(
    <html lang="en"><head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{quotation.id} - Muster Hub Quotation</title>
      <style dangerouslySetInnerHTML={{ __html: documentStyles }} />
    </head><body><QuotationDocument quotation={quotation} options={options} /></body></html>,
  ), [quotation, options]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      setScale(Math.min(1, Math.max(.2, (entry.contentRect.width - 32) / pageWidth)));
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const preparePreview = async () => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    try {
      await Promise.all(Array.from(doc.images, (image) => image.decode()));
      await doc.fonts.ready;
      if (frameRef.current?.contentDocument !== doc) return;
      const paper = doc.querySelector('.quotation-document');
      setHeight(Math.ceil(paper?.getBoundingClientRect().height || 1123));
      setError('');
      setReady(true);
    } catch {
      if (frameRef.current?.contentDocument === doc) {
        setError('The logo or seal could not load. Close the preview and try again.');
        setReady(false);
      }
    }
  };

  const updateOption = (key: keyof QuotationPrintOptions, checked: boolean) => {
    setReady(false);
    setError('');
    setOptions((current) => ({ ...current, [key]: checked }));
  };

  const print = () => {
    const target = frameRef.current?.contentWindow;
    if (!target || !ready || printing) return;
    const previousTitle = document.title;
    setPrinting(true);
    try {
      document.title = `${quotation.id} - Muster Hub Quotation`;
      target.focus();
      target.print();
    } catch {
      setError('Printing could not start. Please try again in your browser.');
    } finally {
      document.title = previousTitle;
      setPrinting(false);
    }
  };

  const controls: { key: keyof QuotationPrintOptions; label: string; description: string }[] = [
    { key: 'showPrices', label: 'Item prices', description: 'Area and surface amounts' },
    { key: 'showMeasurements', label: 'Measurements', description: 'Surface dimensions and size' },
    { key: 'showBank', label: 'Bank details', description: 'ADCB transfer information' },
    { key: 'showSeal', label: 'Company seal', description: 'Seal and authorised signature' },
  ];

  return createPortal(<dialog
    ref={dialogRef}
    className="qp-dialog"
    aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
  >
    <div className="qp-shell">
      <header className="qp-toolbar">
        <div className="qp-title-group">
          <div className="qp-title-icon"><FileText size={20} /></div>
          <div><h2 id={titleId}>Quotation preview</h2><p>{quotation.id} <span>·</span> A4 portrait</p></div>
        </div>
        <div className="qp-toolbar-actions">
          <button type="button" className="qp-print-button" onClick={print} disabled={!ready || printing}>
            {!ready || printing ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}
            <span>Print / Save PDF</span>
          </button>
          <button type="button" className="qp-close" onClick={onClose} aria-label="Close quotation preview"><X size={20} /></button>
        </div>
      </header>
      <div className="qp-body">
        <aside className="qp-settings" aria-label="Print options">
          <div className="qp-settings-heading">MAKE IT YOURS</div>
          <p className="qp-settings-description">A finishing touch for your quotation.</p>
          <div className="qp-options">
            {controls.map((control) => <label className="qp-option" key={control.key}>
              <input type="checkbox" checked={options[control.key]} onChange={(event) => updateOption(control.key, event.target.checked)} />
              <span><strong>{control.label}</strong><small>{control.description}</small></span>
            </label>)}
          </div>
          <div className="qp-design-note"><span className="qp-palette"><i /><i /><i /></span><strong>Muster Hub signature</strong><p>Deep teal, warm gold, and a little room to breathe.</p></div>
          <div className="qp-print-tip"><Printer size={16} /><p>Choose <strong>Save as PDF</strong> in the print dialog to download. For a clean copy, turn off browser headers and footers.</p></div>
          <div className={`qp-ready ${error ? 'qp-ready-error' : ''}`} role="status">
            {error || (ready ? <><Check size={14} /> Ready to print</> : <><Loader2 size={14} className="animate-spin" /> Preparing preview…</>)}
          </div>
        </aside>
        <div className="qp-stage" ref={stageRef}>
          <div className="qp-paper-container" style={{ width: pageWidth * scale, height: height * scale }}>
            <iframe
              ref={frameRef}
              title="Quotation print preview"
              className="qp-frame"
              sandbox="allow-same-origin allow-modals"
              srcDoc={html}
              onLoad={() => { void preparePreview(); }}
              style={{ width: pageWidth, height, transform: `scale(${scale})` }}
            />
          </div>
        </div>
      </div>
    </div>
  </dialog>, document.body);
}
