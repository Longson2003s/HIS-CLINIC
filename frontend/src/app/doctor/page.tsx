'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Baby,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardList,
  FlaskConical,
  PanelLeftOpen,
  Pill,
  Plus,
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
  BarAccent,
  CollapsibleFunctionBar,
} from '@/components/doctor/CollapsibleFunctionBar';
import { DoctorQueuePanel, DoctorQueueRow } from '@/components/doctor/DoctorQueuePanel';
import {
  ExistingPrescription,
  PrescriptionPanel,
} from '@/components/doctor/PrescriptionPanel';
import { apiClient } from '@/lib/api';
import { useT } from '@/lib/i18n';
import {
  Icd10Entry,
  Icd10Item,
  PatientItem,
  ServiceItem,
  ServiceOrderStatus,
  VisitStatus,
  VitalSigns,
} from '@/types/his.types';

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
  serviceOrders: VisitServiceOrder[];
  prescriptions?: ExistingPrescription[];
}

type BarKey = 'vitals' | 'clinical' | 'cls' | 'prescription';

const DEFAULT_OPEN_BARS: Record<BarKey, boolean> = {
  vitals: false,
  clinical: true,
  cls: false,
  prescription: false,
};

function hasAbnormalVitals(v?: VitalSigns | null): boolean {
  if (!v) return false;
  return Boolean(
    (v.pulse !== undefined && (v.pulse < 50 || v.pulse > 110)) ||
      (v.temperature !== undefined && v.temperature >= 38) ||
      (v.bp_systolic !== undefined && (v.bp_systolic >= 140 || v.bp_systolic < 90)) ||
      (v.bp_diastolic !== undefined && (v.bp_diastolic >= 90 || v.bp_diastolic < 60)) ||
      (v.spo2 !== undefined && v.spo2 < 95),
  );
}

