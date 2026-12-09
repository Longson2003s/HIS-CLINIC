'use client';

import { useEffect, useState } from 'react';
import { Printer, QrCode, X } from 'lucide-react';
import { Code128Barcode } from '@/components/ui/Code128Barcode';
import { PrintModalPortal } from '@/components/ui/PrintModalPortal';
import { apiClient } from '@/lib/api';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';
import {
  PrintFormTemplates,
  resolvePrintFormTemplates,
} from '@/lib/print-form-templates';
import { GuardianInfo, Icd10Entry, NationalSyncStatus } from '@/types/his.types';

interface PrintablePrescriptionItem {
  id: string;
  nationalDrugCode: string;
  medicineName: string;
  unit: string;
  quantity: number | string;
  eyeSide?: string | null;
  days?: number | null;
  dosageMorning?: string | null;
  dosageNoon?: string | null;
  dosageAfternoon?: string | null;
  dosageEvening?: string | null;
  usageInstruction: string;
  medicine?: {
    activeIngredient?: string | null;
    concentration?: string | null;
    dosageForm?: string | null;
    route?: string | null;
  } | null;
}

interface PrintablePrescription {
  id: string;
  nationalPrescriptionCode: string;
  prescriptionType: string;
  icd10Codes: Icd10Entry[];
  guardianInfo?: GuardianInfo | null;
  patientWeightKg?: number | string | null;
  treatmentDays?: number | null;
  advice?: string | null;
  followUpDate?: string | null;
  status: string;
  syncStatus: NationalSyncStatus;
  createdAt: string;
  totalAmount: number;
  qrImageUrl: string;
  qrVerifyUrl: string;
  clinic?: {
    maCskcb: string;
    clinicName: string;
    address: string;
    phone?: string | null;
    secondaryPhone?: string | null;
    website?: string | null;
    workingHours?: string | null;
    printFormTemplates?: PrintFormTemplates | null;
  } | null;
  visit?: {
    id: string;
    visitCode: string;
    queueDate?: string;
    preliminaryDiagnosis?: string | null;
    vitalSigns?: Record<string, unknown> | null;
  } | null;
  patient: {
    patientCode: string;
    fullName: string;
    dob: string;
    gender: string;
    phone: string;
    cccd?: string | null;
    healthInsuranceNo?: string | null;
    weightKg?: number | string | null;
    address?: string | null;
  };
  doctor: {
    fullName: string;
    specialty?: string | null;
    licenseNumber?: string | null;
    maLienThongBacSi: string;
  };
  items: PrintablePrescriptionItem[];
}

function formatDateVi(raw?: string): string {
  const d = raw ? new Date(raw) : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `Ngày ${dd} tháng ${mm} năm ${yyyy}`;
}

