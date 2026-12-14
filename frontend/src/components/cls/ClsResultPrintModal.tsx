'use client';

import { Printer, X } from 'lucide-react';
import { PrintModalPortal } from '@/components/ui/PrintModalPortal';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';
import {
  PrintFormTemplates,
  resolvePrintFormTemplates,
} from '@/lib/print-form-templates';

export interface ClsResultPrintData {
  orderCode: string;
  visitCode?: string | null;
  serviceName: string;
  serviceCode?: string | null;
  roomName?: string | null;
  clinicalIndication?: string | null;
  doctorName?: string | null;
  patient: {
    patientCode?: string | null;
    fullName: string;
    phone?: string | null;
    dob?: string | null;
    ageYears?: number | null;
    gender?: string | null;
    address?: string | null;
  };
  result: {
    resultSummary: string;
    resultData?: Record<string, unknown> | null;
    isAbnormal?: boolean;
    performedAt?: string | null;
    performedByName?: string | null;
  };
  clinic?: {
    clinicName?: string | null;
    address?: string | null;
    phone?: string | null;
    secondaryPhone?: string | null;
    website?: string | null;
    workingHours?: string | null;
    printFormTemplates?: PrintFormTemplates | null;
  } | null;
}

interface ClsResultPrintModalProps {
  data: ClsResultPrintData;
  onClose: () => void;
}

function formatGenderVi(gender?: string | null): string {
  if (gender === 'MALE') return 'Nam';
  if (gender === 'FEMALE') return 'Nữ';
  if (gender === 'OTHER') return 'Khác';
  return '—';
}

