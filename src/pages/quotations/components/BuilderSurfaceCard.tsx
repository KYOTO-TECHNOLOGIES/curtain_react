import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  Layers3,
  Mic,
  PanelTop,
  PlusSquare,
  Receipt,
  Scissors,
  Settings2,
  StickyNote,
  Tag,
  Trash2,
  Lock,
  AlertTriangle,
  Zap,
} from 'lucide-react';
import { SelectMenu, type SelectOption } from '../../../components/ui/SelectMenu';
import type {
  CatalogItem,
  CatalogModel,
  ChargeTemplate,
  MotorType,
  WorkTypeFeatures,
  WorkType,
} from '../../../api/catalog';
import type { SurfaceSpec, SurfaceFabric } from '../../../api/quotations';
import { SurfaceFabricsEditor } from './SurfaceFabrics';
import { fabricRows } from './surfaceFabricState';
import {
  calculateSurfacePricing,
  pricingRate,
  chargeQuantity,
  replaceChargeKind,
  resolvedChargeIds,
  selectedChargeIds,
} from '../../../lib/quotationPricing';
import './BuilderSurfaceCard.css';

export interface BuilderSurface {
  tempId: string;
  surface_name: string;
  surface_type: string;
  width_cm: number;
  height_cm: number;
  opening_direction?: string;
  special_requirements?: string;
  spec: SurfaceSpec;
}

interface Props {
  surface: BuilderSurface;
  isB2B?: boolean;
  showTotal?: boolean;
  models: CatalogModel[];
  items: CatalogItem[];
  catalogReady: boolean;
  motors: MotorType[];
  features?: Partial<WorkTypeFeatures>;
  workTypes?: WorkType[];
  workTypeId?: number | null;
  onWorkTypeChange?: (value: number) => void;
  workTypeName?: string;
  pricingUnit?: string;
  charges?: ChargeTemplate[];
  fieldErrors?: Record<string, string>;
  onDelete: () => void;
  onUpdateSpec: (updates: Partial<SurfaceSpec>) => void;
  onUpdateFabrics: (update: (current: SurfaceFabric[]) => SurfaceFabric[]) => void;
  onPhotoUploaded: (id: string) => void;
  onPhotoPendingChange: (delta: number) => void;
  onUpdateSurface?: (updates: Partial<BuilderSurface>) => void;
  calculateTotal: (spec: SurfaceSpec, widthCm: number, heightCm: number) => string;
}

function getItemModelId(item: CatalogItem): number {
  const raw = typeof item.model === 'object' && item.model !== null
    ? (item.model as any).id
    : item.model;
  return Number(raw) || 0;
}

function capitalizeDisplay(value: string) {
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="qbc-field">
      <div className="flex items-baseline justify-between mb-1">
        <label className="qbc-field-label" htmlFor={id}>{label}</label>
        {hint && <span className="text-[11px] text-slate-400 font-normal">{hint}</span>}
      </div>
      {children}
      {error && <span className="text-xs text-rose-500 font-medium mt-1 block">{error}</span>}
    </div>
  );
}

function PriceField({
  id,
  label,
  value,
  onChange,
  step = '0.01',
  readOnly = false,
  hint,
  error,
}: {
  id: string;
  label: string;
  value: string | number;
  onChange?: (val: string) => void;
  step?: string;
  readOnly?: boolean;
  hint?: string;
  error?: string;
}) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className={`qbc-price-control${readOnly ? ' bg-slate-50 border-slate-200 cursor-not-allowed' : ''}`}>
        <span className="qbc-currency" aria-hidden="true">AED</span>
        <input
          id={id}
          type="number"
          min="0"
          step={step}
          inputMode="decimal"
          autoComplete="off"
          value={value == null ? '' : value}
          readOnly={readOnly}
          aria-invalid={Boolean(error)}
          onChange={(event) => onChange?.(event.target.value)}
          className={`qbc-price-input${readOnly ? ' bg-transparent cursor-not-allowed font-semibold text-slate-600' : ''}`}
        />
      </div>
    </Field>
  );
}

function OptionTile({
  id,
  checked,
  onChange,
  label,
  icon: Icon,
  disabled = false,
  tooltip,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  icon: typeof Mic;
  disabled?: boolean;
  tooltip?: string;
}) {
  return (
    <label
      className={`qbc-option-tile${checked ? ' is-checked' : ''}${disabled ? ' opacity-55 cursor-not-allowed' : ''}`}
      htmlFor={id}
      title={tooltip}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          if (disabled) return;
          onChange(event.target.checked);
        }}
        className="qbc-option-input"
      />
      <span className="qbc-option-icon">
        {disabled ? <Lock size={15} className="text-amber-600" /> : <Icon size={16} aria-hidden="true" />}
      </span>
      <span className="qbc-option-label">{label}</span>
      <span className="qbc-switch" aria-hidden="true"><span /></span>
    </label>
  );
}

function SurfaceSection({
  id,
  icon: Icon,
  tone,
  title,
  description,
  aside,
  className = '',
  children,
}: {
  id: string;
  icon: typeof Mic;
  tone: 'brand' | 'teal' | 'violet' | 'amber' | 'emerald' | 'slate';
  title: string;
  description?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`scx-section scx-tone-${tone}${className ? ` ${className}` : ''}`} role="group" aria-labelledby={id}>
      <header className="scx-section-head">
        <span className="scx-section-badge" aria-hidden="true"><Icon size={16} /></span>
        <div className="scx-section-titles">
          <h4 id={id} className="scx-section-title">{title}</h4>
          {description && <p className="scx-section-desc">{description}</p>}
        </div>
        {aside && <div className="scx-section-aside">{aside}</div>}
      </header>
      <div className="scx-section-body">{children}</div>
    </section>
  );
}

