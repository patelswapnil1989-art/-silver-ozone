export type LanguageCode = 'en' | 'gu' | 'both';
export type OccupancyType = 'Owner' | 'Rented';
export type PaymentMode = 'Cash' | 'UPI' | 'Cheque' | 'Bank';
export type InstantMode = '' | 'wa' | 'only';
export type FlatStatus = 'p' | 'h' | 'u' | 'a';
export type VehicleType = string;
export const PRESET_VEHICLE_TYPES = [
  '2-Wheeler',
  '4-Wheeler',
  'EV 2-Wheeler',
  'EV 4-Wheeler',
  'Bicycle',
] as const;
export type ParkingScenario =
  | 'move_car'
  | 'wrong_slot'
  | 'lights_window'
  | 'cleaning_shift'
  | 'adjust_parking'
  | 'custom';

export interface AdvanceAllocation {
  m: string; // YYYY-MM
  amt: number;
}

export interface PaymentRecord {
  id: string | number;
  rc: string; // e.g. EB-202611-001
  month: string; // YYYY-MM
  amt: number;
  tot?: number;
  al?: AdvanceAllocation[];
  adv?: number | boolean;
  extra: number;
  pen: number;
  mode: PaymentMode;
  date: string; // YYYY-MM-DD
  remark: string;
}

export interface VehicleRecord {
  id: string;
  flatNo: string;
  regNo: string;
  vehicleType: VehicleType;
  model: string;
  slot: string;
  contactPhone: string;
  notes: string;
}

export interface FlatRecord {
  floor: number; // 1..50
  no: string;
  name: string; // optional manual entry
  ph: string; // optional manual entry
  type: OccupancyType;
  tn: string;
  tp: string;
  veh?: string;
  advRem?: string;
  pays: PaymentRecord[];
}

export interface ExpenseRecord {
  id: string | number;
  month: string; // YYYY-MM
  title: string;
  amt: number;
}

export interface ReportSnapshotMeta {
  amt: number;
  saved: string; // ISO string
  sig: string;
}

export interface SocietySettings {
  society: string;
  amt: number;
  col: string;
  month: string; // YYYY-MM
  lang?: LanguageCode;
  pen?: number;
  pdy?: number;
  v?: number;
  floor?: number; // 0 = All, 1..50 = specific floor
  inst?: boolean;
  instMode?: InstantMode;
  groupName?: string;
}

export interface AppState {
  set: SocietySettings;
  rc: number;
  exp: ExpenseRecord[];
  flats: FlatRecord[];
  vehicles: VehicleRecord[];
  reps?: Record<string, ReportSnapshotMeta>;
}

export interface FlatCalcResult {
  paid: number;
  cash: number;
  held: number;
  ahead: string;
  extra: number;
  pen: number;
  due: number;
  adv: number;
  st: FlatStatus;
}

export interface MonthTotals {
  paid: number;
  extra: number;
  pen: number;
  due: number;
  adv: number;
  np: number;
  exp: number;
  bal: number;
}

export interface ReportRow {
  no: string;
  name: string;
  type: OccupancyType;
  paid: number;
  held: number;
  extra: number;
  pen: number;
  due: number;
  adv: number;
  st: FlatStatus;
  rem: string;
}

export interface SnapshotData {
  amt: number;
  T: MonthTotals;
  rows: ReportRow[];
  exp: { title: string; amt: number }[];
}

// Validation limits synchronized verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  SOCIETY_NAME_MAX: 80,
  COLLECTOR_NAME_MAX: 80,
  GROUP_NAME_MAX: 80,
  FLAT_NO_MAX: 20,
  PERSON_NAME_MAX: 100,
  PHONE_MAX: 20,
  VEHICLE_REG_MAX: 24,
  VEHICLE_TYPE_MAX: 40,
  VEHICLE_MODEL_MAX: 80,
  VEHICLE_SLOT_MAX: 40,
  VEHICLE_NOTES_MAX: 160,
  RECEIPT_NO_MAX: 40,
  REMARK_MAX: 200,
  EXPENSE_TITLE_MAX: 120,
  ADV_MONTHS_MAX: 36,
  SIG_MAX: 50000,
  MONTH_PATTERN: /^[0-9]{4}-[0-9]{2}$/,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
} as const;
