import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { appointmentsApi } from '../../api/appointments';
import { RescheduleAppointmentModal } from '../../components/appointments/RescheduleAppointmentModal';
import { AppointmentQuotationsCard } from '../../components/appointments/detail/AppointmentQuotationsCard';
import { usersApi } from '../../api/users';
import { useToast } from '../../components/ui/Toast';
import { DetailHeader } from '../../components/appointments/detail/DetailHeader';
import { StatusStrip } from '../../components/appointments/detail/StatusStrip';
import {
  AddressCard,
  AssigneeCard,
  CustomerCard,
  NotesCard,
  OverviewCard,
} from '../../components/appointments/detail/DetailCards';
import { DetailError, DetailSkeleton, EditBar } from '../../components/appointments/detail/DetailStates';
import { hasValue, needsTodayStatusAttention } from '../../components/appointments/detail/helpers';
import type { AppointmentFormState } from '../../components/appointments/detail/types';
import type { AppointmentDetail, AppointmentListItem, User } from '../../types';
import { isAssignableStaff } from '../../types';
import Modal from '../../components/ui/Modal';
import './appointmentDetail.css';

/** Turns DRF-style error payloads ({field: [msg]}, {detail}) into a readable string. */
const formatApiError = (err: any, fallback: string): string => {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (typeof data === 'string') return data;
  if (data.detail) return String(data.detail);
  const parts = Object.entries(data).map(([key, value]) => {
    const text = Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : JSON.stringify(value);
    return key === 'non_field_errors' ? text : `${key.replace(/_/g, ' ')}: ${text}`;
  });
  return parts.join(' | ') || fallback;
};

const buildFormState = (appointment: AppointmentDetail): AppointmentFormState => ({
  id: appointment.id,
  title: appointment.title || '',
  description: appointment.description || '',
  status: appointment.status || 'scheduled',
  job_type: appointment.job_type || 'consultation',
  source: (appointment.source || appointment.customer_source || '').trim(),
  appointment_date: appointment.appointment_date || '',
  appointment_time: appointment.appointment_time || '',
  end_time: appointment.end_time || '',
  assigned_to: appointment.assigned_to ? String(appointment.assigned_to) : '',
  customer_first_name: (appointment as any).customer_first_name ?? appointment.customer?.first_name ?? '',
  customer_last_name: (appointment as any).customer_last_name ?? appointment.customer?.last_name ?? '',
  customer_phone: (appointment as any).customer_phone ?? appointment.customer?.phone ?? '',
  customer_email: (appointment as any).customer_email ?? appointment.customer?.email ?? '',
  customer_company_name: (appointment as any).customer_company_name ?? appointment.customer?.company_name ?? '',
  location_building: appointment.location?.building_name || '',
  location_unit: appointment.location?.unit_number || '',
  location_full_address: appointment.location?.full_address || '',
  location_instructions: appointment.location?.additional_instructions || '',
});

