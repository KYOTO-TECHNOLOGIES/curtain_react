import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  ChevronRight,
  Home,
  Info,
  Layers3,
  Loader2,
  Plus,
  Trash2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { SelectMenu } from '../../components/ui/SelectMenu';
import { normalizeFeatures } from '../../lib/catalogHelpers';
import { appointmentsApi } from '../../api/appointments';
import {
  catalogApi,
  type FabricType,
  type CatalogModel,
  type CatalogItem,
  type MotorType,
  type WorkType,
  type ChargeTemplate,
} from '../../api/catalog';
import { quotationsApi } from '../../api/quotations';
import { useToast } from '../../components/ui/Toast';
import { DatePicker } from '../../components/ui/DatePicker';
import { AppointmentPicker } from '../../components/quotations/AppointmentPicker';
import BuilderSurfaceCard from './components/BuilderSurfaceCard';
import {
  BuilderProgress,
  CustomerSummary,
  QuotationSummaryCard,
  QuotationTypeCards,
  StickyActionBar,
  type SummaryLine,
} from './components/QuotationBuilderComponents';
import AddAreaModal from './components/AddAreaModal';
import AddSurfaceModal from './components/AddSurfaceModal';
import {
  AREA_TYPE_SUGGESTIONS,
  DEFAULT_OPENING_DIRECTION,
  DEFAULT_SURFACE_TYPE,
  normalizeOpeningDirectionForApi,
  normalizeSurfaceTypeForApi,
  useSurfaceTypes,
} from './hooks/useSurfaceTypes';
import QuotationHeader from './components/QuotationHeader';
import { VAT_RATE, formatAED, resolveOtherCharges, toNum } from './utils/pricing';
import './QuotationBuilderPage.css';

import type { SurfaceSpec } from '../../api/quotations';
import type { AppointmentDetail, AppointmentListItem } from '../../types';

interface BuilderSurface {
  tempId: string;
  surface_name: string;
  surface_type: string;
  width_cm: number;
  height_cm: number;
  opening_direction: string;
  special_requirements?: string;
  sort_order: number;
  spec: SurfaceSpec;
}

interface BuilderArea {
  tempId: string;
  area_type: string;
  display_name: string;
  sort_order: number;
  surfaces: BuilderSurface[];
}

function capitalizeDisplay(value: string) {
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;
}

function getValidityMessage(value: string) {
  if (!value) return null;
  const target = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysRemaining = Math.ceil((target.getTime() - today.getTime()) / 86400000);

  if (daysRemaining < 0) return { text: 'Date has passed', variant: 'expired' };
  if (daysRemaining <= 7) return { text: `Expires in ${daysRemaining} days`, variant: 'warn' };
  return { text: `Valid for ${daysRemaining} days`, variant: 'ok' };
}

