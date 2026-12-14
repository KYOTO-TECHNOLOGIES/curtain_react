import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AppWindow,
  BrickWall,
  DoorOpen,
  MoveHorizontal,
  MoveVertical,
  Plus,
  Square,
  Tag,
} from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { SelectMenu } from '../../../components/ui/SelectMenu';
import './AddSurfaceModal.css';

interface SurfaceTypeOption {
  value: string;
  label: string;
}

interface AddSurfaceModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: () => void;
  name: string;
  type: string;
  width: string;
  height: string;
  onNameChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onWidthChange: (value: string) => void;
  onHeightChange: (value: string) => void;
  typeOptions?: SurfaceTypeOption[];
  typePlaceholder?: string;
  namePlaceholder?: string;
  nameLabel?: string;
  typeLabel?: string;
  widthPlaceholder?: string;
  heightPlaceholder?: string;
  widthMin?: number;
  heightMin?: number;
  areaName?: string;
  openingDirection?: string;
  onOpeningDirectionChange?: (value: string) => void;
  openingDirectionOptions?: SurfaceTypeOption[];
  specialRequirements?: string;
  onSpecialRequirementsChange?: (value: string) => void;
  onAddType?: (label: string) => string | null;
  onRenameType?: (value: string, label: string) => void;
  onRemoveType?: (value: string) => void;
  isCustomType?: (value: string) => boolean;
}

function typeIcon(type: string, size = 16) {
  switch (type.toLowerCase()) {
    case 'window':
    case 'window_curtain_path':
    case 'bay_window':
      return <AppWindow size={size} aria-hidden="true" />;
    case 'door':
    case 'sliding_door':
      return <DoorOpen size={size} aria-hidden="true" />;
    case 'wall':
    case 'wall_to_wall_track':
      return <BrickWall size={size} aria-hidden="true" />;
    default: return <Square size={size} aria-hidden="true" />;
  }
}

