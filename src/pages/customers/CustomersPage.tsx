import { useState, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Building2,
  CalendarPlus,
  FilePlus,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  UserRound,
  UserX,
  X,
} from 'lucide-react';
import { customersApi } from '../../api/customers';
import type { Customer, UpdateCustomerRequest } from '../../types';
import Modal, { ConfirmModal } from '../../components/ui/Modal';
import { FlagAE } from '../../components/appointments/countryData';
import { useToast } from '../../components/ui/Toast';
import { customerSchema, type CustomerFormValues } from '../../lib/validationSchemas';
import { DataTable, type DataTableColumn, type SortDirection } from '../../components/ui/DataTable';
import { StatusSummary } from '../../components/appointments/StatusSummary';
import type { StatusConfigItem } from '../../components/appointments/StatusStatCard';
import { SelectMenu, type SelectOption } from '../../components/ui/SelectMenu';
import { Pagination } from '../../components/ui/Pagination';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePagination } from '../../hooks/usePagination';
import { useSlashShortcut } from '../../hooks/useSlashShortcut';
import '../../components/appointments/AppointmentHeader.css';
import '../../components/appointments/FilterBar.css';
import './CustomersPage.css';
import './CustomerFormModal.css';

interface CustomerFormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  edited?: boolean;
  error?: string;
  className?: string;
  children: ReactNode;
}