export default function DoctorConsultationPage() {
  const { t } = useT();
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [queue, setQueue] = useState<DoctorQueueRow[]>([]);
  const [visit, setVisit] = useState<VisitDetail | null>(null);
  const [clsCatalog, setClsCatalog] = useState<ServiceItem[]>([]);

  // Workspace collapsible UI states
  const [queueOpen, setQueueOpen] = useState(true);
  const [openBars, setOpenBars] = useState<Record<BarKey, boolean>>(DEFAULT_OPEN_BARS);
  const [rxDraftCount, setRxDraftCount] = useState(0);

  // Clinical form states
  const [vitals, setVitals] = useState<VitalSigns>({});
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [preliminaryDiagnosis, setPreliminaryDiagnosis] = useState('');
  const [icd10Selected, setIcd10Selected] = useState<Icd10Entry[]>([]);
  const [doctorAdvice, setDoctorAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  // ICD-10 fast search
  const [icdQuery, setIcdQuery] = useState('');
  const [icdSuggestions, setIcdSuggestions] = useState<Icd10Item[]>([]);

  // CLS Order selector
  const [selectedClsServiceId, setSelectedClsServiceId] = useState('');
  const [clsIndication, setClsIndication] = useState('');

  const notify = useCallback((type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  }, []);

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const toggleBar = useCallback((key: BarKey) => {
    setOpenBars((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const expandPrescriptionBar = useCallback(() => {
    setOpenBars((prev) => (prev.prescription ? prev : { ...prev, prescription: true }));
  }, []);

  const allBarsOpen = Object.values(openBars).every(Boolean);

  const handleToggleAllBars = () => {
    const next = !allBarsOpen;
    setOpenBars({
      vitals: next,
      clinical: next,
      cls: next,
      prescription: next,
    });
  };

  const hydrateChart = useCallback((detail: VisitDetail, resetLayout = false) => {
    setVisit(detail);
    setVitals(detail.vitalSigns || {});
    setChiefComplaint(detail.chiefComplaint || '');
    setClinicalNotes(detail.clinicalNotes || '');
    setPreliminaryDiagnosis(detail.preliminaryDiagnosis || '');
    setIcd10Selected(Array.isArray(detail.finalIcd10Codes) ? detail.finalIcd10Codes : []);
    setDoctorAdvice(detail.doctorAdvice || '');
    setFollowUpDate(detail.followUpDate ? detail.followUpDate.slice(0, 10) : '');

    if (resetLayout) {
      const detailCls = (detail.serviceOrders || []).filter(
        (o) => o.service.category !== 'EXAMINATION',
      );
      const hasReturnedCls = detailCls.some((o) => Boolean(o.result));
      setOpenBars({
        vitals: hasAbnormalVitals(detail.vitalSigns),
        clinical: true,
        cls: hasReturnedCls,
        prescription: false,
      });
    }
  }, []);

  const loadQueue = useCallback(async () => {
    try {
      const { data } = await apiClient.get<DoctorQueueRow[]>('/consultation/queue');
      setQueue(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [notify]);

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

  const handleOpenVisit = useCallback(
    async (visitId: string, autoStart = true, isSwitchingVisit = false) => {
      try {
        const endpoint = autoStart
          ? `/consultation/visits/${visitId}/start`
          : `/consultation/visits/${visitId}`;
        const { data } = autoStart
          ? await apiClient.post<VisitDetail>(endpoint)
          : await apiClient.get<VisitDetail>(endpoint);
        hydrateChart(data, isSwitchingVisit);
        void loadQueue();
      } catch (err) {
        notify('err', extractErr(err));
      }
    },
    [hydrateChart, loadQueue, notify],
  );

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
        },
      );
      hydrateChart(data, false);
      notify('ok', 'Đã lưu thông tin sinh hiệu, bệnh sử & chẩn đoán ICD-10');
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
    hydrateChart,
    notify,
  ]);

  // Keyboard shortcuts: Ctrl+S save, F2 call next waiting patient, Alt+1..4 toggle function bars
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveClinical();
      } else if (e.key === 'F2') {
        e.preventDefault();
        const nextWaiting = queue.find((q) => q.status === 'WAITING_FOR_DOCTOR');
        if (nextWaiting) void handleOpenVisit(nextWaiting.id, true, true);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && visit) {
        if (e.key === '1') {
          e.preventDefault();
          toggleBar('vitals');
        } else if (e.key === '2') {
          e.preventDefault();
          toggleBar('clinical');
        } else if (e.key === '3') {
          e.preventDefault();
          toggleBar('cls');
        } else if (e.key === '4') {
          e.preventDefault();
          toggleBar('prescription');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveClinical, handleOpenVisit, queue, toggleBar, visit]);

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
      hydrateChart(data, false);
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
      void handleOpenVisit(visit.id, false, false);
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
      hydrateChart(data, false);
      notify('ok', 'Đã hoàn tất lượt khám (COMPLETED)');
      void loadQueue();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  const clsOrders = (visit?.serviceOrders || []).filter(
    (o) => o.service.category !== 'EXAMINATION',
  );
  const existingPrescriptions = visit?.prescriptions || [];

  // Clinical abnormal vital-sign highlighting for immediate bedside scanning
  const isPulseAbnormal =
    vitals.pulse !== undefined && (vitals.pulse < 50 || vitals.pulse > 110);
  const isTempAbnormal = vitals.temperature !== undefined && vitals.temperature >= 38;
  const isBpSysAbnormal =
    vitals.bp_systolic !== undefined && (vitals.bp_systolic >= 140 || vitals.bp_systolic < 90);
  const isBpDiaAbnormal =
    vitals.bp_diastolic !== undefined && (vitals.bp_diastolic >= 90 || vitals.bp_diastolic < 60);
  const isSpo2Abnormal = vitals.spo2 !== undefined && vitals.spo2 < 95;
  const anyVitalAbnormal =
    isPulseAbnormal || isTempAbnormal || isBpSysAbnormal || isBpDiaAbnormal || isSpo2Abnormal;

  const hasAnyVital =
    vitals.pulse !== undefined ||
    vitals.temperature !== undefined ||
    vitals.bp_systolic !== undefined ||
    vitals.bp_diastolic !== undefined ||
    vitals.spo2 !== undefined ||
    vitals.weight !== undefined ||
    vitals.height !== undefined;

  const clsCompletedCount = clsOrders.filter((o) => o.status === 'COMPLETED' || Boolean(o.result)).length;
  const clsUnpaidCount = clsOrders.filter((o) => !o.isPaid && o.status !== 'CANCELLED').length;
  const clsHasAbnormal = clsOrders.some((o) => o.result?.isAbnormal);

  const activePrescriptions = existingPrescriptions.filter((rx) => rx.status === 'ACTIVE');
  const rxHasFailedSync = activePrescriptions.some((rx) => rx.syncStatus === 'FAILED');
  const rxAllSynced =
    activePrescriptions.length > 0 &&
    activePrescriptions.every((rx) => rx.syncStatus === 'SUCCESS');

  const vitalsAccent: BarAccent = anyVitalAbnormal ? 'rose' : hasAnyVital ? 'emerald' : 'cyan';
  const clinicalAccent: BarAccent = icd10Selected.length > 0 ? 'emerald' : 'cyan';
  const clsAccent: BarAccent = clsHasAbnormal
    ? 'rose'
    : clsOrders.length > 0 && clsCompletedCount === clsOrders.length
      ? 'emerald'
      : clsUnpaidCount > 0
        ? 'amber'
        : 'cyan';
  const rxAccent: BarAccent = rxHasFailedSync
    ? 'rose'
    : rxAllSynced
      ? 'emerald'
      : visit?.patient.isUnder72Months || rxDraftCount > 0
        ? 'amber'
        : 'cyan';

  const primaryIcd = icd10Selected.find((x) => x.is_primary) || icd10Selected[0];

  const vitalInputClass = (abnormal: boolean) =>
    `mt-1 w-full rounded-lg border px-2.5 py-1.5 text-sm font-semibold tabular-nums transition ${
      abnormal
        ? 'border-rose-300 bg-rose-50 text-rose-900'
        : 'border-[#CBE4EC] bg-[#FBFDFE] text-[#0F172A]'
    }`;

  // Compact live summaries shown directly on each collapsed bar
  const vitalsSummary = !hasAnyVital ? (
    <span className="rounded-full bg-[#E8F1F6] px-2 py-0.5 text-[11px] font-medium text-slate-500">
      {t.doctor.vitalsEmptySummary}
    </span>
  ) : (
    <>
      {anyVitalAbnormal && (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          {t.doctor.vitalsAbnormalBadge}
        </span>
      )}
      {vitals.pulse !== undefined && (
        <span
          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
            isPulseAbnormal
              ? 'border border-rose-200 bg-rose-50 text-rose-800'
              : 'bg-[#E8F1F6] text-[#164E63]'
          }`}
        >
          M {vitals.pulse}
        </span>
      )}
      {vitals.temperature !== undefined && (
        <span
          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
            isTempAbnormal
              ? 'border border-rose-200 bg-rose-50 text-rose-800'
              : 'bg-[#E8F1F6] text-[#164E63]'
          }`}
        >
          {vitals.temperature}°C
        </span>
      )}
      {(vitals.bp_systolic !== undefined || vitals.bp_diastolic !== undefined) && (
        <span
          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
            isBpSysAbnormal || isBpDiaAbnormal
              ? 'border border-rose-200 bg-rose-50 text-rose-800'
              : 'bg-[#E8F1F6] text-[#164E63]'
          }`}
        >
          HA {vitals.bp_systolic ?? '—'}/{vitals.bp_diastolic ?? '—'}
        </span>
      )}
      {vitals.spo2 !== undefined && (
        <span
          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
            isSpo2Abnormal
              ? 'border border-rose-200 bg-rose-50 text-rose-800'
              : 'bg-[#E8F1F6] text-[#164E63]'
          }`}
        >
          SpO2 {vitals.spo2}%
        </span>
      )}
      {vitals.weight !== undefined && (
        <span className="rounded-md bg-[#E8F1F6] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#164E63] tabular-nums">
          {vitals.weight}kg
        </span>
      )}
    </>
  );

  const clinicalSummary = (
    <>
      {primaryIcd ? (
        <span className="inline-flex max-w-[260px] items-center gap-1 truncate rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
          <span className="font-mono font-bold">{primaryIcd.code}</span>
          <span className="truncate">{primaryIcd.name}</span>
        </span>
      ) : (
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
          {t.doctor.clinicalNoIcdSummary}
        </span>
      )}
      {icd10Selected.length > 1 && (
        <span className="rounded-full bg-[#ECFEFF] px-2 py-0.5 text-[11px] font-bold text-[#0E7490] tabular-nums">
          +{icd10Selected.length - 1} mã
        </span>
      )}
      {!primaryIcd && (preliminaryDiagnosis || chiefComplaint) && (
        <span className="hidden max-w-[220px] truncate rounded-md bg-[#E8F1F6] px-2 py-0.5 text-[11px] text-slate-600 md:inline-block">
          {preliminaryDiagnosis || chiefComplaint}
        </span>
      )}
    </>
  );

  const clsSummary =
    clsOrders.length === 0 ? (
      <span className="rounded-full bg-[#E8F1F6] px-2 py-0.5 text-[11px] font-medium text-slate-500">
        {t.doctor.clsEmptySummary}
      </span>
    ) : (
      <>
        <span className="rounded-full bg-[#ECFEFF] px-2 py-0.5 text-[11px] font-bold text-[#0E7490] tabular-nums">
          {clsCompletedCount}/{clsOrders.length} có KQ
        </span>
        {clsUnpaidCount > 0 && (
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums">
            {clsUnpaidCount} chưa thu
          </span>
        )}
        {clsHasAbnormal && (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            {t.doctor.clsAbnormalBadge}
          </span>
        )}
      </>
    );

  const rxSummary = (
    <>
      {activePrescriptions.length > 0 ? (
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
            rxHasFailedSync
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : rxAllSynced
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          {activePrescriptions.length} đơn • BYT: {activePrescriptions[0].syncStatus}
        </span>
      ) : rxDraftCount === 0 ? (
        <span className="rounded-full bg-[#E8F1F6] px-2 py-0.5 text-[11px] font-medium text-slate-500">
          {t.doctor.rxEmptySummary}
        </span>
      ) : null}
      {rxDraftCount > 0 && (
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums">
          {rxDraftCount} thuốc nháp
        </span>
      )}
      {visit?.patient.isUnder72Months && (
        <span className="hidden items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 sm:inline-flex">
          <Baby className="h-3 w-3" aria-hidden="true" /> &lt;72 tháng
        </span>
      )}
    </>
  );

  return (
    <AppShell title={t.doctor.pageTitle} allowedRoles={['DOCTOR', 'ADMIN']}>
      {/* Compact Command & Shortcut Strip */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCEBF0] bg-white px-3.5 py-2 text-xs text-slate-600 shadow-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {!queueOpen && (
            <button
              type="button"
              onClick={() => setQueueOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0891B2]/50 bg-[#ECFEFF] px-2.5 py-1 font-semibold text-[#0E7490] transition hover:bg-cyan-100/70"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
              {t.doctor.showQueue}
              <span className="rounded-full bg-[#0E7490] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {queue.length}
              </span>
            </button>
          )}
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>F2</KbdKey> {t.doctor.shortcutNext}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>Ctrl + S</KbdKey> {t.doctor.shortcutSave}
          </span>
          <span className="hidden items-center gap-1.5 md:inline-flex">
            <KbdKey>F4</KbdKey> {t.doctor.shortcutRx}
          </span>
          <span className="hidden items-center gap-1.5 xl:inline-flex">
            <KbdKey>Alt + 1–4</KbdKey> {t.doctor.shortcutBars}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {visit && (
            <button
              type="button"
              onClick={handleToggleAllBars}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1.5 font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]"
            >
              {allBarsOpen ? (
                <>
                  <ChevronsDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.doctor.collapseAll}
                </>
              ) : (
                <>
                  <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.doctor.expandAll}
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadQueue()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1.5 font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {t.common.refreshQueue}
          </button>
        </div>
      </div>

      <ClinicalNotice notice={notice} />

      <div className={queueOpen ? 'grid gap-4 lg:grid-cols-12' : 'space-y-3'}>
        {/* LEFT: Collapsible Doctor Room Queue */}
        {queueOpen && (
          <div className="lg:col-span-3">
            <DoctorQueuePanel
              queue={queue}
              activeVisitId={visit?.id}
              onSelectVisit={(item) =>
                void handleOpenVisit(
                  item.id,
                  item.status === 'WAITING_FOR_DOCTOR' || item.status === 'WAITING_FOR_CLS',
                  visit?.id !== item.id,
                )
              }
              onCollapse={() => setQueueOpen(false)}
            />
          </div>
        )}

        {/* RIGHT: Sticky Patient Header + 4 Collapsible Function Bars */}
        <div className={`space-y-3 ${queueOpen ? 'lg:col-span-9' : ''}`}>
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
              {/* Sticky Compact EMR Patient Strip (Always Visible) */}
              <div className="sticky top-0 z-10 overflow-hidden rounded-xl border border-[#CBE4EC] bg-white shadow-xs">
                <div className="h-1 w-full bg-gradient-to-r from-[#0E7490] via-[#0891B2] to-[#059669]" />
                <div className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFEFF] text-sm font-extrabold text-[#0E7490] ring-1 ring-[#CBE4EC]">
                        {visit.patient.fullName
                          .trim()
                          .split(/\s+/)
                          .slice(-2)
                          .map((p) => p[0])
                          .join('')
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-base font-bold text-[#0F172A]">
                            {visit.patient.fullName}
                          </h2>
                          <span className="rounded-md bg-[#ECFEFF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0E7490]">
                            {visit.patient.patientCode} • {visit.visitCode}
                          </span>
                          <VisitStatusBadge status={visit.status} />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 tabular-nums">
                          <span>
                            {visit.patient.gender === 'MALE' ? t.common.male : t.common.female} •{' '}
                            <strong className="text-slate-800">
                              {visit.patient.ageYears} {t.common.yearsOld}
                            </strong>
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
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveClinical()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" /> {t.doctor.saveChart}
                      </button>
                      {visit.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => void handleCompleteNoRx()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50/60 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100/80"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {t.doctor.completeVisit}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Persistent Bedside Safety Alerts (Never hidden inside collapsed bars) */}
                  {(visit.patient.allergies || visit.patient.isUnder72Months) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#E8F1F6] pt-2">
                      {visit.patient.allergies && (
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800">
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                          {t.doctor.allergyAlert} {visit.patient.allergies}
                        </div>
                      )}
                      {visit.patient.isUnder72Months && (
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                          <Baby className="h-3.5 w-3.5" aria-hidden="true" /> Trẻ{' '}
                          {visit.patient.ageMonths} tháng (Bắt buộc Người giám hộ & Cân nặng khi kê
                          đơn)
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* BAR 1: Vital Signs */}
              <CollapsibleFunctionBar
                stepNumber={1}
                title={t.doctor.barVitalsTitle}
                icon={Activity}
                shortcut="Alt+1"
                isOpen={openBars.vitals}
                onToggle={() => toggleBar('vitals')}
                accent={vitalsAccent}
                summary={vitalsSummary}
              >
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#E2EEF2] bg-[#F7FBFD] p-3 sm:grid-cols-4 lg:grid-cols-7">
                    <div>
                      <label htmlFor="vital-pulse" className="text-[11px] font-semibold text-slate-600">
                        {t.doctor.pulse}
                      </label>
                      <input
                        id="vital-pulse"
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
                      <label htmlFor="vital-temp" className="text-[11px] font-semibold text-slate-600">
                        {t.doctor.temp}
                      </label>
                      <input
                        id="vital-temp"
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
                      <label htmlFor="vital-bpsys" className="text-[11px] font-semibold text-slate-600">
                        {t.doctor.bpSys}
                      </label>
                      <input
                        id="vital-bpsys"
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
                      <label htmlFor="vital-bpdia" className="text-[11px] font-semibold text-slate-600">
                        {t.doctor.bpDia}
                      </label>
                      <input
                        id="vital-bpdia"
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
                      <label htmlFor="vital-spo2" className="text-[11px] font-semibold text-slate-600">
                        {t.doctor.spo2}
                      </label>
                      <input
                        id="vital-spo2"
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
                      <label htmlFor="vital-weight" className="text-[11px] font-semibold text-slate-600">
                        {t.doctor.weight}
                      </label>
                      <input
                        id="vital-weight"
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
                      <label htmlFor="vital-height" className="text-[11px] font-semibold text-slate-600">
                        {t.doctor.height}
                      </label>
                      <input
                        id="vital-height"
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
                  <p className="text-[11px] text-slate-500">{t.doctor.vitalsHint}</p>
                </div>
              </CollapsibleFunctionBar>

              {/* BAR 2: Clinical History, Exam & ICD-10 Diagnosis */}
              <CollapsibleFunctionBar
                stepNumber={2}
                title={t.doctor.barClinicalTitle}
                icon={ClipboardList}
                shortcut="Alt+2"
                isOpen={openBars.clinical}
                onToggle={() => toggleBar('clinical')}
                accent={clinicalAccent}
                summary={clinicalSummary}
              >
                <div className="space-y-3.5">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label
                        htmlFor="chief-complaint"
                        className="mb-1 block text-xs font-semibold text-[#164E63]"
                      >
                        {t.doctor.chiefComplaint}
                      </label>
                      <input
                        id="chief-complaint"
                        value={chiefComplaint}
                        onChange={(e) => setChiefComplaint(e.target.value)}
                        className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="prelim-diagnosis"
                        className="mb-1 block text-xs font-semibold text-[#164E63]"
                      >
                        {t.doctor.prelimDiagnosis}
                      </label>
                      <input
                        id="prelim-diagnosis"
                        value={preliminaryDiagnosis}
                        onChange={(e) => setPreliminaryDiagnosis(e.target.value)}
                        className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label
                        htmlFor="clinical-notes"
                        className="mb-1 block text-xs font-semibold text-[#164E63]"
                      >
                        {t.doctor.clinicalNotes}
                      </label>
                      <textarea
                        id="clinical-notes"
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
                    <label
                      htmlFor="icd10-search"
                      className="mb-1 block text-xs font-semibold text-[#164E63]"
                    >
                      {t.doctor.icd10Label}
                    </label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="icd10-search"
                        value={icdQuery}
                        onChange={(e) => setIcdQuery(e.target.value)}
                        placeholder={t.doctor.icd10Placeholder}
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

                    {icd10Selected.length > 0 && (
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
                    )}
                  </div>
                </div>
              </CollapsibleFunctionBar>

              {/* BAR 3: CLS Service Orders & Results */}
              <CollapsibleFunctionBar
                stepNumber={3}
                title={t.doctor.barClsTitle}
                icon={FlaskConical}
                shortcut="Alt+3"
                isOpen={openBars.cls}
                onToggle={() => toggleBar('cls')}
                accent={clsAccent}
                summary={clsSummary}
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label={t.doctor.addClsBtn}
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
                      aria-label="Ghi chú chỉ định CLS"
                      className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm sm:w-60"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddClsOrder()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" /> {t.doctor.addClsBtn}
                    </button>
                  </div>

                  {clsOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#CBE4EC] bg-[#F7FBFD] p-4 text-center text-xs text-slate-500">
                      {t.doctor.noClsHint}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {clsOrders.map((order) => (
                        <div
                          key={order.id}
                          className="rounded-xl border border-[#DCEBF0] bg-[#F8FCFD] p-3"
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
                                {order.isPaid ? t.common.paid : t.common.unpaid}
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
                              <p className="mt-1 whitespace-pre-wrap">
                                {order.result.resultSummary}
                              </p>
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
              </CollapsibleFunctionBar>

              {/* BAR 4: Prescribing & National Prescription Gateway */}
              <CollapsibleFunctionBar
                stepNumber={4}
                title={t.doctor.barRxTitle}
                icon={Pill}
                shortcut="F4 / Alt+4"
                isOpen={openBars.prescription}
                onToggle={() => toggleBar('prescription')}
                accent={rxAccent}
                summary={rxSummary}
              >
                <PrescriptionPanel
                  embedded
                  visitId={visit.id}
                  patient={visit.patient}
                  icd10Codes={icd10Selected}
                  vitalWeight={vitals.weight}
                  existingPrescriptions={existingPrescriptions}
                  onRequestExpand={expandPrescriptionBar}
                  onDraftCountChange={setRxDraftCount}
                  onCompleted={() => {
                    void handleOpenVisit(visit.id, false, false);
                    void loadQueue();
                  }}
                  onNotify={notify}
                />
              </CollapsibleFunctionBar>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
