import type { PrintFormTemplates } from '@/lib/print-form-templates';

export type UserRole = 'RECEPTIONIST' | 'DOCTOR' | 'CASHIER' | 'ADMIN';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export type RoomType =
  | 'CONSULTATION'
  | 'LAB'
  | 'IMAGING'
  | 'PROCEDURE'
  | 'PHARMACY'
  | 'CASHIER'
  | 'OPTICAL';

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

export type InvoiceType = 'EXAMINATION' | 'CLS' | 'MEDICINE' | 'OPTICAL' | 'COMBINED';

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
  enableNationalPrescriptionSync: boolean;
  vietqrBankBin?: string | null;
  vietqrAccountNo?: string | null;
  vietqrAccountName?: string | null;
  printFormTemplates?: PrintFormTemplates | null;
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
    enabled: boolean;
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

export type NyhaClass = 'I' | 'II' | 'III' | 'IV';
export type HeartRhythm = 'REGULAR' | 'IRREGULAR';
export type EdemaLevel = 'NONE' | 'MILD' | 'MODERATE' | 'SEVERE';

export interface CardiologyExamData {
  nyhaClass?: NyhaClass | null;
  rhythm?: HeartRhythm | null;
  symptoms?: string[];
  riskFactors?: string[];
  heartSounds?: string | null;
  murmur?: string | null;
  lungs?: string | null;
  edema?: EdemaLevel | null;
  peripheralPulse?: string | null;
  cardiovascularHistory?: string | null;
  assessmentSummary?: string | null;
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
  ethnicity?: string | null;
  occupation?: string | null;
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

export interface CreatePatientWithVisitResponse {
  patient: PatientItem;
  visit: VisitQueueItem;
}


// =============================================================================
// OPHTHALMOLOGY (OP002_BYT) & OPTICAL MASTER DATA TYPES
// =============================================================================

export type OpticalProductCategory = 'LENS' | 'FRAME' | 'CONTACT_LENS' | 'ACCESSORY';
export type OpticalBrandScope = 'LENS' | 'FRAME' | 'BOTH';
export type OpticalOrderStatus =
  | 'PRESCRIBED'
  | 'ORDERED'
  | 'PAID'
  | 'IN_LAB'
  | 'READY'
  | 'DELIVERED'
  | 'CANCELLED';
export type PriceUpdateSource = 'BULK_RULE' | 'XLSX_IMPORT' | 'MANUAL';
export type EyeSide = 'OD' | 'OS' | 'OU' | 'ORAL' | 'OTHER';

export interface EyeRefractionEyeData {
  vaUncorrected?: string;
  vaPinhole?: string;
  sph?: string;
  cyl?: string;
  axis?: string;
  vaCorrected?: string;
  add?: string;
}

export interface EyeRefractionBlock {
  od: EyeRefractionEyeData;
  os: EyeRefractionEyeData;
  pdFar?: string;
  pdNear?: string;
}

export interface SlitLampEye {
  lidsLacrimal?: string;
  conjunctiva?: string;
  cornea?: string;
  anteriorChamber?: string;
  irisPupil?: string;
  lens?: string;
  vitreous?: string;
  fundus?: string;
  motility?: string;
}

export interface SlitLampExam {
  od: SlitLampEye;
  os: SlitLampEye;
}

export interface EyeExamRecord {
  id?: string;
  formCode?: string;
  visitId?: string;
  patientId?: string;
  oldGlass?: EyeRefractionBlock | null;
  currentRefraction?: EyeRefractionBlock | null;
  cycloplegicRefraction?: EyeRefractionBlock | null;
  skiascopyOd?: string | null;
  skiascopyOs?: string | null;
  recommendedGlass?: EyeRefractionBlock | null;
  iopOd?: number | string | null;
  iopOs?: number | string | null;
  iopMethod?: string | null;
  iopMeasuredAt?: string | null;
  slitLamp?: SlitLampExam | null;
  conclusion?: string | null;
  refractionAdvice?: string | null;
  ocularHistory?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface OpticalBrand {
  id: string;
  code: string;
  name: string;
  country?: string | null;
  scope: OpticalBrandScope;
  defaultMarginPct?: number | string | null;
  contactNote?: string | null;
  isActive: boolean;
  _count?: { products: number; priceBatches: number };
}

export interface OpticalProduct {
  id: string;
  sku: string;
  brandId: string;
  brand?: { id: string; code: string; name: string; country?: string | null };
  category: OpticalProductCategory;
  name: string;
  unit: string;
  refractiveIndex?: string | null;
  lensDesign?: string | null;
  coatings?: string[];
  sphMin?: number | string | null;
  sphMax?: number | string | null;
  cylMin?: number | string | null;
  cylMax?: number | string | null;
  isRxOrder?: boolean;
  frameMaterial?: string | null;
  frameStyle?: string | null;
  frameColor?: string | null;
  frameSize?: string | null;
  targetGender?: string | null;
  manufacturerPrice: number | string;
  costPrice: number | string;
  sellPrice: number | string;
  stockQuantity: number;
  minStockLevel: number;
  lastPriceUpdatedAt?: string | null;
  notes?: string | null;
  isActive: boolean;
}

export interface OpticalPricePreviewRow {
  productId: string;
  sku: string;
  name: string;
  brandName: string;
  category: OpticalProductCategory;
  refractiveIndex?: string | null;
  oldManufacturerPrice: number;
  newManufacturerPrice: number;
  oldCostPrice: number;
  newCostPrice: number;
  oldSellPrice: number;
  newSellPrice: number;
  sellDiffAmount: number;
  sellDiffPercent: number;
}

export interface OpticalPriceBatch {
  id: string;
  batchCode: string;
  brandId?: string | null;
  brand?: { id: string; code: string; name: string } | null;
  source: PriceUpdateSource;
  ruleSummary?: string | null;
  reason?: string | null;
  affectedCount: number;
  appliedBy?: { id: string; fullName: string; username: string };
  effectiveAt: string;
  createdAt: string;
  items?: {
    id: string;
    oldManufacturerPrice: number | string;
    newManufacturerPrice: number | string;
    oldCostPrice: number | string;
    newCostPrice: number | string;
    oldSellPrice: number | string;
    newSellPrice: number | string;
    product: {
      id: string;
      sku: string;
      name: string;
      category: OpticalProductCategory;
      refractiveIndex?: string | null;
      brand: { name: string };
    };
  }[];
}

export interface OpticalPrescriptionItem {
  id: string;
  code: string;
  visitId: string;
  patientId: string;
  doctorId: string;
  odSph?: string | null;
  odCyl?: string | null;
  odAxis?: number | null;
  odAdd?: string | null;
  odVa?: string | null;
  osSph?: string | null;
  osCyl?: string | null;
  osAxis?: number | null;
  osAdd?: string | null;
  osVa?: string | null;
  pdFar?: string | null;
  pdNear?: string | null;
  recommendedLensTypes: string[];
  renewalTargets: string[];
  lensProductId?: string | null;
  lensProductName?: string | null;
  lensQuantity: number;
  lensUnitPrice: number | string;
  frameProductId?: string | null;
  frameProductName?: string | null;
  frameUnitPrice: number | string;
  assemblyFee: number | string;
  totalAmount: number | string;
  advice?: string | null;
  labNotes?: string | null;
  status: OpticalOrderStatus;
  isPaid: boolean;
  deliveredAt?: string | null;
  createdAt: string;
  patient?: {
    id: string;
    patientCode: string;
    fullName: string;
    phone: string;
    dob?: string;
    gender?: string;
    ethnicity?: string | null;
    occupation?: string | null;
    healthInsuranceNo?: string | null;
    address?: string | null;
    weightKg?: number | string | null;
  };
  doctor?: {
    id: string;
    fullName: string;
    specialty?: string | null;
    licenseNumber?: string | null;
    maLienThongBacSi?: string;
  };
  visit?: {
    id: string;
    visitCode: string;
    finalIcd10Codes?: Icd10Entry[] | null;
    eyeExam?: EyeExamRecord | null;
  };
  clinic?: {
    maCskcb: string;
    clinicName: string;
    healthDepartment?: string | null;
    address: string;
    phone?: string | null;
    secondaryPhone?: string | null;
    website?: string | null;
    workingHours?: string | null;
    printFormTemplates?: PrintFormTemplates | null;
  } | null;
}

export const RECOMMENDED_LENS_OPTIONS = [
  { code: 'SINGLE_VISION', label: 'Kính đơn tròng / Single vision' },
  { code: 'PROGRESSIVE', label: 'Kính đa tròng / Progressive' },
  { code: 'BIFOCAL', label: 'Kính hai tròng / Bifocal' },
  { code: 'MYOPIA_CONTROL', label: 'Kính kiểm soát cận thị / Myopia control lens' },
  { code: 'HIGH_INDEX', label: 'Chiết suất cao / High index lens' },
  { code: 'PHOTOCHROMIC', label: 'Tròng đổi màu / Photochromic lens' },
  { code: 'MYOCARE', label: 'Myocare' },
  { code: 'STELLEST', label: 'Stellest' },
  { code: 'MIYOSMART', label: 'Miyosmart' },
  { code: 'NO_CHANGE', label: 'Không thay đổi' },
] as const;

export const RENEWAL_TARGET_OPTIONS = [
  { code: 'MP', label: 'MP' },
  { code: 'MT', label: 'MT' },
  { code: 'DISTANCE', label: 'Nhìn xa' },
  { code: 'NEAR', label: 'Nhìn gần' },
] as const;
