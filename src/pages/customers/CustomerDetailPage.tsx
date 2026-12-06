import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Globe,
  Loader2,
  Mail,
  MapPin,
  PencilLine,
  Phone,
  RotateCcw,
  Save,
  StickyNote,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { appointmentsApi } from '../../api/appointments';
import { customersApi } from '../../api/customers';
import { quotationsApi } from '../../api/quotations';
import { ConfirmModal } from '../../components/ui/Modal';
import SelectMenu from '../../components/ui/SelectMenu';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/Toast';
import type {
  AppointmentListItem,
  Customer,
  QuotationListItem,
  UpdateCustomerRequest,
} from '../../types';
import './CustomerDetailPage.css';

interface CustomerFormState {
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  company_name: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  notes: string;
  is_active: boolean;
}

const CUSTOMER_AVATAR_PALETTE = [
  { color: '#2F5D8F', tint: '#EEF4FA', ink: '#1E3A5F' },
  { color: '#8B5CF6', tint: '#F3EFFE', ink: '#5B21B6' },
  { color: '#10B981', tint: '#E8F8F2', ink: '#065F46' },
  { color: '#F97316', tint: '#FFF4EA', ink: '#9A3412' },
  { color: '#14B8A6', tint: '#E0F7F4', ink: '#0F766E' },
  { color: '#6366F1', tint: '#EEF2FF', ink: '#4338CA' },
  { color: '#EC4899', tint: '#FDF2F8', ink: '#BE185D' },
];

const getCustomerColor = (id: number) => {
  const hash = String(id)
    .split('')
    .reduce((value, character) => (value * 31 + character.charCodeAt(0)) | 0, 0);
  return CUSTOMER_AVATAR_PALETTE[Math.abs(hash) % CUSTOMER_AVATAR_PALETTE.length];
};

const getCustomerInitials = (firstName?: string, lastName?: string, fullName?: string) => {
  const first = (firstName || '').trim().split(/\s+/)[0] || '';
  const last = (lastName || '').trim().split(/\s+/)[0] || '';
  if (first || last) return `${first.slice(0, 1)}${last.slice(0, 1)}`.toUpperCase();
  const words = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'C';
  return words.length === 1
    ? words[0].slice(0, 2).toUpperCase()
    : `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
};

const hasValue = (value: string | null | undefined) =>
  value !== null && value !== undefined && String(value).trim() !== '';

const formatDateShort = (value?: string | null) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDisplayTime = (value?: string | null) => {
  if (!value) return '';
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(value);
  const hours = Number(match[1]);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hour12).padStart(2, '0')}:${match[2]} ${suffix}`;
};

const toArray = <T,>(res: any): T[] => {
  const raw = res?.data;
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.results)) return raw.results;
  if (Array.isArray(res)) return res;
  return [];
};

const buildFormState = (customer: Customer): CustomerFormState => ({
  first_name: customer.first_name || '',
  last_name: customer.last_name || '',
  phone: customer.phone || '',
  email: customer.email || '',
  company_name: customer.company_name || '',
  address_line_1: customer.address_line_1 || '',
  address_line_2: customer.address_line_2 || '',
  city: customer.city || '',
  state: customer.state || '',
  postal_code: customer.postal_code || '',
  country: customer.country || '',
  notes: customer.notes || '',
  is_active: customer.is_active !== false,
});

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <button
      type="button"
      className={`cd-copy ${copied ? 'is-done' : ''}`}
      onClick={onCopy}
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : label}
    >
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </button>
  );
}

function Card({
  icon: Icon,
  tone,
  title,
  right,
  children,
}: {
  icon: typeof UserRound;
  tone: 'brand' | 'violet' | 'emerald' | 'teal' | 'amber';
  title: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="cd-card">
      <header className="cd-card__hdr">
        <span className={`cd-card__icon cd-card__icon--${tone}`} aria-hidden="true">
          <Icon />
        </span>
        <h2 className="cd-card__title">{title}</h2>
        {right && <div className="cd-card__right">{right}</div>}
      </header>
      {children}
    </section>
  );
}

