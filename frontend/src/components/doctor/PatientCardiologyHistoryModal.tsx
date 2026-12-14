'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  CopyPlus,
  FlaskConical,
  HeartPulse,
  History,
  Pill,
  Printer,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  classifyBloodPressure,
  getBpBadgeClasses,
  getEdemaLabel,
  getRiskFactorLabel,
  getSymptomLabel,
  hasCardiologyExamData,
} from '@/lib/cardiology';
import type {
  CardiologyExamData,
  Icd10Entry,
  PatientItem,
  VitalSigns,
} from '@/types/his.types';
import type { PrintFormTemplates } from '@/lib/print-form-templates';

export interface ClinicalHistoryRxItem {
  id: string;
  medicineId: string;
  nationalDrugCode: string;
  medicineName: string;
  unit: string;
  quantity: number | string;
  dosageMorning?: string | null;
  dosageNoon?: string | null;
  dosageAfternoon?: string | null;
  dosageEvening?: string | null;
  usageInstruction: string;
  days?: number | null;
}

export interface ClinicalHistoryPrescription {
  id: string;
  nationalPrescriptionCode: string;
  prescriptionType: string;
  status: string;
  advice?: string | null;
  treatmentDays?: number | null;
  createdAt: string;
  items: ClinicalHistoryRxItem[];
}

export interface ClinicalHistoryServiceOrder {
  id: string;
  orderCode: string;
  status: string;
  clinicalIndication?: string | null;
  service: { id: string; code: string; name: string; category: string; unit: string };
  assignedRoom?: { id: string; code: string; name: string } | null;
  result?: {
    id: string;
    resultSummary: string;
    resultData?: Record<string, unknown> | null;
    isAbnormal: boolean;
    performedAt: string;
    performedBy?: { fullName: string } | null;
  } | null;
}

export interface ClinicalHistoryVisit {
  id: string;
  visitCode: string;
  createdAt: string;
  status: string;
  vitalSigns?: VitalSigns | null;
  cardiologyExam?: CardiologyExamData | null;
  chiefComplaint?: string | null;
  clinicalNotes?: string | null;
  preliminaryDiagnosis?: string | null;
  finalIcd10Codes?: Icd10Entry[] | null;
  doctorAdvice?: string | null;
  followUpDate?: string | null;
  doctor?: { id: string; fullName: string; specialty?: string | null } | null;
  room?: { id: string; code: string; name: string } | null;
  serviceOrders?: ClinicalHistoryServiceOrder[];
  prescriptions?: ClinicalHistoryPrescription[];
}

interface ClinicalHistoryClinic {
  maCskcb: string;
  clinicName: string;
  healthDepartment?: string | null;
  address: string;
  phone?: string | null;
  secondaryPhone?: string | null;
  website?: string | null;
  workingHours?: string | null;
  printFormTemplates?: PrintFormTemplates | null;
}

interface ClinicalHistoryResponse {
  patient: PatientItem;
  clinic?: ClinicalHistoryClinic | null;
  visits: ClinicalHistoryVisit[];
}

interface PatientCardiologyHistoryModalProps {
  patientId: string;
  onClose: () => void;
  onReusePrescription?: (rx: ClinicalHistoryPrescription, visitCode: string) => void;
  onPrintClsResult?: (payload: {
    order: ClinicalHistoryServiceOrder;
    visit: ClinicalHistoryVisit;
    patient: PatientItem;
    clinic?: ClinicalHistoryClinic | null;
  }) => void;
}

