import {
  Briefcase,
  Footprints,
  Globe,
  Mail,
  MessageSquare,
  Phone,
  Ruler,
  Share2,
  Users,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { getInitials, stableHash, userPalette } from '../../../pages/users/UsersPage';

export { getInitials, stableHash, userPalette };

export const hasValue = (value: string | number | null | undefined) =>
  value !== null && value !== undefined && String(value).trim() !== '';

/** "in_progress" -> "In Progress" (display only). */
export const displayCase = (value: string | null | undefined) =>
  (value || '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

/** Same keys as the Create Appointment source picker. */
export const SOURCE_OPTIONS = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'phone', label: 'Phone' },
  { value: 'email', label: 'Email' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'website', label: 'Website' },
  { value: 'referral', label: 'Referral' },
];

const SOURCE_META: Record<string, { label: string; icon: LucideIcon }> = {
  whatsapp: { label: 'WhatsApp', icon: MessageSquare },
  phone: { label: 'Phone', icon: Phone },
  phone_call: { label: 'Phone', icon: Phone },
  call: { label: 'Phone', icon: Phone },
  email: { label: 'Email', icon: Mail },
  walk_in: { label: 'Walk-in', icon: Footprints },
  walkin: { label: 'Walk-in', icon: Footprints },
  website: { label: 'Website', icon: Globe },
  web: { label: 'Website', icon: Globe },
  referral: { label: 'Referral', icon: Users },
};

/** Display label + icon for a source, or null when no source was provided. */
export const getSourceMeta = (source?: string | null): { label: string; icon: LucideIcon } | null => {
  if (!hasValue(source)) return null;
  const raw = String(source).trim();
  const key = raw.toLowerCase().replace(/[\s-]+/g, '_');
  return SOURCE_META[key] ?? { label: displayCase(raw), icon: Share2 };
};

export const jobTypeIcon = (jobType: string | null | undefined): LucideIcon => {
  const key = (jobType || '').toLowerCase();
  if (key === 'installation') return Wrench;
  if (key === 'measurement') return Ruler;
  return Briefcase;
};

/** Parses "YYYY-MM-DD" (or an ISO string) as a LOCAL calendar date. */
export const parseLocalDate = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
};

const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatDisplayDate = (value: string | null | undefined) => {
  const date = parseLocalDate(value);
  return date ? dateFormatter.format(date) : '';
};

/** Whole days from today (local) to the date; negative = in the past. */
export const daysFromToday = (value: string | null | undefined): number | null => {
  const date = parseLocalDate(value);
  if (!date) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
};

export const relativeDayHint = (days: number | null) => {
  if (days === null) return '';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `In ${days} days` : `${Math.abs(days)} days ago`;
};

/** Pending/active appointment whose date has passed (display-only hint). */
export const overdueDays = (status: string | null | undefined, date: string | null | undefined): number | null => {
  const key = (status || '').toLowerCase();
  if (key !== 'scheduled' && key !== 'rescheduled') return null;
  const days = daysFromToday(date);
  return days !== null && days < 0 ? Math.abs(days) : null;
};

/** "11:00:00" / "11:00" -> "11:00 AM" (same clock time, display only). */
export const formatDisplayTime = (value: string | null | undefined) => {
  if (!value) return '';
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(value);
  const hours = Number(match[1]);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hour12).padStart(2, '0')}:${match[2]} ${suffix}`;
};

export const formatUpdatedDate = (value: string | null | undefined) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** Stable avatar colors hashed from an id or name. */
export const avatarPalette = (key: string) => userPalette[stableHash(key) % userPalette.length];

/** True when the given appointment date matches today's local calendar date. */
export const isAppointmentToday = (value: string | null | undefined): boolean => {
  if (!value) return false;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const day = (type: string) => parts.find((part) => part.type === type)?.value;
  return value.slice(0, 10) === `${day('year')}-${day('month')}-${day('day')}`;
};

/**
 * Appointments scheduled for today show a red indicator next to the assignee's name
 * until the appointment status is changed from 'scheduled'.
 */
export const needsTodayStatusAttention = (
  appointment:
    | {
        appointment_date?: string | null;
        status?: string | null;
        has_quotation?: boolean | null;
        needs_status_attention?: boolean;
      }
    | null
    | undefined
): boolean => {
  if (typeof appointment?.needs_status_attention === 'boolean') return appointment.needs_status_attention;
  if (!appointment || !isAppointmentToday(appointment.appointment_date)) return false;
  if (appointment.has_quotation) return false;
  const status = (appointment.status || '').toLowerCase();
  return status === 'scheduled' || status === 'pending';
};
