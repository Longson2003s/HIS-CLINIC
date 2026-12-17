'use client';

import { useEffect, useState } from 'react';
import { Eye, Glasses, History, Printer, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { formatGroupedDiagnoses } from '@/lib/diagnosis';
import {
  EyeExamRecord,
  Icd10Entry,
  OpticalPrescriptionItem,
  PatientItem,
} from '@/types/his.types';
import {
  OphthalmologyPrintData,
  OphthalmologyPrintModal,
} from './OphthalmologyPrintModal';

interface HistoryVisitRow {
  id: string;
  visitCode: string;
  queueDate: string;
  status: string;
  finalIcd10Codes?: Icd10Entry[] | null;
  doctor?: { id: string; fullName: string; specialty?: string | null } | null;
  room?: { id: string; code: string; name: string } | null;
  eyeExam?: EyeExamRecord | null;
  opticalPrescriptions?: OpticalPrescriptionItem[];
  prescriptions?: {
    id: string;
    nationalPrescriptionCode: string;
    status: string;
    createdAt: string;
    items: { medicineName: string; quantity: number | string; unit: string; eyeSide?: string | null }[];
  }[];
  createdAt: string;
}

interface EyeHistoryResponse {
  patient: PatientItem;
  clinic?: OphthalmologyPrintData['clinic'];
  visits: HistoryVisitRow[];
}

export function PatientEyeHistoryModal({
  patientId,
  onClose,
}: {
  patientId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<EyeHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [printTarget, setPrintTarget] = useState<OphthalmologyPrintData | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiClient.get<EyeHistoryResponse>(
          `/consultation/patients/${patientId}/eye-history`,
        );
        setData(res.data);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [patientId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#DCEBF0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-[#0E7490]" />
            <div>
              <h3 className="text-sm font-bold text-[#164E63]">
                Tra cứu Bệnh án Mắt &amp; Lịch sử Đo Khúc Xạ / Đơn Kính
              </h3>
              {data && (
                <p className="text-xs text-slate-500">
                  {data.patient.fullName} ({data.patient.patientCode}) • SĐT: {data.patient.phone}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Đang tải lịch sử bệnh án mắt...
            </div>
          ) : !data || data.visits.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500">
              Bệnh nhân chưa có lịch sử khám mắt trước đó.
            </div>
          ) : (
            data.visits.map((v) => {
              const cur = v.eyeExam?.currentRefraction;
              const rec = v.eyeExam?.recommendedGlass;
              return (
                <div
                  key={v.id}
                  className="rounded-xl border border-[#DCEBF0] bg-[#FAFDFF] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F1F6] pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#0E7490]">{v.visitCode}</span>
                      <span className="text-slate-600">
                        {new Date(v.createdAt).toLocaleString('vi-VN')}
                      </span>
                      {v.doctor && (
                        <span className="rounded-full bg-cyan-50 px-2 py-0.5 font-semibold text-[#164E63]">
                          BS: {v.doctor.fullName}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {v.eyeExam && (
                        <button
                          type="button"
                          onClick={() =>
                            setPrintTarget({
                              mode: 'refraction',
                              formCode: v.eyeExam?.formCode,
                              clinic: data.clinic,
                              patient: data.patient,
                              icd10Codes: v.finalIcd10Codes,
                              doctorName: v.doctor?.fullName,
                              createdAt: v.createdAt,
                              eyeExam: v.eyeExam,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#0E7490] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E7490] hover:bg-[#ECFEFF]"
                        >
                          <Printer className="h-3 w-3" /> In Phiếu Đo Khúc Xạ
                        </button>
                      )}
                      {(v.opticalPrescriptions || []).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setPrintTarget({
                              mode: 'prescription',
                              formCode: opt.code,
                              clinic: data.clinic,
                              patient: data.patient,
                              icd10Codes: v.finalIcd10Codes,
                              doctorName: v.doctor?.fullName,
                              createdAt: opt.createdAt,
                              eyeExam: v.eyeExam,
                              opticalPrescription: opt,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                        >
                          <Glasses className="h-3 w-3" /> In Đơn Kính ({opt.code})
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick summary grid */}
                  <div className="mt-2.5 grid gap-3 md:grid-cols-3">
                    <div>
                      <div className="font-bold text-slate-700">Chẩn đoán ICD-10:</div>
                      <div className="mt-0.5 text-slate-600">
                        {Array.isArray(v.finalIcd10Codes) && v.finalIcd10Codes.length > 0
                          ? formatGroupedDiagnoses(v.finalIcd10Codes, { codePosition: 'before' })
                          : v.eyeExam?.conclusion || '—'}
                      </div>
                      {(v.eyeExam?.iopOd != null || v.eyeExam?.iopOs != null) && (
                        <div className="mt-1 font-mono text-[11px] text-[#164E63]">
                          IOP: MP {v.eyeExam?.iopOd ?? '—'} / MT {v.eyeExam?.iopOs ?? '—'} mmHg
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-1 font-bold text-[#0E7490]">
                        <Eye className="h-3.5 w-3.5" /> Khúc xạ hiện tại:
                      </div>
                      {cur ? (
                        <div className="mt-0.5 space-y-0.5 font-mono text-[11px]">
                          <div>
                            MP: TL {cur.od?.vaUncorrected || '—'} | {cur.od?.sph || '—'}{' '}
                            {cur.od?.cyl || ''} × {cur.od?.axis || '—'} ({cur.od?.vaCorrected || '—'})
                          </div>
                          <div>
                            MT: TL {cur.os?.vaUncorrected || '—'} | {cur.os?.sph || '—'}{' '}
                            {cur.os?.cyl || ''} × {cur.os?.axis || '—'} ({cur.os?.vaCorrected || '—'})
                          </div>
                        </div>
                      ) : (
                        <div className="text-slate-400">Chưa ghi nhận đo khúc xạ</div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-1 font-bold text-teal-700">
                        <Glasses className="h-3.5 w-3.5" /> Kính đề nghị / Đơn kính:
                      </div>
                      {v.opticalPrescriptions && v.opticalPrescriptions.length > 0 ? (
                        v.opticalPrescriptions.map((opt) => (
                          <div key={opt.id} className="mt-0.5 font-mono text-[11px]">
                            <div>
                              MP: {opt.odSph || '—'} {opt.odCyl || ''} × {opt.odAxis ?? '—'}{' '}
                              {opt.odAdd ? `ADD ${opt.odAdd}` : ''}
                            </div>
                            <div>
                              MT: {opt.osSph || '—'} {opt.osCyl || ''} × {opt.osAxis ?? '—'}{' '}
                              {opt.osAdd ? `ADD ${opt.osAdd}` : ''}
                            </div>
                            {opt.pdFar && <div>KCĐT: {opt.pdFar}/{opt.pdNear || ''} mm</div>}
                          </div>
                        ))
                      ) : rec ? (
                        <div className="mt-0.5 font-mono text-[11px]">
                          <div>
                            MP: {rec.od?.sph || '—'} {rec.od?.cyl || ''} × {rec.od?.axis || '—'}
                          </div>
                          <div>
                            MT: {rec.os?.sph || '—'} {rec.os?.cyl || ''} × {rec.os?.axis || '—'}
                          </div>
                        </div>
                      ) : (
                        <div className="text-slate-400">—</div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {printTarget && (
        <OphthalmologyPrintModal data={printTarget} onClose={() => setPrintTarget(null)} />
      )}
    </div>
  );
}