export default function QuotationBuilderPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const appointmentParam = searchParams.get('appointment') || '';
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>(appointmentParam);

  useEffect(() => {
    const param = searchParams.get('appointment');
    if (param && param !== selectedAppointmentId) {
      setSelectedAppointmentId(param);
    }
  }, [searchParams]);

  const [quotationSettings, setQuotationSettings] = useState({
    quote_type: 'b2c' as 'b2c' | 'b2b',
    work_type: 1,
    valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0],
    discount_percentage: 0,
  });
  const [discountInput, setDiscountInput] = useState('0');

  const [areas, setAreas] = useState<BuilderArea[]>([]);
  const [expandedAreaId, setExpandedAreaId] = useState<string | null>(null);
  const [showAddAreaModal, setShowAddAreaModal] = useState(false);
  const [showAddSurfaceModal, setShowAddSurfaceModal] = useState(false);
  const [selectedAreaForSurface, setSelectedAreaForSurface] = useState<string | null>(null);
  const [newAreaData, setNewAreaData] = useState({ type: '', display_name: '' });
  const [newSurfaceData, setNewSurfaceData] = useState({
    surface_name: '',
    surface_type: DEFAULT_SURFACE_TYPE,
    width_cm: '',
    height_cm: '',
    opening_direction: DEFAULT_OPENING_DIRECTION,
    special_requirements: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [surfaceFieldErrors, setSurfaceFieldErrors] = useState<Record<string, Record<string, string>>>({});
  const [configurationError, setConfigurationError] = useState<string | null>(null);

  // Fetch Data - load appointments so selected appointment is available in picker
  const { data: appointmentsRes, isLoading: appointmentsLoading } = useQuery({
    queryKey: ['appointments'],
    queryFn: () => appointmentsApi.list(),
  });

  const { data: selectedAppointmentRes, isLoading: selectedAppointmentLoading } = useQuery({
    queryKey: ['appointment', selectedAppointmentId],
    queryFn: () => appointmentsApi.get(selectedAppointmentId),
    enabled: !!selectedAppointmentId,
  });

  const { data: workTypesRes } = useQuery({
    queryKey: ['work_types'],
    queryFn: () => catalogApi.workTypes(),
  });

  const { data: fabricTypesRes } = useQuery({
    queryKey: ['fabric_types'],
    queryFn: () => catalogApi.fabricTypes(),
  });

  const { data: modelsRes } = useQuery({
    queryKey: ['models'],
    queryFn: () => catalogApi.models(),
  });

  const { data: itemsRes } = useQuery({
    queryKey: ['items'],
    queryFn: () => catalogApi.items(),
  });

  const { data: quotationsRes } = useQuery({
    queryKey: ['quotations', 'for-duplicate-check'],
    queryFn: () => quotationsApi.list(),
  });
  const surfaceTypes = useSurfaceTypes();

  const toArray = <T,>(res: any): T[] => {
    const d = res?.data;
    if (Array.isArray(d)) return d;
    if (Array.isArray(d?.results)) return d.results;
    if (Array.isArray(res)) return res;
    return [];
  };

  const allFabricTypes = toArray<FabricType>(fabricTypesRes);
  const models = toArray<CatalogModel>(modelsRes);
  const items = toArray<CatalogItem>(itemsRes);
  const workTypes = toArray<WorkType>(workTypesRes);
  const selectedWorkType = workTypes.find((workType) => workType.id === quotationSettings.work_type) || workTypes[0];
  const activeWorkTypeId = selectedWorkType?.id ?? quotationSettings.work_type;

  const { data: motorsRes } = useQuery({
    queryKey: ['motors', activeWorkTypeId],
    queryFn: () => catalogApi.motors({ work_type: activeWorkTypeId }),
    enabled: !!activeWorkTypeId,
  });

  const { data: chargesRes } = useQuery({
    queryKey: ['charges', activeWorkTypeId],
    queryFn: () => catalogApi.charges({ work_type: activeWorkTypeId }),
    enabled: !!activeWorkTypeId,
  });

  const motors = toArray<MotorType>(motorsRes);
  const includedCharges = toArray<ChargeTemplate>(chargesRes);
  const getFabricWorkTypeId = (ft: FabricType): number => {
    const raw = typeof ft.work_type === 'object' && ft.work_type !== null
      ? (ft.work_type as any).id
      : ft.work_type;
    return Number(raw) || 0;
  };
  const fabricTypes = selectedWorkType
    ? allFabricTypes.filter((ft) => getFabricWorkTypeId(ft) === Number(selectedWorkType.id))
    : allFabricTypes;
  const workTypeFeatures = selectedWorkType ? normalizeFeatures(selectedWorkType.features) : undefined;
  const isB2B = quotationSettings.quote_type === 'b2b';
  const alexaChargeTemplate = includedCharges.find((charge) => charge.kind === 'alexa');
  const pelmetChargeTemplate = includedCharges.find((charge) => charge.kind === 'pelmet');

  const quotedAppointmentIds = useMemo(() => {
    const ids = new Set<string>();
    toArray<any>(quotationsRes).forEach((q) => {
      if (q?.status === 'cancelled') return;
      const apptId = q?.appointment_id ?? q?.appointment;
      if (apptId !== undefined && apptId !== null && apptId !== '') ids.add(String(apptId));
    });
    return ids;
  }, [quotationsRes]);
  const isAppointmentQuoted = (a?: { id: number | string; status?: string; has_quotation?: boolean; quotation_id?: number | string | null } | null) =>
    !!a && (!!a.has_quotation || !!a.quotation_id || a.status === 'quoted' || quotedAppointmentIds.has(String(a.id)));

  const fetchedAppointments: AppointmentListItem[] = toArray<AppointmentListItem>(appointmentsRes);
  const selectedAppointment: AppointmentDetail | null = selectedAppointmentRes?.data || null;

  const appointments: AppointmentListItem[] = useMemo(() => {
    if (!selectedAppointment) return fetchedAppointments;
    const exists = fetchedAppointments.some((a) => String(a.id) === String(selectedAppointment.id));
    if (exists) return fetchedAppointments;
    const synthItem: AppointmentListItem = {
      id: selectedAppointment.id,
      customer: selectedAppointment.customer?.id ?? 0,
      customer_name: selectedAppointment.customer?.full_name || `${selectedAppointment.customer?.first_name || ''} ${selectedAppointment.customer?.last_name || ''}`.trim(),
      customer_phone: selectedAppointment.customer?.phone || '',
      title: selectedAppointment.title,
      description: selectedAppointment.description,
      appointment_date: selectedAppointment.appointment_date,
      appointment_time: selectedAppointment.appointment_time,
      end_time: selectedAppointment.end_time,
      job_type: selectedAppointment.job_type,
      status: selectedAppointment.status,
      assigned_to: selectedAppointment.assigned_to,
      assigned_to_name: selectedAppointment.assignee_name || selectedAppointment.assigned_to_name,
      assigned_to_username: selectedAppointment.assignee_username || selectedAppointment.assigned_to_username,
      location_building: selectedAppointment.location?.building_name || '',
      location_unit: selectedAppointment.location?.unit_number || '',
      location_full_address: selectedAppointment.location?.full_address || '',
      created_at: selectedAppointment.created_at,
      updated_at: selectedAppointment.updated_at,
    };
    return [synthItem, ...fetchedAppointments];
  }, [fetchedAppointments, selectedAppointment]);

  const selectedAppointmentSummary = appointments.find(
    (appointment) => String(appointment.id) === selectedAppointmentId
  );
  const selectableAppointments = appointments.filter(
    (appointment) => appointment.status !== 'cancelled' && !isAppointmentQuoted(appointment)
  );
  const selectedAlreadyQuoted =
    !!selectedAppointmentId && (isAppointmentQuoted(selectedAppointment) || isAppointmentQuoted(selectedAppointmentSummary));
  const pickerAppointments = appointments.filter(
    (appointment) => String(appointment.id) === selectedAppointmentId || selectableAppointments.includes(appointment)
  );
  const selectedCustomerId = selectedAppointment?.customer?.id ?? selectedAppointmentSummary?.customer;
  const selectedCustomerName =
    selectedAppointment?.customer?.full_name || selectedAppointmentSummary?.customer_name || '';
  const selectedCustomerEmail = selectedAppointment?.customer?.email || '';
  const selectedCustomerPhone =
    selectedAppointment?.customer?.phone || selectedAppointmentSummary?.customer_phone || '';
  const validityMessage = getValidityMessage(quotationSettings.valid_until);
  const surfaceCount = areas.reduce((count, area) => count + area.surfaces.length, 0);

  const handleAddArea = () => {
    if (!newAreaData.type || !newAreaData.display_name) {
      showToast('Area type and name are required', 'error');
      return;
    }

    const newArea: BuilderArea = {
      tempId: Date.now().toString(),
      area_type: newAreaData.type,
      display_name: newAreaData.display_name,
      sort_order: areas.length,
      surfaces: [],
    };

    setAreas([...areas, newArea]);
    setExpandedAreaId(newArea.tempId);
    setNewAreaData({ type: '', display_name: '' });
    setShowAddAreaModal(false);
    showToast('Area added successfully', 'success');
  };

  const handleDeleteArea = (tempId: string) => {
    setAreas(areas.filter((a) => a.tempId !== tempId));
    showToast('Area removed', 'success');
  };

  const handleAddSurface = () => {
    if (!selectedAreaForSurface) return;
    if (!newSurfaceData.surface_name || !newSurfaceData.width_cm || !newSurfaceData.height_cm) {
      showToast('Surface name and dimensions are required', 'error');
      return;
    }

    const defaultFabricId = fabricTypes[0]?.id || 0;
    const defaultModels = models.filter(
      (m: any) => Number(m.fabric_type?.id ?? m.fabric_type ?? m.fabric_type_id ?? 0) === Number(defaultFabricId)
    );
    const defaultModelId = defaultModels[0]?.id || 0;
    const defaultItems = items.filter(
      (i: any) => Number(i.model?.id ?? i.model ?? i.model_id ?? 0) === Number(defaultModelId)
    );
    const defaultItem = defaultItems[0] as any;
    const newSurface: BuilderSurface = {
      tempId: Date.now().toString(),
      surface_name: newSurfaceData.surface_name,
      surface_type: newSurfaceData.surface_type,
      width_cm: parseFloat(newSurfaceData.width_cm),
      height_cm: parseFloat(newSurfaceData.height_cm),
      opening_direction: newSurfaceData.opening_direction,
      special_requirements: newSurfaceData.special_requirements,
      sort_order: 0,
      spec: {
        fabric_type: defaultFabricId,
        model: defaultModelId,
        catalog_item: defaultItem?.id || 0,
        fabric_code: defaultItem?.code || '',
        unit_price_per_m2: defaultItem?.price_per_unit || defaultItem?.unit_price_per_m2 || '0',
        motor_control_type: 'manual',
        motor_type: null,
        motor_price_per_unit: '0',
        motor_quantity: 1,
        smart_integration: false,
        alexa_quantity: 0,
        alexa_unit_price: '0',
        pelmet_enabled: false,
        pelmet_width_cm: '0',
        pelmet_price_per_metre: '0',
        addon_label: '',
        addon_amount: '0',
        other_charges: [],
      },
    };

    setAreas(
      areas.map((a) =>
        a.tempId === selectedAreaForSurface
          ? { ...a, surfaces: [...a.surfaces, newSurface] }
          : a
      )
    );

    setNewSurfaceData({
      surface_name: '',
      surface_type: DEFAULT_SURFACE_TYPE,
      width_cm: '',
      height_cm: '',
      opening_direction: DEFAULT_OPENING_DIRECTION,
      special_requirements: '',
    });
    setShowAddSurfaceModal(false);
    setSelectedAreaForSurface(null);
    showToast('Surface added successfully', 'success');
  };

  const handleDeleteSurface = (areaId: string, surfaceTempId: string) => {
    setAreas(
      areas.map((a) =>
        a.tempId === areaId
          ? { ...a, surfaces: a.surfaces.filter((s) => s.tempId !== surfaceTempId) }
          : a
      )
    );
    showToast('Surface removed', 'success');
  };

  const handleUpdateSurfaceSpec = (
    areaId: string,
    surfaceId: string,
    specUpdates: Partial<SurfaceSpec>
  ) => {
    setAreas(
      areas.map((a) =>
        a.tempId === areaId
          ? {
            ...a,
            surfaces: a.surfaces.map((s) =>
              s.tempId === surfaceId
                ? { ...s, spec: { ...s.spec, ...specUpdates } }
                : s
            ),
          }
          : a
      )
    );
  };

  const handleUpdateSurface = (
    areaId: string,
    surfaceId: string,
    updates: Partial<BuilderSurface>
  ) => {
    setAreas(
      areas.map((a) =>
        a.tempId === areaId
          ? {
            ...a,
            surfaces: a.surfaces.map((s) =>
              s.tempId === surfaceId
                ? { ...s, ...updates }
                : s
            ),
          }
          : a
      )
    );
  };

  /** B2C quotations always use catalog rates, so drop any custom B2B prices. */
  const resetPricesToCatalog = (list: BuilderArea[]): BuilderArea[] =>
    list.map((area) => ({
      ...area,
      surfaces: area.surfaces.map((surface) => {
        const spec = surface.spec;
        const item = items.find((i) => Number(i.id) === Number(spec.catalog_item));
        const motor = spec.motor_type ? motors.find((m) => m.id === spec.motor_type) : null;
        const areaM2 = (surface.width_cm * surface.height_cm) / 10000;
        const motorQty = Math.max(1, Number(spec.motor_quantity) || 1);
        return {
          ...surface,
          spec: {
            ...spec,
            unit_price_per_m2: item ? String(item.price_per_unit ?? '0') : spec.unit_price_per_m2,
            motor_price_per_unit: motor
              ? (areaM2 * toNum(motor.price_per_m2) * motorQty).toFixed(2)
              : spec.motor_price_per_unit,
            alexa_unit_price:
              spec.smart_integration && alexaChargeTemplate ? alexaChargeTemplate.price : spec.alexa_unit_price,
            pelmet_price_per_metre:
              spec.pelmet_enabled && pelmetChargeTemplate ? pelmetChargeTemplate.price : spec.pelmet_price_per_metre,
            other_charges: (spec.other_charges || []).map(({ id, name, quantity }) => ({
              id,
              name,
              quantity: quantity ?? 1,
            })),
          },
        };
      }),
    }));

  const handleWorkTypeChange = (nextWorkTypeId: number) => {
    const nextWorkType = workTypes.find((wt) => wt.id === nextWorkTypeId);
    const nextFeatures = nextWorkType ? normalizeFeatures(nextWorkType.features) : undefined;
    const nextFabricTypes = allFabricTypes.filter(
      (ft) => getFabricWorkTypeId(ft) === Number(nextWorkTypeId)
    );
    const defaultFabricId = nextFabricTypes[0]?.id || 0;
    const defaultModels = models.filter(
      (m: any) => Number(m.fabric_type?.id ?? m.fabric_type ?? m.fabric_type_id ?? 0) === Number(defaultFabricId)
    );
    const defaultModelId = defaultModels[0]?.id || 0;
    const defaultItems = items.filter(
      (i: any) => Number(i.model?.id ?? i.model ?? i.model_id ?? 0) === Number(defaultModelId)
    );
    const defaultItem = defaultItems[0] as any;

    setQuotationSettings((prev) => ({ ...prev, work_type: nextWorkTypeId }));
    setSurfaceFieldErrors({});
    setConfigurationError(null);

    setAreas((prevAreas) =>
      prevAreas.map((area) => ({
        ...area,
        surfaces: area.surfaces.map((surface) => {
          const allowMotorNext = nextFeatures ? nextFeatures.motor : true;
          const allowChargesNext = nextFeatures ? nextFeatures.charges : true;
          const allowPelmetNext = nextFeatures ? nextFeatures.pelmet : true;
          const allowDrawNext = nextFeatures ? nextFeatures.draw : true;

          const currentFabricValid = nextFabricTypes.some(
            (ft) => Number(ft.id) === Number(surface.spec.fabric_type)
          );
          const nextSpec: SurfaceSpec & { motor_quantity?: number } = {
            ...surface.spec,
            ...(currentFabricValid
              ? {}
              : {
                  fabric_type: defaultFabricId,
                  model: defaultModelId,
                  catalog_item: defaultItem?.id || 0,
                  unit_price_per_m2: defaultItem?.price_per_unit || defaultItem?.unit_price_per_m2 || '0',
                }),
          };

          if (!allowMotorNext) {
            nextSpec.motor_control_type = 'manual';
            nextSpec.motor_type = null;
            nextSpec.motor_price_per_unit = '0';
            nextSpec.motor_quantity = 1;
            nextSpec.smart_integration = false;
            nextSpec.alexa_quantity = 0;
          }
          if (!allowChargesNext) {
            nextSpec.smart_integration = false;
            nextSpec.alexa_quantity = 0;
            nextSpec.other_charges = [];
            nextSpec.addon_label = '';
            nextSpec.addon_amount = '0';
          }
          if (!allowPelmetNext) {
            nextSpec.pelmet_enabled = false;
          }

          return {
            ...surface,
            opening_direction: allowDrawNext ? surface.opening_direction : 'one_way',
            spec: nextSpec,
          };
        }),
      }))
    );
  };

  const handleQuoteTypeChange = (quote_type: 'b2c' | 'b2b') => {
    if (quote_type === quotationSettings.quote_type) return;
    setQuotationSettings({ ...quotationSettings, quote_type });
    if (quote_type === 'b2c' && surfaceCount > 0) {
      setAreas((current) => resetPricesToCatalog(current));
      showToast('Switched to B2C — prices reset to catalog rates', 'success');
    } else if (quote_type === 'b2b' && surfaceCount > 0) {
      showToast('B2B pricing enabled — prices are now editable', 'success');
    }
  };

  const discountRaw = discountInput.trim();
  const discountParsed = discountRaw === '' ? 0 : Number(discountRaw);
  const discountError =
    !Number.isFinite(discountParsed)
      ? 'Enter a valid discount percentage'
      : discountParsed < 0 || discountParsed > 100
        ? 'Discount must be between 0 and 100%'
        : null;

  const handleDiscountChange = (raw: string) => {
    setDiscountInput(raw);
    const n = raw.trim() === '' ? 0 : Number(raw);
    if (Number.isFinite(n) && n >= 0 && n <= 100) {
      setQuotationSettings((prev) => ({ ...prev, discount_percentage: Math.round(n * 100) / 100 }));
    }
  };

  const handleDiscountBlur = () => {
    if (discountError) return;
    setDiscountInput(String(quotationSettings.discount_percentage));
  };

  const handleSaveQuotation = async () => {
    if (!selectedAppointmentId) {
      showToast('Please select an appointment', 'error');
      return;
    }

    if (discountError) {
      showToast(discountError, 'error');
      return;
    }

    if (selectedAlreadyQuoted) {
      showToast('A quotation already exists for this appointment', 'error');
      return;
    }

    if (!selectedCustomerId) {
      showToast('Unable to load the selected customer details', 'error');
      return;
    }

    if (areas.length === 0) {
      showToast('Please add at least one area', 'error');
      return;
    }

    const hasEmptySurfaces = areas.some((a) => a.surfaces.length === 0);
    if (hasEmptySurfaces) {
      showToast('All areas must have at least one surface', 'error');
      return;
    }

    setIsSaving(true);
    setSurfaceFieldErrors({});
    setConfigurationError(null);
    try {
      const payload = {
        customer: selectedCustomerId,
        appointment: selectedAppointment?.id ?? selectedAppointmentId,
        status: 'draft',
        quote_type: quotationSettings.quote_type,
        work_type: activeWorkTypeId,
        valid_until: quotationSettings.valid_until,
        discount_percentage: quotationSettings.discount_percentage,
        areas_data: areas.map((area) => ({
          area_type: area.area_type,
          display_name: area.display_name,
          sort_order: area.sort_order,
          surfaces: area.surfaces.map((surface) => {
            const spec = { ...surface.spec } as SurfaceSpec & { motor_quantity?: number };
            const allowMotor = workTypeFeatures?.motor !== false;
            const allowCharges = workTypeFeatures?.charges !== false;
            const allowPelmet = workTypeFeatures?.pelmet !== false;
            const allowDraw = workTypeFeatures?.draw !== false;

            if (!allowMotor) {
              spec.motor_control_type = 'manual';
              spec.motor_type = null;
              spec.motor_price_per_unit = '0';
              spec.motor_quantity = 1;
              spec.smart_integration = false;
              spec.alexa_quantity = 0;
            }
            const motorQty = Math.max(1, Number(spec.motor_quantity) || 1);
            if (allowMotor && spec.motor_control_type === 'motorized' && spec.motor_type && !isB2B) {
              const motor = motors.find((m) => m.id === spec.motor_type);
              if (motor) {
                const areaM2 = (surface.width_cm * surface.height_cm) / 10000;
                spec.motor_price_per_unit = (areaM2 * toNum(motor.price_per_m2) * motorQty).toFixed(2);
              }
            }
            delete spec.motor_quantity; // UI-only; already folded into motor_price_per_unit
            // UI-only other charges are folded into the add-on fields the API stores
            const otherCharges = allowCharges
              ? resolveOtherCharges(
                  surface.spec,
                  includedCharges,
                  surface.width_cm,
                  surface.height_cm,
                  isB2B
                )
              : [];
            delete spec.other_charges;
            if (!allowCharges) {
              spec.addon_label = '';
              spec.addon_amount = '0.00';
              spec.smart_integration = false;
              spec.alexa_quantity = 0;
            } else if (otherCharges.length > 0) {
              const otherTotal = otherCharges.reduce((sum, charge) => sum + charge.amount, 0);
              spec.addon_amount = (toNum(spec.addon_amount) + otherTotal).toFixed(2);
              const chargeLabels = otherCharges.map((charge) =>
                charge.quantity > 1 ? `${charge.name} (×${charge.quantity})` : charge.name
              );
              spec.addon_label = [...chargeLabels, spec.addon_label]
                .filter(Boolean)
                .join(', ')
                .slice(0, 255);
            } else {
              spec.addon_amount = toNum(spec.addon_amount).toFixed(2);
            }
            if (!allowPelmet) {
              spec.pelmet_enabled = false;
            }
            if (spec.motor_control_type !== 'motorized') {
              spec.smart_integration = false;
              spec.alexa_quantity = 0;
            }
            const alexaCharge = includedCharges.find((charge) => charge.kind === 'alexa');
            const pelmetCharge = includedCharges.find((charge) => charge.kind === 'pelmet');
            if (spec.smart_integration && alexaCharge && (!spec.alexa_unit_price || spec.alexa_unit_price === '0')) {
              spec.alexa_unit_price = alexaCharge.price;
            }
            if (spec.pelmet_enabled && pelmetCharge && (!spec.pelmet_price_per_metre || spec.pelmet_price_per_metre === '0')) {
              spec.pelmet_price_per_metre = pelmetCharge.price;
            }
            return {
              surface_name: surface.surface_name,
              surface_type: normalizeSurfaceTypeForApi(surface.surface_type),
              width_cm: surface.width_cm,
              height_cm: surface.height_cm,
              opening_direction: allowDraw ? normalizeOpeningDirectionForApi(surface.opening_direction) : 'one_way',
              special_requirements: surface.special_requirements,
              sort_order: surface.sort_order,
              spec,
            };
          }),
        })),
      };

      const res = await quotationsApi.create(payload);

      if (selectedAppointmentId) {
        if (selectedAppointment?.status !== 'cancelled') {
          try {
            await appointmentsApi.update(selectedAppointmentId, { status: 'quoted' as any });
          } catch {
            try {
              await appointmentsApi.updateStatus(selectedAppointmentId, { status: 'quoted' });
            } catch (statusErr) {
              console.warn('Could not auto-update appointment status to quoted:', statusErr);
            }
          }
        }
        queryClient.invalidateQueries({ queryKey: ['appointments'] });
        queryClient.invalidateQueries({ queryKey: ['appointments_stats'] });
        queryClient.invalidateQueries({ queryKey: ['appointment-detail', String(selectedAppointmentId)] });
      }

      showToast('Quotation created successfully', 'success');
      navigate(`/quotations/${res.data.id}`);
    } catch (err: any) {
      const data = err?.response?.data;
      const mappedSurfaceErrors: Record<string, Record<string, string>> = {};
      let unmappedError = '';

      if (data && typeof data === 'object') {
        if (Array.isArray(data.areas_data)) {
          data.areas_data.forEach((areaErr: any, aIdx: number) => {
            if (areaErr?.surfaces && Array.isArray(areaErr.surfaces)) {
              const areaObj = areas[aIdx];
              areaErr.surfaces.forEach((surfErr: any, sIdx: number) => {
                const surfaceObj = areaObj?.surfaces?.[sIdx];
                if (surfaceObj && surfErr) {
                  const errorsForSurface: Record<string, string> = {};
                  if (surfErr.surface_type) {
                    errorsForSurface.surface_type = Array.isArray(surfErr.surface_type) ? surfErr.surface_type.join(' ') : String(surfErr.surface_type);
                  }
                  if (surfErr.opening_direction) {
                    errorsForSurface.opening_direction = Array.isArray(surfErr.opening_direction) ? surfErr.opening_direction.join(' ') : String(surfErr.opening_direction);
                  }
                  if (surfErr.spec && typeof surfErr.spec === 'object') {
                    Object.entries(surfErr.spec).forEach(([k, v]) => {
                      errorsForSurface[k] = Array.isArray(v) ? (v as string[]).join(' ') : String(v);
                    });
                  }
                  mappedSurfaceErrors[surfaceObj.tempId] = errorsForSurface;
                }
              });
            }
          });
        }

        if (data.detail) {
          unmappedError = String(data.detail);
        } else if (data.non_field_errors) {
          unmappedError = Array.isArray(data.non_field_errors) ? data.non_field_errors.join(' ') : String(data.non_field_errors);
        } else if (Object.keys(mappedSurfaceErrors).length === 0) {
          unmappedError = typeof data === 'string' ? data : JSON.stringify(data);
        }
      } else {
        unmappedError = err?.message || 'Failed to create quotation';
      }

      setSurfaceFieldErrors(mappedSurfaceErrors);
      setConfigurationError(unmappedError || null);
      showToast(unmappedError || 'Validation error on one or more surfaces. Please review the highlighted fields.', 'error');
      console.error('Quotation creation error:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const calculateSurfaceTotal = (spec: SurfaceSpec, widthCm: number, heightCm: number) => {
    const areaM2 = (widthCm * heightCm) / 10000;
    const pricingUnit = selectedWorkType?.pricing_unit;
    const allowMotor = workTypeFeatures?.motor !== false;
    const allowCharges = workTypeFeatures?.charges !== false;
    const allowPelmet = workTypeFeatures?.pelmet !== false;
    const quantity = pricingUnit === 'flat' ? 1 : pricingUnit === 'm' ? widthCm / 100 : areaM2;
    const fabricTotal = toNum(spec.unit_price_per_m2) * quantity;
    const controlTemplate = allowCharges
      ? includedCharges.find((charge) =>
          charge.kind === (allowMotor && spec.motor_control_type === 'motorized' ? 'motorized' : 'manual')
        )
      : undefined;
    const controlPrice = parseFloat(String(controlTemplate?.price ?? 0)) || 0;
    const controlTotal = !controlTemplate
      ? 0
      : controlTemplate.unit === 'flat'
        ? controlPrice
        : controlTemplate.unit === 'm'
          ? controlPrice * (widthCm / 100)
          : controlPrice * areaM2;
    const motorTotal =
      allowMotor && spec.motor_control_type === 'motorized'
        ? toNum(spec.motor_price_per_unit) > 0
          ? toNum(spec.motor_price_per_unit)
          : (() => {
            const motor = motors.find((m) => m.id === spec.motor_type);
            const motorQty = Math.max(1, Number(spec.motor_quantity) || 1);
            return motor ? areaM2 * toNum(motor.price_per_m2) * motorQty : 0;
          })()
        : 0;
    const alexaTotal =
      allowCharges && allowMotor && spec.motor_control_type === 'motorized' && spec.smart_integration
        ? toNum(spec.alexa_unit_price) * toNum(spec.alexa_quantity)
        : 0;
    const pelmetTotal =
      allowPelmet && spec.pelmet_enabled
        ? toNum(spec.pelmet_price_per_metre) * (toNum(spec.pelmet_width_cm) / 100)
        : 0;
    const addonTotal = allowCharges ? toNum(spec.addon_amount) : 0;
    const otherChargesTotal = allowCharges
      ? resolveOtherCharges(spec, includedCharges, widthCm, heightCm, isB2B)
          .reduce((sum, charge) => sum + charge.amount, 0)
      : 0;

    return (fabricTotal + controlTotal + motorTotal + alexaTotal + pelmetTotal + addonTotal + otherChargesTotal).toFixed(2);
  };

  // Quotation-level totals (shown in the summary card and sticky action bar)
  const summaryLines: SummaryLine[] = areas.flatMap((area) =>
    area.surfaces.map((surface) => ({
      key: `${area.tempId}-${surface.tempId}`,
      areaName: capitalizeDisplay(area.display_name),
      surfaceName: surface.surface_name || capitalizeDisplay(surface.surface_type),
      dimensions: `${surface.width_cm} × ${surface.height_cm} cm`,
      total: toNum(calculateSurfaceTotal(surface.spec, surface.width_cm, surface.height_cm)),
    }))
  );
  const quotationSubtotal = summaryLines.reduce((sum, line) => sum + line.total, 0);
  const effectiveDiscount = discountError ? 0 : quotationSettings.discount_percentage;
  const quotationDiscountAmount = (quotationSubtotal * effectiveDiscount) / 100;
  const quotationVat = (quotationSubtotal - quotationDiscountAmount) * VAT_RATE;
  const quotationGrandTotal = quotationSubtotal - quotationDiscountAmount + quotationVat;
  const generalStepDone =
    !!selectedAppointmentId && !selectedAlreadyQuoted && !!quotationSettings.valid_until && !discountError;
  const configStepDone = areas.length > 0 && areas.every((area) => area.surfaces.length > 0);

  return (
    <div className="quotation-builder-page">
      <main className="quotation-builder-content">
        <QuotationHeader title="Create New Quotation" subtitle="Configure your bespoke atelier request by defining areas, surfaces, and product specifics." />

        <BuilderProgress
          quoteType={quotationSettings.quote_type}
          steps={[
            {
              label: 'General details',
              description: 'Appointment & terms',
              state: generalStepDone ? 'done' : 'active',
            },
            {
              label: 'Configuration',
              description: surfaceCount > 0 ? `${surfaceCount} ${surfaceCount === 1 ? 'surface' : 'surfaces'}` : 'Areas & surfaces',
              state: configStepDone ? 'done' : generalStepDone ? 'active' : 'upcoming',
            },
            {
              label: 'Review & save',
              description: surfaceCount > 0 ? `AED ${formatAED(quotationGrandTotal)}` : 'Totals & discount',
              state: generalStepDone && configStepDone ? 'active' : 'upcoming',
            },
          ]}
        />

        <section className="qb-card qb-general-card">
          <header className="qb-card-header">
            <span className="qb-card-icon qb-card-icon--brand"><Info size={18} /></span>
            <div className="qb-card-heading">
              <h2>General Information</h2>
              <p className="qb-card-subtitle">Appointment, customer and commercial terms</p>
            </div>
          </header>

          <div className="qb-general-grid">
            <div className="qb-general-column">
              <div className="qb-field">
                <div className="relative">
                  {appointmentsLoading ? (
                    <div className="qb-appointment-loading flex items-center justify-center py-3 bg-slate-50 border border-slate-100 rounded-xl">
                      <Loader2 className="w-5 h-5 animate-spin text-[#5442f6]" />
                    </div>
                  ) : (
                    <AppointmentPicker
                      id="quotation-appointment"
                      value={selectedAppointmentId}
                      appointments={pickerAppointments}
                      onChange={(e) => setSelectedAppointmentId(e.target.value)}
                    />
                  )}
                </div>
              </div>

              {selectedAlreadyQuoted && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm flex items-start gap-2" role="alert">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>A quotation already exists for this appointment. Choose a different appointment.</span>
                </div>
              )}

              {selectedAppointmentId && (
                <CustomerSummary
                  customerName={selectedCustomerName}
                  customerEmail={selectedCustomerEmail}
                  customerPhone={selectedCustomerPhone}
                  isLoading={selectedAppointmentLoading}
                />
              )}
            </div>

            <div className="qb-general-column">
              <div className="qb-field">
                <span className="qb-field-label block text-[15px] font-bold text-slate-700 mb-2">Quotation Type</span>
                <QuotationTypeCards
                  value={quotationSettings.quote_type}
                  onChange={handleQuoteTypeChange}
                />
                <p className={`qb-type-hint${isB2B ? ' is-b2b' : ''}`}>
                  {isB2B
                    ? 'Business pricing — unit, motor, Alexa, pelmet and other charge prices can be edited per surface.'
                    : 'Retail pricing — catalog rates are applied automatically.'}
                </p>
              </div>

              <div className="qb-date-discount-grid">
                <div className="qb-field">
                  <label htmlFor="quotation-valid-until" className="qb-field-label block text-[15px] font-bold text-slate-700 mb-2">
                    Valid Until <span className="text-[#ef4444]">*</span>
                  </label>
                  <DatePicker
                    id="quotation-valid-until"
                    value={quotationSettings.valid_until}
                    onChange={(event) => setQuotationSettings({ ...quotationSettings, valid_until: event.target.value })}
                    className="w-full"
                  />
                  {validityMessage && (
                    <p className={`qb-validity-hint is-${validityMessage.variant}`}>
                      <CalendarDays size={14} aria-hidden="true" />
                      {validityMessage.text}
                    </p>
                  )}
                </div>
                <div className="qb-field">
                  <label htmlFor="quotation-discount" className="qb-field-label qb-field-label--optional block text-[15px] font-bold text-slate-700 mb-2">
                    <span>Discount (%)</span>
                    <span className="qb-optional-tag">Optional</span>
                  </label>
                  <div className={`qb-discount-control${discountError ? ' has-error' : ''}`}>
                    <input
                      id="quotation-discount"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      inputMode="decimal"
                      autoComplete="off"
                      value={discountInput}
                      onChange={(e) => handleDiscountChange(e.target.value)}
                      onBlur={handleDiscountBlur}
                      aria-invalid={!!discountError}
                      aria-describedby="quotation-discount-hint"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:border-[#5442f6] focus:ring-2 focus:ring-[#5442f6]/20 transition-all font-medium text-slate-700"
                    />
                    <span className="qb-discount-suffix">%</span>
                  </div>
                  <p
                    id="quotation-discount-hint"
                    className={`qb-discount-hint${discountError ? ' is-error' : effectiveDiscount > 0 ? ' is-active' : ''}`}
                  >
                    {discountError
                      ? discountError
                      : effectiveDiscount > 0
                        ? quotationSubtotal > 0
                          ? `− AED ${formatAED(quotationDiscountAmount)} off the subtotal`
                          : `${effectiveDiscount}% will apply to the subtotal`
                        : 'No discount applied'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Step 2: Areas and Surfaces */}
        {selectedAppointmentId && (
          <>
            {configurationError && (
              <div className="mb-4 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start justify-between gap-3 shadow-sm">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
                  <div>
                    <strong className="block font-semibold">Quotation Validation Failed</strong>
                    <span>{configurationError}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfigurationError(null)}
                  className="text-rose-400 hover:text-rose-600 p-1"
                  aria-label="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <section className="qb-card qb-configuration-card qbc-configuration">
              <header className="qbc-configuration-header">
                <span className="qbc-configuration-icon"><Layers3 size={18} aria-hidden="true" /></span>
                <div className="qbc-configuration-heading">
                  <h2>Configuration</h2>
                  <p>Define the areas and surfaces for this quotation</p>
                </div>
                <div className="qbc-configuration-tools">
                  <span className="qbc-count-chip">
                    {areas.length} {areas.length === 1 ? 'area' : 'areas'} · {surfaceCount} {surfaceCount === 1 ? 'surface' : 'surfaces'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddAreaModal(true)}
                    className="qbc-add-area-button"
                  >
                    <Plus size={17} aria-hidden="true" />
                    <span>Add New Area</span>
                  </button>
                </div>
              </header>

              {areas.length === 0 ? (
                <div className="qbc-empty-areas">
                  <span className="qbc-empty-icon"><Home size={19} aria-hidden="true" /></span>
                  <span className="qbc-empty-title">No areas added yet</span>
                  <span className="qbc-empty-hint">Add an area to get started.</span>
                </div>
              ) : (
                <div className="qbc-area-list">
                  {areas.map((area) => {
                    const isAreaExpanded = expandedAreaId === area.tempId;
                    const areaTitle = capitalizeDisplay(area.display_name);
                    return (
                      <article key={area.tempId} className="qbc-area-card">
                        <header className="qbc-area-header">
                          <button
                            type="button"
                            onClick={() => setExpandedAreaId(isAreaExpanded ? null : area.tempId)}
                            className="qbc-area-toggle"
                            aria-expanded={isAreaExpanded}
                            aria-controls={`area-panel-${area.tempId}`}
                            aria-label={`${isAreaExpanded ? 'Collapse' : 'Expand'} ${areaTitle}`}
                          >
                            <span className="qbc-area-icon"><Layers3 size={19} aria-hidden="true" /></span>
                            <span className="qbc-area-title" title={areaTitle}>{areaTitle}</span>
                            <span className="qbc-area-surface-count">
                              {area.surfaces.length} {area.surfaces.length === 1 ? 'surface' : 'surfaces'}
                            </span>
                            <ChevronRight className={`qbc-area-chevron${isAreaExpanded ? ' is-open' : ''}`} aria-hidden="true" />
                          </button>
                          <div className="qbc-area-actions">
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedAreaId(area.tempId);
                                setSelectedAreaForSurface(area.tempId);
                                setShowAddSurfaceModal(true);
                              }}
                              className="qbc-area-add-surface-button"
                              aria-label={`Add surface to ${areaTitle}`}
                            >
                              <Plus size={16} aria-hidden="true" />
                              <span>Add Surface</span>
                            </button>
                            <div className="qbc-area-type-select">
                              <SelectMenu
                                value={area.area_type}
                                options={Array.from(new Set([...AREA_TYPE_SUGGESTIONS, area.area_type].filter(Boolean))).map((roomType) => ({
                                  value: roomType,
                                  label: roomType,
                                  icon: <Home size={15} className="text-slate-400" aria-hidden="true" />,
                                }))}
                                onChange={(val) => {
                                  setAreas(
                                    areas.map((item) =>
                                      item.tempId === area.tempId ? { ...item, area_type: val } : item
                                    )
                                  );
                                }}
                                ariaLabel={`Area type for ${areaTitle}`}
                                menuClassName="qbc-area-type-menu"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteArea(area.tempId)}
                              className="qbc-delete-button qbc-delete-button--area"
                              aria-label={`Remove area ${areaTitle}`}
                              title="Remove area"
                            >
                              <Trash2 size={17} aria-hidden="true" />
                            </button>
                          </div>
                        </header>
                        <div
                          id={`area-panel-${area.tempId}`}
                          className={`qbc-area-panel${isAreaExpanded ? ' is-expanded' : ''}`}
                          aria-hidden={!isAreaExpanded}
                          inert={!isAreaExpanded}
                        >
                          <div className="qbc-area-panel-inner">
                            {area.surfaces.length === 0 ? (
                              <div className="qbc-empty-surfaces">
                                <span className="qbc-empty-icon"><Layers3 size={18} aria-hidden="true" /></span>
                                <span className="qbc-empty-title">No surfaces yet</span>
                                <span className="qbc-empty-hint">Add a surface to configure this area.</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAreaForSurface(area.tempId);
                                    setShowAddSurfaceModal(true);
                                  }}
                                  className="qbc-add-surface-button"
                                >
                                  <Plus size={16} aria-hidden="true" /> Add Surface
                                </button>
                              </div>
                            ) : (
                              <div className="qbc-surface-list">
                                {area.surfaces.map((surface) => (
                                  <BuilderSurfaceCard
                                    key={surface.tempId}
                                    surface={surface}
                                    fabricTypes={fabricTypes}
                                    models={models}
                                    items={items}
                                    motors={motors}
                                    features={workTypeFeatures}
                                    workTypes={workTypes}
                                    workTypeId={activeWorkTypeId}
                                    onWorkTypeChange={handleWorkTypeChange}
                                    workTypeName={selectedWorkType?.name}
                                    pricingUnit={selectedWorkType?.pricing_unit}
                                    charges={includedCharges}
                                    isB2B={isB2B}
                                    fieldErrors={surfaceFieldErrors[surface.tempId]}
                                    onDelete={() => handleDeleteSurface(area.tempId, surface.tempId)}
                                    onUpdateSpec={(updates) => handleUpdateSurfaceSpec(area.tempId, surface.tempId, updates)}
                                    onUpdateSurface={(updates) => handleUpdateSurface(area.tempId, surface.tempId, updates)}
                                    calculateTotal={calculateSurfaceTotal}
                                  />
                                ))}
                              </div>
                            )}
                            {area.surfaces.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAreaForSurface(area.tempId);
                                  setShowAddSurfaceModal(true);
                                }}
                                className="qbc-add-surface-button"
                              >
                                <Plus size={16} aria-hidden="true" /> Add Surface
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {surfaceCount > 0 && (
              <QuotationSummaryCard
                lines={summaryLines}
                subtotal={quotationSubtotal}
                discountPercentage={effectiveDiscount}
                discountAmount={quotationDiscountAmount}
                vatRate={VAT_RATE}
                vatAmount={quotationVat}
                grandTotal={quotationGrandTotal}
                isB2B={isB2B}
              />
            )}

            {/* Save Button */}
            <StickyActionBar
              isSaving={isSaving}
              canSave={!isSaving && !selectedAlreadyQuoted && !!selectedAppointmentId && !!selectedCustomerId && areas.length > 0 && !discountError}
              onCancel={() => navigate('/quotations')}
              onSave={handleSaveQuotation}
              total={quotationGrandTotal}
              surfaceCount={surfaceCount}
            />
          </>
        )}

      </main>

      {/* Add Area Modal */}
      <AddAreaModal
        open={showAddAreaModal}
        onClose={() => setShowAddAreaModal(false)}
        onAdd={handleAddArea}
        areaType={newAreaData.type}
        areaName={newAreaData.display_name}
        onAreaTypeChange={(type) => setNewAreaData({ ...newAreaData, type })}
        onAreaNameChange={(display_name) => setNewAreaData({ ...newAreaData, display_name })}
        areaTypePlaceholder="e.g., Master Bedroom"
        areaNamePlaceholder="e.g., Windows"
      />

      {/* Add Surface Modal */}
      <AddSurfaceModal
        open={showAddSurfaceModal}
        onClose={() => setShowAddSurfaceModal(false)}
        onAdd={handleAddSurface}
        name={newSurfaceData.surface_name}
        type={newSurfaceData.surface_type}
        width={newSurfaceData.width_cm}
        height={newSurfaceData.height_cm}
        onNameChange={(surface_name) => setNewSurfaceData({ ...newSurfaceData, surface_name })}
        onTypeChange={(surface_type) => setNewSurfaceData({ ...newSurfaceData, surface_type })}
        onWidthChange={(width_cm) => setNewSurfaceData({ ...newSurfaceData, width_cm })}
        onHeightChange={(height_cm) => setNewSurfaceData({ ...newSurfaceData, height_cm })}
        typeOptions={surfaceTypes.options}
        onAddType={surfaceTypes.add}
        onRenameType={surfaceTypes.rename}
        onRemoveType={surfaceTypes.remove}
        isCustomType={surfaceTypes.isCustom}
        widthPlaceholder="240"
        heightPlaceholder="310"
        widthMin={0}
        heightMin={0}
      />
    </div>
  );
}