export function PatientCardiologyHistoryModal({
  patientId,
  onClose,
  onReusePrescription,
  onPrintClsResult,
}: PatientCardiologyHistoryModalProps) {
  const [data, setData] = useState<ClinicalHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedVisitIds, setExpandedVisitIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiClient
      .get<ClinicalHistoryResponse>(`/consultation/patients/${patientId}/clinical-history`)
      .then(({ data: res }) => {
        if (!active) return;
        setData(res);
        if (res.visits.length > 0) {
          setExpandedVisitIds({ [res.visits[0].id]: true });
        }
      })
      .catch(() => {
        if (active) setError('Không tải được lịch sử khám Nội Tim Mạch của bệnh nhân.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [patientId]);

  const toggleExpand = (id: string) => {
    setExpandedVisitIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const trendVisits = (data?.visits || [])
    .filter(
      (v) =>
        v.vitalSigns?.bp_systolic ||
        v.vitalSigns?.bp_diastolic ||
        v.vitalSigns?.pulse ||
        v.vitalSigns?.weight ||
        v.cardiologyExam?.nyhaClass,
    )
    .slice(0, 10);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#CBE4EC] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DCEBF0] bg-[#F3FAFC] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <HeartPulse className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#164E63]">
                Bệnh án &amp; Diễn tiến Nội Tim Mạch
              </h2>
              {data?.patient && (
                <p className="text-xs text-slate-600">
                  <strong className="text-slate-900">{data.patient.fullName}</strong> ·{' '}
                  <span className="font-mono text-[#0E7490]">{data.patient.patientCode}</span> ·{' '}
                  {data.patient.ageYears} tuổi · SĐT: {data.patient.phone}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {loading ? (
            <div className="py-14 text-center text-sm text-slate-500">
              Đang tải lịch sử diễn tiến bệnh án...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          ) : !data || data.visits.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500">
              Bệnh nhân chưa có lịch sử lượt khám nào trước đây.
            </div>
          ) : (
            <>
              {data.patient.allergies && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>Tiền sử dị ứng: {data.patient.allergies}</span>
                </div>
              )}

              {/* 1. Blood Pressure & Vitals Trend Table */}
              <section className="rounded-xl border border-[#DCEBF0] bg-white">
                <div className="flex items-center justify-between border-b border-[#E8F1F6] bg-[#F8FCFD] px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#164E63]">
                    <Activity className="h-4 w-4 text-[#0E7490]" />
                    Diễn tiến Huyết áp — Nhịp tim — Cân nặng ({trendVisits.length} lần gần nhất)
                  </div>
                </div>
                {trendVisits.length === 0 ? (
                  <div className="px-4 py-5 text-center text-xs text-slate-500">
                    Chưa có lượt khám nào ghi nhận sinh hiệu.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2">Ngày khám</th>
                          <th className="px-3.5 py-2">Huyết áp (mmHg)</th>
                          <th className="px-3.5 py-2">Phân độ HA</th>
                          <th className="px-3.5 py-2">Nhịp tim</th>
                          <th className="px-3.5 py-2">SpO₂</th>
                          <th className="px-3.5 py-2">Cân nặng / BMI</th>
                          <th className="px-3.5 py-2">NYHA</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {trendVisits.map((v) => {
                          const vs = v.vitalSigns || {};
                          const ce = v.cardiologyExam || {};
                          const bpGrade = classifyBloodPressure(
                            vs.bp_systolic,
                            vs.bp_diastolic,
                            data.patient.ageYears,
                          );
                          return (
                            <tr key={v.id} className="hover:bg-[#F8FCFD]">
                              <td className="px-3.5 py-2 font-medium text-slate-700">
                                <div>{new Date(v.createdAt).toLocaleDateString('vi-VN')}</div>
                                <div className="font-mono text-[10px] text-slate-400">
                                  {v.visitCode}
                                </div>
                              </td>
                              <td className="px-3.5 py-2 font-mono font-bold text-slate-900">
                                {vs.bp_systolic || vs.bp_diastolic
                                  ? `${vs.bp_systolic ?? '—'}/${vs.bp_diastolic ?? '—'}`
                                  : '—'}
                              </td>
                              <td className="px-3.5 py-2">
                                {bpGrade ? (
                                  <span
                                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${getBpBadgeClasses(bpGrade.tone)}`}
                                  >
                                    {bpGrade.shortLabel}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-3.5 py-2 text-slate-800">
                                {vs.pulse ? `${vs.pulse} l/p` : '—'}
                                {ce.rhythm === 'IRREGULAR' && (
                                  <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                    Loạn nhịp
                                  </span>
                                )}
                              </td>
                              <td className="px-3.5 py-2 text-slate-800">
                                {vs.spo2 ? `${vs.spo2}%` : '—'}
                              </td>
                              <td className="px-3.5 py-2 text-slate-800">
                                {vs.weight ? `${vs.weight} kg` : '—'}
                                {vs.bmi ? (
                                  <span className="ml-1 text-[11px] text-slate-500">
                                    (BMI {vs.bmi})
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-3.5 py-2">
                                {ce.nyhaClass ? (
                                  <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-bold text-[#0E7490]">
                                    NYHA {ce.nyhaClass}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* 2. Visit-by-Visit Clinical Timeline */}
              <section className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#164E63]">
                  <History className="h-4 w-4 text-[#0E7490]" />
                  Chi tiết các lần khám ({data.visits.length} lượt)
                </div>

                {data.visits.map((v) => {
                  const isOpen = Boolean(expandedVisitIds[v.id]);
                  const icdList = Array.isArray(v.finalIcd10Codes) ? v.finalIcd10Codes : [];
                  const ce = v.cardiologyExam || null;
                  const clsOrders = v.serviceOrders || [];
                  const prescriptions = (v.prescriptions || []).filter(
                    (rx) => rx.status !== 'CANCELLED',
                  );
                  const bpGrade = classifyBloodPressure(
                    v.vitalSigns?.bp_systolic,
                    v.vitalSigns?.bp_diastolic,
                    data.patient.ageYears,
                  );

                  return (
                    <div
                      key={v.id}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
                    >
                      <button
                        type="button"
                        onClick={() => toggleExpand(v.id)}
                        className="flex w-full items-center justify-between gap-3 bg-slate-50/70 px-4 py-3 text-left transition hover:bg-[#F3FAFC]"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          )}
                          <span className="text-xs font-bold text-slate-900">
                            {new Date(v.createdAt).toLocaleString('vi-VN', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0E7490] ring-1 ring-slate-200">
                            {v.visitCode}
                          </span>
                          {v.doctor?.fullName && (
                            <span className="text-xs text-slate-600">{v.doctor.fullName}</span>
                          )}
                          {bpGrade && (
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getBpBadgeClasses(bpGrade.tone)}`}
                            >
                              HA {v.vitalSigns?.bp_systolic}/{v.vitalSigns?.bp_diastolic} ·{' '}
                              {bpGrade.shortLabel}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-500">
                          {clsOrders.length > 0 && <span>{clsOrders.length} CLS</span>}
                          {prescriptions.length > 0 && <span>{prescriptions.length} đơn thuốc</span>}
                        </div>
                      </button>

                      {isOpen && (
                        <div className="space-y-3 border-t border-slate-200 p-4 text-xs">
                          {/* Diagnosis & Notes */}
                          <div className="space-y-1.5">
                            {icdList.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {icdList.map((icd, idx) => (
                                  <span
                                    key={`${icd.code}-${idx}`}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                      icd.is_primary
                                        ? 'bg-[#0E7490] text-white'
                                        : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    <span className="font-mono">{icd.code}</span> — {icd.name}
                                  </span>
                                ))}
                              </div>
                            )}
                            {v.chiefComplaint && (
                              <div>
                                <span className="font-semibold text-slate-600">Lý do khám: </span>
                                <span className="text-slate-900">{v.chiefComplaint}</span>
                              </div>
                            )}
                            {v.clinicalNotes && (
                              <div>
                                <span className="font-semibold text-slate-600">Lâm sàng: </span>
                                <span className="text-slate-800">{v.clinicalNotes}</span>
                              </div>
                            )}
                          </div>

                          {/* Cardiology Exam Summary */}
                          {hasCardiologyExamData(ce) && ce && (
                            <div className="rounded-lg border border-rose-100 bg-rose-50/40 p-3 space-y-1">
                              <div className="font-bold text-rose-900">Khám Tim Mạch</div>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                                {ce.rhythm && (
                                  <span>
                                    Nhịp:{' '}
                                    <strong>
                                      {ce.rhythm === 'IRREGULAR' ? 'Loạn nhịp' : 'Đều'}
                                    </strong>
                                  </span>
                                )}
                                {ce.nyhaClass && (
                                  <span>
                                    NYHA: <strong>{ce.nyhaClass}</strong>
                                  </span>
                                )}
                                {ce.edema && (
                                  <span>
                                    Phù: <strong>{getEdemaLabel(ce.edema)}</strong>
                                  </span>
                                )}
                              </div>
                              {ce.symptoms && ce.symptoms.length > 0 && (
                                <div>
                                  <span className="font-semibold text-slate-600">Triệu chứng: </span>
                                  {ce.symptoms.map(getSymptomLabel).join(', ')}
                                </div>
                              )}
                              {ce.riskFactors && ce.riskFactors.length > 0 && (
                                <div>
                                  <span className="font-semibold text-slate-600">Yếu tố nguy cơ: </span>
                                  {ce.riskFactors.map(getRiskFactorLabel).join(', ')}
                                </div>
                              )}
                              {ce.heartSounds && (
                                <div>
                                  <span className="font-semibold text-slate-600">Tiếng tim: </span>
                                  {ce.heartSounds}
                                  {ce.murmur ? ` · Âm thổi: ${ce.murmur}` : ''}
                                </div>
                              )}
                              {ce.lungs && (
                                <div>
                                  <span className="font-semibold text-slate-600">Phổi: </span>
                                  {ce.lungs}
                                </div>
                              )}
                              {ce.cardiovascularHistory && (
                                <div>
                                  <span className="font-semibold text-slate-600">
                                    Thuốc / tiền sử tim mạch:{' '}
                                  </span>
                                  {ce.cardiovascularHistory}
                                </div>
                              )}
                            </div>
                          )}

                          {/* CLS Results */}
                          {clsOrders.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5 font-bold text-slate-700">
                                <FlaskConical className="h-3.5 w-3.5 text-[#0E7490]" />
                                Kết quả Cận lâm sàng
                              </div>
                              <div className="space-y-1.5">
                                {clsOrders.map((o) => (
                                  <div
                                    key={o.id}
                                    className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="font-semibold text-slate-900">
                                        {o.service.name}{' '}
                                        <span className="font-mono text-[10px] text-slate-400">
                                          ({o.orderCode})
                                        </span>
                                      </div>
                                      {o.result ? (
                                        <div
                                          className={`mt-0.5 ${
                                            o.result.isAbnormal
                                              ? 'font-semibold text-rose-700'
                                              : 'text-slate-700'
                                          }`}
                                        >
                                          {o.result.resultSummary}
                                        </div>
                                      ) : (
                                        <div className="mt-0.5 italic text-slate-400">
                                          Chưa có kết quả
                                        </div>
                                      )}
                                    </div>
                                    {o.result && onPrintClsResult && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onPrintClsResult({
                                            order: o,
                                            visit: v,
                                            patient: data.patient,
                                            clinic: data.clinic,
                                          })
                                        }
                                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#BAE6FD] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E7490] hover:bg-[#ECFEFF]"
                                      >
                                        <Printer className="h-3 w-3" /> In KQ
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Past Prescriptions with 1-Click Reuse */}
                          {prescriptions.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center gap-1.5 font-bold text-slate-700">
                                <Pill className="h-3.5 w-3.5 text-teal-600" />
                                Đơn thuốc đã kê
                              </div>
                              {prescriptions.map((rx) => (
                                <div
                                  key={rx.id}
                                  className="rounded-lg border border-teal-100 bg-teal-50/40 p-3"
                                >
                                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                    <div className="font-mono text-[11px] font-bold text-teal-900">
                                      {rx.nationalPrescriptionCode} · {rx.items.length} thuốc
                                    </div>
                                    {onReusePrescription && rx.items.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onReusePrescription(rx, v.visitCode);
                                          onClose();
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#0E7490] px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
                                      >
                                        <CopyPlus className="h-3.5 w-3.5" />
                                        Kê lại đơn này
                                      </button>
                                    )}
                                  </div>
                                  <ul className="space-y-1 text-slate-700">
                                    {rx.items.map((it) => (
                                      <li key={it.id} className="flex flex-wrap justify-between gap-2">
                                        <span>
                                          • <strong>{it.medicineName}</strong> — {it.usageInstruction}
                                        </span>
                                        <span className="font-mono font-semibold text-slate-900">
                                          {it.quantity} {it.unit}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                  {rx.advice && (
                                    <div className="mt-1.5 border-t border-teal-100 pt-1 text-[11px] italic text-slate-600">
                                      Dặn dò: {rx.advice}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