export default function AddSurfaceModal({
  open,
  onClose,
  onAdd,
  name,
  type,
  width,
  height,
  onNameChange,
  onTypeChange,
  onWidthChange,
  onHeightChange,
  typePlaceholder = 'e.g., Window, Sliding Door, Bay Window',
  namePlaceholder = 'e.g., Window 1',
  nameLabel = 'Name',
  typeLabel = 'Type',
  widthPlaceholder = '240',
  heightPlaceholder = '310',
  widthMin,
  heightMin,
  areaName,
  openingDirection,
  onOpeningDirectionChange,
  openingDirectionOptions,
  specialRequirements,
  onSpecialRequirementsChange,
}: AddSurfaceModalProps) {
  const id = useId();
  const previewRef = useRef<HTMLElement>(null);
  const [preview, setPreview] = useState({ width: 0, height: 0, area: 0 });
  const [announcement, setAnnouncement] = useState('');
  const numericWidth = Number(width);
  const numericHeight = Number(height);
  const hasDimensions = Number.isFinite(numericWidth) && numericWidth > 0
    && Number.isFinite(numericHeight) && numericHeight > 0;
  const area = hasDimensions ? numericWidth * numericHeight / 10000 : 0;
  const ratio = hasDimensions
    ? Math.max(0.4, Math.min(2.5, numericWidth / numericHeight))
    : 1;
  const rectWidth = ratio >= 1 ? 68 : 68 * ratio;
  const rectHeight = ratio >= 1 ? 68 / ratio : 68;
  const currentType = type.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const hasRangeIssue = (widthMin !== undefined && width !== '' && Number(width) < widthMin)
    || (heightMin !== undefined && height !== '' && Number(height) < heightMin);

  useEffect(() => {
    if (!hasDimensions) {
      setPreview({ width: 0, height: 0, area: 0 });
      setAnnouncement('');
      return;
    }
    let frame = 0;
    const start = performance.now();
    const from = previewRef.current ? preview : { width: 0, height: 0, area: 0 };
    const to = { width: rectWidth, height: rectHeight, area };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPreview(to);
      return;
    }
    const animate = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start) / 250));
      const eased = 1 - (1 - progress) ** 3;
      setPreview({
        width: from.width + (to.width - from.width) * eased,
        height: from.height + (to.height - from.height) * eased,
        area: from.area + (to.area - from.area) * eased,
      });
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [width, height, rectWidth, rectHeight, area, hasDimensions, numericWidth, numericHeight]);

  useEffect(() => {
    if (!hasDimensions) return;
    const timer = setTimeout(() => {
      setAnnouncement(`Surface size ${numericWidth} by ${numericHeight} centimeters, ${area.toFixed(2)} square meters`);
    }, 400);
    return () => clearTimeout(timer);
  }, [width, height, hasDimensions, numericWidth, numericHeight, area]);

  const displayWidth = Math.max(0, preview.width);
  const displayHeight = Math.max(0, preview.height);
  const previewSizeText = hasDimensions
    ? `${numericWidth} × ${numericHeight} cm`
    : '';
  const compactText = hasDimensions
    ? `${previewSizeText} · ${area.toFixed(2)} m²`
    : 'Enter width and height to preview';
  const previewClass = useMemo(
    () => `surface-preview ${hasRangeIssue ? 'has-range-warning' : ''} ${hasDimensions ? 'has-dimensions' : 'is-empty'}`,
    [hasRangeIssue, hasDimensions]
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Surface"
      subtitle="Add a window, door or wall to this area"
      context={areaName}
      maxWidth="max-w-lg"
      variant="surface"
      footer={(
        <div className="add-surface-actions">
          <button type="button" className="add-surface-cancel" onClick={onClose}>Cancel</button>
          <button type="button" className="add-surface-submit" onClick={onAdd}>
            <Plus size={17} aria-hidden="true" />
            <span>Add Surface</span>
          </button>
        </div>
      )}
    >
      <div className="add-surface-field">
        <label htmlFor={`${id}-name`}>{nameLabel} <span className="add-surface-required" aria-hidden="true">*</span></label>
        <div className="add-surface-input">
          <Tag size={18} aria-hidden="true" />
          <input
            id={`${id}-name`}
            data-surface-autofocus
            type="text"
            value={name}
            placeholder={namePlaceholder}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            onChange={(event) => onNameChange(event.target.value)}
          />
        </div>
      </div>
      <div className="add-surface-field">
        <label htmlFor={`${id}-type`}>{typeLabel}</label>
        <div className="add-surface-input">
          {typeIcon(currentType, 18)}
          <input
            id={`${id}-type`}
            type="text"
            maxLength={100}
            value={type}
            placeholder={typePlaceholder}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            onChange={(event) => onTypeChange(event.target.value)}
          />
        </div>
      </div>
      {openingDirection !== undefined && onOpeningDirectionChange && openingDirectionOptions && (
        <div className="add-surface-field">
          <label htmlFor={`${id}-opening`}>Opening Direction</label>
          <SelectMenu
            id={`${id}-opening`}
            value={openingDirection}
            options={openingDirectionOptions}
            onChange={onOpeningDirectionChange}
            ariaLabel="Opening Direction"
          />
        </div>
      )}
      <div className="add-surface-dimensions">
        <div className="add-surface-field">
          <label htmlFor={`${id}-width`}>Width (cm) <span className="add-surface-required" aria-hidden="true">*</span></label>
          <div className="add-surface-dimension-control">
            <MoveHorizontal size={18} aria-hidden="true" />
            <input
              id={`${id}-width`}
              type="number"
              inputMode="decimal"
              value={width}
              placeholder={widthPlaceholder}
              min={widthMin}
              autoComplete="off"
              onChange={(event) => onWidthChange(event.target.value)}
            />
              <span>cm</span>
            </div>
          </div>
          <div className="add-surface-field">
            <label htmlFor={`${id}-height`}>Height (cm) <span className="add-surface-required" aria-hidden="true">*</span></label>
          <div className="add-surface-dimension-control">
            <MoveVertical size={18} aria-hidden="true" />
            <input
              id={`${id}-height`}
              type="number"
              inputMode="decimal"
              value={height}
              placeholder={heightPlaceholder}
              min={heightMin}
              autoComplete="off"
              onChange={(event) => onHeightChange(event.target.value)}
            />
            <span>cm</span>
          </div>
        </div>
      </div>
      {specialRequirements !== undefined && onSpecialRequirementsChange && (
        <div className="add-surface-field add-surface-notes-field">
          <label htmlFor={`${id}-requirements`}>Special Requirements <span className="add-surface-optional">Optional</span></label>
          <textarea
            id={`${id}-requirements`}
            rows={3}
            value={specialRequirements}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            onChange={(event) => onSpecialRequirementsChange(event.target.value)}
          />
        </div>
      )}
      <section
        ref={previewRef}
        className={previewClass}
        aria-label="Surface size preview"
        aria-live="off"
      >
        <svg className="surface-preview-sketch" viewBox="0 0 92 92" aria-hidden="true">
          {hasDimensions ? (
            <>
              <line x1="12" y1="10" x2="12" y2="18" className="surface-preview-tick" />
              <line x1="12" y1="10" x2="80" y2="10" className="surface-preview-tick" />
              <rect
                x={(92 - displayWidth) / 2}
                y={(92 - displayHeight) / 2}
                width={displayWidth}
                height={displayHeight}
                rx="3"
                className="surface-preview-rect"
              />
              <line
                x1={(92 - displayWidth) / 2 + 3}
                y1={(92 - displayHeight) / 2 + 5}
                x2={(92 + displayWidth) / 2 - 3}
                y2={(92 - displayHeight) / 2 + 5}
                className="surface-preview-rail"
              />
              {(currentType === 'window' || currentType === 'window_curtain_path' || currentType === 'bay_window') && (
                <>
                  <line x1="46" y1={(92 - displayHeight) / 2 + 6} x2="46" y2={(92 + displayHeight) / 2 - 3} className="surface-preview-frame" />
                  <line x1={(92 - displayWidth) / 2 + 3} y1="46" x2={(92 + displayWidth) / 2 - 3} y2="46" className="surface-preview-frame" />
                </>
              )}
              {(currentType === 'door' || currentType === 'sliding_door') && (
                <circle cx={(92 + displayWidth) / 2 - 8} cy="47" r="2" className="surface-preview-handle" />
              )}
            </>
          ) : (
            <rect x="19" y="19" width="54" height="54" rx="4" className="surface-preview-empty-rect" />
          )}
        </svg>
        <div className="surface-preview-stats">
          {hasDimensions ? (
            <dl>
              <div><dt>Size</dt><dd>{previewSizeText}</dd></div>
              <div><dt>Area</dt><dd className="surface-preview-area">{preview.area.toFixed(2)} m<sup>2</sup></dd></div>
            </dl>
          ) : (
            <p>Enter width and height to preview</p>
          )}
          {hasRangeIssue && (
            <span className="surface-preview-warning">
              <AlertCircle size={14} /> Dimensions must be at least {Math.max(widthMin || 0, heightMin || 0)} cm
            </span>
          )}
        </div>
        <p className="surface-preview-compact">{compactText}</p>
      </section>
      <span className="surface-preview-announcement" aria-live="polite">{announcement}</span>
    </Modal>
  );
}
