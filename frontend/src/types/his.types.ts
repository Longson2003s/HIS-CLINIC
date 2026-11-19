export type UserRole = 'RECEPTIONIST' | 'DOCTOR' | 'CASHIER' | 'ADMIN';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export type RoomType =
  | 'CONSULTATION'
  | 'LAB'
  | 'IMAGING'
  | 'PROCEDURE'
  | 'PHARMACY'
  | 'CASHIER';

export type VisitStatus =
  | 'WAITING_PAYMENT_EXAM'
  | 'WAITING_FOR_DOCTOR'
  | 'IN_CONSULTATION'
  | 'WAITING_FOR_CLS'
  | 'COMPLETED'
  | 'CANCELLED';

export type ServiceCategory = 'EXAMINATION' | 'LAB' | 'IMAGING' | 'PROCEDURE' | 'OTHER';

export type ServiceOrderStatus = 'ORDERED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type DrugType = 'NORMAL' | 'ANTIBIOTIC' | 'PSYCHOTROPIC' | 'NARCOTIC';

export type PrescriptionType = 'c' | 'h' | 'n';

export type NationalSyncStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';

export type InvoiceType = 'EXAMINATION' | 'CLS' | 'MEDICINE' | 'COMBINED';

export type PaymentMethod = 'CASH' | 'VIETQR' | 'CARD' | 'BANK_TRANSFER';

export type InvoiceStatus =
  | 'PENDING'
  | 'PAID'
  | 'VOID_PENDING_APPROVAL'
  | 'VOIDED'
  | 'REFUNDED';

export interface AuthUser {
  id: string;
  username: string;
  email?: string | null;
  fullName: string;
  phone?: string | null;
  role: UserRole;
  isActive?: boolean;
  doctorProfile?: {
    id: string;
    fullName: string;
    specialty?: string | null;
    maLienThongBacSi: string;
    defaultRoomId?: string | null;
  } | null;
}

export interface ClinicConfig {
  id: string;
  maCskcb: string;
  clinicName: string;
  address: string;
  phone?: string | null;
  taxCode?: string | null;
  representativeName?: string | null;
  apiEndpoint: string;
  hasClinicToken: boolean;
  requireExamPaymentBeforeConsult: boolean;
  vietqrBankBin?: string | null;
  vietqrAccountNo?: string | null;
  vietqrAccountName?: string | null;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  department: string;
  roomType: RoomType;
  isActive: boolean;
}

export interface Doctor {
  id: string;
  userId?: string | null;
  fullName: string;
  specialty?: string | null;
  licenseNumber?: string | null;
  maLienThongBacSi: string;
  hasDoctorToken: boolean;
  digitalSignatureCert?: string | null;
  defaultRoomId?: string | null;
  isActive: boolean;
  user?: { id: string; username: string; role: UserRole } | null;
  defaultRoom?: { id: string; code: string; name: string } | null;
}

export interface ServiceItem {
  id: string;
  code: string;
  nationalServiceCode?: string | null;
  name: string;
  category: ServiceCategory;
  unit: string;
  unitPrice: number | string;
  defaultRoomId?: string | null;
  defaultRoom?: { id: string; code: string; name: string } | null;
  isActive: boolean;
}

export interface MedicineItem {
  id: string;
  internalCode: string;
  nationalDrugCode: string;
  name: string;
  activeIngredient: string;
  concentration?: string | null;
  dosageForm?: string | null;
  route?: string | null;
  unit: string;
  drugType: DrugType;
  unitPrice: number | string;
  stockQuantity: number;
  isActive: boolean;
}

export interface Icd10Item {
  code: string;
  nameVi: string;
  nameEn?: string | null;
  chapter?: string | null;
  isActive: boolean;
}

export interface VitalSigns {
  pulse?: number;
  temperature?: number;
  bp_systolic?: number;
  bp_diastolic?: number;
  spo2?: number;
  resp_rate?: number;
  weight?: number;
  height?: number;
  bmi?: number;
}

export interface Icd10Entry {
  code: string;
  name: string;
  is_primary: boolean;
}

export interface GuardianInfo {
  full_name: string;
  cccd: string;
  phone: string;
  relationship?: string;
}

export interface PatientItem {
  id: string;
  patientCode: string;
  fullName: string;
  dob: string;
  gender: Gender;
  phone: string;
  cccd?: string | null;
  healthInsuranceNo?: string | null;
  address?: string | null;
  weightKg?: number | string | null;
  allergies?: string | null;
  defaultGuardianInfo?: GuardianInfo | null;
  ageMonths: number;
  ageYears: number;
  isUnder72Months: boolean;
  _count?: { visits: number };
}

export interface VisitQueueItem {
  id: string;
  visitCode: string;
  queueNumber: number;
  queueDate: string;
  status: VisitStatus;
  isExamPaid: boolean;
  chiefComplaint?: string | null;
  vitalSigns?: VitalSigns | null;
  patient: PatientItem;
  room: { id: string; code: string; name: string; department: string };
  doctor?: { id: string; fullName: string; specialty?: string | null } | null;
  serviceOrders?: {
    id: string;
    orderCode: string;
    isPaid: boolean;
    status: ServiceOrderStatus;
    totalPrice: number | string;
    service: { name: string; category: ServiceCategory };
  }[];
  createdAt: string;
}

export interface QueueResponse {
  date: string;
  total: number;
  summary: Record<VisitStatus, number>;
  items: VisitQueueItem[];
}