function CustomerFormField({
  id,
  label,
  required = false,
  edited = false,
  error,
  className = '',
  children,
}: CustomerFormFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className={`customer-form-field${className ? ` ${className}` : ''}${error ? ' has-error' : ''}`}>
      <div className="customer-form-field__label-row">
        <label htmlFor={id}>
          {label}
          {required && <span className="customer-form-field__required" aria-hidden="true">*</span>}
        </label>
        {edited && (
          <span className="customer-form-field__edited">
            <i aria-hidden="true" />
            Edited
          </span>
        )}
        {!required && <span className="customer-form-field__optional">Optional</span>}
      </div>
      {children}
      {error && (
        <p className="customer-form-field__error" id={errorId} role="alert">
          <AlertCircle aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

const CUSTOMER_AVATAR_PALETTE = [
  { color: '#2F5D8F', tint: '#EEF4FA', ink: '#2F5D8F' },
  { color: '#10B981', tint: '#E8F8F2', ink: '#047857' },
  { color: '#F97316', tint: '#FFF4EA', ink: '#C2410C' },
  { color: '#8B5CF6', tint: '#F5F3FF', ink: '#6D28D9' },
  { color: '#F59E0B', tint: '#FFFBEB', ink: '#B45309' },
  { color: '#14B8A6', tint: '#E0F7F4', ink: '#0F766E' },
  { color: '#6366F1', tint: '#EEF2FF', ink: '#4338CA' },
  { color: '#EC4899', tint: '#FDF2F8', ink: '#BE185D' },
];

function getCustomerColor(id: number) {
  const hash = String(id)
    .split('')
    .reduce((value, character) => (value * 31 + character.charCodeAt(0)) | 0, 0);
  return CUSTOMER_AVATAR_PALETTE[Math.abs(hash) % CUSTOMER_AVATAR_PALETTE.length];
}

function getCustomerInitials(firstName: string, lastName: string) {
  const first = firstName.trim().split(/\s+/)[0] || '';
  const last = lastName.trim().split(/\s+/)[0] || '';
  return `${first.slice(0, 1)}${last.slice(0, 1)}`.toUpperCase() || 'C';
}

const CUSTOMER_SEGMENT_CONFIGS: StatusConfigItem[] = [
  {
    key: 'active',
    label: 'Active',
    color: '#10B981',
    tintBg: '#E8F8F2',
    borderHover: 'rgba(16, 185, 129, 0.32)',
    glow: 'rgba(16, 185, 129, 0.22)',
    icon: UserCheck,
    ariaLabel: 'active customers',
  },
  {
    key: 'business',
    label: 'Business',
    color: '#8B5CF6',
    tintBg: '#F3E8FD',
    borderHover: 'rgba(139, 92, 246, 0.32)',
    glow: 'rgba(139, 92, 246, 0.22)',
    icon: Building2,
    ariaLabel: 'business customers',
  },
  {
    key: 'individual',
    label: 'Individual',
    color: '#2F5D8F',
    tintBg: '#EEF4FA',
    borderHover: 'rgba(47, 93, 143, 0.32)',
    glow: 'rgba(47, 93, 143, 0.22)',
    icon: UserRound,
    ariaLabel: 'individual customers',
  },
  {
    key: 'inactive',
    label: 'Inactive',
    color: '#64748B',
    tintBg: '#F1F5F9',
    borderHover: 'rgba(100, 116, 139, 0.32)',
    glow: 'rgba(100, 116, 139, 0.22)',
    icon: UserX,
    ariaLabel: 'inactive customers',
  },
];

export default function CustomersPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [copiedValue, setCopiedValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isClearSpinning, setIsClearSpinning] = useState(false);
  const [rollTrigger, setRollTrigger] = useState(0);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);
  const pagination = usePagination();

  useSlashShortcut(searchInputRef);

  // Debounce search for backend call
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset pagination when filters change
  useEffect(() => {
    pagination.resetPage();
  }, [debouncedSearch, statusFilter, accountTypeFilter]);

  const {
    data: customersRes,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['customers', debouncedSearch, pagination.currentPage, pagination.pageSize],
    queryFn: () =>
      customersApi.list({
        search: debouncedSearch || undefined,
        limit: pagination.limit,
        offset: pagination.offset,
      }),
  });

  const { items: rawCustomers, totalCount } = useMemo(() => {
    const raw = customersRes?.data;
    if (raw && typeof raw === 'object' && !Array.isArray(raw) && Array.isArray((raw as any).results)) {
      return { items: (raw as any).results as Customer[], totalCount: (raw as any).count as number };
    }
    if (Array.isArray(raw)) return { items: raw, totalCount: raw.length };
    if (Array.isArray(customersRes)) {
      return { items: customersRes as unknown as Customer[], totalCount: (customersRes as any).length };
    }
    return { items: [] as Customer[], totalCount: 0 };
  }, [customersRes]);

  // Client-side filter for account type and status on loaded page
  const filteredCustomers = useMemo(() => {
    return rawCustomers.filter((customer) => {
      const isBusiness = Boolean(customer.company_name?.trim());
      if (accountTypeFilter === 'business' && !isBusiness) return false;
      if (accountTypeFilter === 'individual' && isBusiness) return false;

      const isActive = customer.is_active !== false;
      if (statusFilter === 'active' && !isActive) return false;
      if (statusFilter === 'inactive' && isActive) return false;

      return true;
    });
  }, [rawCustomers, accountTypeFilter, statusFilter]);

  const sortedCustomers = useMemo(() => {
    if (!sortKey || !sortDirection) return filteredCustomers;
    return [...filteredCustomers].sort((a, b) => {
      let comparison = 0;
      switch (sortKey) {
        case 'id':
          comparison = Number(a.id) - Number(b.id);
          break;
        case 'customer':
          comparison = (a.full_name || `${a.first_name} ${a.last_name}`).localeCompare(
            b.full_name || `${b.first_name} ${b.last_name}`
          );
          break;
        case 'created':
          comparison =
            new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
          break;
        default:
          comparison = 0;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [filteredCustomers, sortKey, sortDirection]);

  useEffect(() => {
    setRollTrigger((prev) => prev + 1);
  }, [totalCount, sortedCustomers.length]);

  const segmentCounts = useMemo(() => {
    const active = rawCustomers.filter((c) => c.is_active !== false).length;
    const inactive = rawCustomers.filter((c) => c.is_active === false).length;
    const business = rawCustomers.filter((c) => Boolean(c.company_name?.trim())).length;
    const individual = rawCustomers.filter((c) => !c.company_name?.trim()).length;
    return {
      total: rawCustomers.length,
      by_status: {
        active,
        business,
        individual,
        inactive,
      },
    };
  }, [rawCustomers]);

  const activeSegmentKey = statusFilter || accountTypeFilter || '';

  const handleSegmentSelect = (key: string) => {
    if (!key) {
      setStatusFilter('');
      setAccountTypeFilter('');
      return;
    }
    if (key === 'active' || key === 'inactive') {
      setAccountTypeFilter('');
      setStatusFilter((prev) => (prev === key ? '' : key));
    } else if (key === 'business' || key === 'individual') {
      setStatusFilter('');
      setAccountTypeFilter((prev) => (prev === key ? '' : key));
    }
  };

  const handleSort = (key: string) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection('asc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      setSortKey(null);
      setSortDirection(null);
    }
  };

  const isFiltered = Boolean(searchQuery.trim() || statusFilter || accountTypeFilter);

  const handleClearFilters = () => {
    setIsClearSpinning(true);
    setSearchQuery('');
    setDebouncedSearch('');
    setStatusFilter('');
    setAccountTypeFilter('');
    window.setTimeout(() => setIsClearSpinning(false), 300);
  };

  const handleExportCsv = () => {
    if (sortedCustomers.length === 0) {
      showToast('No customers to export', 'info');
      return;
    }
    const headers = ['ID', 'Name', 'Company', 'Phone', 'Email', 'City', 'Country', 'Status', 'Created'];
    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = sortedCustomers.map((c) => [
      String(c.id),
      c.full_name || `${c.first_name} ${c.last_name}`.trim(),
      c.company_name || '',
      c.phone || '',
      c.email || '',
      c.city || '',
      c.country || '',
      c.is_active !== false ? 'Active' : 'Inactive',
      c.created_at ? new Date(c.created_at).toISOString().slice(0, 10) : '',
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `customers-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${sortedCustomers.length} customer${sortedCustomers.length === 1 ? '' : 's'}`, 'success');
  };

  // Modal State
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      company_name: '',
      address_line_1: '',
      address_line_2: '',
      city: '',
      country: '',
      notes: '',
    },
  });
  const currentFormValues = watch();

  const copyCustomerValue = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      showToast('Copied to clipboard', 'info');
      window.setTimeout(() => setCopiedValue((current) => (current === value ? '' : current)), 1400);
    } catch {
      showToast('Could not copy to clipboard', 'error');
    }
  };

  const handleCreateAppointmentForCustomer = (customer: Customer) => {
    navigate('/appointments/create', {
      state: {
        lookupResult: { found: true, customer },
        lookupQuery: customer.phone || customer.email || '',
        lookupType: customer.phone ? 'phone' : 'email',
      },
    });
  };

  const openCreate = () => {
    setEditingCustomer(null);
    reset({
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      company_name: '',
      address_line_1: '',
      address_line_2: '',
      city: '',
      country: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    reset({
      first_name: c.first_name,
      last_name: c.last_name,
      email: c.email || '',
      phone: c.phone || '',
      company_name: c.company_name || '',
      address_line_1: c.address_line_1 || '',
      address_line_2: c.address_line_2 || '',
      city: c.city || '',
      country: c.country || '',
      notes: c.notes || '',
    });
    setFormOpen(true);
  };

  const onSubmit = async (data: CustomerFormValues) => {
    setSaving(true);
    try {
      if (editingCustomer) {
        await customersApi.update(editingCustomer.id, data as UpdateCustomerRequest);
        showToast('Customer updated successfully');
      } else {
        await customersApi.create(data);
        showToast('Customer created successfully');
      }
      setFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      void refetch();
    } catch (err: any) {
      showToast(err?.response?.data?.detail || 'Operation failed', 'error');
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await customersApi.delete(deleteTarget.id);
      showToast('Customer deleted');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      void refetch();
    } catch {
      showToast('Failed to delete customer', 'error');
    }
    setDeleting(false);
  };

  const accountTypeOptions: SelectOption[] = useMemo(
    () => [
      { value: '', label: 'All Accounts', count: rawCustomers.length },
      {
        value: 'business',
        label: 'Business',
        dotColor: '#8B5CF6',
        count: segmentCounts.by_status.business,
      },
      {
        value: 'individual',
        label: 'Individual',
        dotColor: '#2F5D8F',
        count: segmentCounts.by_status.individual,
      },
    ],
    [rawCustomers.length, segmentCounts]
  );

  const statusOptions: SelectOption[] = useMemo(
    () => [
      { value: '', label: 'All Status', count: rawCustomers.length },
      {
        value: 'active',
        label: 'Active',
        dotColor: '#10B981',
        count: segmentCounts.by_status.active,
      },
      {
        value: 'inactive',
        label: 'Inactive',
        dotColor: '#64748B',
        count: segmentCounts.by_status.inactive,
      },
    ],
    [rawCustomers.length, segmentCounts]
  );

  const columns: DataTableColumn<Customer>[] = [
    {
      key: 'id',
      label: 'ID',
      sortable: true,
      size: 'fit',
      className: 'cust-col-id',
      render: (c) => (
        <span className="cust-id-chip" title={`Customer #${c.id}`}>
          #{c.id}
        </span>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      sortable: true,
      size: 'flex',
      className: 'cust-col-customer',
      render: (c) => {
        const color = getCustomerColor(c.id);
        const fullName = c.full_name || `${c.first_name} ${c.last_name}`.trim();
        const isActive = c.is_active !== false;
        return (
          <div className="cust-customer-cell">
            <span
              className="cust-avatar"
              aria-hidden="true"
              style={{
                backgroundColor: color.tint,
                color: color.ink,
                border: `1px solid ${color.color}25`,
              }}
            >
              {getCustomerInitials(c.first_name, c.last_name)}
            </span>
            <div className="cust-customer-info">
              <span className="cust-customer-name" title={fullName}>
                {fullName}
              </span>
              <StatusBadge
                status={isActive ? 'active' : 'inactive'}
                label={isActive ? 'Active' : 'Inactive'}
                className="cust-status-pill"
              />
            </div>
          </div>
        );
      },
    },
    {
      key: 'company',
      label: 'Account Type',
      sortable: false,
      size: 'cap',
      className: 'cust-col-company',
      render: (c) =>
        c.company_name ? (
          <span className="cust-company-pill" title={c.company_name}>
            <Building2 aria-hidden="true" />
            <span>{c.company_name}</span>
          </span>
        ) : (
          <span className="cust-individual-pill">
            <User aria-hidden="true" />
            <span>Individual</span>
          </span>
        ),
    },
    {
      key: 'phone',
      label: 'Phone',
      sortable: false,
      size: 'fit',
      className: 'cust-col-phone',
      render: (c) =>
        c.phone ? (
          <span className="cust-copy-cell" onClick={(e) => e.stopPropagation()}>
            <span className="cust-phone-text">{c.phone}</span>
            <button
              type="button"
              className={`cust-copy-btn${copiedValue === c.phone ? ' is-copied' : ''}`}
              onClick={() => void copyCustomerValue(c.phone)}
              aria-label={`Copy phone for ${c.full_name}`}
              title={copiedValue === c.phone ? 'Copied' : 'Copy phone'}
            >
              {copiedValue === c.phone ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            </button>
          </span>
        ) : (
          <span className="cust-empty-dash">—</span>
        ),
    },
    {
      key: 'email',
      label: 'Email',
      sortable: false,
      size: 'cap',
      className: 'cust-col-email',
      render: (c) =>
        c.email ? (
          <span className="cust-copy-cell" onClick={(e) => e.stopPropagation()}>
            <span className="cust-email-text" title={c.email}>
              {c.email}
            </span>
            <button
              type="button"
              className={`cust-copy-btn${copiedValue === c.email ? ' is-copied' : ''}`}
              onClick={() => void copyCustomerValue(c.email)}
              aria-label={`Copy email for ${c.full_name}`}
              title={copiedValue === c.email ? 'Copied' : 'Copy email'}
            >
              {copiedValue === c.email ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            </button>
          </span>
        ) : (
          <span className="cust-empty-dash">—</span>
        ),
    },
    {
      key: 'location',
      label: 'Location',
      sortable: false,
      size: 'cap',
      className: 'cust-col-location',
      render: (c) => {
        const location = [c.city, c.country].filter(Boolean).join(', ');
        return location ? (
          <span className="cust-location-cell" title={location}>
            <MapPin aria-hidden="true" />
            <span>{location}</span>
          </span>
        ) : (
          <span className="cust-empty-dash">—</span>
        );
      },
    },
    {
      key: 'created',
      label: 'Created',
      sortable: true,
      size: 'fit',
      className: 'cust-col-created',
      render: (c) => {
        const createdAt = c.created_at ? new Date(c.created_at) : null;
        return createdAt && !Number.isNaN(createdAt.getTime()) ? (
          <time className="cust-created-date" dateTime={c.created_at}>
            {new Intl.DateTimeFormat('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            }).format(createdAt)}
          </time>
        ) : (
          <span className="cust-empty-dash">—</span>
        );
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      size: 'fit',
      align: 'right',
      className: 'cust-col-actions',
      render: (c) => (
        <div
          className="cust-actions-cell"
          onClick={(event) => event.stopPropagation()}
          role="toolbar"
          aria-label={`Actions for ${c.full_name}`}
        >
          <button
            type="button"
            className="cust-action-btn cust-action-btn--appointment"
            onClick={() => handleCreateAppointmentForCustomer(c)}
            aria-label={`Create appointment for ${c.full_name}`}
            title="Create appointment"
          >
            <CalendarPlus aria-hidden="true" />
            <span>Appointment</span>
          </button>
          <button type="button" className="cust-action-btn" title="Create quotation"
            aria-label={`Create quotation for ${c.full_name}`} onClick={() => navigate(`/quotations/create?customer=${c.id}`)}>
            <FilePlus aria-hidden="true" /><span>Quotation</span>
          </button>
          <button
            type="button"
            className="cust-action-btn"
            onClick={() => openEdit(c)}
            aria-label={`Edit ${c.full_name}`}
            title="Edit customer"
          >
            <Pencil aria-hidden="true" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            className="cust-action-btn cust-action-btn--danger"
            onClick={() => setDeleteTarget(c)}
            aria-label={`Delete ${c.full_name}`}
            title="Delete customer"
          >
            <Trash2 aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      ),
    },
  ];

  const renderSkeletonRow = (idx: number) => (
    <tr key={`cust-skeleton-${idx}`}>
      <td className="cust-col-id dt-col-fit">
        <div className="apt-skeleton-block" style={{ width: '54px', height: '26px', borderRadius: '8px' }} />
      </td>
      <td className="cust-col-customer dt-col-flex">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="apt-skeleton-block" style={{ width: '36px', height: '36px', borderRadius: '12px', flexShrink: 0 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div className="apt-skeleton-block" style={{ width: '130px', height: '14px' }} />
            <div className="apt-skeleton-block" style={{ width: '64px', height: '16px', borderRadius: '999px' }} />
          </div>
        </div>
      </td>
      <td className="cust-col-company dt-col-cap">
        <div className="apt-skeleton-block" style={{ width: '100px', height: '16px' }} />
      </td>
      <td className="cust-col-phone dt-col-fit">
        <div className="apt-skeleton-block" style={{ width: '115px', height: '14px' }} />
      </td>
      <td className="cust-col-email dt-col-cap">
        <div className="apt-skeleton-block" style={{ width: '150px', height: '14px' }} />
      </td>
      <td className="cust-col-location dt-col-cap">
        <div className="apt-skeleton-block" style={{ width: '95px', height: '14px' }} />
      </td>
      <td className="cust-col-created dt-col-fit">
        <div className="apt-skeleton-block" style={{ width: '85px', height: '14px' }} />
      </td>
      <td className="cust-col-actions dt-col-fit dt-col-actions text-right">
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
          <div className="apt-skeleton-block" style={{ width: '110px', height: '34px', borderRadius: '10px' }} />
          <div className="apt-skeleton-block" style={{ width: '66px', height: '34px', borderRadius: '10px' }} />
        </div>
      </td>
    </tr>
  );

  const modalAvatarColor = editingCustomer ? getCustomerColor(editingCustomer.id) : null;
  const customerModalBadge =
    editingCustomer && modalAvatarColor ? (
      <span
        className="customer-modal-avatar"
        style={
          {
            '--customer-accent': modalAvatarColor.color,
            '--customer-tint': modalAvatarColor.tint,
            '--customer-ink': modalAvatarColor.ink,
          } as React.CSSProperties
        }
        aria-hidden="true"
      >
        {getCustomerInitials(editingCustomer.first_name, editingCustomer.last_name) || <UserRound />}
      </span>
    ) : (
      <span className="customer-modal-icon-badge" aria-hidden="true">
        <UserPlus />
      </span>
    );

  return (
    <div className="space-y-6 animate-page-in font-sans pb-10">
      {/* Unified Design Spells Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="header-stagger-item header-stagger-1 text-[32px] font-bold text-slate-900 tracking-[-0.03em] leading-[1.1]">
            Customer Management
          </h1>
          <nav
            aria-label="Breadcrumb"
            className="header-stagger-item header-stagger-2 flex items-center gap-1.5 text-[13px] text-slate-500"
          >
            <Link to="/dashboard" className="cm-breadcrumb-link">
              Curtain Master.
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 flex-shrink-0" aria-hidden="true" />
            <span className="font-semibold text-[#2F5D8F]">Customer Directory</span>
          </nav>
        </div>

        <div className="header-stagger-item header-stagger-3 flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-export-list"
            title="Export customers to CSV"
          >
            <Download className="export-icon" strokeWidth={2.2} />
            <span className="hidden sm:inline">Export List</span>
          </button>

          <button type="button" onClick={openCreate} className="btn-schedule-primary">
            <UserPlus className="schedule-icon" strokeWidth={2.2} />
            <span className="hidden sm:inline">Add Customer</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </header>

      {/* Filter Bar Card */}
      <div className="cm-filter-card">
        <div className="cm-filter-grid">
          {/* Search */}
          <div className={`cm-filter-cell cm-filter-cell-search ${isSearchFocused || searchQuery ? 'is-active' : ''}`}>
            <label htmlFor="customer-search" className="cm-filter-label">
              Search
            </label>
            <div className={`cm-search-control ${isSearchFocused ? 'is-focused' : ''}`}>
              <Search className="cm-search-icon" aria-hidden="true" />
              <input
                ref={searchInputRef}
                id="customer-search"
                type="text"
                placeholder="Search by name, phone, email, or company..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                className="cm-search-input"
              />
              {!isSearchFocused && !searchQuery && (
                <kbd className="cm-kbd-chip hidden sm:inline-flex" aria-hidden="true">
                  /
                </kbd>
              )}
              <button
                type="button"
                aria-label="Clear search input"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedSearch('');
                  searchInputRef.current?.focus();
                }}
                className={`cm-search-clear-btn ${searchQuery ? 'is-visible' : 'is-hidden'}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Account Type */}
          <div className={`cm-filter-cell ${accountTypeFilter ? 'is-active' : ''}`}>
            <span className="cm-filter-label">Account Type</span>
            <SelectMenu
              id="customer-account-type-filter"
              value={accountTypeFilter}
              options={accountTypeOptions}
              onChange={(val) => setAccountTypeFilter(val)}
              placeholder="All Accounts"
              ariaLabel="Filter customers by account type"
            />
          </div>

          {/* Status */}
          <div className={`cm-filter-cell ${statusFilter ? 'is-active' : ''}`}>
            <span className="cm-filter-label">Status</span>
            <SelectMenu
              id="customer-status-filter"
              value={statusFilter}
              options={statusOptions}
              onChange={(val) => setStatusFilter(val)}
              placeholder="All Status"
              ariaLabel="Filter customers by status"
            />
          </div>

          {/* Clear filters */}
          {isFiltered ? (
            <div className="cm-filter-cell flex items-end">
              <button
                type="button"
                onClick={handleClearFilters}
                className={`cm-clear-filters-btn ${isClearSpinning ? 'is-spinning' : ''}`}
                title="Reset all filters"
              >
                <RotateCcw className="clear-icon" />
                <span>Clear filters</span>
              </button>
            </div>
          ) : (
            <div />
          )}

          {/* Spacer */}
          <div className="cm-filter-spacer" />

          {/* Total Chip Block */}
          <div className="cm-filter-cell-total">
            <div key={rollTrigger} className="cm-total-number roll-animation">
              {isFiltered ? `${sortedCustomers.length} of ${totalCount}` : totalCount}
            </div>
            <div className="cm-total-label-row">
              {isFiltered && <span className="cm-pulse-dot" aria-hidden="true" />}
              <span className="cm-total-label">{isFiltered ? 'Showing' : 'Customers'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Segment Summary Cards */}
      <StatusSummary
        stats={segmentCounts}
        configs={CUSTOMER_SEGMENT_CONFIGS}
        selectedStatus={activeSegmentKey}
        onSelectStatus={handleSegmentSelect}
        loading={isLoading}
      />

      {/* Unified Customer Table */}
      <DataTable<Customer>
        columns={columns}
        data={sortedCustomers}
        keyExtractor={(c) => c.id}
        loading={isLoading}
        error={isError ? ((error as Error)?.message || 'Failed to load customers.') : null}
        onRetry={() => void refetch()}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSort={handleSort}
        onRowClick={(c) => navigate(`/customers/${c.id}`)}
        rowStyle={(c) => ({
          ['--row-status-color' as any]: c.is_active !== false ? '#10B981' : '#94A3B8',
        })}
        emptyTitle={isFiltered ? 'No customers found' : 'No customers yet'}
        emptyDescription={
          isFiltered
            ? 'Try adjusting your search or filters to find who you are looking for.'
            : 'Add your first customer to start scheduling appointments and quotations.'
        }
        onClearFilters={isFiltered ? handleClearFilters : undefined}
        footer={
          <div className="apt-footer-count">
            Showing <strong>{sortedCustomers.length}</strong> of <strong>{totalCount}</strong> customer
            {totalCount === 1 ? '' : 's'}
          </div>
        }
        renderSkeletonRow={renderSkeletonRow}
        skeletonCount={6}
      />

      {/* Pagination */}
      <Pagination
        totalCount={totalCount}
        currentPage={pagination.currentPage}
        pageSize={pagination.pageSize}
        onPageChange={pagination.goToPage}
        onPageSizeChange={pagination.setPageSize}
        loading={isLoading}
      />

      {/* Create / Edit Customer Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingCustomer ? 'Edit Customer' : 'Create Customer'}
        subtitle={
          editingCustomer
            ? 'Update contact details and company information'
            : 'Add a customer to your directory'
        }
        context={editingCustomer ? `#${editingCustomer.id}` : undefined}
        headerMeta={
          editingCustomer && (
            <StatusBadge
              status={editingCustomer.is_active !== false ? 'active' : 'inactive'}
              label={editingCustomer.is_active !== false ? 'Active' : 'Inactive'}
              className="customer-modal-status"
            />
          )
        }
        headerBadgeContent={customerModalBadge}
        variant="customer"
        isBusy={saving}
        footer={
          <div className="customer-modal-footer-content">
            <div className="customer-modal-footer-buttons">
              <button
                type="button"
                className="customer-modal-cancel"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="customer-form"
                className="customer-modal-submit"
                disabled={saving}
                aria-busy={saving}
              >
                {saving ? <Loader2 aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
                <span>
                  {saving ? 'Saving…' : editingCustomer ? 'Update Customer' : 'Create Customer'}
                </span>
              </button>
            </div>
            <span className="customer-modal-submit-hint" aria-hidden="true">
              <kbd>↵</kbd> Enter to save
            </span>
          </div>
        }
      >
        <form id="customer-form" onSubmit={handleSubmit(onSubmit)} className="customer-modal-form" noValidate>
          <section className="customer-form-section">
            <div className="customer-form-section__heading">
              <span className="customer-form-section__icon customer-form-section__icon--personal">
                <User aria-hidden="true" />
              </span>
              <h3>Personal Information</h3>
              <span aria-hidden="true" />
            </div>
            <div className="customer-form-grid">
              <CustomerFormField
                id="customer-first-name"
                label="First Name"
                required
                edited={Boolean(editingCustomer && (currentFormValues.first_name ?? '') !== editingCustomer.first_name)}
                error={errors.first_name?.message}
              >
                <div className="customer-modal-control">
                  <UserRound className="customer-modal-control__icon" aria-hidden="true" />
                  <input
                    {...register('first_name')}
                    id="customer-first-name"
                    data-customer-autofocus
                    type="text"
                    autoComplete="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    readOnly={saving}
                    aria-invalid={Boolean(errors.first_name)}
                    aria-describedby={errors.first_name ? 'customer-first-name-error' : undefined}
                    placeholder="e.g. Abdullah"
                  />
                </div>
              </CustomerFormField>
              <CustomerFormField
                id="customer-last-name"
                label="Last Name"
                required
                edited={Boolean(editingCustomer && (currentFormValues.last_name ?? '') !== editingCustomer.last_name)}
                error={errors.last_name?.message}
              >
                <div className="customer-modal-control">
                  <UserRound className="customer-modal-control__icon" aria-hidden="true" />
                  <input
                    {...register('last_name')}
                    id="customer-last-name"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    readOnly={saving}
                    aria-invalid={Boolean(errors.last_name)}
                    aria-describedby={errors.last_name ? 'customer-last-name-error' : undefined}
                    placeholder="e.g. Ahmed"
                  />
                </div>
              </CustomerFormField>
              <CustomerFormField
                id="customer-email"
                label="Email Address"
                edited={Boolean(editingCustomer && (currentFormValues.email ?? '') !== (editingCustomer.email || ''))}
                error={errors.email?.message}
              >
                <div className="customer-modal-control">
                  <Mail className="customer-modal-control__icon" aria-hidden="true" />
                  <input
                    {...register('email')}
                    id="customer-email"
                    type="email"
                    inputMode="email"
                    autoCapitalize="off"
                    spellCheck={false}
                    readOnly={saving}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'customer-email-error' : undefined}
                    placeholder="customer@example.com"
                  />
                  {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(currentFormValues.email || '') && (
                    <Check className="customer-modal-email-check" aria-label="Email format looks valid" />
                  )}
                </div>
              </CustomerFormField>
              <CustomerFormField
                id="customer-phone"
                label="Phone Number"
                edited={Boolean(editingCustomer && (currentFormValues.phone ?? '') !== (editingCustomer.phone || ''))}
                error={errors.phone?.message}
              >
                <div className={`customer-modal-control customer-modal-phone${errors.phone ? ' has-error' : ''}`}>
                  <span className="customer-modal-phone__country" aria-hidden="true">
                    <FlagAE />
                    <span>+971</span>
                  </span>
                  <input
                    {...register('phone')}
                    id="customer-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    readOnly={saving}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? 'customer-phone-error' : undefined}
                    placeholder="50 000 0000"
                  />
                </div>
              </CustomerFormField>
              <CustomerFormField
                id="customer-company"
                label="Company Name"
                className="customer-form-field--full"
                edited={Boolean(editingCustomer && (currentFormValues.company_name ?? '') !== (editingCustomer.company_name || ''))}
                error={errors.company_name?.message}
              >
                <div className="customer-modal-control">
                  <Building2 className="customer-modal-control__icon" aria-hidden="true" />
                  <input
                    {...register('company_name')}
                    id="customer-company"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="words"
                    readOnly={saving}
                    aria-invalid={Boolean(errors.company_name)}
                    aria-describedby={errors.company_name ? 'customer-company-error' : undefined}
                    placeholder="e.g. ACME LLC"
                  />
                </div>
              </CustomerFormField>
            </div>
          </section>

          <section className="customer-form-section">
            <div className="customer-form-section__heading">
              <span className="customer-form-section__icon customer-form-section__icon--location">
                <MapPin aria-hidden="true" />
              </span>
              <h3>Location Details</h3>
              <span aria-hidden="true" />
            </div>
            <div className="customer-form-grid">
              <CustomerFormField
                id="customer-address-1"
                label="Address Line 1"
                className="customer-form-field--full"
                edited={Boolean(editingCustomer && (currentFormValues.address_line_1 ?? '') !== (editingCustomer.address_line_1 || ''))}
                error={errors.address_line_1?.message}
              >
                <div className="customer-modal-control">
                  <MapPin className="customer-modal-control__icon" aria-hidden="true" />
                  <input
                    {...register('address_line_1')}
                    id="customer-address-1"
                    type="text"
                    autoComplete="off"
                    readOnly={saving}
                    aria-invalid={Boolean(errors.address_line_1)}
                    aria-describedby={errors.address_line_1 ? 'customer-address-1-error' : undefined}
                    placeholder="Street address"
                  />
                </div>
              </CustomerFormField>
              <CustomerFormField
                id="customer-address-2"
                label="Address Line 2"
                className="customer-form-field--full"
                edited={Boolean(editingCustomer && (currentFormValues.address_line_2 ?? '') !== (editingCustomer.address_line_2 || ''))}
                error={errors.address_line_2?.message}
              >
                <div className="customer-modal-control">
                  <MapPin className="customer-modal-control__icon" aria-hidden="true" />
                  <input
                    {...register('address_line_2')}
                    id="customer-address-2"
                    type="text"
                    autoComplete="off"
                    readOnly={saving}
                    aria-invalid={Boolean(errors.address_line_2)}
                    aria-describedby={errors.address_line_2 ? 'customer-address-2-error' : undefined}
                    placeholder="Apartment, suite, building, etc."
                  />
                </div>
              </CustomerFormField>
              <CustomerFormField
                id="customer-city"
                label="City"
                edited={Boolean(editingCustomer && (currentFormValues.city ?? '') !== (editingCustomer.city || ''))}
                error={errors.city?.message}
              >
                <div className="customer-modal-control">
                  <Globe className="customer-modal-control__icon" aria-hidden="true" />
                  <input
                    {...register('city')}
                    id="customer-city"
                    type="text"
                    autoComplete="address-level2"
                    autoCapitalize="words"
                    readOnly={saving}
                    aria-invalid={Boolean(errors.city)}
                    aria-describedby={errors.city ? 'customer-city-error' : undefined}
                    placeholder="Dubai"
                  />
                </div>
              </CustomerFormField>
              <CustomerFormField
                id="customer-country"
                label="Country"
                edited={Boolean(editingCustomer && (currentFormValues.country ?? '') !== (editingCustomer.country || ''))}
                error={errors.country?.message}
              >
                <div className="customer-modal-control">
                  <Globe className="customer-modal-control__icon" aria-hidden="true" />
                  <input
                    {...register('country')}
                    id="customer-country"
                    type="text"
                    autoComplete="country-name"
                    autoCapitalize="words"
                    readOnly={saving}
                    aria-invalid={Boolean(errors.country)}
                    aria-describedby={errors.country ? 'customer-country-error' : undefined}
                    placeholder="UAE"
                  />
                </div>
              </CustomerFormField>
            </div>
          </section>
        </form>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Customer"
        message={`Are you sure you want to delete "${deleteTarget?.full_name}"?`}
        isLoading={deleting}
      />
    </div>
  );
}