function formatDobVi(raw?: string | null): string {
  if (!raw) return '';
  const iso = raw.slice(0, 10);
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatAgeVi(dob?: string | null, referenceDate?: string): string {
  if (!dob) return '';
  const birth = new Date(dob);
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  if (Number.isNaN(birth.getTime()) || Number.isNaN(ref.getTime())) return '';

  const totalMonths =
    (ref.getFullYear() - birth.getFullYear()) * 12 +
    (ref.getMonth() - birth.getMonth()) -
    (ref.getDate() < birth.getDate() ? 1 : 0);

  if (totalMonths < 72) {
    return `${Math.max(0, totalMonths)} tháng tuổi`;
  }
  const years = Math.max(0, Math.floor(totalMonths / 12));
  return `${years} tuổi`;
}

function formatWeightKg(data: PrintablePrescription): string {
  const fromRx = data.patientWeightKg != null ? Number(data.patientWeightKg) : 0;
  const fromVitals =
    data.visit?.vitalSigns && typeof data.visit.vitalSigns === 'object'
      ? Number(data.visit.vitalSigns.weight || 0)
      : 0;
  const fromPatient = data.patient.weightKg != null ? Number(data.patient.weightKg) : 0;
  const resolved = fromRx > 0 ? fromRx : fromVitals > 0 ? fromVitals : fromPatient > 0 ? fromPatient : 0;
  if (!resolved) return '';
  return `${Number.isInteger(resolved) ? resolved : resolved.toFixed(1)} kg`;
}

function formatDiagnosisDisplay(
  icd10Codes?: Icd10Entry[] | null,
  preliminaryDiagnosis?: string | null,
): string {
  const icds = icd10Codes || [];
  const prelim = preliminaryDiagnosis?.trim() || '';

  if (prelim && icds.length > 0) {
    const missingCodes = icds
      .map((c) => c.code.trim())
      .filter((code) => code && !prelim.toUpperCase().includes(code.toUpperCase()));
    return missingCodes.length > 0 ? `${prelim} - ${missingCodes.join(', ')}` : prelim;
  }

  if (icds.length > 0) {
    return icds.map((c) => `${c.name} - ${c.code}`).join('; ');
  }

  return prelim;
}

function formatMedicineTitle(item: PrintablePrescriptionItem): string {
  const name = item.medicineName.trim();
  const active = item.medicine?.activeIngredient?.trim();
  const conc = item.medicine?.concentration?.trim();

  let title = name;
  if (active && !name.toLowerCase().includes(active.toLowerCase())) {
    title = `${active} (${name})`;
  }

  if (conc) {
    const primaryToken = conc.split(/[\s(]/)[0]?.trim();
    const alreadyHasConc =
      title.toLowerCase().includes(conc.toLowerCase()) ||
      (primaryToken && title.toLowerCase().includes(primaryToken.toLowerCase()));
    if (!alreadyHasConc) {
      title = `${title} ${conc}`;
    }
  }

  return title;
}

function formatQuantityUnit(item: PrintablePrescriptionItem): string {
  const num = Number(item.quantity);
  const qtyStr =
    Number.isFinite(num) && Number.isInteger(num) && num >= 0 && num < 10
      ? String(num).padStart(2, '0')
      : String(item.quantity);

  const unit = item.unit.trim();
  const isContainerUnit = /^(lọ|tuýp|chai|ống)$/i.test(unit);
  if (isContainerUnit && !/(ml|g)\b/i.test(unit)) {
    const source = `${item.medicine?.concentration || ''} ${item.medicineName}`;
    const volMatch = source.match(/(\d+(?:[.,]\d+)?)\s*(ml|g)\b/i);
    if (volMatch) {
      return `${qtyStr} ${unit} ${volMatch[1]} ${volMatch[2].toLowerCase()}`;
    }
  }

  return `${qtyStr} ${unit}`;
}

function formatRouteAndDaysLine(item: PrintablePrescriptionItem): string {
  const side = (item.eyeSide || '').toUpperCase();
  const combined = `${item.unit} ${item.medicine?.route || ''} ${item.medicine?.dosageForm || ''}`.toLowerCase();
  const isOintment =
    combined.includes('mỡ') || combined.includes('tra mắt') || combined.includes('tuýp');

  let action = '';
  if (side === 'OU') {
    action = isOintment ? 'Tra 2 mắt' : 'Nhỏ 2 mắt';
  } else if (side === 'OD') {
    action = isOintment ? 'Tra mắt phải' : 'Nhỏ mắt phải';
  } else if (side === 'OS') {
    action = isOintment ? 'Tra mắt trái' : 'Nhỏ mắt trái';
  } else if (side === 'ORAL') {
    action = 'Uống';
  } else if (side === 'OTHER') {
    action = 'Dùng ngoài';
  }

  const daysText = item.days && item.days > 0 ? `${item.days} ngày` : '';
  return [action, daysText].filter(Boolean).join(' ').trim();
}

function formatDoctorSignatureName(fullName: string, prefix: string): string {
  const trimmed = fullName.trim();
  if (!prefix.trim() || /^(bs|ths|ts|pgs|gs|cn|đd)/i.test(trimmed)) {
    return trimmed;
  }
  return `${prefix.trim()} ${trimmed}`;
}

export function PrescriptionPrintModal({
  prescriptionId,
  onClose,
}: {
  prescriptionId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<PrintablePrescription | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiClient.get<PrintablePrescription>(
          `/prescriptions/${prescriptionId}`,
        );
        setData(res.data);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [prescriptionId]);

  const genderLabel =
    data?.patient.gender === 'MALE'
      ? 'Nam'
      : data?.patient.gender === 'FEMALE'
        ? 'Nữ'
        : 'Khác';

  const contactPhone = data?.guardianInfo?.phone || data?.patient.phone || '';
  const guardianDisplay = data?.guardianInfo?.full_name
    ? `${data.guardianInfo.full_name}${data.guardianInfo.cccd ? ` - CCCD: ${data.guardianInfo.cccd}` : ''}`
    : '';

  const tpl = resolvePrintFormTemplates(data?.clinic?.printFormTemplates);
  const hdr = tpl.header;
  const rxTpl = tpl.prescription;
  const clinicTitle =
    hdr.clinicNameOverride.trim() ||
    data?.clinic?.clinicName ||
    CLINIC_DEFAULTS.name;
  const clinicAddress =
    hdr.addressOverride.trim() || data?.clinic?.address || CLINIC_DEFAULTS.address;
  const footerNoteLines = rxTpl.footerNotes
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <PrintModalPortal className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
      <div className="his-print-paper max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 text-black shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:p-0 print:shadow-none">
        {/* Toolbar (hidden on print) */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#164E63]">
            <QrCode className="h-4 w-4 text-[#0E7490]" />
            <span>Mẫu Đơn Thuốc Chuẩn {rxTpl.formCode}</span>
            {data && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                {data.nationalPrescriptionCode} • Sync BYT: {data.syncStatus}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || !data}
              className="flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#155E75] disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" /> In đơn thuốc (A4)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Đang tải thông tin đơn thuốc...
          </div>
        ) : (
          <div className="his-print-doc text-[13px] leading-snug text-black">
            {/* Header Row (OP004_BYT standard with top-left Barcode + Clinic Info and top-right QR) */}
            <div className="mb-3 flex items-start justify-between gap-4 border-b border-black pb-2 print:mb-2.5">
              <div className="flex items-start gap-3">
                {hdr.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={hdr.logoUrl}
                    alt={clinicTitle}
                    className="mt-1 h-14 w-auto max-w-[74px] shrink-0 object-contain"
                  />
                ) : (
                  <div className="mt-1.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-emerald-700 bg-emerald-50 text-center text-[10px] leading-tight font-bold text-emerald-800">
                    {hdr.logoBadgeTop || 'DR'}
                    <br />
                    {hdr.logoBadgeBottom || 'THOẠI'}
                  </div>
                )}
                <div className="text-[10.5px] leading-[1.32]">
                  {rxTpl.showBarcode && (
                    <>
                      <Code128Barcode
                        value={data.nationalPrescriptionCode}
                        height={18}
                        className="h-[18px] w-[142px]"
                      />
                      <div className="text-[10px] font-semibold tracking-wide">
                        {data.nationalPrescriptionCode}
                      </div>
                    </>
                  )}
                  <div className="mt-0.5 text-[11.5px] font-bold uppercase">{clinicTitle}</div>
                  {clinicAddress && <div>{clinicAddress}</div>}
                  <div>
                    {data.clinic?.phone || CLINIC_DEFAULTS.phone
                      ? `${hdr.phoneLabel}: ${data.clinic?.phone || CLINIC_DEFAULTS.phone}`
                      : ''}
                    {data.clinic?.secondaryPhone
                      ? `  ${hdr.hotlineLabel}: ${data.clinic.secondaryPhone}`
                      : ''}
                  </div>
                  {hdr.showWebsite && data.clinic?.website && (
                    <div>Website: {data.clinic.website}</div>
                  )}
                  {hdr.showWorkingHours &&
                    (data.clinic?.workingHours || CLINIC_DEFAULTS.workingHours) && (
                      <div className="italic">
                        {hdr.workingHoursPrefix}{' '}
                        {data.clinic?.workingHours || CLINIC_DEFAULTS.workingHours}
                      </div>
                    )}
                </div>
              </div>

              <div className="shrink-0 text-center text-[10px] leading-tight">
                {rxTpl.formCode && <div>{rxTpl.formCode}</div>}
                {rxTpl.showQrCode && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={data.qrImageUrl}
                    alt={data.nationalPrescriptionCode}
                    className="mx-auto my-0.5 h-14 w-14 print:h-[54px] print:w-[54px]"
                  />
                )}
                <div className="font-semibold">{data.patient.patientCode}</div>
                <div>
                  {rxTpl.ticketCodeLabel} {data.visit?.visitCode || data.nationalPrescriptionCode}
                </div>
              </div>
            </div>

            {/* Document Title */}
            <h1 className="mb-3 text-center text-[20px] font-bold tracking-wide uppercase print:mb-2.5">
              {rxTpl.title}
              {data.prescriptionType === 'n'
                ? ' GÂY NGHIỆN (N)'
                : data.prescriptionType === 'h'
                  ? ' HƯỚNG THẦN (H)'
                  : ''}
            </h1>

            {/* Patient & Clinical Administrative Block */}
            <div className="his-print-avoid-break mb-3.5 space-y-1 text-[13px] leading-[1.45]">
              <div>
                <span className="font-bold">{rxTpl.patientNameLabel}</span>{' '}
                <span className="text-[14px] font-bold uppercase">
                  {data.patient.fullName} ({data.patient.patientCode})
                </span>
              </div>

              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-5">
                  <span className="font-bold">{rxTpl.dobLabel}</span>{' '}
                  {formatDobVi(data.patient.dob)} - {formatAgeVi(data.patient.dob, data.createdAt)}
                </div>
                <div className="col-span-4">
                  <span className="font-bold">{rxTpl.weightLabel}</span> {formatWeightKg(data)}
                </div>
                <div className="col-span-3">
                  <span className="font-bold">{rxTpl.genderLabel}</span> {genderLabel}
                </div>
              </div>

              {rxTpl.showCccdRow && (
                <div>
                  <span className="font-bold">{rxTpl.cccdLabel}</span> {data.patient.cccd || ''}
                </div>
              )}

              {rxTpl.showBhytRow && data.patient.healthInsuranceNo && (
                <div>
                  <span className="font-bold">{rxTpl.bhytLabel}</span>{' '}
                  {data.patient.healthInsuranceNo}
                </div>
              )}

              <div>
                <span className="font-bold">{rxTpl.addressLabel}</span> {data.patient.address || ''}
              </div>

              <div>
                <span>{rxTpl.diagnosisLabel}</span>{' '}
                <span className="font-bold">
                  {formatDiagnosisDisplay(data.icd10Codes, data.visit?.preliminaryDiagnosis)}
                </span>
              </div>
            </div>

            {/* Medicine List (Open OP004_BYT typographic list) */}
            <div className="mb-4 space-y-3">
              {data.items.map((item, idx) => {
                const routeDays = formatRouteAndDaysLine(item);
                const usage = item.usageInstruction.trim();
                const showRouteDays =
                  Boolean(routeDays) && usage.toLowerCase() !== routeDays.toLowerCase();

                return (
                  <div key={item.id} className="his-print-avoid-break">
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className="w-5 shrink-0 text-[14px] font-bold">{idx + 1}</span>
                        <span className="text-[14px] font-bold">{formatMedicineTitle(item)}</span>
                      </div>
                      <div className="shrink-0 text-[14px] font-bold whitespace-nowrap tabular-nums">
                        {formatQuantityUnit(item)}
                      </div>
                    </div>

                    {showRouteDays && (
                      <div className="mt-0.5 pl-7 text-[12.5px] font-bold leading-snug">
                        {routeDays}
                      </div>
                    )}

                    {usage && (
                      <div className="mt-0.5 pl-7 text-[12.5px] italic leading-snug">{usage}</div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Advice & Follow-up */}
            {(data.advice || data.followUpDate) && (
              <div className="his-print-avoid-break mb-3 space-y-1 text-[13.5px]">
                {data.advice && (
                  <div>
                    {rxTpl.adviceLabel} {data.advice}
                  </div>
                )}
                {data.followUpDate && (
                  <div>
                    {rxTpl.followUpLabel} {formatDobVi(data.followUpDate)}
                  </div>
                )}
              </div>
            )}

            {/* Date & Doctor Signature */}
            <div className="his-print-avoid-break mt-3 mb-10 flex justify-end print:mb-12">
              <div className="w-64 text-center text-[13px]">
                <div>{formatDateVi(data.createdAt)}</div>
                {rxTpl.signatureTitle && (
                  <div className="mt-0.5 font-bold">{rxTpl.signatureTitle}</div>
                )}
                <div className="mt-16 font-bold print:mt-14">
                  {formatDoctorSignatureName(data.doctor.fullName, rxTpl.doctorPrefix)}
                </div>
              </div>
            </div>

            {/* Footer Legal Notice Box (Standard OP004_BYT) */}
            {rxTpl.showFooterBox && (
              <div className="his-print-avoid-break border border-black/50 px-3 py-2 text-[11px] italic leading-[1.55] text-black">
                {footerNoteLines.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
                <div>
                  {rxTpl.footerPhoneLabel} {contactPhone}
                </div>
                <div>
                  {rxTpl.footerGuardianLabel} {guardianDisplay}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </PrintModalPortal>
  );
}