function SurfaceSketch({ surface }: { surface: BuilderSurface }) {
  const ratio = Math.min(2.5, Math.max(0.4, surface.width_cm / (surface.height_cm || 1)));
  const width = ratio >= 1 ? 34 : 34 * ratio;
  const height = ratio >= 1 ? 34 / ratio : 34;
  const x = (52 - width) / 2;
  const y = (52 - height) / 2 + 2;

  return (
    <span className="qbc-sketch" aria-hidden="true">
      <svg viewBox="0 0 52 52">
        <line x1="8" y1="8" x2="44" y2="8" className="qbc-sketch-rail" />
        <rect x={x} y={y} width={width} height={height} rx="3" className="qbc-sketch-frame" />
        {surface.surface_type === 'window' && (
          <>
            <line x1={x} y1={y + height / 2} x2={x + width} y2={y + height / 2} className="qbc-sketch-mullion" />
            <line x1={x + width / 2} y1={y} x2={x + width / 2} y2={y + height} className="qbc-sketch-mullion" />
          </>
        )}
        {surface.surface_type === 'door' && (
          <circle cx={x + width - 4} cy={y + height / 2} r="1.5" className="qbc-sketch-knob" />
        )}
      </svg>
    </span>
  );
}

export default function BuilderSurfaceCard({
  surface,
  isB2B = false,
  showTotal = true,
  models,
  items,
  catalogReady,
  motors,
  features,
  workTypes = [],
  workTypeId,
  onWorkTypeChange,
  workTypeName,
  pricingUnit,
  charges = [],
  fieldErrors = {},
  onDelete,
  onUpdateSpec,
  onUpdateFabrics,
  onPhotoUploaded,
  onPhotoPendingChange,
  onUpdateSurface,
  calculateTotal,
}: Props) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isPulsing, setIsPulsing] = useState(false);
  const [announcedTotal, setAnnouncedTotal] = useState('');
  const prevTotalRef = useRef<number | null>(null);

  const safeId = surface.tempId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const areaM2 = Number(((surface.width_cm * surface.height_cm) / 10000).toFixed(2));
  const rawTotal = calculateTotal(surface.spec, surface.width_cm, surface.height_cm);
  const total = parseFloat(rawTotal) || 0;
  const totalDisplay = Number(rawTotal).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  useEffect(() => {
    const previousTotal = prevTotalRef.current;
    prevTotalRef.current = total;
    if (previousTotal !== null && previousTotal !== total) {
      setIsPulsing(true);
      const pulseTimer = setTimeout(() => setIsPulsing(false), 240);
      const announceTimer = setTimeout(() => {
        setAnnouncedTotal(`Line total updated to AED ${totalDisplay}`);
      }, 400);
      return () => {
        clearTimeout(pulseTimer);
        clearTimeout(announceTimer);
      };
    }
  }, [total, totalDisplay]);

  const surfaceTypeLabel = {
    window_curtain_path: 'Window (Curtain Path)',
    wall_to_wall_track: 'Wall-to-Wall Track',
    bay_window: 'Bay Window',
    sliding_door: 'Sliding Door',
  }[surface.surface_type] || capitalizeDisplay(surface.surface_type.replace(/_/g, ' '));
  const surfaceLabel = surface.surface_name ? `${surface.surface_name} · ${surfaceTypeLabel}` : surfaceTypeLabel;

  const filteredModels = models;
  const selectedModel = filteredModels.find((m) => Number(m.id) === Number(surface.spec.model));
  const selectedModelId = selectedModel ? Number(selectedModel.id) : 0;
  const filteredItems = selectedModelId
    ? items.filter((i) => getItemModelId(i) === selectedModelId)
    : [];
  const selectedItem = filteredItems.find((i) => Number(i.id) === Number(surface.spec.catalog_item));
  const selectedItemId = selectedItem ? Number(selectedItem.id) : 0;
  const selectedMotor = surface.spec.motor_type ? motors.find((m) => m.id === surface.spec.motor_type) : null;

  useEffect(() => {
    // A partially loaded catalogue cannot invalidate a saved style or option.
    if (!workTypeId || !catalogReady) return;

    if (filteredModels.length === 0) {
      if (Number(surface.spec.model) !== 0 || Number(surface.spec.catalog_item) !== 0) {
        onUpdateSpec({ model: 0, catalog_item: 0, unit_price_per_m2: '0' });
      }
      return;
    }

    if (!selectedModel) {
      const nextModel =
        filteredModels.find((m) => items.some((i) => getItemModelId(i) === Number(m.id))) ||
        filteredModels[0];
      const nextItems = nextModel
        ? items.filter((i) => getItemModelId(i) === Number(nextModel.id))
        : [];
      const nextItem = nextItems[0];
      onUpdateSpec({
        model: nextModel ? Number(nextModel.id) : 0,
        catalog_item: nextItem ? Number(nextItem.id) : 0,
        unit_price_per_m2: nextItem ? String(nextItem.price_per_unit ?? '0') : '0',
      });
      return;
    }

    if (filteredItems.length === 0) {
      if (Number(surface.spec.catalog_item) !== 0) {
        onUpdateSpec({ catalog_item: 0, unit_price_per_m2: '0' });
      }
      return;
    }

    if (!selectedItem) {
      const nextItem = filteredItems[0];
      onUpdateSpec({
        catalog_item: Number(nextItem.id),
        unit_price_per_m2: String(nextItem.price_per_unit ?? '0'),
      });
    }
  }, [
    catalogReady,
    workTypeId,
    surface.spec.model,
    surface.spec.catalog_item,
    models,
    items,
    filteredModels.length,
    filteredItems.length,
    selectedModel,
    selectedItem,
  ]);

  const summaries = [
    selectedModel?.name || selectedItem?.name,
    capitalizeDisplay(surface.spec.motor_control_type),
    surface.spec.smart_integration ? 'Smart' : null,
    surface.spec.pelmet_enabled ? 'Pelmet' : null,
    surface.spec.addon_label ? `+${surface.spec.addon_label}` : null,
  ].filter(Boolean) as string[];

  const modelOptions: SelectOption[] = filteredModels.map((item) => ({
    value: String(item.id),
    label: item.name,
  }));
  const showItemImages = features?.images === true;
  const itemOptions: SelectOption[] = filteredItems.map((item) => ({
    value: String(item.id),
    label: item.name,
    suffix: item.price_per_unit == null ? undefined : String(item.price_per_unit),
    ...(showItemImages && (item as { image?: string | null }).image
      ? { icon: <img src={(item as { image?: string | null }).image as string} alt="" className="qbc-option-thumb" /> }
      : {}),
  }));

  // Scope of work feature allowances
  const allowMotor = features?.motor === true;
  const allowCharges = features?.charges === true;
  const allowPelmet = features?.pelmet === true;
  const allowDraw = features?.draw === true;

  // Control Options (Motorized disabled with lock & tooltip if motor is off)
  const controlOptions: SelectOption[] = [
    { value: 'manual', label: 'Manual' },
    {
      value: 'motorized',
      label: 'Motorized',
      disabled: !allowMotor,
      icon: !allowMotor ? <Lock size={13} className="text-rose-500" /> : undefined,
      suffix: !allowMotor ? 'Locked' : undefined,
      tooltip: !allowMotor ? `Motors aren't enabled for ${workTypeName || 'this scope of work'}` : undefined,
    },
  ];

  // Motor Options
  const motorOptions: SelectOption[] = motors.map((item) => ({
    value: String(item.id),
    label: item.name,
    suffix: item.price_per_m2 == null ? undefined : `AED ${item.price_per_m2} ${item.pricing_unit === 'flat' ? 'flat' : '/ m²'}`,
  }));

  // Opening Direction Options
  const drawOptions: SelectOption[] = [
    { value: 'one_way', label: '1 Way (One-way draw)' },
    {
      value: 'two_way',
      label: '2 Way (Split draw)',
      disabled: !allowDraw,
      icon: !allowDraw ? <Lock size={13} className="text-rose-500" /> : undefined,
      suffix: !allowDraw ? 'Locked' : undefined,
      tooltip: !allowDraw ? `Opening direction is locked to 1 way for ${workTypeName || 'this scope of work'}` : undefined,
    },
  ];

  // Catalog charge templates (set up in Catalog > Charges)
  const selectedIds = resolvedChargeIds(surface.spec, charges);
  const selectedCharges = selectedIds
    .map((id) => charges.find((charge) => charge.id === id))
    .filter((charge): charge is ChargeTemplate => Boolean(charge));
  const chargeOptions = (kind: string): SelectOption[] => charges
    .filter((charge) => charge.kind === kind)
    .map((charge) => ({
      value: String(charge.id),
      label: charge.name,
      suffix: `AED ${Number(charge.price).toFixed(2)} ${charge.unit === 'flat' ? 'flat' : charge.unit === 'm' ? '/ m' : '/ m²'}`,
    }));
  const chargeFor = (kind: string) => selectedCharges.find((charge) => charge.kind === kind);
  const manualCharge = chargeFor('manual');
  const motorizedCharge = chargeFor('motorized');
  const alexaCharge = chargeFor('alexa');
  const pelmetCharge = chargeFor('pelmet');
  const extraCharges = charges.filter((charge) => charge.kind === 'other');
  const chargeUnitText = (charge: ChargeTemplate) =>
    charge.unit === 'flat' ? 'flat' : charge.unit === 'm' ? 'per m' : 'per m²';
  const isMotorized = surface.spec.motor_control_type === 'motorized';
  const effectiveSpec = {
    ...surface.spec,
    unit_price_per_m2: selectedItem?.price_per_unit ?? surface.spec.unit_price_per_m2,
    motor_price_per_unit: selectedMotor?.price_per_m2 ?? surface.spec.motor_price_per_unit,
  };
  const pricing = calculateSurfacePricing(effectiveSpec, surface.width_cm, surface.height_cm, pricingUnit, charges, isB2B);
  const motorUnitTotal = pricing.motor;
  const controlCharge = isMotorized ? motorizedCharge : manualCharge;
  const controlChargeTotal = pricing.control;
  const alexaTotal = pricing.alexa;
  const pelmetTotal = pricing.pelmet;
  const money = (value: number) => value.toFixed(2);
  const isFlat = pricingUnit === 'flat';
  const isPerMetre = pricingUnit === 'm';
  const unitLabel = isFlat ? 'flat' : isPerMetre ? 'per m' : 'per m²';
  const baseFabricRate = selectedItem?.price_per_unit ?? surface.spec.unit_price_per_m2;
  const catalogUnitPrice = pricingRate(surface.spec, 'fabric', baseFabricRate, isB2B);
  const fabricQuantity = isFlat ? 1 : isPerMetre ? surface.width_cm / 100 : (surface.width_cm * surface.height_cm / 10000);
  const fabricTotal = pricing.fabric;
  const fabricFormula = `${Number(fabricQuantity.toFixed(4))} ${isPerMetre ? 'm' : isFlat ? '' : 'm²'} × AED ${catalogUnitPrice.toFixed(2)}`;
  const rateValue = (key: string, fallback: string | number) => isB2B ? surface.spec.price_overrides?.[key] ?? fallback : fallback;
  const updateRate = (key: string, value: string) => onUpdateSpec({ price_overrides: { ...surface.spec.price_overrides, [key]: value } });
  const updateQuantity = (id: number, quantity: number) => onUpdateSpec({
    charge_lines: [...(surface.spec.charge_lines || []).filter((line) => line.id !== id), { id, quantity }],
  });

  const setSingleCharge = (kind: 'manual' | 'motorized' | 'alexa' | 'pelmet', chargeId: number | null) => {
    const charge = chargeId ? charges.find((item) => item.id === chargeId) : undefined;
    onUpdateSpec({
      selected_charge_ids: replaceChargeKind(surface.spec, charges, kind, chargeId),
      ...(kind === 'alexa' ? { alexa_unit_price: charge?.price ?? 0 } : {}),
      ...(kind === 'pelmet' ? { pelmet_price_per_metre: charge?.price ?? 0 } : {}),
    });
  };

  const selectedItemImage = showItemImages
    ? (selectedItem as { image?: string | null } | undefined)?.image ?? null
    : null;
  const showAlexaTile = allowMotor && allowCharges && isMotorized && charges.some((charge) => charge.kind === 'alexa');
  const showAlexaFields = allowCharges && surface.spec.smart_integration;
  const showPelmetTile = allowPelmet && charges.some((charge) => charge.kind === 'pelmet');
  const showPelmetFields = allowPelmet && surface.spec.pelmet_enabled;
  const showMotorFields = allowMotor && surface.spec.motor_control_type === 'motorized';
  const showOperation = allowMotor || allowCharges || allowPelmet || allowDraw;
  const selectedAddonCount = extraCharges.filter((charge) => selectedIds.includes(charge.id)).length;
  const hasControlRow = allowMotor || allowCharges || allowDraw;

  return (
    <article className="qbc-surface-card scx">
      <header className="qbc-surface-header">
        <SurfaceSketch surface={surface} />
        <div className="qbc-surface-title-block">
          <h3 className="qbc-surface-name" title={surfaceLabel}>{surfaceLabel}</h3>
          <div className="qbc-surface-chips">
            <span className="qbc-dimension-chip">
              {surface.width_cm} × {surface.height_cm} cm
            </span>
            <span className="qbc-area-chip">{areaM2} m<sup>2</sup></span>
            {workTypeName && <span className="scx-scope-chip">{workTypeName}</span>}
          </div>
          {!isExpanded && (
            <div className="qbc-collapsed-summary">
              {summaries.map((summary, index) => <span key={`${summary}-${index}`}>{summary}</span>)}
            </div>
          )}
        </div>
        <div className="qbc-surface-actions">
          {!isExpanded && showTotal && (
            <div className="scx-header-total">
              <span>Line total</span>
              <strong>AED {totalDisplay}</strong>
            </div>
          )}
          <button
            type="button"
            className="qbc-delete-button qbc-delete-button--surface"
            onClick={onDelete}
            aria-label={`Remove surface ${surfaceLabel}`}
            title="Remove surface"
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`qbc-collapse-button${isExpanded ? ' is-open' : ''}`}
            onClick={() => setIsExpanded((expanded) => !expanded)}
            aria-expanded={isExpanded}
            aria-controls={`surface-panel-${safeId}`}
            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${surfaceLabel}`}
            title={isExpanded ? 'Collapse' : 'Expand'}
          >
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        id={`surface-panel-${safeId}`}
        className={`qbc-surface-panel${isExpanded ? ' is-expanded' : ''}`}
        aria-hidden={!isExpanded}
        inert={!isExpanded}
      >
        <div className="qbc-surface-panel-inner scx-body">
          {/* ── 1. Product selection: Scope of Work → Style → Option ── */}
          <SurfaceSection
            id={`product-heading-${safeId}`}
            icon={Layers3}
            tone="brand"
            title="Product Selection"
            description="Choose the scope of work first, then a style and an option from the catalog."
            className="scx-section--primary"
          >
            <div className="scx-flow">
              <Field id={`work-type-${safeId}`} label="Scope of Work" error={fieldErrors.work_type}>
                <SelectMenu id={`work-type-${safeId}`} value={workTypeId ? String(workTypeId) : ''}
                  options={workTypes.map((scope) => ({ value: String(scope.id), label: scope.name }))}
                  onChange={(value) => onWorkTypeChange?.(Number(value))} ariaLabel="Scope of Work" placeholder="Select scope of work" />
              </Field>
              <Field id={`model-${safeId}`} label="Style" error={fieldErrors.model}>
                <SelectMenu
                  id={`model-${safeId}`}
                  value={selectedModelId ? String(selectedModelId) : ''}
                  options={modelOptions}
                  onChange={(value) => {
                    const nextModelId = Number(value);
                    const nextItems = items.filter((i) => getItemModelId(i) === nextModelId);
                    const nextItem = nextItems[0];
                    onUpdateSpec({
                      model: nextModelId,
                      catalog_item: nextItem ? Number(nextItem.id) : 0,
                      unit_price_per_m2: nextItem ? String(nextItem.price_per_unit ?? '0') : '0',
                    });
                  }}
                  ariaLabel="Style"
                  disabled={!workTypeId}
                  showPlaceholderOnEmpty
                  placeholder={!workTypeId ? 'Select scope first' : modelOptions.length ? 'Select style' : 'No styles available'}
                  emptyMessage="No styles available under this scope of work"
                />
                {workTypeId && modelOptions.length === 0 && (
                  <span className="scx-field-warning">No styles available under this scope of work</span>
                )}
              </Field>
              <Field id={`item-${safeId}`} label="Option" error={fieldErrors.catalog_item}>
                <SelectMenu
                  id={`item-${safeId}`}
                  value={selectedItemId ? String(selectedItemId) : ''}
                  options={itemOptions}
                  onChange={(value) => {
                    const chosen = filteredItems.find((item) => Number(item.id) === Number(value));
                    onUpdateSpec({
                      catalog_item: Number(value),
                      unit_price_per_m2: chosen?.price_per_unit || surface.spec.unit_price_per_m2,
                    });
                  }}
                  ariaLabel="Option"
                  disabled={!workTypeId}
                  showOptionSuffix
                  showPlaceholderOnEmpty
                  placeholder={!workTypeId ? 'Select scope first' : itemOptions.length ? 'Select option' : 'No options available'}
                  emptyMessage={
                    modelOptions.length === 0
                      ? 'No styles or options available under this scope of work'
                      : 'No options available under this style'
                  }
                />
                {workTypeId && itemOptions.length === 0 && (
                  <span className="scx-field-warning">
                    {modelOptions.length === 0
                      ? 'No options available under this scope of work'
                      : 'No options available under this style'}
                  </span>
                )}
              </Field>
            </div>

            {workTypeId && selectedItem ? (
              <div className="scx-selected">
                {selectedItemImage ? (
                  <img src={selectedItemImage} alt={selectedItem.name} className="scx-selected-thumb" loading="lazy" />
                ) : (
                  <span className="scx-selected-icon" aria-hidden="true"><CheckCircle2 size={18} /></span>
                )}
                <div className="scx-selected-text">
                  <span className="scx-selected-label">Selected product</span>
                  <strong>{[workTypeName, selectedModel?.name, selectedItem.name].filter(Boolean).join(' · ')}</strong>
                </div>
                <span className="scx-selected-rate">
                  AED {catalogUnitPrice.toFixed(2)} <small>{unitLabel}</small>
                </span>
              </div>
            ) : !workTypeId ? (
              <p className="scx-empty-hint">Select a scope of work to unlock materials, operation and pricing for this surface.</p>
            ) : null}
          </SurfaceSection>

          <div hidden={!workTypeId} className="scx-stack">
            {/* ── 2. Materials & fabric ── */}
            <SurfaceSection
              id={`materials-heading-${safeId}`}
              icon={Scissors}
              tone="teal"
              title="Materials & Fabric"
              description="Catalog rate for the selected option and the fabrics used on this surface."
              aside={<span className="scx-chip">AED {fabricTotal.toFixed(2)}</span>}
            >
              <div className="scx-grid scx-grid--2">
                <PriceField id={`catalog-unit-price-${safeId}`} label={`Unit Rate (${unitLabel})`} hint={isB2B ? 'B2B quotation rate' : 'From catalog'} value={rateValue('fabric', baseFabricRate)} readOnly={!isB2B} onChange={(value) => updateRate('fabric', value)} error={fieldErrors.price_overrides || fieldErrors.unit_price_per_m2} />
                <Field id={`fabric-total-${safeId}`} label="Fabric Total" hint={fabricFormula}>
                  <div className="qbc-price-control bg-slate-50 border-slate-200">
                    <span className="qbc-currency" aria-hidden="true">AED</span>
                    <input
                      id={`fabric-total-${safeId}`}
                      type="text"
                      readOnly
                      value={fabricTotal.toFixed(2)}
                      className="qbc-price-input bg-transparent font-semibold text-slate-600"
                    />
                  </div>
                </Field>
              </div>
              <SurfaceFabricsEditor fabrics={fabricRows(surface.spec.fabrics, surface.spec.fabric_code)}
                onUpdate={onUpdateFabrics} onPhotoUploaded={onPhotoUploaded} onPendingChange={onPhotoPendingChange}
                error={fieldErrors.fabrics || fieldErrors.fabric_code} />
            </SurfaceSection>

            {/* ── 3. Operation & fittings ── */}
            {showOperation && (
              <SurfaceSection
                id={`control-heading-${safeId}`}
                icon={Settings2}
                tone="violet"
                title="Operation & Fittings"
                description="How the surface is operated and opened, plus any fitted accessories."
                aside={allowMotor ? <span className="scx-chip">{isMotorized ? 'Motorized' : 'Manual'}</span> : undefined}
              >
                {/* Incompatible existing values */}
                {surface.spec.motor_control_type === 'motorized' && !allowMotor && (
                  <div className="catalog-notice--amber scx-notice">
                    <AlertTriangle size={15} />
                    <span>Motorized control is selected, but Motors are disabled for {workTypeName || 'this scope of work'}.</span>
                  </div>
                )}
                {surface.spec.smart_integration && !allowCharges && (
                  <div className="catalog-notice--amber scx-notice">
                    <AlertTriangle size={15} />
                    <span>Smart Integration (Alexa) is selected, but Control &amp; Charges are disabled for {workTypeName || 'this scope of work'}.</span>
                  </div>
                )}
                {surface.spec.pelmet_enabled && !allowPelmet && (
                  <div className="catalog-notice--amber scx-notice">
                    <AlertTriangle size={15} />
                    <span>Pelmet is enabled, but Pelmet feature is disabled for {workTypeName || 'this scope of work'}.</span>
                  </div>
                )}
                {surface.opening_direction && surface.opening_direction !== 'one_way' && !allowDraw && (
                  <div className="catalog-notice--amber scx-notice">
                    <AlertTriangle size={15} />
                    <span>Opening direction is set to {surface.opening_direction}, but Opening Direction is disabled for {workTypeName || 'this scope of work'}.</span>
                  </div>
                )}

                {hasControlRow && (
                  <div className="scx-grid scx-grid--3">
                    {allowMotor && <Field id={`control-${safeId}`} label="Control" error={fieldErrors.motor_control_type}>
                      <SelectMenu
                        id={`control-${safeId}`}
                        value={surface.spec.motor_control_type}
                        options={controlOptions}
                        onChange={(value) => {
                          const next = value as 'manual' | 'motorized';
                          const nextControl = charges.find((charge) => charge.kind === next);
                          const withoutControls = selectedChargeIds(surface.spec).filter((id) => {
                            const kind = charges.find((charge) => charge.id === id)?.kind;
                            return kind !== 'manual' && kind !== 'motorized';
                          });
                          // Alexa / smart integration only applies to motorized control
                          onUpdateSpec(
                            next === 'manual'
                              ? {
                                motor_control_type: next,
                                motor_type: null,
                                motor_price_per_unit: 0,
                                smart_integration: false,
                                alexa_quantity: 0,
                                selected_charge_ids: [
                                  ...withoutControls.filter((id) => charges.find((charge) => charge.id === id)?.kind !== 'alexa'),
                                  ...(nextControl ? [nextControl.id] : []),
                                ],
                              }
                              : {
                                motor_control_type: next,
                                selected_charge_ids: [
                                  ...withoutControls,
                                  ...(nextControl ? [nextControl.id] : []),
                                ],
                              }
                          );
                        }}
                        ariaLabel="Control"
                      />
                    </Field>}

                    {allowCharges && <Field id={`control-charge-${safeId}`} label="Control Charge">
                      <SelectMenu
                        id={`control-charge-${safeId}`}
                        value={controlCharge ? String(controlCharge.id) : ''}
                        options={[
                          { value: '', label: 'No catalog charge' },
                          ...chargeOptions(isMotorized ? 'motorized' : 'manual'),
                        ]}
                        onChange={(value) => setSingleCharge(
                          isMotorized ? 'motorized' : 'manual',
                          value ? Number(value) : null,
                        )}
                        ariaLabel="Control Charge"
                        showOptionSuffix
                      />
                    </Field>}

                    {allowDraw && <Field id={`draw-${safeId}`} label="Opening Direction" error={fieldErrors.opening_direction}>
                      <SelectMenu
                        id={`draw-${safeId}`}
                        value={surface.opening_direction || 'one_way'}
                        options={drawOptions}
                        onChange={(val) => onUpdateSurface?.({ opening_direction: val })}
                        ariaLabel="Opening Direction"
                      />
                    </Field>}
                  </div>
                )}

                {/* Motor details (only when motorized) */}
                {showMotorFields && (
                  <div className="scx-subgroup">
                    <div className="scx-subgroup-head">
                      <span className="scx-subgroup-icon" aria-hidden="true"><Zap size={13} /></span>
                      <span>Motor</span>
                    </div>
                    <div className="scx-grid scx-grid--motor">
                      <Field id={`motor-${safeId}`} label="Motor Type" error={fieldErrors.motor_type}>
                        {allowMotor && motors.length === 0 ? (
                          <div className="scx-inline-empty">
                            No motors selected for this scope of work yet.
                          </div>
                        ) : (
                          <SelectMenu
                            id={`motor-${safeId}`}
                            value={surface.spec.motor_type == null ? '' : String(surface.spec.motor_type)}
                            options={[{ value: '', label: 'Select Motor' }, ...motorOptions]}
                            onChange={(value) => {
                              const motorId = value ? Number(value) : null;
                              const chosenMotor = motorId ? motors.find((m) => m.id === motorId) : null;
                              onUpdateSpec({
                                motor_type: motorId,
                                motor_price_per_unit: chosenMotor?.price_per_m2 ?? '0',
                                ...(chosenMotor ? { motor_pricing_unit: chosenMotor.pricing_unit === 'flat' ? 'unit' as const : 'm2' as const } : {}),
                              });
                            }}
                            ariaLabel="Motor Type"
                            showOptionSuffix
                            disabled={motors.length === 0}
                            placeholder={motors.length ? 'Select motor' : 'No motors available'}
                          />
                        )}
                      </Field>
                      <Field id={`motor-quantity-${safeId}`} label="Motor Qty" error={fieldErrors.motor_quantity}>
                        <input id={`motor-quantity-${safeId}`} type="number" min="1" max="9999" step="1" value={surface.spec.motor_quantity ?? 1} onChange={(event) => onUpdateSpec({ motor_quantity: Number(event.target.value) })} className="qbc-input" />
                      </Field>
                      <Field id={`motor-basis-${safeId}`} label="Motor Price Basis" error={fieldErrors.motor_pricing_unit}>
                        <SelectMenu id={`motor-basis-${safeId}`} value={surface.spec.motor_pricing_unit ?? 'm2'} options={[{ value: 'm2', label: 'Per m² × quantity' }, { value: 'unit', label: 'Flat per motor × quantity' }]} onChange={(value) => onUpdateSpec({ motor_pricing_unit: value as 'm2' | 'unit' })} ariaLabel="Motor Price Basis" />
                      </Field>
                    </div>
                  </div>
                )}

                {/* Accessories: each toggle sits directly above its own settings */}
                {(showAlexaTile || showAlexaFields || showPelmetTile || showPelmetFields) && (
                  <div className="scx-accessories">
                    {(showAlexaTile || showAlexaFields) && (
                      <div className={`scx-accessory${surface.spec.smart_integration ? ' is-on' : ''}`}>
                        {showAlexaTile && (
                          <OptionTile
                            id={`alexa-${safeId}`}
                            checked={surface.spec.smart_integration}
                            disabled={!allowCharges}
                            tooltip={!allowCharges ? `Control & Charges aren't enabled for ${workTypeName || 'this scope of work'}` : undefined}
                            onChange={(checked) =>
                              onUpdateSpec(
                                checked
                                  ? {
                                    smart_integration: true,
                                    alexa_quantity: Math.max(1, Number(surface.spec.alexa_quantity) || 1),
                                    alexa_unit_price: alexaCharge?.price ?? charges.find((charge) => charge.kind === 'alexa')?.price ?? '0',
                                    selected_charge_ids: replaceChargeKind(
                                      surface.spec,
                                      charges,
                                      'alexa',
                                      alexaCharge?.id ?? charges.find((charge) => charge.kind === 'alexa')?.id ?? null,
                                    ),
                                  }
                                  : {
                                    smart_integration: false,
                                    alexa_quantity: 0,
                                    selected_charge_ids: replaceChargeKind(surface.spec, charges, 'alexa', null),
                                  }
                              )
                            }
                            label="Smart Integration (Alexa)"
                            icon={Mic}
                          />
                        )}
                        {showAlexaFields && (
                          <div className="scx-accessory-fields">
                            <Field id={`alexa-quantity-${safeId}`} label="Qty" error={fieldErrors.alexa_quantity}>
                              <input
                                id={`alexa-quantity-${safeId}`}
                                type="number"
                                min="1"
                                step="1"
                                value={surface.spec.alexa_quantity}
                                onChange={(event) => onUpdateSpec({ alexa_quantity: Number(event.target.value) })}
                                className="qbc-input"
                              />
                            </Field>
                            <Field id={`alexa-price-${safeId}`} label="Alexa Option" error={fieldErrors.alexa_unit_price}>
                              <SelectMenu
                                id={`alexa-price-${safeId}`}
                                value={alexaCharge ? String(alexaCharge.id) : ''}
                                options={chargeOptions('alexa')}
                                onChange={(value) => setSingleCharge('alexa', Number(value))}
                                ariaLabel="Alexa Option"
                                showOptionSuffix
                              />
                            </Field>
                          </div>
                        )}
                      </div>
                    )}

                    {(showPelmetTile || showPelmetFields) && (
                      <div className={`scx-accessory${surface.spec.pelmet_enabled ? ' is-on' : ''}`}>
                        {showPelmetTile && <OptionTile
                          id={`pelmet-${safeId}`}
                          checked={surface.spec.pelmet_enabled}
                          disabled={!allowPelmet}
                          tooltip={!allowPelmet ? `Pelmet isn't enabled for ${workTypeName || 'this scope of work'}` : undefined}
                          onChange={(checked) => {
                            const fallback = pelmetCharge ?? charges.find((charge) => charge.kind === 'pelmet');
                            onUpdateSpec({
                              pelmet_enabled: checked,
                              pelmet_width_cm: checked && !Number(surface.spec.pelmet_width_cm)
                                ? surface.width_cm
                                : surface.spec.pelmet_width_cm,
                              pelmet_price_per_metre: checked ? fallback?.price ?? 0 : 0,
                              selected_charge_ids: replaceChargeKind(
                                surface.spec,
                                charges,
                                'pelmet',
                                checked ? fallback?.id ?? null : null,
                              ),
                            });
                          }}
                          label="Add Pelmet"
                          icon={PanelTop}
                        />}
                        {showPelmetFields && (
                          <div className="scx-accessory-fields">
                            <Field id={`pelmet-width-${safeId}`} label="Width (cm)" error={fieldErrors.pelmet_width_cm}>
                              <input
                                id={`pelmet-width-${safeId}`}
                                type="number"
                                step="0.01"
                                min="0"
                                value={surface.spec.pelmet_width_cm}
                                onChange={(event) => onUpdateSpec({ pelmet_width_cm: event.target.value })}
                                className="qbc-input"
                              />
                            </Field>
                            <Field id={`pelmet-price-${safeId}`} label="Pelmet Option" error={fieldErrors.pelmet_price_per_metre}>
                              <SelectMenu
                                id={`pelmet-price-${safeId}`}
                                value={pelmetCharge ? String(pelmetCharge.id) : ''}
                                options={chargeOptions('pelmet')}
                                onChange={(value) => setSingleCharge('pelmet', Number(value))}
                                ariaLabel="Pelmet Option"
                                showOptionSuffix
                              />
                            </Field>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Catalog-driven charge breakdown */}
                <dl className="scx-breakdown" aria-label="Control and charge breakdown">
                  <div>
                    <dt>
                      {isMotorized ? 'Motorized control charge' : 'Manual control charge'}
                      {controlCharge && <span> (AED {pricingRate(surface.spec, `charge:${controlCharge.id}`, controlCharge.price, isB2B).toFixed(2)} {chargeUnitText(controlCharge)})</span>}
                    </dt>
                    <dd className={controlCharge ? '' : 'is-muted'}>{controlCharge ? `AED ${money(controlChargeTotal)}` : 'Not set in catalog'}</dd>
                  </div>
                  {isMotorized && (
                    <div>
                      <dt>Motor{selectedMotor ? ` (${selectedMotor.name})` : ''}</dt>
                      <dd>AED {money(motorUnitTotal)}</dd>
                    </div>
                  )}
                  {isMotorized && surface.spec.smart_integration && (
                    <div>
                      <dt>Alexa ({surface.spec.alexa_quantity} × AED {Number(surface.spec.alexa_unit_price || 0).toFixed(2)})</dt>
                      <dd>AED {money(alexaTotal)}</dd>
                    </div>
                  )}
                  {allowPelmet && surface.spec.pelmet_enabled && (
                    <div>
                      <dt>
                        Pelmet charge
                        {pelmetCharge && <span> (AED {pricingRate(surface.spec, `charge:${pelmetCharge.id}`, pelmetCharge.price, isB2B).toFixed(2)} per m)</span>}
                      </dt>
                      <dd>AED {money(pelmetTotal)}</dd>
                    </div>
                  )}
                </dl>
              </SurfaceSection>
            )}

            {/* ── 4. Add-ons ── */}
            {allowCharges && extraCharges.length > 0 && (
              <SurfaceSection
                id={`addon-heading-${safeId}`}
                icon={PlusSquare}
                tone="amber"
                title="Add-ons"
                description="Optional extra charges from the catalog for this surface."
                aside={selectedAddonCount > 0 ? <span className="scx-chip">{selectedAddonCount} selected</span> : undefined}
              >
                <div className="scx-addon-list">
                  {extraCharges.map((charge) => {
                    const checked = selectedIds.includes(charge.id);
                    const line = pricing.lines.find((item) => item.id === charge.id);
                    return (
                      <div key={charge.id} className={`qbc-addon-item scx-addon${checked ? ' is-selected' : ''}`}>
                        <label>
                          <span className="scx-addon-name">
                            <input type="checkbox" checked={checked} onChange={(event) => {
                              const ids = selectedChargeIds(surface.spec);
                              onUpdateSpec({ selected_charge_ids: event.target.checked ? Array.from(new Set([...ids, charge.id])) : ids.filter((id) => id !== charge.id), charge_lines: event.target.checked ? surface.spec.charge_lines : (surface.spec.charge_lines || []).filter((item) => item.id !== charge.id), addon_amount: 0, addon_label: '' });
                            }} className="scx-checkbox" />
                            <Tag size={15} aria-hidden="true" />
                            <span>{charge.name}</span>
                          </span>
                          <span className="scx-addon-unit">AED {Number(charge.price).toFixed(2)} · {chargeUnitText(charge)}</span>
                        </label>
                        {checked && <>
                          <div className="qbc-addon-controls">
                            <Field id={`addon-qty-${safeId}-${charge.id}`} label="Qty" error={fieldErrors.charge_lines}>
                              <input id={`addon-qty-${safeId}-${charge.id}`} type="number" min="1" max="9999" step="1" value={chargeQuantity(surface.spec, charge.id)} onChange={(event) => updateQuantity(charge.id, Number(event.target.value))} className="qbc-input" />
                            </Field>
                            <PriceField id={`addon-rate-${safeId}-${charge.id}`} label="Unit Rate" hint={chargeUnitText(charge)} value={rateValue(`charge:${charge.id}`, charge.price)} readOnly={!isB2B} onChange={(value) => updateRate(`charge:${charge.id}`, value)} error={fieldErrors.price_overrides} />
                          </div>
                          <div className="qbc-addon-amount"><span>{Number(line?.billable_quantity ?? 0).toFixed(2)} {charge.unit === 'flat' ? 'units' : charge.unit === 'm2' ? 'm²' : 'm'}</span><strong>AED {Number(line?.total ?? 0).toFixed(2)}</strong></div>
                        </>}
                      </div>
                    );
                  })}
                </div>
              </SurfaceSection>
            )}

            {/* ── 5. Pricing ── */}
            <SurfaceSection
              id={`pricing-heading-${safeId}`}
              icon={Banknote}
              tone="emerald"
              title="Pricing"
              description={isB2B ? 'Edit rates for this quotation. Catalog prices stay the same.' : 'Rates are taken from the catalog automatically.'}
              aside={isB2B ? <span className="scx-chip scx-chip--b2b">B2B rates</span> : undefined}
            >
              <div className="scx-grid scx-grid--2">
                <PriceField id={`surface-price-${safeId}`} label="Fabric Amount" value={fabricTotal.toFixed(2)} readOnly />
                {isMotorized && <PriceField id={`motor-price-${safeId}`} label={`Motor Rate (${surface.spec.motor_pricing_unit === 'unit' ? 'flat per motor' : 'per m²'})`} value={rateValue('motor', selectedMotor?.price_per_m2 ?? surface.spec.motor_price_per_unit)} readOnly={!isB2B} onChange={(value) => updateRate('motor', value)} error={fieldErrors.price_overrides || fieldErrors.motor_price_per_unit} />}
                {isB2B && pricing.lines.filter((line) => line.kind !== 'other').map((line) => (
                  <PriceField key={line.id} id={`charge-rate-${safeId}-${line.id}`} label={`${line.name} Rate`} value={rateValue(`charge:${line.id}`, charges.find((charge) => charge.id === line.id)?.price ?? line.price ?? 0)} onChange={(value) => updateRate(`charge:${line.id}`, value)} error={fieldErrors.price_overrides} />
                ))}
                {isB2B && surface.spec.smart_integration && !alexaCharge && <PriceField id={`legacy-alexa-${safeId}`} label="Alexa Unit Rate" value={rateValue('alexa', surface.spec.alexa_unit_price)} onChange={(value) => updateRate('alexa', value)} />}
                {isB2B && surface.spec.pelmet_enabled && !pelmetCharge && <PriceField id={`legacy-pelmet-${safeId}`} label="Pelmet Rate (per m)" value={rateValue('pelmet', surface.spec.pelmet_price_per_metre)} onChange={(value) => updateRate('pelmet', value)} />}
              </div>
              {isB2B && Object.keys(surface.spec.price_overrides || {}).length > 0 && <button type="button" className="qbc-rate-reset" onClick={() => onUpdateSpec({ price_overrides: {} })}>Reset to catalog rates</button>}
            </SurfaceSection>

            {/* ── 6. Notes ── */}
            <SurfaceSection
              id={`notes-heading-${safeId}`}
              icon={StickyNote}
              tone="slate"
              title="Additional Details"
              description="Anything the installation or production team should know."
            >
              <Field id={`special-requirements-${safeId}`} label="Special Requirements" hint="Optional">
                <textarea
                  id={`special-requirements-${safeId}`}
                  rows={3}
                  value={surface.special_requirements || ''}
                  onChange={(event) => onUpdateSurface?.({ special_requirements: event.target.value })}
                  placeholder="e.g. Needs blackout lining, ceiling-mounted track…"
                  className="qbc-input scx-textarea"
                />
              </Field>
            </SurfaceSection>

            {/* Total Row */}
            {showTotal && <div className={`qbc-total-row scx-total${isPulsing ? ' is-pulsing' : ''}`} aria-live="off">
              <span className="qbc-total-label"><Receipt size={17} aria-hidden="true" />Line total</span>
              <span className={`qbc-total-value${total === 0 ? ' is-zero' : ''}`}>
                <span>AED</span>
                <strong>{totalDisplay}</strong>
              </span>
            </div>}
            <span className="qbc-visually-hidden" aria-live="polite">{announcedTotal}</span>
          </div>
        </div>
      </div>
    </article>
  );
}
