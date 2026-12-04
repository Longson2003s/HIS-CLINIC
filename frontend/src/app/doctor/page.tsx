'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Baby,
  CheckCircle2,
  FlaskConical,
  Glasses,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import {
  ClinicalEmptyState,
  ClinicalNotice,
  KbdKey,
  ServiceOrderStatusBadge,
  VisitStatusBadge,
} from '@/components/ui';
import {
  ExistingPrescription,
  PrescriptionPanel,
} from '@/components/doctor/PrescriptionPanel';
import {
  createEmptyRefractionBlock,
  createEmptySlitLamp,
  EyeRefractionExamPanel,
} from '@/components/doctor/EyeRefractionExamPanel';
import { OpticalPrescriptionModal } from '@/components/doctor/OpticalPrescriptionModal';
import {
  OphthalmologyPrintData,
  OphthalmologyPrintModal,
} from '@/components/doctor/OphthalmologyPrintModal';
import { PatientEyeHistoryModal } from '@/components/doctor/PatientEyeHistoryModal';
import { apiClient } from '@/lib/api';
import { useT } from '@/lib/i18n';
import {
  EyeExamRecord,
  Icd10Entry,
  Icd10Item,
  OpticalPrescriptionItem,
  PatientItem,
  ServiceItem,
  ServiceOrderStatus,
  VisitStatus,
  VitalSigns,
} from '@/types/his.types';

interface DoctorQueueRow {
  id: string;
  visitCode: string;
  queueNumber: number;
  status: VisitStatus;
  patient: PatientItem;
  room: { id: string; code: string; name: string };
  clsStats: { total: number; paid: number; completed: number; allCompleted: boolean };
}

interface VisitServiceOrder {
  id: string;
  orderCode: string;
  quantity: number;
  unitPrice: number | string;
  totalPrice: number | string;
  clinicalIndication?: string | null;
  isPaid: boolean;
  status: ServiceOrderStatus;
  service: { id: string; code: string; name: string; category: string; unit: string };
  assignedRoom?: { id: string; code: string; name: string } | null;
  result?: {
    id: string;
    resultSummary: string;
    resultData?: Record<string, unknown> | null;
    isAbnormal: boolean;
    performedAt: string;
    performedBy?: { fullName: string };
  } | null;
}

interface VisitDetail {
  id: string;
  visitCode: string;
  queueNumber: number;
  status: VisitStatus;
  isExamPaid: boolean;
  vitalSigns?: VitalSigns | null;
  chiefComplaint?: string | null;
  clinicalNotes?: string | null;
  preliminaryDiagnosis?: string | null;
  finalIcd10Codes?: Icd10Entry[] | null;
  doctorAdvice?: string | null;
  followUpDate?: string | null;
  patient: PatientItem;
  room: { id: string; code: string; name: string };
  doctor?: { id: string; fullName: string; specialty?: string | null } | null;
  clinic?: OphthalmologyPrintData['clinic'];
  eyeExam?: EyeExamRecord | null;
  opticalPrescriptions?: OpticalPrescriptionItem[];
  serviceOrders: VisitServiceOrder[];
  prescriptions?: ExistingPrescription[];
  createdAt?: string;
}

function defaultEyeExamState(): EyeExamRecord {
  return {
    oldGlass: createEmptyRefractionBlock(),
    currentRefraction: createEmptyRefractionBlock(),
    cycloplegicRefraction: createEmptyRefractionBlock(),
    skiascopyOd: '',
    skiascopyOs: '',
    recommendedGlass: createEmptyRefractionBlock(),
    iopOd: null,
    iopOs: null,
    iopMethod: 'NCT',
    slitLamp: createEmptySlitLamp(),
    conclusion: '',
    refractionAdvice: '',
    ocularHistory: '',
  };
}