export default function AppointmentDetailsPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [formState, setFormState] = useState<AppointmentFormState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduleReason, setScheduleReason] = useState('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['appointment-detail', id],
    queryFn: () => appointmentsApi.get(String(id)),
    enabled: Boolean(id),
    retry: false,
    refetchInterval: isEditing ? false : 60000,
  });

  const { data: usersRes } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list(),
  });

  const users: User[] = useMemo(() => {
    const raw = usersRes?.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray((raw as any)?.results)) return (raw as any).results;
    if (Array.isArray((raw as any)?.data)) return (raw as any).data;
    if (Array.isArray(usersRes)) return usersRes as any;
    return [];
  }, [usersRes]);

  const appointment = data?.data as AppointmentDetail | undefined;

  const allowActionWithCurrentEdits = () => {
    if (isEditing && appointment && JSON.stringify(formState) !== JSON.stringify(buildFormState(appointment))) {
      showToast('Save your changes before continuing with this action.', 'info');
      return false;
    }
    return true;
  };

  const openReschedule = () => {
    if (!appointment || !allowActionWithCurrentEdits()) return;
    setScheduleDate(appointment.appointment_date);
    setScheduleTime(appointment.appointment_time.slice(0, 5));
    setScheduleReason('');
    setShowScheduleModal(true);
  };

  const submitReschedule = async () => {
    if (!appointment || !scheduleReason.trim()) return;
    setIsSaving(true);
    try {
      const response = await appointmentsApi.reschedule(appointment.id, {
        appointment_date: scheduleDate, appointment_time: scheduleTime, reschedule_reason: scheduleReason.trim(),
      });
      queryClient.setQueryData(['appointment-detail', String(id)], response);
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['appointments_stats'] });
      setShowScheduleModal(false);
      setIsEditing(false);
      showToast('Appointment rescheduled', 'success');
    } catch (error) {
      showToast(formatApiError(error, 'Could not reschedule appointment'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (appointment) {
      setFormState(buildFormState(appointment));
    }
  }, [appointment]);

  const updateField = <K extends keyof AppointmentFormState>(field: K, value: AppointmentFormState[K]) => {
    setFormState((current) => (current ? { ...current, [field]: value } : current));
  };

  const handleCancel = () => {
    if (appointment) {
      setFormState(buildFormState(appointment));
    }
    setIsEditing(false);
  };

  const handleCancelAppointment = () => {
    if (!appointment || appointment.status === 'cancelled') return;
    if (!allowActionWithCurrentEdits()) return;
    setCancelReason('');
    setShowCancelModal(true);
  };

  const confirmCancelAppointment = async () => {
    if (!appointment) return;
    const reason = cancelReason.trim();
    if (!reason) {
      showToast('Please provide a reason for cancelling.', 'error');
      return;
    }
    try {
      setIsCancelling(true);
      const response = await appointmentsApi.updateStatus(appointment.id, {
        status: 'cancelled',
        cancellation_reason: reason,
      });
      const updated = response.data as AppointmentDetail;
      queryClient.setQueryData(['appointment-detail', String(id)], (previous: any) => ({
        ...(previous || {}),
        data: updated,
      }));
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['appointments_stats'] });
      setShowCancelModal(false);
      showToast('Appointment cancelled', 'success');
    } catch (cancelError: any) {
      showToast(formatApiError(cancelError, 'Failed to cancel appointment'), 'error');
    } finally {
      setIsCancelling(false);
    }
  };

  const isReschedulingEdit = () => {
    if (!appointment || !formState || appointment.status === 'cancelled') return false;
    return (
      formState.appointment_date !== (appointment.appointment_date || '') ||
      formState.appointment_time.slice(0, 5) !== (appointment.appointment_time || '').slice(0, 5) ||
      formState.end_time.slice(0, 5) !== (appointment.end_time || '').slice(0, 5)
    );
  };

  const executeSave = async (rescheduleReasonText?: string) => {
    if (!appointment || !formState) return;

    const customerFirstName = formState.customer_first_name.trim();
    const customerLastName = formState.customer_last_name.trim();
    const customerPhone = formState.customer_phone.trim();

    if (!customerFirstName || !customerLastName || !customerPhone) {
      showToast('Customer first name, last name, and phone are required.', 'error');
      return;
    }

    const rescheduling = isReschedulingEdit();
    if (rescheduling && !rescheduleReasonText) {
      showToast('Please provide a reason for rescheduling.', 'error');
      return;
    }

    try {
      setIsSaving(true);
      const payload = {
        customer: appointment.customer?.id,
        title: formState.title,
        description: formState.description,
        appointment_date: formState.appointment_date,
        appointment_time: formState.appointment_time,
        end_time: formState.end_time || undefined,
        job_type: formState.job_type as any,
        source: formState.source.trim() || undefined,
        customer_source: formState.source.trim() || undefined,
        // Status is system-driven: only flip to 'rescheduled' when date/time changed.
        // Otherwise omit it so an edit never overwrites the current status.
        ...(rescheduling
          ? {
              status: 'rescheduled' as const,
              reschedule_reason: rescheduleReasonText,
              reason: rescheduleReasonText,
            }
          : {}),
        assigned_to: formState.assigned_to ? Number(formState.assigned_to) : undefined,
        assignee: formState.assigned_to ? Number(formState.assigned_to) : undefined,
        assignee_id: formState.assigned_to ? Number(formState.assigned_to) : undefined,
        customer_first_name: customerFirstName,
        customer_last_name: customerLastName,
        customer_phone: customerPhone,
        customer_email: formState.customer_email.trim() || undefined,
        customer_company_name: formState.customer_company_name.trim() || undefined,
        customer_address: formState.location_full_address || undefined,
        location_building: formState.location_building,
        location_unit: formState.location_unit,
        location_full_address: formState.location_full_address,
        location_instructions: formState.location_instructions,
      };

      const response = await appointmentsApi.update(appointment.id, payload);
      const updatedAppointment = response.data as AppointmentDetail;

      queryClient.setQueryData(['appointment-detail', String(id)], (previous: any) => ({
        ...(previous || {}),
        data: updatedAppointment,
      }));
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['appointments_stats'] });

      setFormState(buildFormState(updatedAppointment));
      setShowRescheduleModal(false);
      setIsEditing(false);
      showToast('Appointment updated successfully', 'success');
    } catch (saveError: any) {
      showToast(formatApiError(saveError, 'Failed to update appointment'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    if (!appointment || !formState) return;

    const customerFirstName = formState.customer_first_name.trim();
    const customerLastName = formState.customer_last_name.trim();
    const customerPhone = formState.customer_phone.trim();

    if (!customerFirstName || !customerLastName || !customerPhone) {
      showToast('Customer first name, last name, and phone are required.', 'error');
      return;
    }

    if (isReschedulingEdit()) {
      setRescheduleReason('');
      setShowRescheduleModal(true);
      return;
    }

    await executeSave();
  };

  const confirmRescheduleAppointment = async () => {
    const reason = rescheduleReason.trim();
    if (!reason) {
      showToast('Please provide a reason for rescheduling.', 'error');
      return;
    }
    await executeSave(reason);
  };

  /* ── Presentation-only state ──────────────────────────────────────── */
  const original = useMemo(() => (appointment ? buildFormState(appointment) : null), [appointment]);
  const ready = Boolean(appointment && formState);

  // Entrance animation plays once on first load, then the class is removed.
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setEntering(false), 1100);
    return () => clearTimeout(timer);
  }, [ready]);

  // The aside is only sticky when it fits in the viewport.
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
  }, [ready, isEditing]);

  if (isLoading) {
    return <DetailSkeleton />;
  }

  if (isError || !appointment || !formState || !original) {
    return (
      <DetailError
        message={(error as Error)?.message || 'The appointment could not be found or the API is unavailable.'}
        onBack={() => navigate('/appointments')}
      />
    );
  }

  const staffOptions = (Array.isArray(users) ? users.filter(isAssignableStaff) : []).map((user) => ({
    value: String(user.id),
    name: user.full_name,
    email: user.email,
    role: typeof user.role === 'object' ? user.role?.name : undefined,
  }));

  const showAddress =
    isEditing ||
    hasValue(formState.location_building) ||
    hasValue(formState.location_unit) ||
    hasValue(formState.location_full_address);
  const showAssignee = isEditing || hasValue(formState.assigned_to);
  const showNotes = isEditing || hasValue(formState.description);
  const cardProps = { form: formState, original, isEditing, updateField };

  return (
    <div className={`ad-page ${entering ? 'is-entering' : ''}`}>
      <DetailHeader
        appointmentId={appointment.id}
        title={isEditing ? 'Edit Appointment' : formState.title || 'Appointment Details'}
        isEditing={isEditing}
        isCancelled={appointment.status === 'cancelled'}
        isCancelling={isCancelling}
        onBack={() => navigate('/appointments')}
        onCancelAppointment={handleCancelAppointment}
        onReschedule={openReschedule}
        canCreateQuotation={!(appointment.has_quotation ?? appointment.status === 'quoted')}
        onCreateQuotation={() => { if (allowActionWithCurrentEdits()) navigate(`/quotations/create?appointment=${appointment.id}`); }}
        isBusy={isSaving}
        onEdit={() => setIsEditing(true)}
      />

      <StatusStrip
        status={appointment.status}
        jobType={isEditing ? formState.job_type : appointment.job_type}
        source={formState.source}
        appointmentDate={appointment.appointment_date}
        updatedAt={appointment.updated_at}
        updatedLabel={new Date(appointment.updated_at).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })}
      />

      <div className="ad-grid">
        <div className="ad-main">
          <div className="ad-slot-overview ad-reveal" style={{ '--i': 2 } as React.CSSProperties}>
            <OverviewCard {...cardProps} status={appointment.status} />
          </div>
          {showAddress && (
            <div className="ad-slot-address ad-reveal" style={{ '--i': 3 } as React.CSSProperties}>
              <AddressCard {...cardProps} />
            </div>
          )}
          {showNotes && (
            <div className="ad-slot-notes ad-reveal" style={{ '--i': 4 } as React.CSSProperties}>
              <NotesCard {...cardProps} />
            </div>
          )}
          <AppointmentQuotationsCard appointmentId={appointment.id} allowCreate={appointment.status !== 'cancelled' && (!isEditing || JSON.stringify(formState) === JSON.stringify(buildFormState(appointment)))} />
          {!!appointment.reschedule_history?.length && <section className="ad-card p-5" aria-label="Rescheduling history">
            <h2 className="font-semibold mb-3">Rescheduling history</h2>
            {appointment.reschedule_history.map((entry) => <div key={entry.id} className="mb-4 text-sm">
              <p className="font-medium">{entry.reason}</p>
              <p>{entry.previous_date} {entry.previous_time.slice(0, 5)} → {entry.new_date} {entry.new_time.slice(0, 5)}</p>
              <p className="text-slate-500">{entry.user_name || 'User'} · {new Date(entry.created_at).toLocaleString()}</p>
            </div>)}
          </section>}
        </div>

        <div className="ad-aside" ref={asideRef} data-sticky={asideSticky}>
          <div className="ad-slot-customer ad-reveal" style={{ '--i': 2 } as React.CSSProperties}>
            <CustomerCard {...cardProps} customerId={appointment.customer?.id} />
          </div>
          {showAssignee && (
            <div className="ad-slot-assignee ad-reveal" style={{ '--i': 3 } as React.CSSProperties}>
              <AssigneeCard
                isEditing={isEditing}
                assignedTo={formState.assigned_to}
                originalAssignedTo={original.assigned_to}
                users={users as any}
                fallbackName={
                  (appointment as any).assigned_to_name ?? (appointment as any).assignee_name ?? undefined
                }
                fallbackEmail={
                  (appointment as any).assigned_to_username ?? (appointment as any).assignee_username ?? undefined
                }
                showAttentionDot={needsTodayStatusAttention(appointment)}
                options={staffOptions}
                onChange={(value) => updateField('assigned_to', value)}
              />
            </div>
          )}
        </div>
      </div>

      {isEditing && <EditBar isSaving={isSaving} onCancel={handleCancel} onSave={handleSave} />}

      <RescheduleAppointmentModal open={showScheduleModal} onClose={() => !isSaving && setShowScheduleModal(false)}
        appointment={appointment ? { ...appointment, customer: appointment.customer?.id ?? 0,
          customer_name: appointment.customer?.full_name || '', customer_phone: appointment.customer?.phone || '',
          location_full_address: appointment.location?.full_address || '',
        } as AppointmentListItem : null}
        date={scheduleDate} time={scheduleTime} reason={scheduleReason} isSubmitting={isSaving}
        onDateChange={setScheduleDate} onTimeChange={setScheduleTime} onReasonChange={setScheduleReason} onReschedule={submitReschedule} />

      <Modal
        open={showCancelModal}
        onClose={() => !isCancelling && setShowCancelModal(false)}
        title="Cancel Appointment"
      >
        <div className="space-y-4">
          <p className="text-gray-600">Please tell us why this appointment is being cancelled.</p>
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={4}
            maxLength={500}
            placeholder="Reason for cancellation"
            aria-label="Cancellation reason"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <div className="flex gap-3 justify-end">
            <button
              type="button"
              onClick={() => setShowCancelModal(false)}
              disabled={isCancelling}
              className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300"
            >
              Keep Appointment
            </button>
            <button
              type="button"
              onClick={confirmCancelAppointment}
              disabled={isCancelling || !cancelReason.trim()}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60"
            >
              {isCancelling ? 'Cancelling...' : 'Cancel Appointment'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={showRescheduleModal}
        onClose={() => !isSaving && setShowRescheduleModal(false)}
        title="Reschedule Appointment"
      >
        <div className="space-y-4">
          <p className="text-gray-600">Please tell us why this appointment is being rescheduled.</p>
          <textarea
            value={rescheduleReason}
            onChange={(e) => setRescheduleReason(e.target.value)}
            rows={4}
            maxLength={500}
            placeholder="Reason for rescheduling"
            aria-label="Reschedule reason"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <div className="flex gap-3 justify-end">
            <button
              type="button"
              onClick={() => setShowRescheduleModal(false)}
              disabled={isSaving}
              className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300"
            >
              Keep Current Schedule
            </button>
            <button
              type="button"
              onClick={confirmRescheduleAppointment}
              disabled={isSaving || !rescheduleReason.trim()}
              className="px-4 py-2 bg-[#2F5D8F] text-white rounded-lg hover:bg-[#2A5483] disabled:opacity-60"
            >
              {isSaving ? 'Rescheduling...' : 'Reschedule Appointment'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
