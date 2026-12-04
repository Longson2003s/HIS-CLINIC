'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, QrCode, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  PrintFormTemplatesConfig,
  resolvePrintFormTemplates,
} from '@/lib/print-form-templates';
import { GuardianInfo, Icd10Entry, NationalSyncStatus } from '@/types/his.types';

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
    printFormTemplates?: Partial<PrintFormTemplatesConfig> | null;
  } | null;
  visit?: {
    id: string;
    visitCode: string;
    queueDate: string;
    vitalSigns?: Record<string, unknown> | null;
    preliminaryDiagnosis?: string | null;
  } | null;
  patient: {
    patientCode: string;
    fullName: string;
    dob: string;
    gender: string;
    phone: string;
    cccd?: string | null;
    healthInsuranceNo?: string | null;
    address?: string | null;
    weightKg?: number | string | null;
  };
  doctor: {
    fullName: string;
    specialty?: string | null;
    licenseNumber?: string | null;
    maLienThongBacSi: string;
  };
  items: {
    id: string;
    nationalDrugCode: string;
    medicineName: string;
    unit: string;
    quantity: number | string;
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
  }[];
}

// Standard ISO/IEC 16388 Code 39 patterns (n = narrow 1u, w = wide 3u)
const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
};

function Code39Barcode({ value }: { value: string }) {
  const { bars, totalWidth } = useMemo(() => {
    const sanitized = `*${value
      .toUpperCase()
      .split('')
      .filter((ch) => Boolean(CODE39_MAP[ch]))
      .join('')}*`;
    const rects: Array<{ x: number; w: number }> = [];
    let cursor = 0;

    for (let c = 0; c < sanitized.length; c++) {
      const pattern = CODE39_MAP[sanitized[c]];
      if (!pattern) continue;
      for (let i = 0; i < pattern.length; i++) {
        const width = pattern[i] === 'w' ? 3 : 1;
        if (i % 2 === 0) {
          rects.push({ x: cursor, w: width });
        }
        cursor += width;
      }
      // Inter-character narrow gap
      cursor += 1;
    }

    return { bars: rects, totalWidth: Math.max(cursor, 1) };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 28`}
      preserveAspectRatio="none"
      className="h-[22px] w-[150px] block"
      role="img"
      aria-label={`Mã vạch đơn thuốc ${value}`}
    >
      {bars.map((bar, idx) => (
        <rect key={idx} x={bar.x} y={0} width={bar.w} height={28} fill="#000000" />
      ))}
    </svg>
  );
}

function formatDateDmy(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatVietnameseFullDate(dateStr?: string | null): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `Ngày ${dd} tháng ${mm} năm ${yyyy}`;
}

function formatAgeLabel(dobStr?: string | null, refDateStr?: string | null): string {
  if (!dobStr) return '';
  const dob = new Date(dobStr);
  const ref = refDateStr ? new Date(refDateStr) : new Date();
  if (Number.isNaN(dob.getTime()) || Number.isNaN(ref.getTime())) return '';

  let months =
    (ref.getFullYear() - dob.getFullYear()) * 12 + (ref.getMonth() - dob.getMonth());
  if (ref.getDate() < dob.getDate()) months -= 1;
  months = Math.max(0, months);

  if (months < 72) {
    return `${months} tháng tuổi`;
  }
  const years = Math.floor(months / 12);
  return `${years} tuổi`;
}

function formatPaddedQuantity(qty: number | string): string {
  const num = Number(qty);
  if (Number.isNaN(num)) return String(qty);
  if (Number.isInteger(num) && num >= 0 && num < 10) {
    return `0${num}`;
  }
  return String(num);
}

function formatMedicineDisplayTitle(
  item: PrintablePrescription['items'][number],
  includeActiveIngredient: boolean,
): string {
  const name = item.medicineName.trim();
  if (!includeActiveIngredient) return name;
  const active = item.medicine?.activeIngredient?.trim();
  const conc = item.medicine?.concentration?.trim();

  let title = name;
  if (active && !name.toLowerCase().includes(active.toLowerCase())) {
    title = `${active} (${name})`;
  }
  if (conc && !title.toLowerCase().includes(conc.toLowerCase())) {
    title = `${title} ${conc}`;
  }
  return title;
}

function formatDoctorSignatureName(fullName: string, titlePrefix: string): string {
  const trimmed = fullName.trim();
  const prefix = titlePrefix.trim();
  if (!prefix) return trimmed;
  if (/^(BS\.?|BSCK|ThS|TS|PGS|GS)/i.test(trimmed)) {
    return trimmed;
  }
  return `${prefix} ${trimmed}`;
}

function formatDiagnosisLine(
  icd10Codes: Icd10Entry[],
  preliminaryDiagnosis?: string | null,
): string {
  const icdParts = (icd10Codes || []).map((c) => `${c.name} - ${c.code}`);
  const prelim = preliminaryDiagnosis?.trim();
  if (prelim && icdParts.length > 0) {
    const alreadyCovered = icd10Codes.some(
      (c) => c.name.toLowerCase() === prelim.toLowerCase(),
    );
    return alreadyCovered ? icdParts.join('; ') : `${prelim} (${icdParts.join('; ')})`;
  }
  if (icdParts.length > 0) return icdParts.join('; ');
  return prelim || '—';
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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

  const resolvedWeight = useMemo(() => {
    if (!data) return null;
    if (data.patientWeightKg !== null && data.patientWeightKg !== undefined && String(data.patientWeightKg) !== '') {
      return Number(data.patientWeightKg);
    }
    const vitalW = data.visit?.vitalSigns?.weight;
    if (vitalW !== null && vitalW !== undefined && !Number.isNaN(Number(vitalW))) {
      return Number(vitalW);
    }
    if (data.patient.weightKg !== null && data.patient.weightKg !== undefined) {
      return Number(data.patient.weightKg);
    }
    return null;
  }, [data]);

  const genderLabel =
    data?.patient.gender === 'MALE'
      ? 'Nam'
      : data?.patient.gender === 'FEMALE'
        ? 'Nữ'
        : 'Khác';

  const rxTitleSuffix =
    data?.prescriptionType === 'n'
      ? ' "N"'
      : data?.prescriptionType === 'h'
        ? ' "H"'
        : '';

  const guardianText = data?.guardianInfo?.full_name
    ? [
        data.guardianInfo.full_name,
        data.guardianInfo.cccd ? `CCCD: ${data.guardianInfo.cccd}` : '',
        data.guardianInfo.phone ? `SĐT: ${data.guardianInfo.phone}` : '',
      ]
        .filter(Boolean)
        .join(' - ')
    : '';

  const tpl = useMemo(
    () => resolvePrintFormTemplates(data?.clinic?.printFormTemplates).prescription,
    [data?.clinic?.printFormTemplates],
  );

  const clinicName = tpl.headerClinicName.trim() || data?.clinic?.clinicName || 'PHÒNG KHÁM ĐA KHOA HIS';
  const clinicAddress = tpl.headerAddress.trim() || data?.clinic?.address || '';
  const clinicPhone = tpl.headerPhone.trim() || data?.clinic?.phone || '';
  const clinicHotline = tpl.headerHotline.trim() || data?.clinic?.secondaryPhone || '';
  const clinicWebsite = tpl.headerWebsite.trim() || data?.clinic?.website || '';
  const clinicWorkingHours = tpl.headerWorkingHours.trim() || data?.clinic?.workingHours || '';
  const logoBadgeText = tpl.logoBadgeText.trim() || data?.clinic?.maCskcb || 'HIS';

  const modalContent = (
    <div className="his-print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 print:static print:inset-auto print:block print:bg-white print:p-0">
      <div className="his-print-paper max-h-[94vh] w-full max-w-[794px] overflow-y-auto rounded-2xl bg-white text-black shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:shadow-none">
        {/* Screen-only Action Toolbar */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 print:hidden">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <QrCode className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span>
              Đơn Thuốc Điện Tử Quốc Gia{tpl.formCode ? ` (Mẫu ${tpl.formCode})` : ''}
            </span>
            {data && (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                BYT: {data.syncStatus}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || !data}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#155E75] disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" /> In đơn thuốc
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ in đơn thuốc"
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="py-16 text-center text-xs text-slate-500">
            Đang tải thông tin đơn thuốc...
          </div>
        ) : (
          <div
            className="flex min-h-[1000px] flex-col justify-between bg-white px-9 py-7 text-black print:min-h-[258mm] print:px-[4mm] print:py-0"
            style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
          >
            <div>
              {/* TOP HEADER: Clinic Emblem + Barcode + Info | Right QR + Codes */}
              <div className="flex items-start justify-between gap-4 border-b border-black pb-2.5">
                <div className="flex items-start gap-3">
                  {/* Compact Clinic Medical Cross Emblem */}
                  {tpl.showLogo && (
                    <div className="mt-1 flex shrink-0 flex-col items-center">
                      <svg viewBox="0 0 48 48" className="h-11 w-11" aria-hidden="true">
                        <path
                          d="M17 5h14v12h12v14H31v12H17V31H5V17h12V5z"
                          fill="#059669"
                        />
                        <circle cx="24" cy="24" r="6.5" fill="#ffffff" />
                        <path
                          d="M21 24h6M24 21v6"
                          stroke="#059669"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="mt-0.5 text-[8px] font-bold tracking-tight text-emerald-800 uppercase">
                        {logoBadgeText}
                      </span>
                    </div>
                  )}

                  {/* Barcode + Clinic Details */}
                  <div className="text-[11px] leading-[1.35] text-black">
                    {tpl.showBarcode && (
                      <div className="mb-0.5">
                        <Code39Barcode value={data.nationalPrescriptionCode} />
                        <div className="mt-0.5 text-[10px] tracking-wide">
                          {data.nationalPrescriptionCode.toUpperCase()}
                        </div>
                      </div>
                    )}
                    <div className="text-[12px] font-bold uppercase leading-tight">
                      {clinicName}
                    </div>
                    {clinicAddress && <div>{clinicAddress}</div>}
                    {(clinicPhone || clinicHotline) && (
                      <div>
                        {clinicPhone ? `Tel: ${clinicPhone}` : ''}
                        {clinicPhone && clinicHotline ? '  ' : ''}
                        {clinicHotline ? `Hotline: ${clinicHotline}` : ''}
                      </div>
                    )}
                    {tpl.showWebsite && clinicWebsite && <div>Website: {clinicWebsite}</div>}
                    {tpl.showWorkingHours && clinicWorkingHours && (
                      <div className="mt-0.5 whitespace-pre-line text-[10px] italic">
                        *Giờ khám bệnh: {clinicWorkingHours}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right QR Code & Document Identifiers */}
                <div className="shrink-0 text-center text-[10px] leading-[1.3] text-black">
                  {tpl.formCode && <div className="mb-0.5 font-normal">{tpl.formCode}</div>}
                  {tpl.showQrCode && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={data.qrImageUrl}
                      alt={data.nationalPrescriptionCode}
                      className="mx-auto block h-[68px] w-[68px]"
                    />
                  )}
                  <div className="mt-0.5">{data.patient.patientCode}</div>
                  <div>
                    {tpl.labelTicketCode}: {data.visit?.visitCode || data.nationalPrescriptionCode}
                  </div>
                </div>
              </div>

              {/* TITLE */}
              <div className="mt-3 mb-2.5 text-center">
                <h1 className="text-[20px] font-bold tracking-wide uppercase">
                  {tpl.title || 'ĐƠN THUỐC'}
                  {rxTitleSuffix}
                </h1>
              </div>

              {/* PATIENT INFORMATION & DIAGNOSIS */}
              <div className="space-y-0.5 text-[13.5px] leading-[1.55]">
                <div>
                  <span className="font-semibold">{tpl.labelPatientName}:</span>{' '}
                  <span className="text-[15px] font-bold uppercase">
                    {data.patient.fullName}
                  </span>{' '}
                  <span className="font-bold">({data.patient.patientCode})</span>
                </div>

                <div className="grid grid-cols-12 gap-2">
                  <div className={tpl.showWeight ? 'col-span-5' : 'col-span-8'}>
                    <span className="font-semibold">{tpl.labelDob}:</span>{' '}
                    {formatDateDmy(data.patient.dob)}
                    {formatAgeLabel(data.patient.dob, data.createdAt)
                      ? ` - ${formatAgeLabel(data.patient.dob, data.createdAt)}`
                      : ''}
                  </div>
                  {tpl.showWeight && (
                    <div className="col-span-4">
                      <span className="font-semibold">{tpl.labelWeight}:</span>{' '}
                      {resolvedWeight ? `${resolvedWeight} kg` : '—'}
                    </div>
                  )}
                  <div className={tpl.showWeight ? 'col-span-3' : 'col-span-4'}>
                    <span className="font-semibold">{tpl.labelGender}:</span> {genderLabel}
                  </div>
                </div>

                {tpl.showIdNumber && (
                  <div>
                    <span className="font-semibold">{tpl.labelIdNumber}:</span>{' '}
                    {data.patient.cccd || ''}
                  </div>
                )}

                {tpl.showInsurance && (
                  <div>
                    <span className="font-semibold">{tpl.labelInsurance}:</span>{' '}
                    {data.patient.healthInsuranceNo || ''}
                  </div>
                )}

                {tpl.showAddress && (
                  <div>
                    <span className="font-semibold">{tpl.labelAddress}:</span>{' '}
                    {data.patient.address || ''}
                  </div>
                )}

                <div>
                  <span className="font-semibold">{tpl.labelDiagnosis}:</span>{' '}
                  <span className="font-bold">
                    {formatDiagnosisLine(data.icd10Codes, data.visit?.preliminaryDiagnosis)}
                  </span>
                </div>
              </div>

              {/* MEDICATION LIST (Borderless numbered clinical list) */}
              <div className="mt-3 space-y-2.5">
                {data.items.map((item, idx) => {
                  const routeAndDays = [
                    item.medicine?.route?.trim() || '',
                    item.days ? `${item.days} ngày` : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-4 text-[14px]"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <span className="w-5 shrink-0 font-bold tabular-nums">{idx + 1}</span>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold leading-snug">
                            {formatMedicineDisplayTitle(item, tpl.showActiveIngredient)}
                          </div>
                          {tpl.showRouteAndDays && routeAndDays && (
                            <div className="mt-0.5 text-[12.5px] font-semibold leading-snug">
                              {routeAndDays}
                            </div>
                          )}
                          <div className="text-[12.5px] italic leading-snug">
                            {item.usageInstruction}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 whitespace-nowrap text-right font-bold tabular-nums">
                        {formatPaddedQuantity(item.quantity)} {item.unit}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* ADVICE & FOLLOW-UP */}
              {(data.advice || data.followUpDate) && (
                <div className="mt-3.5 space-y-0.5 text-[13.5px] leading-[1.5]">
                  {data.advice && (
                    <div>
                      <span>{tpl.labelAdvice}:</span> {data.advice}
                    </div>
                  )}
                  {data.followUpDate && (
                    <div>
                      <span>{tpl.labelFollowUp}:</span> {formatDateDmy(data.followUpDate)}
                    </div>
                  )}
                </div>
              )}

              {/* DATE & DOCTOR SIGNATURE */}
              <div className="mt-4 flex justify-end">
                <div className="w-[260px] text-center text-[13.5px]">
                  <div>{formatVietnameseFullDate(data.createdAt)}</div>
                  <div className="mt-16 font-bold">
                    {formatDoctorSignatureName(data.doctor.fullName, tpl.doctorTitlePrefix)}
                  </div>
                </div>
              </div>
            </div>

            {/* BOTTOM FRAMED FOOTER NOTE BOX */}
            {tpl.showFooterBox && (
              <div className="mt-10 break-inside-avoid border border-slate-700 px-3 py-2 text-[11.5px] italic leading-[1.55] text-black">
                {tpl.footerNotes
                  .filter((line) => line.trim())
                  .map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                {tpl.showContactPhone && (
                  <div>
                    {tpl.labelContactPhone}: {data.patient.phone || ''}
                  </div>
                )}
                {tpl.showGuardianLine && (
                  <div>
                    {tpl.labelGuardian}: {guardianText}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (!mounted) return null;
  return createPortal(modalContent, document.body);
}
