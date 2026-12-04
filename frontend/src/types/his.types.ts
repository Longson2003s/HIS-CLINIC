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
  roles?: UserRole[];
  isActive?: boolean;
  lastLoginAt?: string | null;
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
  healthDepartment?: string | null;
  organizationForm?: string | null;
  province?: string | null;
  ward?: string | null;
  address: string;
  phone?: string | null;
  secondaryPhone?: string | null;
  email?: string | null;
  contactEmailPortal?: string | null;
  website?: string | null;
  taxCode?: string | null;
  businessLicenseDate?: string | null;
  insuranceCode?: string | null;
  operatingLicenseNo?: string | null;
  operatingLicenseDate?: string | null;
  operatingLicenseIssuer?: string | null;
  representativeName?: string | null;
  representativeCccd?: string | null;
  representativeCchnNo?: string | null;
  representativeCchnDate?: string | null;
  representativeCchnIssuer?: string | null;
  workingHours?: string | null;
  professionalScope?: string | null;
  invoiceEntityName?: string | null;
  invoiceAddress?: string | null;
  apiEndpoint: string;
  hasClinicToken: boolean;
  requireExamPaymentBeforeConsult: boolean;
  vietqrBankBin?: string | null;
  vietqrAccountNo?: string | null;
  vietqrAccountName?: string | null;
  printFormTemplates?: Record<string, unknown> | null;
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
  dob?: string | null;
  cccd?: string | null;
  specialty?: string | null;
  licenseNumber?: string | null;
  licenseIssueDate?: string | null;
  licenseIssuer?: string | null;
  scopeAdjustmentDecision?: string | null;
  maLienThongBacSi: string;
  hasDoctorToken: boolean;
  digitalSignatureCert?: string | null;
  defaultRoomId?: string | null;
  isActive: boolean;
  user?: { id: string; username: string; role: UserRole; roles?: UserRole[]; isActive?: boolean } | null;
  defaultRoom?: { id: string; code: string; name: string; department?: string } | null;
}

export interface StandardTechnicalItem {
  code: string;
  name: string;
  specialtyGroup: string;
  category: ServiceCategory;
  surgicalClass?: string | null;
  circularRef: string;
  referencePrice?: number | string | null;
  isActive: boolean;
  _count?: { services: number };
}

export interface ServiceItem {
  id: string;
  code: string;
  nationalServiceCode?: string | null;
  standardTechnicalCode?: string | null;
  standardTechnical?: {
    code: string;
    name: string;
    specialtyGroup: string;
    surgicalClass?: string | null;
    circularRef: string;
    referencePrice?: number | string | null;
  } | null;
  name: string;
  category: ServiceCategory;
  unit: string;
  unitPrice: number | string;
  defaultRoomId?: string | null;
  defaultRoom?: { id: string; code: string; name: string } | null;
  isActive: boolean;
}

export interface MohCodeCompliance {
  valid: boolean;
  normalized: string;
  standardFormat?: string;
  reason?: string;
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
  mohCodeCompliance?: MohCodeCompliance;
}

export interface XlsxImportRowError {
  row: number;
  code: string;
  name?: string;
  message: string;
}

export interface XlsxImportReport {
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  linkedStandardCount?: number;
  skippedCount: number;
  errors: XlsxImportRowError[];
}

export interface DavDrugLookupItem {
  soDangKy: string;
  soDangKyCu: string;
  tenThuoc: string;
  hoatChatChinh: string;
  hamLuong: string;
  dangBaoChe: string;
  tenDuongDung: string;
  congTySanXuat: string;
  nuocSanXuat: string;
  isHetHan: boolean;
}

export interface NationalSyncOverviewResponse {
  gateway: {
    configured: boolean;
    maCskcb: string | null;
    clinicName: string | null;
    apiEndpoint: string;
    mockMode: boolean;
  };
  summary: {
    totalPrescriptions: number;
    compliantCount: number;
    nonCompliantCount: number;
    PENDING: number;
    SUCCESS: number;
    FAILED: number;
    CANCELLED: number;
  };
  items: {
    id: string;
    nationalPrescriptionCode: string;
    prescriptionType: PrescriptionType;
    status: string;
    syncStatus: NationalSyncStatus;
    createdAt: string;
    patient: { id: string; patientCode: string; fullName: string; phone: string };
    doctor: { id: string; fullName: string; maLienThongBacSi: string };
    items: {
      id: string;
      medicineName: string;
      nationalDrugCode: string;
      quantity: number | string;
      unit: string;
    }[];
    latestSyncLog?: {
      id: string;
      action: string;
      syncStatus: NationalSyncStatus;
      httpStatus?: number | null;
      errorMessage?: string | null;
      lastSyncedAt?: string | null;
      retryCount: number;
    } | null;
    mohCompliance: {
      isCompliant: boolean;
      prescriptionCodeValid: boolean;
      prescriptionCodeFormat?: string | null;
      prescriptionCodeReason?: string | null;
      hasDoctorCredentials: boolean;
      invalidDrugCodes: {
        medicineName: string;
        nationalDrugCode: string;
        reason?: string;
      }[];
    };
  }[];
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