export default function DoctorConsultationPage() {
  const { t } = useT();
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [queue, setQueue] = useState<DoctorQueueRow[]>([]);
  const [visit, setVisit] = useState<VisitDetail | null>(null);
  const [clsCatalog, setClsCatalog] = useState<ServiceItem[]>([]);

  // Clinical form states
  const [vitals, setVitals] = useState<VitalSigns>({});
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [preliminaryDiagnosis, setPreliminaryDiagnosis] = useState('');
  const [icd10Selected, setIcd10Selected] = useState<Icd10Entry[]>([]);
  const [doctorAdvice, setDoctorAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [eyeExam, setEyeExam] = useState<EyeExamRecord>(defaultEyeExamState());

  // Ophthalmology Modals (Đơn kính 2 cột, Mẫu in OP002_BYT, Tra cứu bệnh án mắt)
  const [opticalRxModalOpen, setOpticalRxModalOpen] = useState(false);
  const [printEyeData, setPrintEyeData] = useState<OphthalmologyPrintData | null>(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  // ICD-10 fast search
  const [icdQuery, setIcdQuery] = useState('');
  const [icdSuggestions, setIcdSuggestions] = useState<Icd10Item[]>([]);

  // CLS Order selector
  const [selectedClsServiceId, setSelectedClsServiceId] = useState('');
  const [clsIndication, setClsIndication] = useState('');

  const notify = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const hydrateChart = (detail: VisitDetail) => {
    setVisit(detail);
    setVitals(detail.vitalSigns || {});
    setChiefComplaint(detail.chiefComplaint || '');
    setClinicalNotes(detail.clinicalNotes || '');
    setPreliminaryDiagnosis(detail.preliminaryDiagnosis || '');
    setIcd10Selected(Array.isArray(detail.finalIcd10Codes) ? detail.finalIcd10Codes : []);
    setDoctorAdvice(detail.doctorAdvice || '');
    setFollowUpDate(detail.followUpDate ? detail.followUpDate.slice(0, 10) : '');
    setEyeExam(
      detail.eyeExam
        ? {
            ...defaultEyeExamState(),
            ...detail.eyeExam,
            oldGlass: detail.eyeExam.oldGlass || createEmptyRefractionBlock(),
            currentRefraction: detail.eyeExam.currentRefraction || createEmptyRefractionBlock(),
            cycloplegicRefraction:
              detail.eyeExam.cycloplegicRefraction || createEmptyRefractionBlock(),
            recommendedGlass: detail.eyeExam.recommendedGlass || createEmptyRefractionBlock(),
            slitLamp: detail.eyeExam.slitLamp || createEmptySlitLamp(),
          }
        : defaultEyeExamState(),
    );
  };

  const loadQueue = useCallback(async () => {
    try {
      const { data } = await apiClient.get<DoctorQueueRow[]>('/consultation/queue');
      setQueue(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, []);

  useEffect(() => {
    void loadQueue();
    async function loadClsServices() {
      try {
        const { data } = await apiClient.get<ServiceItem[]>('/catalogs/services', {
          params: { isActive: true },
        });
        const nonExam = data.filter((s) => s.category !== 'EXAMINATION');
        setClsCatalog(nonExam);
        if (nonExam.length > 0) setSelectedClsServiceId(nonExam[0].id);
      } catch {
        // ignore
      }
    }
    void loadClsServices();
  }, [loadQueue]);

  // Debounced ICD-10 autocomplete
  useEffect(() => {
    if (!icdQuery.trim()) {
      setIcdSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await apiClient.get<Icd10Item[]>('/catalogs/icd10', {
          params: { search: icdQuery.trim(), limit: 10 },
        });
        setIcdSuggestions(data);
      } catch {
        // ignore
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [icdQuery]);

  const handleOpenVisit = useCallback(async (visitId: string, autoStart = true) => {
    try {
      const endpoint = autoStart
        ? `/consultation/visits/${visitId}/start`
        : `/consultation/visits/${visitId}`;
      const { data } = autoStart
        ? await apiClient.post<VisitDetail>(endpoint)
        : await apiClient.get<VisitDetail>(endpoint);
      hydrateChart(data);
      void loadQueue();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [loadQueue]);

  const handleSaveClinical = useCallback(async () => {
    if (!visit) return;
    try {
      const cleanVitals: Record<string, number> = {};
      Object.entries(vitals).forEach(([k, v]) => {
        if (v !== undefined && v !== null && !Number.isNaN(Number(v)) && String(v) !== '') {
          cleanVitals[k] = Number(v);
        }
      });

      const { data } = await apiClient.patch<VisitDetail>(
        `/consultation/visits/${visit.id}/clinical`,
        {
          vitalSigns: cleanVitals,
          chiefComplaint,
          clinicalNotes,
          preliminaryDiagnosis,
          finalIcd10Codes: icd10Selected,
          doctorAdvice,
          followUpDate: followUpDate || null,
          eyeExam: {
            oldGlass: eyeExam.oldGlass,
            currentRefraction: eyeExam.currentRefraction,
            cycloplegicRefraction: eyeExam.cycloplegicRefraction,
            skiascopyOd: eyeExam.skiascopyOd || '',
            skiascopyOs: eyeExam.skiascopyOs || '',
            recommendedGlass: eyeExam.recommendedGlass,
            iopOd:
              eyeExam.iopOd !== undefined && eyeExam.iopOd !== null && eyeExam.iopOd !== ''
                ? Number(eyeExam.iopOd)
                : null,
            iopOs:
              eyeExam.iopOs !== undefined && eyeExam.iopOs !== null && eyeExam.iopOs !== ''
                ? Number(eyeExam.iopOs)
                : null,
            iopMethod: eyeExam.iopMethod || 'NCT',
            slitLamp: eyeExam.slitLamp,
            conclusion: eyeExam.conclusion || '',
            refractionAdvice: eyeExam.refractionAdvice || '',
            ocularHistory: eyeExam.ocularHistory || '',
          },
        },
      );
      hydrateChart(data);
      notify('ok', 'Đã lưu phiếu Khám Mắt, Đo Khúc Xạ (OP002_BYT), sinh hiệu & chẩn đoán ICD-10');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [
    visit,
    vitals,
    chiefComplaint,
    clinicalNotes,
    preliminaryDiagnosis,
    icd10Selected,
    doctorAdvice,
    followUpDate,
    eyeExam,
  ]);

  // Keyboard shortcuts: Ctrl+S save, F2 call next waiting patient
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveClinical();
      } else if (e.key === 'F2') {
        e.preventDefault();
        const nextWaiting = queue.find((q) => q.status === 'WAITING_FOR_DOCTOR');
        if (nextWaiting) void handleOpenVisit(nextWaiting.id, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveClinical, handleOpenVisit, queue]);

  function addIcd10(item: Icd10Item) {
    if (icd10Selected.some((x) => x.code === item.code)) return;
    const next: Icd10Entry[] = [
      ...icd10Selected,
      { code: item.code, name: item.nameVi, is_primary: icd10Selected.length === 0 },
    ];
    setIcd10Selected(next);
    setIcdQuery('');
    setIcdSuggestions([]);
  }

  function removeIcd10(code: string) {
    const filtered = icd10Selected.filter((x) => x.code !== code);
    if (filtered.length > 0 && !filtered.some((x) => x.is_primary)) {
      filtered[0] = { ...filtered[0], is_primary: true };
    }
    setIcd10Selected(filtered);
  }

  async function handleAddClsOrder() {
    if (!visit || !selectedClsServiceId) return;
    try {
      const { data } = await apiClient.post<VisitDetail>(
        `/consultation/visits/${visit.id}/service-orders`,
        {
          items: [
            {
              serviceId: selectedClsServiceId,
              quantity: 1,
              clinicalIndication: clsIndication.trim() || undefined,
            },
          ],
        },
      );
      hydrateChart(data);
      setClsIndication('');
      notify('ok', 'Đã tạo chỉ định CLS (chuyển trạng thái WAITING_FOR_CLS — yêu cầu thu phí)');
      void loadQueue();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCancelOrder(orderId: string) {
    if (!visit) return;
    try {
      await apiClient.delete(`/consultation/service-orders/${orderId}`);
      notify('ok', 'Đã hủy chỉ định chưa thanh toán');
      void handleOpenVisit(visit.id, false);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCompleteNoRx() {
    if (!visit) return;
    if (!window.confirm('Hoàn tất lượt khám này (không kê đơn thuốc)?')) return;
    try {
      await handleSaveClinical();
      const { data } = await apiClient.post<VisitDetail>(
        `/consultation/visits/${visit.id}/complete`,
      );
      hydrateChart(data);
      notify('ok', 'Đã hoàn tất lượt khám (COMPLETED)');
      void loadQueue();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  const clsOrders = (visit?.serviceOrders || []).filter(
    (o) => o.service.category !== 'EXAMINATION',
  );

  // Clinical abnormal vital-sign highlighting for immediate bedside scanning
  const isPulseAbnormal =
    vitals.pulse !== undefined && (vitals.pulse < 50 || vitals.pulse > 110);
  const isTempAbnormal = vitals.temperature !== undefined && vitals.temperature >= 38;
  const isBpSysAbnormal =
    vitals.bp_systolic !== undefined && (vitals.bp_systolic >= 140 || vitals.bp_systolic < 90);
  const isBpDiaAbnormal =
    vitals.bp_diastolic !== undefined && (vitals.bp_diastolic >= 90 || vitals.bp_diastolic < 60);
  const isSpo2Abnormal = vitals.spo2 !== undefined && vitals.spo2 < 95;

  const vitalInputClass = (abnormal: boolean) =>
    `mt-1 w-full rounded-lg border px-2.5 py-1.5 text-sm font-semibold tabular-nums transition ${
      abnormal
        ? 'border-rose-300 bg-rose-50 text-rose-900'
        : 'border-[#CBE4EC] bg-[#FBFDFE] text-[#0F172A]'
    }`;

  return (
    <AppShell title={t.doctor.pageTitle} allowedRoles={['DOCTOR', 'ADMIN']}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#DCEBF0] bg-white px-4 py-2.5 text-xs text-slate-600 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>F2</KbdKey> {t.doctor.shortcutNext}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>Ctrl + S</KbdKey> {t.doctor.shortcutSave}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          className="flex items-center gap-1.5 rounded-lg border border-[#CBE4EC] bg-white px-3 py-1.5 font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {t.common.refreshQueue}
        </button>
      </div>

      <ClinicalNotice notice={notice} />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: Doctor Room Queue */}
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs lg:col-span-3">
          <h2 className="mb-3 flex items-center justify-between text-sm font-bold text-[#164E63]">
            <span className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ECFEFF] text-[#0E7490]">
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
              </span>
              {t.doctor.roomQueue}
            </span>
            <span className="rounded-full bg-[#ECFEFF] px-2 py-0.5 text-xs font-bold text-[#0E7490] tabular-nums">
              {queue.length}
            </span>
          </h2>

          <div className="max-h-[75vh] space-y-2 overflow-y-auto pr-1">
            {queue.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBE4EC] bg-[#F7FBFD] px-4 py-8 text-center text-xs text-slate-500">
                {t.doctor.emptyQueue}
              </div>
            ) : (
              queue.map((item) => {
                const active = visit?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      void handleOpenVisit(
                        item.id,
                        item.status === 'WAITING_FOR_DOCTOR' || item.status === 'WAITING_FOR_CLS',
                      )
                    }
                    className={`w-full rounded-xl border p-3 text-left transition-all ${
                      active
                        ? 'border-[#0891B2] bg-[#ECFEFF]/85 shadow-xs ring-1 ring-[#0891B2]/20'
                        : 'border-[#DCEBF0] bg-white hover:border-[#0891B2]/60 hover:bg-[#F7FBFD]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="rounded-md bg-[#0E7490] px-1.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                        #{String(item.queueNumber).padStart(2, '0')}
                      </span>
                      <VisitStatusBadge status={item.status} />
                    </div>
                    <div className="mt-2 text-sm font-bold text-[#0F172A]">
                      {item.patient.fullName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {item.patient.ageYears} tuổi •{' '}
                      <span className="font-mono">{item.visitCode}</span>
                    </div>
                    {item.clsStats.total > 0 && (
                      <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#DCEBF0] bg-[#F8FCFD] px-2 py-1 text-[11px] font-semibold">
                        <FlaskConical
                          className={`h-3 w-3 shrink-0 ${
                            item.clsStats.allCompleted ? 'text-emerald-600' : 'text-[#0E7490]'
                          }`}
                          aria-hidden="true"
                        />
                        {item.clsStats.allCompleted ? (
                          <span className="text-emerald-700">
                            Đủ KQ CLS ({item.clsStats.completed}/{item.clsStats.total})
                          </span>
                        ) : (
                          <span className="text-[#164E63] tabular-nums">
                            CLS: {item.clsStats.completed}/{item.clsStats.total} xong (Thu:{' '}
                            {item.clsStats.paid})
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Clinical Chart + CLS Orders & Results */}
        <div className="space-y-5 lg:col-span-9">
          {!visit ? (
            <ClinicalEmptyState
              icon={Stethoscope}
              title={t.doctor.noChartTitle}
              description={
                <>
                  Chọn một bệnh nhân trong danh sách bên trái hoặc nhấn <KbdKey>F2</KbdKey> để gọi
                  nhanh bệnh nhân kế tiếp vào khám.
                </>
              }
            />
          ) : (
            <>
              {/* EMR Patient Chart Header Banner */}
              <div className="overflow-hidden rounded-2xl border border-[#CBE4EC] bg-white shadow-xs">
                <div className="h-1 w-full bg-gradient-to-r from-[#0E7490] via-[#0891B2] to-[#059669]" />
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#ECFEFF] text-base font-extrabold text-[#0E7490] ring-1 ring-[#CBE4EC]">
                        {visit.patient.fullName
                          .trim()
                          .split(/\s+/)
                          .slice(-2)
                          .map((p) => p[0])
                          .join('')
                          .toUpperCase()}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-bold text-[#0F172A]">
                            {visit.patient.fullName}
                          </h2>
                          <span className="rounded-md bg-[#ECFEFF] px-2 py-0.5 font-mono text-xs font-semibold text-[#0E7490]">
                            {visit.patient.patientCode} • {visit.visitCode}
                          </span>
                          <VisitStatusBadge status={visit.status} />
                          {visit.patient.isUnder72Months && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                              <Baby className="h-3.5 w-3.5" aria-hidden="true" /> Trẻ{' '}
                              {visit.patient.ageMonths} tháng (Cần Người giám hộ khi kê đơn)
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                          <span>
                            Giới tính:{' '}
                            <strong className="text-slate-800">
                              {visit.patient.gender === 'MALE' ? 'Nam' : 'Nữ'}
                            </strong>
                          </span>
                          <span>•</span>
                          <span>
                            Tuổi: <strong className="text-slate-800">{visit.patient.ageYears}</strong>
                          </span>
                          <span>•</span>
                          <span>
                            SĐT: <strong className="text-slate-800">{visit.patient.phone}</strong>
                          </span>
                          <span>•</span>
                          <span>
                            Phòng: <strong className="text-[#164E63]">{visit.room.name}</strong>
                          </span>
                        </div>
                        {visit.patient.allergies && (
                          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800">
                            <AlertTriangle className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                            CẢNH BÁO DỊ ỨNG: {visit.patient.allergies}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveClinical()}
                        className="flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" /> {t.doctor.saveChart}
                      </button>
                      {visit.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => void handleCompleteNoRx()}
                          className="flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50/60 px-4 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100/80"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />{' '}
                          {t.doctor.completeVisit}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* OPHTHALMOLOGY: Đo Thị Lực / Đo Khúc Xạ 5 khối (OP002_BYT) + Nhãn áp + Sinh hiển vi */}
              <EyeRefractionExamPanel
                value={eyeExam}
                onChange={setEyeExam}
                onOpenHistory={() => setHistoryModalOpen(true)}
                onOpenOpticalRxModal={async () => {
                  await handleSaveClinical();
                  setOpticalRxModalOpen(true);
                }}
                onOpenPrintRefraction={() =>
                  setPrintEyeData({
                    mode: 'refraction',
                    formCode: visit.eyeExam?.formCode || visit.visitCode,
                    clinic: visit.clinic,
                    patient: visit.patient,
                    icd10Codes: icd10Selected,
                    diagnosisText: preliminaryDiagnosis || undefined,
                    doctorName: visit.doctor?.fullName,
                    createdAt: visit.createdAt,
                    eyeExam,
                  })
                }
              />

              {/* Danh sách Đơn Kính đã tạo trong lượt khám */}
              {visit.opticalPrescriptions && visit.opticalPrescriptions.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/35 p-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-teal-900">
                      <Glasses className="h-4 w-4 text-teal-600" />
                      Đơn Kính Mắt đã kê trong lượt khám ({visit.opticalPrescriptions.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setOpticalRxModalOpen(true)}
                      className="rounded-lg bg-teal-600 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      + Kê thêm đơn kính
                    </button>
                  </div>
                  <div className="space-y-2">
                    {visit.opticalPrescriptions.map((opt) => (
                      <div
                        key={opt.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-white p-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-teal-800">{opt.code}</span>
                            <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-bold text-[#0E7490]">
                              {opt.status}
                            </span>
                            {opt.isPaid && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                Đã thanh toán
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-slate-700">
                            <strong>MP:</strong> {opt.odSph || '—'} {opt.odCyl || ''} ×{' '}
                            {opt.odAxis ?? '—'} {opt.odAdd ? `ADD ${opt.odAdd}` : ''} &nbsp;|&nbsp;{' '}
                            <strong>MT:</strong> {opt.osSph || '—'} {opt.osCyl || ''} ×{' '}
                            {opt.osAxis ?? '—'} {opt.osAdd ? `ADD ${opt.osAdd}` : ''} &nbsp;|&nbsp;{' '}
                            <strong>KCĐT:</strong> {opt.pdFar || '—'}/{opt.pdNear || '—'} mm
                          </div>
                          {(opt.lensProductName || opt.frameProductName) && (
                            <div className="text-[11px] text-slate-600">
                              {opt.lensProductName && <span>Tròng: {opt.lensProductName} • </span>}
                              {opt.frameProductName && <span>Gọng: {opt.frameProductName} • </span>}
                              <strong className="text-[#0E7490]">
                                {Number(opt.totalAmount).toLocaleString('vi-VN')} đ
                              </strong>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPrintEyeData({
                              mode: 'prescription',
                              formCode: opt.code,
                              clinic: visit.clinic,
                              patient: visit.patient,
                              icd10Codes: icd10Selected,
                              diagnosisText: preliminaryDiagnosis || undefined,
                              doctorName: opt.doctor?.fullName || visit.doctor?.fullName,
                              createdAt: opt.createdAt,
                              eyeExam,
                              opticalPrescription: opt,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#155E75]"
                        >
                          <Printer className="h-3.5 w-3.5" /> In Đơn Kính (OP002_BYT)
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Vital Signs & Clinical Notes */}
              <div className="space-y-4 rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F1F6] pb-3">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#164E63]">
                    <Activity className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
                    {t.doctor.section1Title}
                  </h3>
                  <span className="text-[11px] text-slate-500">{t.doctor.vitalsHint}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2EEF2] bg-[#F7FBFD] p-3.5 md:grid-cols-4 lg:grid-cols-7">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600">
                      {t.doctor.pulse}
                    </label>
                    <input
                      type="number"
                      value={vitals.pulse ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          pulse: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={vitalInputClass(isPulseAbnormal)}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600">Nhiệt độ (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={vitals.temperature ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          temperature: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={vitalInputClass(isTempAbnormal)}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600">HA Tâm thu</label>
                    <input
                      type="number"
                      value={vitals.bp_systolic ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          bp_systolic: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={vitalInputClass(isBpSysAbnormal)}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600">HA Tâm trương</label>
                    <input
                      type="number"
                      value={vitals.bp_diastolic ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          bp_diastolic: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={vitalInputClass(isBpDiaAbnormal)}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600">SpO2 (%)</label>
                    <input
                      type="number"
                      value={vitals.spo2 ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          spo2: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={vitalInputClass(isSpo2Abnormal)}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600">Cân nặng (kg)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={vitals.weight ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          weight: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={vitalInputClass(false)}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600">Chiều cao (cm)</label>
                    <input
                      type="number"
                      value={vitals.height ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          height: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className={vitalInputClass(false)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#164E63]">
                      Lý do khám
                    </label>
                    <input
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#164E63]">
                      Chẩn đoán sơ bộ
                    </label>
                    <input
                      value={preliminaryDiagnosis}
                      onChange={(e) => setPreliminaryDiagnosis(e.target.value)}
                      className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[#164E63]">
                      Bệnh sử &amp; Khám lâm sàng
                    </label>
                    <textarea
                      rows={3}
                      value={clinicalNotes}
                      onChange={(e) => setClinicalNotes(e.target.value)}
                      className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm"
                      placeholder="Nhập diễn biến bệnh, khám tim phổi, họng, bụng..."
                    />
                  </div>
                </div>

                {/* ICD-10 Autocomplete Selector */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#164E63]">
                    Chẩn đoán chuẩn ICD-10 (Bệnh chính &amp; Bệnh kèm)
                  </label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      value={icdQuery}
                      onChange={(e) => setIcdQuery(e.target.value)}
                      placeholder="Gõ mã ICD-10 (VD: J06, I10) hoặc tên bệnh..."
                      className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-2 pr-3 pl-9 text-sm"
                    />
                    {icdSuggestions.length > 0 && (
                      <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[#CBE4EC] bg-white shadow-lg">
                        {icdSuggestions.map((s) => (
                          <button
                            key={s.code}
                            type="button"
                            onClick={() => addIcd10(s)}
                            className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs transition hover:bg-[#ECFEFF]"
                          >
                            <span className="font-mono font-bold text-[#0E7490]">{s.code}</span>
                            <span className="text-slate-800">{s.nameVi}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {icd10Selected.map((entry) => (
                      <span
                        key={entry.code}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                          entry.is_primary
                            ? 'bg-[#0E7490] text-white'
                            : 'border border-[#CBE4EC] bg-[#F7FBFD] text-[#164E63]'
                        }`}
                      >
                        <span className="font-mono">{entry.code}</span> — {entry.name}
                        {entry.is_primary && (
                          <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">
                            Chính
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeIcd10(entry.code)}
                          aria-label={`Xóa mã ${entry.code}`}
                          className="rounded-full p-0.5 transition hover:bg-black/15"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* CLS Service Orders & Results */}
              <div className="space-y-4 rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs">
                <h3 className="flex items-center gap-2 border-b border-[#E8F1F6] pb-3 text-sm font-bold text-[#164E63]">
                  <FlaskConical className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
                  {t.doctor.section2Title}
                </h3>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedClsServiceId}
                    onChange={(e) => setSelectedClsServiceId(e.target.value)}
                    className="min-w-[220px] flex-1 rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm"
                  >
                    {clsCatalog.map((s) => (
                      <option key={s.id} value={s.id}>
                        [{s.category}] {s.name} — {Number(s.unitPrice).toLocaleString('vi-VN')}đ
                      </option>
                    ))}
                  </select>
                  <input
                    value={clsIndication}
                    onChange={(e) => setClsIndication(e.target.value)}
                    placeholder="Ghi chú chỉ định..."
                    className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm sm:w-60"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddClsOrder()}
                    className="flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" /> Chỉ định CLS
                  </button>
                </div>

                {clsOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBE4EC] bg-[#F7FBFD] p-4 text-center text-xs text-slate-500">
                    Chưa có chỉ định cận lâm sàng nào cho lượt khám này.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {clsOrders.map((order) => (
                      <div
                        key={order.id}
                        className="rounded-xl border border-[#DCEBF0] bg-[#F8FCFD] p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono text-xs font-semibold text-[#0E7490]">
                              {order.orderCode}
                            </span>{' '}
                            <span className="text-sm font-bold text-[#0F172A]">
                              {order.service.name}
                            </span>
                            {order.assignedRoom && (
                              <span className="ml-2 text-xs text-slate-500">
                                ({order.assignedRoom.name})
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                order.isPaid
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-rose-200 bg-rose-50 text-rose-800'
                              }`}
                            >
                              {order.isPaid ? 'Đã thu phí' : 'Chưa thanh toán'}
                            </span>
                            <ServiceOrderStatusBadge status={order.status} />
                            {!order.isPaid && order.status === 'ORDERED' && (
                              <button
                                type="button"
                                onClick={() => void handleCancelOrder(order.id)}
                                className="rounded-lg p-1 text-rose-600 transition hover:bg-rose-100"
                                title="Hủy chỉ định"
                                aria-label="Hủy chỉ định"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {order.result && (
                          <div
                            className={`mt-2.5 rounded-xl border p-3 text-xs ${
                              order.result.isAbnormal
                                ? 'border-rose-300 bg-rose-50 text-rose-900'
                                : 'border-emerald-200 bg-white text-slate-800'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
                              <span>
                                Kết luận CLS{' '}
                                {order.result.isAbnormal ? '(CẢNH BÁO BẤT THƯỜNG)' : ''}:
                              </span>
                              <span className="font-normal text-slate-500">
                                Thực hiện bởi: {order.result.performedBy?.fullName || 'CLS'}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap">{order.result.resultSummary}</p>
                            {order.result.resultData &&
                              Object.keys(order.result.resultData).length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {Object.entries(order.result.resultData).map(([k, v]) => (
                                    <span
                                      key={k}
                                      className="rounded-md border border-[#DCEBF0] bg-[#F7FBFD] px-2 py-0.5 font-mono text-[11px] tabular-nums"
                                    >
                                      <strong>{k}:</strong> {String(v)}
                                    </span>
                                  ))}
                                </div>
                              )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 3: Prescribing & National Prescription Gateway (Step 5) */}
              <PrescriptionPanel
                visitId={visit.id}
                patient={visit.patient}
                icd10Codes={icd10Selected}
                vitalWeight={vitals.weight}
                existingPrescriptions={visit.prescriptions || []}
                onCompleted={() => {
                  void handleOpenVisit(visit.id, false);
                  void loadQueue();
                }}
                onNotify={notify}
              />
            </>
          )}
        </div>
      </div>

      {/* Modal: Tạo Đơn Kính Mắt 2 cột (khớp đơn kính mắt.png) */}
      {visit && opticalRxModalOpen && (
        <OpticalPrescriptionModal
          visitId={visit.id}
          eyeExam={eyeExam}
          onClose={() => setOpticalRxModalOpen(false)}
          onNotify={notify}
          onCreated={(created, warnings) => {
            setOpticalRxModalOpen(false);
            notify(
              'ok',
              `Đã tạo Đơn kính ${created.code}${warnings?.length ? ` (Lưu ý: ${warnings[0]})` : ''}`,
            );
            void handleOpenVisit(visit.id, false);
            setPrintEyeData({
              mode: 'prescription',
              formCode: created.code,
              clinic: visit.clinic,
              patient: visit.patient,
              icd10Codes: icd10Selected,
              diagnosisText: preliminaryDiagnosis || undefined,
              doctorName: created.doctor?.fullName || visit.doctor?.fullName,
              createdAt: created.createdAt,
              eyeExam,
              opticalPrescription: created,
            });
          }}
        />
      )}

      {/* Modal: In Phiếu Chuẩn OP002_BYT (Đo Khúc Xạ / Đo Khúc Xạ + Đơn Kính) */}
      {printEyeData && (
        <OphthalmologyPrintModal data={printEyeData} onClose={() => setPrintEyeData(null)} />
      )}

      {/* Modal: Tra cứu Bệnh án Mắt cũ */}
      {visit && historyModalOpen && (
        <PatientEyeHistoryModal
          patientId={visit.patient.id}
          onClose={() => setHistoryModalOpen(false)}
        />
      )}
    </AppShell>
  );
}
