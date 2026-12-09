import { api } from './client';

export interface WorkTypeFeatures extends Record<string, unknown> {
  motor: boolean;
  charges: boolean;
  images: boolean;
  draw: boolean;
  pelmet: boolean;
}

export interface WorkType {
  id: number;
  name: string;
  pricing_unit: string;
  features: WorkTypeFeatures;
  motor_ids?: number[];
  motors?: MotorType[];
  charge_ids?: number[];
  charges?: ChargeTemplate[];
  created_at?: string;
  updated_at?: string;
}

export interface WorkTypeWrite {
  name?: string;
  pricing_unit?: string;
  features?: Partial<WorkTypeFeatures> & Record<string, unknown>;
  motor_ids?: number[];
  charge_ids?: number[];
}

export interface FabricType {
  id: number;
  work_type: number;
  work_type_name: string;
  name: string;
  created_at?: string;
  updated_at?: string;
}

export interface CatalogModel {
  id: number;
  work_type: number;
  work_type_name: string;
  fabric_type: number;
  fabric_type_name: string;
  name: string;
  created_at?: string;
  updated_at?: string;
}

export interface MotorType {
  id: number;
  name: string;
  price_per_m2: string;
  /** 'm2' = charged per meter (m²), 'flat' = fixed charge per motor */
  pricing_unit?: MotorPricingUnit | string;
  created_at?: string;
  updated_at?: string;
}

export type MotorPricingUnit = 'm2' | 'flat';

export type ChargeKind = 'manual' | 'motorized' | 'alexa' | 'pelmet' | 'other';
export type ChargeUnit = 'm2' | 'm' | 'flat';

export interface ChargeTemplate {
  id: number;
  name: string;
  price: string;
  unit: ChargeUnit | string;
  kind?: ChargeKind;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CatalogItem {
  id: number;
  model: number;
  model_name: string;
  work_type?: number;
  work_type_name?: string;
  name: string;
  price_per_unit: string;
  image: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Sends multipart form data when an option image file is attached, JSON otherwise. */
function toItemBody(data: Partial<CatalogItem>, imageFile?: File | null): Partial<CatalogItem> | FormData {
  if (!imageFile) return data;
  const body = new FormData();
  Object.entries(data).forEach(([key, value]) => {
    if (key === 'image' || value === undefined || value === null) return;
    body.append(key, String(value));
  });
  body.append('image', imageFile);
  return body;
}

function itemRequestConfig(imageFile?: File | null) {
  return imageFile ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined;
}

export const catalogApi = {
  // Work Types
  workTypes: (params?: { feature?: string }) =>
    api.get<WorkType[]>('catalog/work-types/', { params }),

  createWorkType: (data: WorkTypeWrite) =>
    api.post<WorkType>('catalog/work-types/', data),

  updateWorkType: (id: number, data: WorkTypeWrite) =>
    api.patch<WorkType>(`catalog/work-types/${id}/`, data),

  deleteWorkType: (id: number) =>
    api.delete(`catalog/work-types/${id}/`),

  // Fabric Types
  fabricTypes: () =>
    api.get<FabricType[]>('catalog/fabric-types/'),

  createFabricType: (data: Partial<FabricType>) =>
    api.post<FabricType>('catalog/fabric-types/', data),

  updateFabricType: (id: number, data: Partial<FabricType>) =>
    api.patch<FabricType>(`catalog/fabric-types/${id}/`, data),

  deleteFabricType: (id: number) =>
    api.delete(`catalog/fabric-types/${id}/`),

  // Models
  models: () =>
    api.get<CatalogModel[]>('catalog/styles/'),

  createModel: (data: Partial<CatalogModel>) =>
    api.post<CatalogModel>('catalog/styles/', data),

  updateModel: (id: number, data: Partial<CatalogModel>) =>
    api.patch<CatalogModel>(`catalog/styles/${id}/`, data),

  deleteModel: (id: number) =>
    api.delete(`catalog/styles/${id}/`),

  // Catalog Items
  items: () =>
    api.get<CatalogItem[]>('catalog/options/'),

  createItem: (data: Partial<CatalogItem>, imageFile?: File | null) =>
    api.post<CatalogItem>('catalog/options/', toItemBody(data, imageFile), itemRequestConfig(imageFile)),

  updateItem: (id: number, data: Partial<CatalogItem>, imageFile?: File | null) =>
    api.patch<CatalogItem>(`catalog/options/${id}/`, toItemBody(data, imageFile), itemRequestConfig(imageFile)),

  deleteItem: (id: number) =>
    api.delete(`catalog/options/${id}/`),

  // Motor Types
  motors: (params?: { work_type?: number }) =>
    api.get<MotorType[]>('catalog/motors/', { params }),

  createMotor: (data: Partial<MotorType>) =>
    api.post<MotorType>('catalog/motors/', data),

  updateMotor: (id: number, data: Partial<MotorType>) =>
    api.patch<MotorType>(`catalog/motors/${id}/`, data),

  deleteMotor: (id: number) =>
    api.delete(`catalog/motors/${id}/`),

  // Charge Templates
  charges: (params?: { work_type?: number; search?: string; unit?: string; kind?: string }) =>
    api.get<ChargeTemplate[]>('catalog/charges/', { params }),

  createCharge: (data: Partial<ChargeTemplate>) =>
    api.post<ChargeTemplate>('catalog/charges/', data),

  updateCharge: (id: number, data: Partial<ChargeTemplate>) =>
    api.patch<ChargeTemplate>(`catalog/charges/${id}/`, data),

  deleteCharge: (id: number) =>
    api.delete(`catalog/charges/${id}/`),
};