export function ClsResultPrintModal({ data, onClose }: ClsResultPrintModalProps) {
  const tpl = resolvePrintFormTemplates(data.clinic?.printFormTemplates);
  const hdr = tpl.header;

  const clinicTitle =
    hdr.clinicNameOverride.trim() || data.clinic?.clinicName || CLINIC_DEFAULTS.name;
  const clinicAddress =
    hdr.addressOverride.trim() || data.clinic?.address || CLINIC_DEFAULTS.address;
  const clinicPhone = data.clinic?.phone || CLINIC_DEFAULTS.phone;
  const clinicHotline = data.clinic?.secondaryPhone || '';
  const clinicHours = data.clinic?.workingHours || CLINIC_DEFAULTS.workingHours;

  const metricsEntries = Object.entries(data.result.resultData || {}).filter(
    ([k, v]) => k.trim() !== '' && v !== undefined && v !== null && String(v).trim() !== '',
  );

  const performedDate = data.result.performedAt
    ? new Date(data.result.performedAt)
    : new Date();

  return (
    <PrintModalPortal className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-4">
      <div className="his-print-paper max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white text-slate-900 shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:p-0 print:shadow-none">
        {/* Toolbar (hidden when printing) */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 print:hidden">
          <div className="text-sm font-bold text-slate-900">
            Xem trước &amp; In Phiếu Kết Quả Cận Lâm Sàng
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#155E75]"
            >
              <Printer className="h-3.5 w-3.5" /> In phiếu A4
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="his-print-doc p-7 text-[13.5px] leading-relaxed text-black print:p-0">
          {/* Clinic Header */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
            <div className="flex items-start gap-3">
              {hdr.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={hdr.logoUrl}
                  alt={clinicTitle}
                  className="h-14 w-auto max-w-[74px] shrink-0 object-contain"
                />
              ) : (
                <div className="flex h-12 w-16 shrink-0 flex-col items-center justify-center rounded-lg border-2 border-slate-800 px-1 text-center">
                  <span className="text-[10px] leading-none font-extrabold uppercase">
                    {hdr.logoBadgeTop || CLINIC_DEFAULTS.logoBadgeTop}
                  </span>
                  <span className="mt-0.5 text-[8px] leading-tight font-bold uppercase">
                    {hdr.logoBadgeBottom || CLINIC_DEFAULTS.logoBadgeBottom}
                  </span>
                </div>
              )}
              <div>
                <div className="text-base font-bold uppercase text-slate-900">{clinicTitle}</div>
                <div className="text-xs text-slate-700">{clinicAddress}</div>
                <div className="text-xs text-slate-700">
                  {clinicPhone ? `${hdr.phoneLabel}: ${clinicPhone}` : ''}
                  {clinicHotline ? ` · ${hdr.hotlineLabel}: ${clinicHotline}` : ''}
                  {hdr.showWebsite && data.clinic?.website ? ` · ${data.clinic.website}` : ''}
                </div>
                {hdr.showWorkingHours && clinicHours && (
                  <div className="text-[11px] italic text-slate-600">
                    {hdr.workingHoursPrefix} {clinicHours}
                  </div>
                )}
              </div>
            </div>
            <div className="shrink-0 text-right text-xs">
              <div className="font-bold">
                Mã CĐ: <span className="font-mono">{data.orderCode}</span>
              </div>
              {data.visitCode && (
                <div className="text-slate-600">
                  Lượt khám: <span className="font-mono">{data.visitCode}</span>
                </div>
              )}
            </div>
          </div>

          {/* Title */}
          <div className="my-4 text-center">
            <h1 className="text-lg font-extrabold tracking-wide uppercase text-slate-900">
              PHIẾU KẾT QUẢ CẬN LÂM SÀNG
            </h1>
            <div className="mt-0.5 text-sm font-bold text-[#0E7490] print:text-black">
              {data.serviceName}
            </div>
          </div>

          {/* Patient & Order Metadata */}
          <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-slate-300 px-4 py-3 text-xs">
            <div>
              <span className="font-semibold">Họ tên bệnh nhân:</span>{' '}
              <strong className="uppercase">{data.patient.fullName}</strong>
            </div>
            <div>
              <span className="font-semibold">Mã BN:</span>{' '}
              <span className="font-mono">{data.patient.patientCode || '—'}</span>
            </div>
            <div>
              <span className="font-semibold">Tuổi / Giới tính:</span>{' '}
              {typeof data.patient.ageYears === 'number'
                ? `${data.patient.ageYears} tuổi`
                : data.patient.dob
                  ? new Date(data.patient.dob).toLocaleDateString('vi-VN')
                  : '—'}{' '}
              · {formatGenderVi(data.patient.gender)}
            </div>
            <div>
              <span className="font-semibold">Điện thoại:</span> {data.patient.phone || '—'}
            </div>
            {data.patient.address && (
              <div className="col-span-2">
                <span className="font-semibold">Địa chỉ:</span> {data.patient.address}
              </div>
            )}
            <div>
              <span className="font-semibold">Bác sĩ chỉ định:</span>{' '}
              {data.doctorName || '—'}
            </div>
            <div>
              <span className="font-semibold">Phòng thực hiện:</span>{' '}
              {data.roomName || 'Phòng Cận lâm sàng'}
            </div>
            {data.clinicalIndication && (
              <div className="col-span-2">
                <span className="font-semibold">Chỉ định lâm sàng:</span> {data.clinicalIndication}
              </div>
            )}
          </div>

          {/* Structured Metrics Table */}
          {metricsEntries.length > 0 && (
            <div className="mb-4">
              <div className="mb-1.5 text-xs font-bold uppercase text-slate-800">
                1. Các thông số / Chỉ số ghi nhận
              </div>
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="w-1/2 border border-slate-400 px-3 py-1.5 text-left font-bold">
                      Thông số
                    </th>
                    <th className="w-1/2 border border-slate-400 px-3 py-1.5 text-left font-bold">
                      Kết quả
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {metricsEntries.map(([key, val]) => (
                    <tr key={key}>
                      <td className="border border-slate-300 px-3 py-1.5 font-medium">{key}</td>
                      <td className="border border-slate-300 px-3 py-1.5 font-mono font-semibold">
                        {String(val)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Diagnostic Conclusion */}
          <div className="mb-6">
            <div className="mb-1.5 text-xs font-bold uppercase text-slate-800">
              {metricsEntries.length > 0 ? '2. Kết luận cận lâm sàng' : 'Kết luận cận lâm sàng'}
            </div>
            <div
              className={`rounded-lg border p-3.5 text-sm whitespace-pre-line ${
                data.result.isAbnormal
                  ? 'border-rose-400 bg-rose-50/40 font-semibold text-rose-950 print:border-slate-800 print:bg-white print:text-black'
                  : 'border-slate-400 bg-slate-50/30 text-slate-900 print:bg-white'
              }`}
            >
              {data.result.resultSummary}
              {data.result.isAbnormal && (
                <div className="mt-2 text-xs font-bold uppercase text-rose-700 print:text-black">
                  * Lưu ý: Kết quả có dấu hiệu bất thường — cần bác sĩ lâm sàng đánh giá trực tiếp.
                </div>
              )}
            </div>
          </div>

          {/* Signature Block */}
          <div className="mt-8 flex justify-end">
            <div className="w-64 text-center text-xs">
              <div className="italic">
                Ngày {performedDate.getDate()} tháng {performedDate.getMonth() + 1} năm{' '}
                {performedDate.getFullYear()}
              </div>
              <div className="mt-1 font-bold uppercase">Bác sĩ / Kỹ thuật viên thực hiện</div>
              <div className="text-[11px] italic text-slate-600">(Ký, ghi rõ họ tên)</div>
              <div className="mt-14 font-bold">
                {data.result.performedByName || data.doctorName || ''}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PrintModalPortal>
  );
}
