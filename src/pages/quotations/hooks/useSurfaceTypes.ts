import { useCallback, useMemo, useState } from 'react';

export interface SurfaceTypeOption {
  value: string;
  label: string;
}

const STORAGE_KEY = 'curtain.customSurfaceTypes';

export const DEFAULT_SURFACE_TYPE = 'window_curtain_path';
export const DEFAULT_OPENING_DIRECTION = 'one_way';

export const AREA_TYPE_SUGGESTIONS = [
  'Master Bedroom',
  'Living Room',
  'Kitchen',
  'Bathroom',
  'Office',
];

export const SURFACE_TYPE_OPTIONS: SurfaceTypeOption[] = [
  { value: 'window_curtain_path', label: 'Window (Curtain Path)' },
  { value: 'wall_to_wall_track', label: 'Wall-to-Wall Track' },
  { value: 'bay_window', label: 'Bay Window' },
  { value: 'sliding_door', label: 'Sliding Door' },
];

export const OPENING_DIRECTION_OPTIONS: SurfaceTypeOption[] = [
  { value: 'one_way', label: '1 Way (One-way draw)' },
  { value: 'two_way', label: '2 Way (Split draw)' },
];

const VALID_SURFACE_TYPES = new Set(SURFACE_TYPE_OPTIONS.map((option) => option.value));

const LEGACY_SURFACE_TYPE_MAP: Record<string, string> = {
  window: 'window_curtain_path',
  wall: 'wall_to_wall_track',
  door: 'sliding_door',
  other: 'window_curtain_path',
};

/** Maps UI/legacy surface types to valid backend DRF choice values. */
export function normalizeSurfaceTypeForApi(value: string | null | undefined): string {
  const clean = (value || '').trim().toLowerCase();
  if (VALID_SURFACE_TYPES.has(clean)) return clean;
  return LEGACY_SURFACE_TYPE_MAP[clean] || DEFAULT_SURFACE_TYPE;
}

/** Maps UI/legacy opening directions to valid backend DRF choice values ('one_way' | 'two_way'). */
export function normalizeOpeningDirectionForApi(value: string | null | undefined): 'one_way' | 'two_way' {
  const clean = (value || '').trim().toLowerCase();
  if (clean === 'two_way' || clean === 'center_open') return 'two_way';
  return 'one_way';
}

/** Human-readable label for a surface_type choice or custom slug. */
export function formatSurfaceTypeLabel(value: string | null | undefined): string {
  const clean = (value || '').trim();
  if (!clean) return 'Window (Curtain Path)';
  const found = SURFACE_TYPE_OPTIONS.find((option) => option.value === clean.toLowerCase());
  if (found) return found.label;
  return clean
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const BUILT_IN: SurfaceTypeOption[] = SURFACE_TYPE_OPTIONS;

const slug = (label: string) => label.trim().toLowerCase().replace(/\s+/g, '_');

function load(): SurfaceTypeOption[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((o) => o && typeof o.value === 'string' && typeof o.label === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Built-in surface types plus user-defined ones (add / rename / remove). */
export function useSurfaceTypes() {
  const [custom, setCustom] = useState<SurfaceTypeOption[]>(load);

  const persist = (next: SurfaceTypeOption[]) => {
    setCustom(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable; keep in-memory only */
    }
  };

  const options = useMemo(() => [...BUILT_IN, ...custom], [custom]);

  const isCustom = useCallback((value: string) => custom.some((o) => o.value === value), [custom]);

  /** Returns the new option's value, or null if invalid/duplicate. */
  const add = (label: string): string | null => {
    const clean = label.trim();
    const value = slug(clean);
    if (!clean || options.some((o) => o.value === value)) return null;
    persist([...custom, { value, label: clean }]);
    return value;
  };

  /** Renames only the label; the stored value stays stable for existing surfaces. */
  const rename = (value: string, label: string) => {
    const clean = label.trim();
    if (!clean) return;
    persist(custom.map((o) => (o.value === value ? { ...o, label: clean } : o)));
  };

  const remove = (value: string) => persist(custom.filter((o) => o.value !== value));

  return { options, add, rename, remove, isCustom };
}
