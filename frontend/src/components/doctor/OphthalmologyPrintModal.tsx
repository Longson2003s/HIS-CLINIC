'use client';

import { useState } from 'react';
import { Check, Printer, X } from 'lucide-react';
import { PrintModalPortal } from '@/components/ui/PrintModalPortal';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';
import { formatGroupedDiagnoses } from '@/lib/diagnosis';
import {
  PrintFormTemplates,
  resolvePrintFormTemplates,
} from '@/lib/print-form-templates';
import {
  EyeExamRecord,
  EyeRefractionBlock,
  Icd10Entry,
  OpticalPrescriptionItem,
  RECOMMENDED_LENS_OPTIONS,
  RENEWAL_TARGET_OPTIONS,
} from '@/types/his.types';

export type OphthalmologyPrintMode = 'refraction' | 'prescription' | 'prescription_only';

export interface OphthalmologyPrintData {
  mode: OphthalmologyPrintMode;
  formCode?: string;
  clinic?: {
    maCskcb?: string;
    clinicName?: string;
    address?: string;
    phone?: string | null;
    secondaryPhone?: string | null;
    website?: string | null;
    workingHours?: string | null;
    printFormTemplates?: PrintFormTemplates | null;
  } | null;
  patient: {
    patientCode: string;
    fullName: string;
    dob: string;
    gender: string;
    ageYears?: number;
    weightKg?: number | string | null;
    ethnicity?: string | null;
    occupation?: string | null;
    healthInsuranceNo?: string | null;
    address?: string | null;
  };
  diagnosisText?: string;
  icd10Codes?: Icd10Entry[] | null;
  doctorName?: string;
  createdAt?: string;
  eyeExam?: EyeExamRecord | null;
  opticalPrescription?: OpticalPrescriptionItem | null;
}

function formatDateVi(raw?: string): string {
  const d = raw ? new Date(raw) : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `Ngày ${dd} tháng ${mm} năm ${yyyy}`;
}