function EditField({
  label,
  value,
  original,
  onChange,
  type = 'text',
  textarea = false,
  placeholder,
  className = '',
}: {
  label: string;
  value: string;
  original: string;
  onChange: (value: string) => void;
  type?: string;
  textarea?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  const edited = value !== original;
  return (
    <div className={`cd-edit ${className}`.trim()}>
      <div className="cd-edit__head">
        <label htmlFor={id} className="cd-label">
          {label}
        </label>
        {edited && <span className="cd-edited">Edited</span>}
      </div>
      {textarea ? (
        <textarea
          id={id}
          className="cd-control cd-control--area"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          id={id}
          type={type}
          className="cd-control"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}

function CustomerDetailSkeleton() {
  return (
    <div className="cd-page" aria-busy="true" aria-label="Loading customer details">
      <div className="cd-header">
        <div className="cd-skel cd-skel--crumb" />
        <div className="cd-skel-row">
          <div className="cd-skel cd-skel--badge" />
          <div className="cd-skel-col">
            <div className="cd-skel cd-skel--title" />
            <div className="cd-skel cd-skel--chip" />
          </div>
          <div className="cd-skel cd-skel--actions" />
        </div>
      </div>
      <div className="cd-skel cd-skel--strip" />
      <div className="cd-grid">
        <div className="cd-main">
          <div className="cd-skel cd-skel--card cd-skel--tall" />
          <div className="cd-skel cd-skel--card" />
        </div>
        <div className="cd-aside">
          <div className="cd-skel cd-skel--card" />
          <div className="cd-skel cd-skel--card" />
        </div>
      </div>
    </div>
  );
}

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [formState, setFormState] = useState<CustomerFormState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    data: customerRes,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['customer', id],
    queryFn: () => customersApi.get(Number(id)),
    enabled: Boolean(id),
    retry: false,
  });

  const customer = customerRes?.data;

  const { data: appointmentsRes, isLoading: appointmentsLoading } = useQuery({
    queryKey: ['customer-appointments', id],
    queryFn: () => appointmentsApi.list({ customer: Number(id) }),
    enabled: Boolean(id),
  });

  const { data: quotationsRes, isLoading: quotationsLoading } = useQuery({
    queryKey: ['customer-quotations', id],
    queryFn: () => quotationsApi.list({ customer: Number(id) }),
    enabled: Boolean(id),
  });

  const customerAppointments = useMemo(
    () =>
      toArray<AppointmentListItem>(appointmentsRes).filter(
        (item) => Number(item.customer) === Number(id)
      ),
    [appointmentsRes, id]
  );

  const customerQuotations = useMemo(
    () =>
      toArray<QuotationListItem>(quotationsRes).filter(
        (item) => Number(item.customer) === Number(id)
      ),
    [quotationsRes, id]
  );

  useEffect(() => {
    if (customer) {
      setFormState(buildFormState(customer));
    }
  }, [customer]);

  const original = useMemo(
    () => (customer ? buildFormState(customer) : null),
    [customer]
  );

  const [entering, setEntering] = useState(true);
  useEffect(() => {
    if (!customer) return;
    const timer = window.setTimeout(() => setEntering(false), 950);
    return () => window.clearTimeout(timer);
  }, [customer]);

  const asideRef = useRef<HTMLDivElement | null>(null);
  const [asideSticky, setAsideSticky] = useState(true);
  useEffect(() => {
    const node = asideRef.current;
    if (!node) return;
    const measure = () => {
      const topbar = parseInt(getComputedStyle(node).getPropertyValue('--topbar-h'), 10) || 72;
      setAsideSticky(node.offsetHeight <= window.innerHeight - topbar - 40);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [customer, isEditing, customerAppointments.length, customerQuotations.length]);

  const updateField = <K extends keyof CustomerFormState>(
    field: K,
    value: CustomerFormState[K]
  ) => {
    setFormState((current) => (current ? { ...current, [field]: value } : current));
  };

  const handleCreateAppointment = () => {
    if (!customer) return;
    navigate('/appointments/create', {
      state: {
        lookupResult: { found: true, customer },
        lookupQuery: customer.phone || customer.email || '',
        lookupType: customer.phone ? 'phone' : 'email',
      },
    });
  };

  const handleEditClick = () => {
    if (customer) {
      setFormState(buildFormState(customer));
      setIsEditing(true);
    }
  };

  const handleCancel = () => {
    if (customer) {
      setFormState(buildFormState(customer));
    }
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!customer || !formState) return;
    const firstName = formState.first_name.trim();
    const lastName = formState.last_name.trim();

    if (!firstName || !lastName) {
      showToast('First name and last name are required.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const updateData: UpdateCustomerRequest = {
        first_name: firstName,
        last_name: lastName,
        email: formState.email.trim(),
        phone: formState.phone.trim(),
        company_name: formState.company_name.trim(),
        address_line_1: formState.address_line_1.trim(),
        address_line_2: formState.address_line_2.trim(),
        city: formState.city.trim(),
        state: formState.state.trim(),
        postal_code: formState.postal_code.trim(),
        country: formState.country.trim(),
        notes: formState.notes,
        is_active: formState.is_active,
      };

      const updatedRes = await customersApi.update(customer.id, updateData);
      if (updatedRes?.data) {
        queryClient.setQueryData(['customer', id], updatedRes);
      }
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      showToast('Customer updated successfully', 'success');
      setIsEditing(false);
      await refetch();
    } catch (err: any) {
      showToast(err?.response?.data?.detail || 'Failed to update customer', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!customer) return;
    setIsDeleting(true);
    try {
      await customersApi.delete(customer.id);
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      showToast('Customer deleted successfully', 'success');
      navigate('/customers');
    } catch (err: any) {
      showToast(err?.response?.data?.detail || 'Failed to delete customer', 'error');
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  if (isLoading) {
    return <CustomerDetailSkeleton />;
  }

  if (isError || !customer || !formState || !original) {
    return (
      <div className="cd-page">
        <div className="cd-card cd-state" role="alert">
          <span className="cd-state__icon cd-state__icon--error" aria-hidden="true">
            <AlertTriangle />
          </span>
          <h1 className="cd-state__title">Couldn&apos;t load customer details</h1>
          <p className="cd-state__hint">
            {(error as Error)?.message || 'The customer could not be found or the API is unavailable.'}
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              type="button"
              className="cd-btn cd-btn--ghost cd-btn--back"
              onClick={() => navigate('/customers')}
            >
              <ArrowLeft aria-hidden="true" />
              <span>Back to Customers</span>
            </button>
            <button
              type="button"
              className="cd-btn cd-btn--primary"
              onClick={() => void refetch()}
            >
              <RotateCcw aria-hidden="true" />
              <span>Try Again</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const palette = getCustomerColor(customer.id);
  const initials = getCustomerInitials(customer.first_name, customer.last_name, customer.full_name);
  const displayName =
    customer.full_name ||
    [customer.first_name, customer.last_name].filter(hasValue).join(' ') ||
    `Customer #${customer.id}`;
  const fullAddressText = [
    customer.address_line_1,
    customer.address_line_2,
    customer.city,
    customer.state,
    customer.postal_code,
    customer.country,
  ]
    .filter(hasValue)
    .join(', ');

  return (
    <div className={`cd-page ${entering ? 'is-entering' : ''}`}>
      {/* Header */}
      <header className="cd-header cd-reveal" style={{ '--i': 0 } as React.CSSProperties}>
        <nav aria-label="Breadcrumb" className="cd-crumbs">
          <Link to="/customers" className="cd-crumbs__link">
            Customers
          </Link>
          <ChevronRight className="cd-crumbs__sep" aria-hidden="true" />
          <span className="cd-crumbs__current" aria-current="page">
            #{customer.id}
          </span>
        </nav>

        <div className="cd-header__row">
          <div className="cd-header__lead">
            <span
              className="cd-header__avatar"
              aria-hidden="true"
              style={{
                background: palette.tint,
                color: palette.ink,
                boxShadow: `inset 0 0 0 1px ${palette.color}30, 0 6px 14px -8px ${palette.color}55`,
              }}
            >
              {initials}
            </span>
            <div className="cd-header__text">
              <h1 className="cd-h1" title={displayName}>
                {isEditing ? `Edit ${displayName}` : displayName}
              </h1>
              <div className="cd-header__chips">
                <span className="cd-idchip">
                  <span>#{customer.id}</span>
                  <CopyButton value={String(customer.id)} label="Copy customer ID" />
                </span>
                <StatusBadge
                  status={customer.is_active !== false ? 'active' : 'inactive'}
                  label={customer.is_active !== false ? 'Active' : 'Inactive'}
                />
                <span className="cd-type-chip">
                  {hasValue(customer.company_name) ? (
                    <>
                      <Building2 aria-hidden="true" />
                      <span>{customer.company_name}</span>
                    </>
                  ) : (
                    <>
                      <UserRound aria-hidden="true" />
                      <span>Individual</span>
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="cd-actions">
            <button
              type="button"
              className="cd-btn cd-btn--ghost cd-btn--back"
              onClick={() => navigate('/customers')}
              aria-label="Back to Customers"
            >
              <ArrowLeft aria-hidden="true" />
              <span className="cd-btn__label">Back to Customers</span>
            </button>

            {!isEditing && (
              <>
                <button
                  type="button"
                  className="cd-btn cd-btn--primary"
                  onClick={handleCreateAppointment}
                >
                  <CalendarPlus aria-hidden="true" />
                  <span>Create Appointment</span>
                </button>
                <button type="button" className="cd-btn cd-btn--primary" onClick={() => navigate(`/quotations/create?customer=${customer.id}`)}>
                  <FileText aria-hidden="true" /><span>Create Quotation</span>
                </button>
                <button
                  type="button"
                  className="cd-btn cd-btn--ghost"
                  onClick={handleEditClick}
                >
                  <PencilLine aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  className="cd-btn cd-btn--danger"
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={isDeleting}
                >
                  <Trash2 aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Summary Strip */}
      <section
        className="cd-card cd-strip cd-reveal"
        style={{ '--i': 1 } as React.CSSProperties}
        aria-label="Customer summary"
      >
        <div className="cd-strip__item">
          <span className="cd-caption">Status</span>
          <StatusBadge
            status={customer.is_active !== false ? 'active' : 'inactive'}
            label={customer.is_active !== false ? 'Active' : 'Inactive'}
          />
        </div>

        <div className="cd-strip__item">
          <span className="cd-caption">Account Type</span>
          <span className="cd-strip__chip cd-strip__chip--slate">
            {hasValue(customer.company_name) ? <Building2 aria-hidden="true" /> : <UserRound aria-hidden="true" />}
            <span>{hasValue(customer.company_name) ? 'Business' : 'Individual'}</span>
          </span>
        </div>

        <div className="cd-strip__item">
          <span className="cd-caption">Appointments</span>
          <span className="cd-strip__chip cd-strip__chip--brand cd-tnum">
            <CalendarDays aria-hidden="true" />
            <span>
              {appointmentsLoading
                ? 'Loading…'
                : `${customerAppointments.length} ${customerAppointments.length === 1 ? 'appointment' : 'appointments'}`}
            </span>
          </span>
        </div>

        <div className="cd-strip__item">
          <span className="cd-caption">Quotations</span>
          <span className="cd-strip__chip cd-strip__chip--teal cd-tnum">
            <FileText aria-hidden="true" />
            <span>
              {quotationsLoading
                ? 'Loading…'
                : `${customerQuotations.length} ${customerQuotations.length === 1 ? 'quotation' : 'quotations'}`}
            </span>
          </span>
        </div>

        <div className="cd-strip__item cd-strip__item--end">
          <span className="cd-strip__updated">
            <Clock aria-hidden="true" />
            Updated <time dateTime={customer.updated_at}>{formatDateShort(customer.updated_at)}</time>
          </span>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="cd-grid">
        <div className="cd-main">
          {/* Contact & Identity */}
          <div className="cd-slot-contact cd-reveal" style={{ '--i': 2 } as React.CSSProperties}>
            <Card icon={UserRound} tone="brand" title="Contact & Identity">
              {isEditing ? (
                <div className="cd-edit-grid">
                  <EditField
                    label="First Name *"
                    value={formState.first_name}
                    original={original.first_name}
                    onChange={(value) => updateField('first_name', value)}
                  />
                  <EditField
                    label="Last Name *"
                    value={formState.last_name}
                    original={original.last_name}
                    onChange={(value) => updateField('last_name', value)}
                  />
                  <EditField
                    label="Phone"
                    type="tel"
                    value={formState.phone}
                    original={original.phone}
                    onChange={(value) => updateField('phone', value)}
                    placeholder="+971 50 000 0000"
                  />
                  <EditField
                    label="Email"
                    type="email"
                    value={formState.email}
                    original={original.email}
                    onChange={(value) => updateField('email', value)}
                    placeholder="customer@example.com"
                  />
                  <EditField
                    label="Company"
                    value={formState.company_name}
                    original={original.company_name}
                    onChange={(value) => updateField('company_name', value)}
                    placeholder="Optional"
                  />
                  <div className="cd-edit">
                    <div className="cd-edit__head">
                      <span className="cd-label">Account Status</span>
                      {formState.is_active !== original.is_active && (
                        <span className="cd-edited">Edited</span>
                      )}
                    </div>
                    <SelectMenu
                      value={formState.is_active ? 'active' : 'inactive'}
                      options={[
                        { value: 'active', label: 'Active', dotColor: '#10B981' },
                        { value: 'inactive', label: 'Inactive', dotColor: '#94A3B8' },
                      ]}
                      onChange={(value) => updateField('is_active', value === 'active')}
                      ariaLabel="Account Status"
                    />
                  </div>
                </div>
              ) : (
                <dl className="cd-tiles">
                  <div className="cd-tile">
                    <span className="cd-tile__icon" aria-hidden="true">
                      <UserRound />
                    </span>
                    <div className="cd-tile__body">
                      <dt className="cd-label">First Name</dt>
                      <dd className="cd-value cd-ellipsis" title={customer.first_name}>
                        {hasValue(customer.first_name) ? customer.first_name : <span className="cd-dash">—</span>}
                      </dd>
                    </div>
                  </div>

                  <div className="cd-tile">
                    <span className="cd-tile__icon" aria-hidden="true">
                      <UserRound />
                    </span>
                    <div className="cd-tile__body">
                      <dt className="cd-label">Last Name</dt>
                      <dd className="cd-value cd-ellipsis" title={customer.last_name}>
                        {hasValue(customer.last_name) ? customer.last_name : <span className="cd-dash">—</span>}
                      </dd>
                    </div>
                  </div>

                  <div className="cd-tile">
                    <span className="cd-tile__icon" aria-hidden="true">
                      <Phone />
                    </span>
                    <div className="cd-tile__body">
                      <dt className="cd-label">Phone</dt>
                      <dd className="cd-value cd-tnum cd-ellipsis">
                        {hasValue(customer.phone) ? (
                          <a className="cd-link" href={`tel:${customer.phone}`}>
                            {customer.phone}
                          </a>
                        ) : (
                          <span className="cd-dash">—</span>
                        )}
                      </dd>
                    </div>
                    {hasValue(customer.phone) && (
                      <CopyButton value={customer.phone} label="Copy phone number" />
                    )}
                  </div>

                  <div className="cd-tile">
                    <span className="cd-tile__icon" aria-hidden="true">
                      <Mail />
                    </span>
                    <div className="cd-tile__body">
                      <dt className="cd-label">Email</dt>
                      <dd className="cd-value cd-ellipsis" title={customer.email}>
                        {hasValue(customer.email) ? (
                          <a className="cd-link" href={`mailto:${customer.email}`}>
                            {customer.email}
                          </a>
                        ) : (
                          <span className="cd-dash">—</span>
                        )}
                      </dd>
                    </div>
                    {hasValue(customer.email) && (
                      <CopyButton value={customer.email} label="Copy email address" />
                    )}
                  </div>

                  <div className="cd-tile cd-span-2">
                    <span className="cd-tile__icon" aria-hidden="true">
                      <Building2 />
                    </span>
                    <div className="cd-tile__body">
                      <dt className="cd-label">Company</dt>
                      <dd className="cd-value cd-ellipsis" title={customer.company_name}>
                        {hasValue(customer.company_name) ? (
                          customer.company_name
                        ) : (
                          <span className="cd-dash">—</span>
                        )}
                      </dd>
                    </div>
                  </div>
                </dl>
              )}
            </Card>
          </div>

          {/* Address & Location */}
          <div className="cd-slot-address cd-reveal" style={{ '--i': 3 } as React.CSSProperties}>
            <Card
              icon={MapPin}
              tone="emerald"
              title="Address & Location"
              right={
                !isEditing && fullAddressText ? (
                  <CopyButton value={fullAddressText} label="Copy full address" />
                ) : undefined
              }
            >
              {isEditing ? (
                <div className="cd-edit-grid">
                  <EditField
                    className="cd-span-2"
                    label="Address Line 1"
                    value={formState.address_line_1}
                    original={original.address_line_1}
                    onChange={(value) => updateField('address_line_1', value)}
                    placeholder="Street, building, or community"
                  />
                  <EditField
                    className="cd-span-2"
                    label="Address Line 2"
                    value={formState.address_line_2}
                    original={original.address_line_2}
                    onChange={(value) => updateField('address_line_2', value)}
                    placeholder="Apartment, villa, or suite"
                  />
                  <EditField
                    label="City"
                    value={formState.city}
                    original={original.city}
                    onChange={(value) => updateField('city', value)}
                    placeholder="Dubai"
                  />
                  <EditField
                    label="State / Emirate"
                    value={formState.state}
                    original={original.state}
                    onChange={(value) => updateField('state', value)}
                  />
                  <EditField
                    label="Postal Code"
                    value={formState.postal_code}
                    original={original.postal_code}
                    onChange={(value) => updateField('postal_code', value)}
                  />
                  <EditField
                    label="Country"
                    value={formState.country}
                    original={original.country}
                    onChange={(value) => updateField('country', value)}
                    placeholder="UAE"
                  />
                </div>
              ) : (
                <dl className="cd-dl-grid">
                  <div>
                    <dt className="cd-label">Address Line 1</dt>
                    <dd className="cd-value cd-wrap">
                      {hasValue(customer.address_line_1) ? (
                        customer.address_line_1
                      ) : (
                        <span className="cd-dash">—</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="cd-label">Address Line 2</dt>
                    <dd className="cd-value cd-wrap">
                      {hasValue(customer.address_line_2) ? (
                        customer.address_line_2
                      ) : (
                        <span className="cd-dash">—</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="cd-label">City</dt>
                    <dd className="cd-value">
                      {hasValue(customer.city) ? customer.city : <span className="cd-dash">—</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="cd-label">State / Emirate</dt>
                    <dd className="cd-value">
                      {hasValue(customer.state) ? customer.state : <span className="cd-dash">—</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="cd-label">Postal Code</dt>
                    <dd className="cd-value cd-tnum">
                      {hasValue(customer.postal_code) ? (
                        customer.postal_code
                      ) : (
                        <span className="cd-dash">—</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="cd-label">Country</dt>
                    <dd className="cd-value">
                      {hasValue(customer.country) ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="w-4 h-4 text-slate-400" aria-hidden="true" />
                          {customer.country}
                        </span>
                      ) : (
                        <span className="cd-dash">—</span>
                      )}
                    </dd>
                  </div>
                </dl>
              )}
            </Card>
          </div>

          {/* Notes */}
          <div className="cd-slot-notes cd-reveal" style={{ '--i': 4 } as React.CSSProperties}>
            <Card icon={StickyNote} tone="amber" title="Notes">
              {isEditing ? (
                <EditField
                  textarea
                  label="Customer Notes"
                  value={formState.notes}
                  original={original.notes}
                  onChange={(value) => updateField('notes', value)}
                  placeholder="Preferences, access instructions, or internal notes..."
                />
              ) : hasValue(customer.notes) ? (
                <p className="cd-note">{customer.notes}</p>
              ) : (
                <p className="cd-note-empty">No notes added for this customer.</p>
              )}
            </Card>
          </div>
        </div>

        {/* Aside */}
        <aside className="cd-aside" ref={asideRef} data-sticky={asideSticky}>
          {/* Appointments */}
          <div className="cd-slot-appointments cd-reveal" style={{ '--i': 2 } as React.CSSProperties}>
            <Card
              icon={CalendarDays}
              tone="brand"
              title="Appointments"
              right={
                <>
                  <span className="cd-count-pill">{customerAppointments.length}</span>
                  {!isEditing && (
                    <button
                      type="button"
                      className="cd-btn cd-btn--ghost cd-btn--sm"
                      onClick={handleCreateAppointment}
                    >
                      <CalendarPlus aria-hidden="true" />
                      <span>Schedule</span>
                    </button>
                  )}
                </>
              }
            >
              {appointmentsLoading ? (
                <div className="space-y-2.5" aria-hidden="true">
                  <div className="cd-skel h-14 rounded-xl" />
                  <div className="cd-skel h-14 rounded-xl" />
                </div>
              ) : customerAppointments.length === 0 ? (
                <div className="cd-activity-empty">
                  <span className="cd-activity-empty__icon" aria-hidden="true">
                    <CalendarDays />
                  </span>
                  <p>No appointments scheduled for this customer yet.</p>
                  {!isEditing && (
                    <button
                      type="button"
                      className="cd-btn cd-btn--primary cd-btn--sm"
                      onClick={handleCreateAppointment}
                    >
                      <CalendarPlus aria-hidden="true" />
                      <span>Create Appointment</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="cd-activity-list">
                  {customerAppointments.slice(0, 5).map((apt) => (
                    <button
                      key={apt.id}
                      type="button"
                      className="cd-activity-item"
                      onClick={() => navigate(`/appointments/${apt.id}`)}
                    >
                      <span className="cd-activity-item__copy">
                        <span className="cd-activity-item__title cd-ellipsis">
                          {apt.title || `Appointment #${apt.id}`}
                        </span>
                        <span className="cd-activity-item__meta">
                          {formatDateShort(apt.appointment_date)}
                          {apt.appointment_time ? ` · ${formatDisplayTime(apt.appointment_time)}` : ''}
                        </span>
                      </span>
                      <span className="cd-activity-item__right">
                        <StatusBadge status={apt.status} />
                        <ArrowUpRight className="cd-activity-item__arrow" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Quotations */}
          <div className="cd-slot-quotations cd-reveal" style={{ '--i': 3 } as React.CSSProperties}>
            <Card
              icon={FileText}
              tone="teal"
              title="Quotations"
              right={<span className="cd-count-pill">{customerQuotations.length}</span>}
            >
              {quotationsLoading ? (
                <div className="space-y-2.5" aria-hidden="true">
                  <div className="cd-skel h-14 rounded-xl" />
                </div>
              ) : customerQuotations.length === 0 ? (
                <div className="cd-activity-empty">
                  <span className="cd-activity-empty__icon" aria-hidden="true">
                    <FileText />
                  </span>
                  <p>No quotations created for this customer yet.</p>
                </div>
              ) : (
                <div className="cd-activity-list">
                  {customerQuotations.slice(0, 5).map((qt) => (
                    <button
                      key={qt.id}
                      type="button"
                      className="cd-activity-item"
                      onClick={() => navigate(`/quotations/${qt.id}`)}
                    >
                      <span className="cd-activity-item__copy">
                        <span className="cd-activity-item__title cd-ellipsis">
                          #{qt.id} {qt.work_type_name ? `· ${qt.work_type_name}` : ''}
                        </span>
                        <span className="cd-activity-item__meta">
                          AED {Number(qt.total || 0).toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                          {qt.valid_until ? ` · Valid ${formatDateShort(qt.valid_until)}` : ''}
                        </span>
                      </span>
                      <span className="cd-activity-item__right">
                        <StatusBadge status={qt.status} />
                        <ArrowUpRight className="cd-activity-item__arrow" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Account Timeline */}
          <div className="cd-slot-timeline cd-reveal" style={{ '--i': 4 } as React.CSSProperties}>
            <Card icon={Clock} tone="violet" title="Account Timeline">
              <dl className="cd-rows">
                <div>
                  <dt className="cd-label">Created</dt>
                  <dd className="cd-value cd-tnum">{formatDateShort(customer.created_at)}</dd>
                </div>
                <div>
                  <dt className="cd-label">Last Updated</dt>
                  <dd className="cd-value cd-tnum">{formatDateShort(customer.updated_at)}</dd>
                </div>
              </dl>
            </Card>
          </div>
        </aside>
      </div>

      {/* Sticky Edit Bar */}
      {isEditing && (
        <div className="cd-editbar" role="region" aria-label="Edit actions">
          <div className="cd-editbar__inner">
            <button
              type="button"
              className="cd-btn cd-btn--ghost"
              onClick={handleCancel}
              disabled={isSaving}
            >
              Cancel
            </button>
            <button
              type="button"
              className="cd-btn cd-btn--primary"
              onClick={handleSave}
              disabled={isSaving}
            >
              {isSaving ? (
                <Loader2 className="cd-spin" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              <span>{isSaving ? 'Saving…' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={showDeleteConfirm}
        onClose={() => !isDeleting && setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Delete Customer"
        message={`Are you sure you want to delete "${displayName}"? This action cannot be undone.`}
        confirmLabel="Delete Customer"
        isLoading={isDeleting}
      />
    </div>
  );
}