function formatDobVi(dob: string): string {
  if (!dob) return '';
  const iso = dob.slice(0, 10);
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatPdPair(block?: EyeRefractionBlock | null): string {
  const far = block?.pdFar?.trim();
  const near = block?.pdNear?.trim();
  if (!far && !near) return '/ mm';
  return `${far || ''}/${near || ''} mm`;
}

function PrintRefractionTable({
  title,
  block,
  includeAdd = true,
}: {
  title: string;
  block?: EyeRefractionBlock | null;
  includeAdd?: boolean;
}) {
  const od = block?.od;
  const os = block?.os;
  return (
    <div className="his-print-avoid-break mb-2.5 print:mb-1.5">
      <div className="mb-0.5 text-[12px] font-semibold text-black">{title}</div>
      <table className="w-full border-collapse border border-black text-[11px] text-black">
        <thead>
          <tr>
            <th className="w-10 border border-black px-1.5 py-1 text-left font-normal print:py-0.5" />
            <th className="w-24 border border-black px-1.5 py-1 text-left font-normal print:py-0.5">Không Kính</th>
            <th className="w-16 border border-black px-1.5 py-1 text-left font-normal print:py-0.5">Cầu</th>
            <th className="w-16 border border-black px-1.5 py-1 text-left font-normal print:py-0.5">Trụ</th>
            <th className="w-16 border border-black px-1.5 py-1 text-left font-normal print:py-0.5">Trục</th>
            <th className="w-20 border border-black px-1.5 py-1 text-left font-normal print:py-0.5">Có Kính</th>
            {includeAdd && (
              <th className="w-20 border border-black px-1.5 py-1 text-left font-normal print:py-0.5">ADD</th>
            )}
            <th className="w-28 border border-black px-1.5 py-1 text-left font-normal print:py-0.5">KCĐT</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">MP</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{od?.vaUncorrected || ''}</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{od?.sph || ''}</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{od?.cyl || ''}</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{od?.axis || ''}</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{od?.vaCorrected || ''}</td>
            {includeAdd && (
              <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{od?.add || ''}</td>
            )}
            <td rowSpan={2} className="border border-black px-1.5 py-1 text-center font-bold print:py-0.5">
              {formatPdPair(block)}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">MT</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{os?.vaUncorrected || ''}</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{os?.sph || ''}</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{os?.cyl || ''}</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{os?.axis || ''}</td>
            <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{os?.vaCorrected || ''}</td>
            {includeAdd && (
              <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{os?.add || ''}</td>
            )}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function OphthalmologyPrintModal({
  data,
  onClose,
}: {
  data: OphthalmologyPrintData;
  onClose: () => void;
}) {
  const [printMode, setPrintMode] = useState<OphthalmologyPrintMode>(data.mode);
  const rx = data.opticalPrescription;
  const ex = data.eyeExam;
  const showOpticalRxPage = Boolean(rx) && (printMode === 'prescription' || printMode === 'prescription_only');
  const showRefractionPage = printMode !== 'prescription_only' || !rx;

  const tpl = resolvePrintFormTemplates(data.clinic?.printFormTemplates);
  const hdr = tpl.header;
  const oph = tpl.ophthalmology;

  const clinicTitle =
    hdr.clinicNameOverride.trim() ||
    data.clinic?.clinicName ||
    CLINIC_DEFAULTS.name;
  const clinicAddress =
    hdr.addressOverride.trim() ||
    data.clinic?.address ||
    CLINIC_DEFAULTS.address;

  const formCode = rx?.code || ex?.formCode || data.formCode || 'OP002';
  const qrData = encodeURIComponent(`${oph.formCode || 'OP002_BYT'}|${data.patient.patientCode}|${formCode}`);
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=${qrData}`;

  const diagnosisDisplay =
    formatGroupedDiagnoses(data.icd10Codes, {
      codePosition: 'before',
      preliminaryDiagnosis: data.diagnosisText,
    }) ||
    ex?.conclusion ||
    '';

  const adviceText =
    (showOpticalRxPage ? rx?.advice : undefined) ||
    ex?.refractionAdvice ||
    oph.defaultAdvice ||
    '';
  const adviceLines = adviceText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const age =
    data.patient.ageYears ??
    Math.max(0, new Date().getFullYear() - new Date(data.patient.dob).getFullYear());

  const renderClinicHeader = () => (
    <div className="mb-3 flex items-start justify-between gap-4 print:mb-2">
      <div className="flex items-start gap-3">
        {hdr.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={hdr.logoUrl}
            alt={clinicTitle}
            className="h-14 w-auto max-w-[74px] shrink-0 object-contain"
          />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-emerald-700 bg-emerald-50 text-center text-[10px] font-bold text-emerald-800">
            {hdr.logoBadgeTop || 'DR'}
            <br />
            {hdr.logoBadgeBottom || 'THOẠI'}
          </div>
        )}
        <div className="text-[11px] leading-tight">
          <div className="text-[12px] font-bold uppercase">{clinicTitle}</div>
          <div>{clinicAddress}</div>
          {(data.clinic?.secondaryPhone || CLINIC_DEFAULTS.secondaryPhone) && (
            <div>
              {hdr.hotlineLabel}: {data.clinic?.secondaryPhone || CLINIC_DEFAULTS.secondaryPhone}
            </div>
          )}
          {hdr.showWebsite && data.clinic?.website && (
            <div>Website: {data.clinic.website}</div>
          )}
          {hdr.showWorkingHours && (data.clinic?.workingHours || CLINIC_DEFAULTS.workingHours) && (
            <div className="italic">
              {hdr.workingHoursPrefix} {data.clinic?.workingHours || CLINIC_DEFAULTS.workingHours}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 text-center text-[10px]">
        {oph.formCode && <div className="font-semibold italic">{oph.formCode}</div>}
        {oph.showQrCode && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrUrl}
            alt={formCode}
            className="mx-auto my-0.5 h-14 w-14 border border-slate-300 print:h-12 print:w-12"
          />
        )}
        <div className="font-mono font-bold">{data.patient.patientCode}</div>
        <div>
          {oph.ticketCodeLabel} {formCode}
        </div>
      </div>
    </div>
  );

  const renderPatientInfo = () => (
    <div className="mb-3 space-y-1 text-[12px] print:mb-2 print:space-y-0.5">
      <div className="flex flex-wrap gap-x-6">
        <div>
          <span className="font-bold">{oph.patientNameLabel}</span>{' '}
          <span className="text-[13px] font-bold uppercase">
            {data.patient.fullName} ({data.patient.patientCode})
          </span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <span className="font-bold">{oph.dobLabel}</span> {formatDobVi(data.patient.dob)} -{' '}
          {age} tuổi
        </div>
        <div>
          <span className="font-bold">{oph.weightLabel}</span>{' '}
          {data.patient.weightKg ? `${data.patient.weightKg} kg` : ''}
        </div>
        <div>
          <span className="font-bold">{oph.genderLabel}</span>{' '}
          {data.patient.gender === 'MALE'
            ? 'Nam'
            : data.patient.gender === 'FEMALE'
              ? 'Nữ'
              : 'Khác'}
        </div>
      </div>
      {oph.showEthnicityOccupation && (
        <div className="grid grid-cols-3 gap-2">
          <div>
            <span className="font-bold">{oph.ethnicityLabel}</span>{' '}
            {data.patient.ethnicity || 'Kinh'}
          </div>
          <div className="col-span-2">
            <span className="font-bold">{oph.occupationLabel}</span>{' '}
            {data.patient.occupation || ''}
          </div>
        </div>
      )}
      {data.patient.healthInsuranceNo && (
        <div>
          <span className="font-bold">{oph.bhytLabel}</span> {data.patient.healthInsuranceNo}
        </div>
      )}
      <div>
        <span className="font-bold">{oph.addressLabel}</span> {data.patient.address || ''}
      </div>
      <div>
        <span className="font-bold">{oph.diagnosisLabel}</span> {diagnosisDisplay}
      </div>
    </div>
  );

  const renderAdviceAndSignature = (includeConclusion: boolean) => (
    <>
      {/* Lời dặn */}
      <div className="his-print-avoid-break mb-4 print:mb-2">
        <div className="mb-1 text-[12px] underline italic print:mb-0.5">{oph.adviceLabel}</div>
        {includeConclusion && ex?.conclusion && (
          <div className="mb-1 text-[13px] font-bold italic">{ex.conclusion}</div>
        )}
        <div className="space-y-0.5 text-[11px] font-bold italic">
          {adviceLines.length > 0 ? (
            adviceLines.map((line, i) => <div key={i}>{line}</div>)
          ) : (
            <div className="font-normal text-slate-500">—</div>
          )}
        </div>
      </div>

      {/* Date & Signature */}
      <div className="his-print-avoid-break mt-6 flex justify-end print:mt-3">
        <div className="w-60 text-center text-[12px]">
          <div>{formatDateVi(rx?.createdAt || ex?.createdAt || data.createdAt)}</div>
          {oph.signatureTitle && <div className="mt-0.5 font-bold">{oph.signatureTitle}</div>}
          <div className="mt-12 font-bold print:mt-9">
            {data.doctorName || rx?.doctor?.fullName || 'Bác sĩ khám bệnh'}
          </div>
        </div>
      </div>

      {oph.footerNote && (
        <div className="his-print-avoid-break mt-4 border-t border-black/40 pt-1.5 text-[11px] italic">
          {oph.footerNote}
        </div>
      )}
    </>
  );

  return (
    <PrintModalPortal className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
      <div className="his-print-paper max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 text-black shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:p-0 print:shadow-none">
        {/* Toolbar (hidden on print) */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-[#164E63]">
              Mẫu in Chuẩn {oph.formCode}
            </span>
            {rx && (
              <div className="flex rounded-lg border border-[#CBE4EC] bg-[#F4FAFC] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPrintMode('refraction')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    printMode === 'refraction'
                      ? 'bg-[#0E7490] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Phiếu Đo Khúc Xạ
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('prescription')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    printMode === 'prescription'
                      ? 'bg-[#0E7490] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đo Khúc Xạ + Đơn Kính
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('prescription_only')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    printMode === 'prescription_only'
                      ? 'bg-[#0E7490] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Chỉ Đơn Kính
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#155E75]"
            >
              <Printer className="h-3.5 w-3.5" /> In phiếu (A4)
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

        {/* Printable Document Body (Matches OP002_BYT PDFs) */}
        <div className="his-print-doc text-[13px] leading-snug text-black">
          {/* Page 1: KẾT QUẢ ĐO THỊ LỰC / KHÚC XẠ */}
          {showRefractionPage && (
            <div>
              {renderClinicHeader()}

              {/* Document Title */}
              <h1 className="mb-3 text-center text-[17px] font-bold tracking-wide uppercase print:mb-2">
                {oph.title}
              </h1>

              {renderPatientInfo()}

              {/* 3 Main Measurement Tables */}
              <PrintRefractionTable title={oph.oldGlassTitle} block={ex?.oldGlass} includeAdd />
              <PrintRefractionTable
                title={oph.currentRefractionTitle}
                block={ex?.currentRefraction}
                includeAdd
              />
              <PrintRefractionTable
                title={oph.cycloplegicTitle}
                block={ex?.cycloplegicRefraction}
                includeAdd
              />

              {/* Skiascopy */}
              <div className="his-print-avoid-break mb-3 print:mb-2">
                <div className="mb-1 text-[12px] font-semibold print:mb-0.5">{oph.skiascopyTitle}</div>
                <div className="grid grid-cols-2 gap-6 pl-4">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">MP</span>
                    <div className="min-h-[24px] flex-1 border border-black px-2 py-0.5 font-bold print:min-h-[20px]">
                      {ex?.skiascopyOd || ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">MT</span>
                    <div className="min-h-[24px] flex-1 border border-black px-2 py-0.5 font-bold print:min-h-[20px]">
                      {ex?.skiascopyOs || ''}
                    </div>
                  </div>
                </div>
              </div>

              {/* Refraction-only mode: Kính Đề Nghị + Lời dặn + Chữ ký on Page 1 */}
              {!showOpticalRxPage && (
                <>
                  <PrintRefractionTable
                    title={oph.recommendedGlassTitle}
                    block={ex?.recommendedGlass}
                    includeAdd={false}
                  />
                  {renderAdviceAndSignature(true)}
                </>
              )}
            </div>
          )}

          {/* Page 2 (or standalone): ĐƠN KÍNH with full clinic header & patient info */}
          {showOpticalRxPage && rx && (
            <div
              className={
                showRefractionPage
                  ? 'his-print-page-break mt-6 border-t-2 border-dashed border-slate-300 pt-6 print:mt-0 print:border-0 print:pt-0'
                  : ''
              }
            >
              {renderClinicHeader()}

              <h2 className="mb-3 text-center text-[17px] font-bold tracking-wide uppercase print:mb-2">
                {oph.opticalRxTitle}
              </h2>

              {renderPatientInfo()}

              <div className="his-print-avoid-break mb-3 print:mb-2">
                <div className="mb-2.5 grid grid-cols-12 items-start gap-4 print:mb-1.5">
                  {/* Left: OD / OS / KCĐT table */}
                  <div className="col-span-8">
                    <table className="w-full border-collapse border border-black text-[11px]">
                      <thead>
                        <tr>
                          <th className="w-10 border border-black px-1.5 py-1 text-left font-normal print:py-0.5" />
                          <th className="border border-black px-1.5 py-1 text-left font-normal print:py-0.5">Cầu</th>
                          <th className="border border-black px-1.5 py-1 text-left font-normal print:py-0.5">Trụ</th>
                          <th className="border border-black px-1.5 py-1 text-left font-normal print:py-0.5">Trục</th>
                          <th className="border border-black px-1.5 py-1 text-left font-normal print:py-0.5">ADD</th>
                          <th className="w-24 border border-black px-1.5 py-1 text-left font-normal print:py-0.5">KCĐT</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">MP</td>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{rx.odSph || ''}</td>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{rx.odCyl || ''}</td>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">
                            {rx.odAxis != null ? rx.odAxis : ''}
                          </td>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{rx.odAdd || ''}</td>
                          <td rowSpan={2} className="border border-black px-1.5 py-1 text-center font-bold print:py-0.5">
                            {rx.pdFar || rx.pdNear ? `${rx.pdFar || ''}/${rx.pdNear || ''} mm` : '/ mm'}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">MT</td>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{rx.osSph || ''}</td>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{rx.osCyl || ''}</td>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">
                            {rx.osAxis != null ? rx.osAxis : ''}
                          </td>
                          <td className="border border-black px-1.5 py-1 font-bold print:py-0.5">{rx.osAdd || ''}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Right: Đề nghị cấp mới / thay mới tròng kính */}
                  <div className="col-span-4 text-[11px]">
                    <div className="mb-1.5 font-semibold print:mb-1">{oph.renewalTargetsTitle}</div>
                    <div className="grid grid-cols-2 gap-1.5 print:gap-1">
                      {RENEWAL_TARGET_OPTIONS.map((opt) => {
                        const checked = (rx.renewalTargets || []).includes(opt.code);
                        return (
                          <div key={opt.code} className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[2px] border ${
                                checked
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-500 bg-white'
                              }`}
                            >
                              {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                            </span>
                            <span>{opt.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 10 Loại tròng đề nghị */}
                <div className="text-[11px]">
                  <div className="mb-1 font-semibold print:mb-0.5">{oph.recommendedLensTitle}</div>
                  <div className="grid grid-cols-3 gap-x-3 gap-y-1 print:gap-y-0.5">
                    {RECOMMENDED_LENS_OPTIONS.map((opt) => {
                      const checked = (rx.recommendedLensTypes || []).includes(opt.code);
                      return (
                        <div key={opt.code} className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[2px] border ${
                              checked
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-500 bg-white'
                            }`}
                          >
                            {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </span>
                          <span>{opt.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {(rx.lensProductName || rx.frameProductName) && (
                  <div className="mt-2 rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] print:mt-1 print:py-1">
                    {rx.lensProductName && (
                      <div>
                        <strong>Tròng chọn:</strong> {rx.lensProductName}
                      </div>
                    )}
                    {rx.frameProductName && (
                      <div>
                        <strong>Gọng chọn:</strong> {rx.frameProductName}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {renderAdviceAndSignature(false)}
            </div>
          )}
        </div>
      </div>
    </PrintModalPortal>
  );
}
