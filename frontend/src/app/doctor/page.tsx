'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  AlertTriangle,
  Baby,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  FlaskConical,
  Glasses,
  History,
  Lock,
  Pencil,
  Pill,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Stethoscope,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import {
  ClinicalEmptyState,
  KbdKey,
  ServiceOrderStatusBadge,
  VisitStatusBadge,
} from '@/components/ui';
import { toast } from '@/store/toast.store';
import { ClinicalSectionBar } from '@/components/doctor/ClinicalSectionBar';
import type { ExistingPrescription } from '@/components/doctor/PrescriptionPanel';
import type { OphthalmologyPrintData } from '@/components/doctor/OphthalmologyPrintModal';
import { createEmptyRefractionBlock, createEmptySlitLamp } from '@/lib/eye-exam-defaults';
import { apiClient } from '@/lib/api';
import { getCached, isCacheFresh, setCached } from '@/lib/client-cache';

const PrescriptionPanel = dynamic(
  () => import('@/components/doctor/PrescriptionPanel').then((m) => m.PrescriptionPanel),
  { ssr: false },
);
const EyeRefractionExamPanel = dynamic(
  () => import('@/components/doctor/EyeRefractionExamPanel').then((m) => m.EyeRefractionExamPanel),
  { ssr: false },
);
const OpticalPrescriptionModal = dynamic(
  () =>
    import('@/components/doctor/OpticalPrescriptionModal').then((m) => m.OpticalPrescriptionModal),
  { ssr: false },
);
const OphthalmologyPrintModal = dynamic(
  () =>
    import('@/components/doctor/OphthalmologyPrintModal').then((m) => m.OphthalmologyPrintModal),
  { ssr: false },
);
const PatientEyeHistoryModal = dynamic(
  () => import('@/components/doctor/PatientEyeHistoryModal').then((m) => m.PatientEyeHistoryModal),
  { ssr: false },
);
const QuickNewPatientModal = dynamic(
  () => import('@/components/doctor/QuickNewPatientModal').then((m) => m.QuickNewPatientModal),
  { ssr: false },
);
import { useT } from '@/lib/i18n';
import {
  DIAGNOSIS_EYE_SIDES,
  getDiagnosisEntryKey,
  getDiagnosisEyeSideMeta,
  groupIcd10ByEyeSide,
  normalizeDiagnosisEyeSide,
} from '@/lib/diagnosis';
import {
  CreatePatientWithVisitResponse,
  DiagnosisEyeSide,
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

function parseIopNumber(raw: number | string | null | undefined): number | null {
  if (raw === undefined || raw === null) return null;
  const normalized = String(raw).trim().replace(',', '.');
  if (!normalized || normalized === '.') return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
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
  const [queue, setQueue] = useState<DoctorQueueRow[]>(
    () => getCached<DoctorQueueRow[]>('doctor:queue') ?? [],
  );
  const [visit, setVisit] = useState<VisitDetail | null>(null);
  const [clsCatalog, setClsCatalog] = useState<ServiceItem[]>(
    () => getCached<ServiceItem[]>('catalog:services:cls') ?? [],
  );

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
  const [quickPatientModalOpen, setQuickPatientModalOpen] = useState(false);

  // Collapsible function bars state (all collapsed by default for a clean, clutter-free overview)
  type DoctorSectionKey = 'eye_exam' | 'optical_rx' | 'clinical_icd' | 'cls_orders' | 'prescriptions';
  const [openSections, setOpenSections] = useState<Record<DoctorSectionKey, boolean>>({
    eye_exam: false,
    optical_rx: false,
    clinical_icd: false,
    cls_orders: false,
    prescriptions: false,
  });
  const [rxFocusTrigger, setRxFocusTrigger] = useState(0);

  const toggleSection = useCallback((key: DoctorSectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const expandAllSections = useCallback(() => {
    setOpenSections({
      eye_exam: true,
      optical_rx: true,
      clinical_icd: true,
      cls_orders: true,
      prescriptions: true,
    });
  }, []);

  const collapseAllSections = useCallback(() => {
    setOpenSections({
      eye_exam: false,
      optical_rx: false,
      clinical_icd: false,
      cls_orders: false,
      prescriptions: false,
    });
  }, []);

  // ICD-10 fast search
  const [icdQuery, setIcdQuery] = useState('');
  const [icdSuggestions, setIcdSuggestions] = useState<Icd10Item[]>([]);
  const [icdDropdownOpen, setIcdDropdownOpen] = useState(false);
  const [icdLoading, setIcdLoading] = useState(false);
  const [activeDiagnosisEyeSide, setActiveDiagnosisEyeSide] = useState<DiagnosisEyeSide>('OU');
  const icdContainerRef = useRef<HTMLDivElement>(null);

  // CLS Order selector
  const [selectedClsServiceId, setSelectedClsServiceId] = useState(
    () => getCached<ServiceItem[]>('catalog:services:cls')?.[0]?.id ?? '',
  );
  const [clsIndication, setClsIndication] = useState('');

  const notify = (type: 'ok' | 'err', text: string) => {
    toast.notify(type, text);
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
      setCached('doctor:queue', data);
      setQueue(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, []);

  useEffect(() => {
    void loadQueue();
    if (isCacheFresh('catalog:services:cls', 3 * 60 * 1000)) {
      return;
    }
    async function loadClsServices() {
      try {
        const { data } = await apiClient.get<ServiceItem[]>('/catalogs/services', {
          params: { isActive: true },
        });
        const nonExam = data.filter((s) => s.category !== 'EXAMINATION');
        setCached('catalog:services:cls', nonExam);
        setClsCatalog(nonExam);
        if (nonExam.length > 0) setSelectedClsServiceId((prev) => prev || nonExam[0].id);
      } catch {
        // ignore
      }
    }
    void loadClsServices();
  }, [loadQueue]);

  // Close ICD-10 dropdown on outside click (keeps scrollbar dragging inside container working)
  useEffect(() => {
    if (!icdDropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (icdContainerRef.current && !icdContainerRef.current.contains(e.target as Node)) {
        setIcdDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [icdDropdownOpen]);

  // Debounced ICD-10 autocomplete (also loads browsable list when input is focused)
  useEffect(() => {
    if (!icdDropdownOpen) return;
    let cancelled = false;
    const q = icdQuery.trim();
    const timer = setTimeout(async () => {
      setIcdLoading(true);
      try {
        const { data } = await apiClient.get<Icd10Item[]>('/catalogs/icd10', {
          params: {
            ...(q ? { search: q } : {}),
            limit: 500,
          },
        });
        if (!cancelled) setIcdSuggestions(data);
      } catch {
        // ignore
      } finally {
        if (!cancelled) setIcdLoading(false);
      }
    }, q ? 150 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [icdQuery, icdDropdownOpen]);

  const handleOpenVisit = useCallback(async (visitId: string, autoStart = true) => {
    try {
      const endpoint = autoStart
        ? `/consultation/visits/${visitId}/start`
        : `/consultation/visits/${visitId}`;
      const { data } = autoStart
        ? await apiClient.post<VisitDetail>(endpoint)
        : await apiClient.get<VisitDetail>(endpoint);
      if (visit?.id !== data.id) {
        collapseAllSections();
        setIcdQuery('');
        setIcdDropdownOpen(false);
      }
      hydrateChart(data);
      void loadQueue();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [collapseAllSections, loadQueue, visit?.id]);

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
          finalIcd10Codes: icd10Selected.map((c) => {
            const side = normalizeDiagnosisEyeSide(c.eye_side);
            return {
              code: c.code,
              name: c.name.trim() || c.code,
              is_primary: c.is_primary,
              ...(side ? { eye_side: side } : {}),
            };
          }),
          doctorAdvice,
          followUpDate: followUpDate || null,
          eyeExam: {
            oldGlass: eyeExam.oldGlass,
            currentRefraction: eyeExam.currentRefraction,
            cycloplegicRefraction: eyeExam.cycloplegicRefraction,
            skiascopyOd: eyeExam.skiascopyOd || '',
            skiascopyOs: eyeExam.skiascopyOs || '',
            recommendedGlass: eyeExam.recommendedGlass,
            iopOd: parseIopNumber(eyeExam.iopOd),
            iopOs: parseIopNumber(eyeExam.iopOs),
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

  // Keyboard shortcuts: Ctrl+S save, F2 call next waiting patient, F4 open & focus prescription search, Alt+N quick new patient
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveClinical();
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuickPatientModalOpen(true);
      } else if (e.key === 'F2') {
        e.preventDefault();
        const nextWaiting = queue.find((q) => q.status === 'WAITING_FOR_DOCTOR');
        if (nextWaiting) void handleOpenVisit(nextWaiting.id, true);
      } else if (e.key === 'F4' && visit) {
        e.preventDefault();
        setOpenSections((prev) => ({ ...prev, prescriptions: true }));
        setRxFocusTrigger((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveClinical, handleOpenVisit, queue, visit]);

  function addIcd10(item: Icd10Item, targetEyeSide: DiagnosisEyeSide = activeDiagnosisEyeSide) {
    const existsSameSide = icd10Selected.some(
      (x) =>
        x.code === item.code &&
        normalizeDiagnosisEyeSide(x.eye_side) === targetEyeSide,
    );
    if (existsSameSide) {
      setIcdDropdownOpen(false);
      return;
    }
    const next: Icd10Entry[] = [
      ...icd10Selected,
      {
        code: item.code,
        name: item.nameVi,
        is_primary: icd10Selected.length === 0,
        eye_side: targetEyeSide,
      },
    ];
    setIcd10Selected(next);
    setIcdQuery('');
    setIcdDropdownOpen(false);
  }

  function updateIcd10Name(index: number, name: string) {
    setIcd10Selected((prev) =>
      prev.map((x, idx) => (idx === index ? { ...x, name } : x)),
    );
  }

  function updateIcd10EyeSide(index: number, eyeSide: DiagnosisEyeSide) {
    setIcd10Selected((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const duplicate = prev.some(
        (x, idx) =>
          idx !== index &&
          x.code === target.code &&
          normalizeDiagnosisEyeSide(x.eye_side) === eyeSide,
      );
      if (duplicate) {
        notify('err', `Mã ${target.code} đã có trong nhóm ${getDiagnosisEyeSideMeta(eyeSide)?.label || eyeSide}`);
        return prev;
      }
      return prev.map((x, idx) => (idx === index ? { ...x, eye_side: eyeSide } : x));
    });
  }

  function setPrimaryIcd10(index: number) {
    setIcd10Selected((prev) =>
      prev.map((x, idx) => ({ ...x, is_primary: idx === index })),
    );
  }

  function removeIcd10(index: number) {
    const filtered = icd10Selected.filter((_, idx) => idx !== index);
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

  const examOrders = (visit?.serviceOrders || []).filter(
    (o) => o.service.category === 'EXAMINATION',
  );
  const clsOrders = (visit?.serviceOrders || []).filter(
    (o) => o.service.category !== 'EXAMINATION',
  );
  const clsCompletedCount = clsOrders.filter((o) => o.status === 'COMPLETED').length;
  const clsUnpaidCount = clsOrders.filter((o) => !o.isPaid).length;
  const hasAbnormalCls = clsOrders.some((o) => o.result?.isAbnormal);

  const opticalRxList = visit?.opticalPrescriptions || [];
  const drugRxList = visit?.prescriptions || [];

  const iopOdNum = parseIopNumber(eyeExam.iopOd);
  const iopOsNum = parseIopNumber(eyeExam.iopOs);
  const isIopHigh =
    (iopOdNum !== null && iopOdNum > 21) || (iopOsNum !== null && iopOsNum > 21);

  // Clinical abnormal vital-sign highlighting for immediate bedside scanning
  const isPulseAbnormal =
    vitals.pulse !== undefined && (vitals.pulse < 50 || vitals.pulse > 110);
  const isTempAbnormal = vitals.temperature !== undefined && vitals.temperature >= 38;
  const isBpSysAbnormal =
    vitals.bp_systolic !== undefined && (vitals.bp_systolic >= 140 || vitals.bp_systolic < 90);
  const isBpDiaAbnormal =
    vitals.bp_diastolic !== undefined && (vitals.bp_diastolic >= 90 || vitals.bp_diastolic < 60);
  const isSpo2Abnormal = vitals.spo2 !== undefined && vitals.spo2 < 95;
  const hasAbnormalVital =
    isPulseAbnormal || isTempAbnormal || isBpSysAbnormal || isBpDiaAbnormal || isSpo2Abnormal;
  const hasAnyVital = Object.values(vitals).some(
    (v) => v !== undefined && v !== null && String(v) !== '',
  );
  const openSectionCount = Object.values(openSections).filter(Boolean).length;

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
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>F4</KbdKey> Kê đơn thuốc nhanh
          </span>
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>Alt + N</KbdKey> Bệnh nhân mới &amp; cấp STT
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickPatientModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3 py-1.5 font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" /> BN mới &amp; Cấp STT
          </button>
          <button
            type="button"
            onClick={() => void loadQueue()}
            className="flex items-center gap-1.5 rounded-lg border border-[#CBE4EC] bg-white px-3 py-1.5 font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {t.common.refreshQueue}
          </button>
        </div>
      </div>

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
                        {examOrders.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-semibold text-slate-500">Dịch vụ đăng ký:</span>
                            {examOrders.map((order) => (
                              <span
                                key={order.id}
                                className="inline-flex items-center rounded-md border border-[#CBE4EC] bg-[#ECFEFF] px-2 py-0.5 font-semibold text-[#164E63]"
                              >
                                {order.service.name}
                              </span>
                            ))}
                          </div>
                        )}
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
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8F1F6] bg-[#F8FCFD] px-5 py-2 text-[11px] text-slate-600">
                  <span>
                    Nhấn vào từng thanh chức năng bên dưới để mở chi tiết khám &amp; chỉ định
                    {openSectionCount > 0 ? ` (đang mở ${openSectionCount}/5 mục)` : ''}.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={expandAllSections}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1 font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]"
                    >
                      <ChevronsUpDown className="h-3 w-3" aria-hidden="true" /> Mở tất cả
                    </button>
                    <button
                      type="button"
                      onClick={collapseAllSections}
                      disabled={openSectionCount === 0}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1 font-semibold text-slate-600 transition hover:bg-[#ECFEFF] disabled:opacity-40"
                    >
                      <ChevronsDownUp className="h-3 w-3" aria-hidden="true" /> Thu gọn tất cả
                    </button>
                  </div>
                </div>
              </div>

              {/* 5 COLLAPSIBLE FUNCTION BARS */}
              <div className="space-y-3">
                {/* BAR 1: Đo Thị Lực / Đo Khúc Xạ & Khám Mắt (OP002_BYT) */}
                <ClinicalSectionBar
                  icon={Eye}
                  title="1. Đo Thị Lực / Đo Khúc Xạ & Khám Mắt (OP002_BYT)"
                  subtitle="Nhãn áp (IOP), 5 khối đo khúc xạ chuẩn OP002_BYT, kết luận & khám sinh hiển vi"
                  tone={isIopHigh ? 'rose' : 'cyan'}
                  open={openSections.eye_exam}
                  onToggle={() => toggleSection('eye_exam')}
                  summary={
                    <>
                      {(iopOdNum !== null || iopOsNum !== null) && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            isIopHigh
                              ? 'bg-rose-600 text-white'
                              : 'bg-[#ECFEFF] text-[#0E7490]'
                          }`}
                        >
                          IOP: {iopOdNum ?? '—'}/{iopOsNum ?? '—'} mmHg
                        </span>
                      )}
                      {eyeExam.conclusion ? (
                        <span className="max-w-[260px] truncate rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {eyeExam.conclusion}
                        </span>
                      ) : (
                        iopOdNum === null &&
                        iopOsNum === null && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                            Chưa nhập khúc xạ
                          </span>
                        )
                      )}
                    </>
                  }
                  headerActions={
                    <>
                      <button
                        type="button"
                        onClick={() => setHistoryModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
                        title="Tra cứu bệnh án mắt cũ"
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" /> Bệnh án cũ
                      </button>
                      <button
                        type="button"
                        onClick={() =>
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
                        className="inline-flex items-center gap-1 rounded-lg border border-[#0E7490] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0E7490] hover:bg-[#ECFEFF]"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" /> In OP002
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await handleSaveClinical();
                          setOpticalRxModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-700"
                      >
                        <Glasses className="h-3.5 w-3.5" aria-hidden="true" /> Tạo Đơn Kính
                      </button>
                    </>
                  }
                >
                  <EyeRefractionExamPanel
                    embedded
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
                </ClinicalSectionBar>

                {/* BAR 2: Đơn Kính Mắt đã kê trong lượt khám */}
                <ClinicalSectionBar
                  icon={Glasses}
                  title="2. Đơn Kính Mắt"
                  subtitle="Danh sách đơn kính mắt đã kê trong lượt khám & in mẫu OP002_BYT"
                  tone="teal"
                  open={openSections.optical_rx}
                  onToggle={() => toggleSection('optical_rx')}
                  summary={
                    opticalRxList.length > 0 ? (
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 tabular-nums">
                        {opticalRxList.length} đơn đã kê
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        Chưa có đơn kính
                      </span>
                    )
                  }
                  headerActions={
                    <button
                      type="button"
                      onClick={async () => {
                        await handleSaveClinical();
                        setOpticalRxModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-700"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Kê đơn kính
                    </button>
                  }
                >
                  {opticalRxList.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-teal-200 bg-teal-50/30 p-5 text-center text-xs text-slate-600">
                      Chưa có đơn kính mắt nào được tạo cho lượt khám này. Nhấn{' '}
                      <strong className="text-teal-800">+ Kê đơn kính</strong> để lập đơn kính từ số
                      đo khúc xạ.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {opticalRxList.map((opt) => (
                        <div
                          key={opt.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-[#FBFDFE] p-3 text-xs"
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
                                <strong className="text-[#0E7490] tabular-nums">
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
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" /> In Đơn Kính (OP002_BYT)
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </ClinicalSectionBar>

                {/* BAR 3: Sinh hiệu, Khám Lâm Sàng & Chẩn đoán ICD-10 */}
                <div id="doctor-diagnosis-section">
                <ClinicalSectionBar
                  icon={Activity}
                  title={`3. ${t.doctor.section1Title.replace(/^\d+\.\s*/, '')}`}
                  subtitle={t.doctor.vitalsHint}
                  tone={hasAbnormalVital ? 'rose' : 'cyan'}
                  open={openSections.clinical_icd}
                  onToggle={() => toggleSection('clinical_icd')}
                  summary={
                    <>
                      {hasAbnormalVital ? (
                        <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                          Sinh hiệu bất thường
                        </span>
                      ) : hasAnyVital ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Đã đo sinh hiệu
                        </span>
                      ) : null}
                      {icd10Selected.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1">
                          {groupIcd10ByEyeSide(icd10Selected).map((group) => (
                            <span
                              key={group.side || 'NONE'}
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                group.meta
                                  ? group.meta.badgeClass
                                  : 'border-[#CBE4EC] bg-[#ECFEFF] text-[#0E7490]'
                              }`}
                            >
                              {group.side ? `${group.shortLabel}: ` : 'ICD-10: '}
                              {group.items[0].entry.code}
                              {group.items.length > 1 ? ` (+${group.items.length - 1})` : ''}
                            </span>
                          ))}
                        </div>
                      ) : preliminaryDiagnosis ? (
                        <span className="max-w-[240px] truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {preliminaryDiagnosis}
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                          Chưa chẩn đoán ICD-10
                        </span>
                      )}
                    </>
                  }
                >
                  <div className="space-y-4">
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
                        <label className="text-[11px] font-semibold text-slate-600">
                          Nhiệt độ (°C)
                        </label>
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
                        <label className="text-[11px] font-semibold text-slate-600">
                          HA Tâm trương
                        </label>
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
                        <label className="text-[11px] font-semibold text-slate-600">
                          Cân nặng (kg)
                        </label>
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
                        <label className="text-[11px] font-semibold text-slate-600">
                          Chiều cao (cm)
                        </label>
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
                          placeholder="Nhập diễn biến bệnh, khám chuyên khoa..."
                        />
                      </div>
                    </div>

                    {/* ICD-10 Autocomplete Selector + Phân loại Mắt phải / Mắt trái / 2 mắt */}
                    <div ref={icdContainerRef} className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="block text-xs font-semibold text-[#164E63]">
                          Chẩn đoán chuẩn ICD-10 (H00–H59) — Phân loại Mắt phải / Mắt trái / 2 mắt
                        </label>
                        <div
                          role="radiogroup"
                          aria-label="Chọn vị trí mắt cho chẩn đoán"
                          className="inline-flex items-center gap-1 rounded-xl border border-[#CBE4EC] bg-[#F4FAFC] p-1"
                        >
                          {DIAGNOSIS_EYE_SIDES.map((sideMeta) => {
                            const count = icd10Selected.filter(
                              (x) => normalizeDiagnosisEyeSide(x.eye_side) === sideMeta.code,
                            ).length;
                            const isActive = activeDiagnosisEyeSide === sideMeta.code;
                            return (
                              <button
                                key={sideMeta.code}
                                type="button"
                                role="radio"
                                aria-checked={isActive}
                                onClick={() => setActiveDiagnosisEyeSide(sideMeta.code)}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                                  isActive
                                    ? sideMeta.activeTabClass
                                    : 'border-transparent bg-transparent text-slate-600 hover:bg-white hover:text-slate-900'
                                }`}
                              >
                                <span>{sideMeta.label}</span>
                                <span
                                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                    isActive
                                      ? 'bg-white/25 text-white'
                                      : count > 0
                                        ? 'bg-[#0E7490]/10 text-[#0E7490]'
                                        : 'bg-slate-200/70 text-slate-500'
                                  }`}
                                >
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          value={icdQuery}
                          onFocus={() => setIcdDropdownOpen(true)}
                          onChange={(e) => {
                            setIcdQuery(e.target.value);
                            setIcdDropdownOpen(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setIcdDropdownOpen(false);
                            }
                          }}
                          placeholder={`Tìm mã H00–H59 (VD: H52.1, H25.9, khô mắt, viêm kết mạc...) để thêm vào ${
                            getDiagnosisEyeSideMeta(activeDiagnosisEyeSide)?.label || '2 mắt'
                          }...`}
                          className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-2 pr-9 pl-9 text-sm outline-none focus:border-[#0E7490] focus:ring-2 focus:ring-cyan-100"
                        />
                        {icdQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setIcdQuery('');
                              setIcdDropdownOpen(true);
                            }}
                            aria-label="Xóa từ khóa tìm kiếm ICD-10"
                            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {icdDropdownOpen && (
                        <div
                          role="listbox"
                          aria-label="Danh sách mã bệnh ICD-10"
                          className="mt-1.5 max-h-72 overflow-y-auto overscroll-contain rounded-xl border border-[#CBE4EC] bg-white py-1 shadow-md"
                        >
                          {icdLoading && icdSuggestions.length === 0 ? (
                            <div className="px-3.5 py-3 text-center text-xs text-slate-400">
                              Đang tìm mã bệnh ICD-10...
                            </div>
                          ) : icdSuggestions.length === 0 ? (
                            <div className="px-3.5 py-3 text-center text-xs text-slate-500">
                              Không tìm thấy mã bệnh ICD-10 phù hợp
                              {icdQuery.trim() ? ` cho "${icdQuery.trim()}"` : ''}.
                            </div>
                          ) : (
                            icdSuggestions.map((s) => {
                              const selectedSides = icd10Selected
                                .filter((x) => x.code === s.code)
                                .map((x) => normalizeDiagnosisEyeSide(x.eye_side));
                              const alreadyOnActiveSide = selectedSides.includes(activeDiagnosisEyeSide);
                              return (
                                <button
                                  key={s.code}
                                  type="button"
                                  role="option"
                                  aria-selected={alreadyOnActiveSide}
                                  onClick={() => addIcd10(s, activeDiagnosisEyeSide)}
                                  className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition ${
                                    alreadyOnActiveSide
                                      ? 'bg-[#ECFEFF]/60 text-slate-500'
                                      : 'hover:bg-[#ECFEFF]'
                                  }`}
                                >
                                  <span className="flex min-w-0 flex-1 items-center gap-2">
                                    <span className="w-16 shrink-0 font-mono font-bold text-[#0E7490]">
                                      {s.code}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate text-slate-800">
                                      <span className="font-medium">{s.nameVi}</span>
                                      {s.nameEn && (
                                        <span className="ml-1.5 text-[11px] text-slate-400">
                                          · {s.nameEn}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-1">
                                    {selectedSides.length > 0 &&
                                      selectedSides.map((sd, sIdx) => {
                                        const m = getDiagnosisEyeSideMeta(sd);
                                        return (
                                          <span
                                            key={`${s.code}-${sd || 'none'}-${sIdx}`}
                                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                                              m
                                                ? m.badgeClass
                                                : 'border-[#CBE4EC] bg-[#ECFEFF] text-[#0E7490]'
                                            }`}
                                          >
                                            {m ? m.shortLabel : 'Đã chọn'}
                                          </span>
                                        );
                                      })}
                                    {!alreadyOnActiveSide && (
                                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                        + {getDiagnosisEyeSideMeta(activeDiagnosisEyeSide)?.shortLabel}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}

                      {icd10Selected.length > 0 && (
                        <div className="mt-2.5 space-y-2.5">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <Lock className="h-3 w-3 text-[#0E7490]" aria-hidden="true" />
                            <span>
                              Mã ICD-10 được khóa cố định; chọn nhanh <strong>MP / MT / 2 mắt</strong> trên từng dòng hoặc chỉnh sửa tên chẩn đoán chi tiết.
                            </span>
                          </div>

                          {groupIcd10ByEyeSide(icd10Selected).map((section) => (
                            <div
                              key={section.side || 'UNSPECIFIED'}
                              className={`overflow-hidden rounded-xl border bg-white ${
                                section.meta ? section.meta.groupBorderClass : 'border-[#CBE4EC]'
                              }`}
                            >
                              <div
                                className={`flex items-center justify-between border-b px-3 py-1.5 text-xs font-bold ${
                                  section.meta
                                    ? section.meta.groupHeaderClass
                                    : 'border-[#CBE4EC] bg-[#F4FAFC] text-[#164E63]'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  {section.meta ? section.meta.fullLabel : section.label}
                                </span>
                                <span className="text-[11px] font-semibold opacity-80">
                                  {section.items.length} chẩn đoán
                                </span>
                              </div>

                              <div className="divide-y divide-slate-100 p-2 space-y-1.5">
                                {section.items.map(({ entry, index }) => {
                                  const currentSide = normalizeDiagnosisEyeSide(entry.eye_side);
                                  return (
                                    <div
                                      key={`${getDiagnosisEntryKey(entry)}-${index}`}
                                      className={`flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-1.5 transition sm:flex-nowrap ${
                                        entry.is_primary
                                          ? 'border-[#0E7490] bg-[#ECFEFF]/60'
                                          : 'border-slate-200/80 bg-[#FBFDFE]'
                                      }`}
                                    >
                                      <span
                                        title="Mã ICD-10 cố định, không cho phép chỉnh sửa"
                                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs font-bold select-none ${
                                          entry.is_primary
                                            ? 'bg-[#0E7490] text-white'
                                            : 'border border-[#CBE4EC] bg-white text-[#164E63]'
                                        }`}
                                      >
                                        <Lock className="h-3 w-3 opacity-75" aria-hidden="true" />
                                        {entry.code}
                                      </span>

                                      {/* Quick Eye Side Switcher: MP / MT / 2 mắt */}
                                      <div
                                        role="group"
                                        aria-label={`Chọn mắt cho mã ${entry.code}`}
                                        className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                                      >
                                        {DIAGNOSIS_EYE_SIDES.map((opt) => {
                                          const active = currentSide === opt.code;
                                          return (
                                            <button
                                              key={opt.code}
                                              type="button"
                                              onClick={() => updateIcd10EyeSide(index, opt.code)}
                                              title={opt.fullLabel}
                                              className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                                                active
                                                  ? opt.activeTabClass
                                                  : 'text-slate-500 hover:bg-white hover:text-slate-800'
                                              }`}
                                            >
                                              {opt.shortLabel}
                                            </button>
                                          );
                                        })}
                                      </div>

                                      <div className="relative min-w-[180px] flex-1">
                                        <Pencil
                                          className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                                          aria-hidden="true"
                                        />
                                        <input
                                          type="text"
                                          value={entry.name}
                                          onChange={(e) => updateIcd10Name(index, e.target.value)}
                                          placeholder="Nhập tên chẩn đoán chi tiết..."
                                          aria-label={`Tên chẩn đoán cho mã ${entry.code}`}
                                          className="w-full rounded-lg border border-[#CBE4EC] bg-white py-1 pr-2.5 pl-8 text-xs font-semibold text-slate-900 outline-none focus:border-[#0E7490] focus:ring-2 focus:ring-cyan-100"
                                        />
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => setPrimaryIcd10(index)}
                                        title={
                                          entry.is_primary
                                            ? 'Chẩn đoán chính'
                                            : 'Đặt làm chẩn đoán chính'
                                        }
                                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                          entry.is_primary
                                            ? 'bg-[#0E7490] text-white'
                                            : 'border border-[#CBE4EC] bg-white text-slate-600 hover:border-[#0E7490] hover:text-[#0E7490]'
                                        }`}
                                      >
                                        {entry.is_primary ? 'Bệnh chính' : 'Đặt chính'}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => removeIcd10(index)}
                                        aria-label={`Xóa mã ${entry.code}`}
                                        title="Xóa chẩn đoán này"
                                        className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </ClinicalSectionBar>
                </div>

                {/* BAR 4: Chỉ định Cận Lâm Sàng (CLS) & Kết quả */}
                <ClinicalSectionBar
                  icon={FlaskConical}
                  title={`4. ${t.doctor.section2Title.replace(/^\d+\.\s*/, '')}`}
                  subtitle="Chỉ định OCT, chụp đáy mắt, siêu âm mắt A/B, thị trường, thủ thuật & xem kết quả trả về"
                  tone={hasAbnormalCls ? 'rose' : 'cyan'}
                  open={openSections.cls_orders}
                  onToggle={() => toggleSection('cls_orders')}
                  summary={
                    clsOrders.length === 0 ? (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        Chưa có chỉ định
                      </span>
                    ) : (
                      <>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            clsCompletedCount === clsOrders.length
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {clsCompletedCount}/{clsOrders.length} hoàn tất
                        </span>
                        {clsUnpaidCount > 0 && (
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums">
                            {clsUnpaidCount} chưa thu phí
                          </span>
                        )}
                        {hasAbnormalCls && (
                          <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                            Có KQ bất thường
                          </span>
                        )}
                      </>
                    )
                  }
                >
                  <div className="space-y-4">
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
                </ClinicalSectionBar>

                {/* BAR 5: Kê đơn Thuốc & Liên thông Cổng Đơn thuốc Quốc gia */}
                <ClinicalSectionBar
                  icon={Pill}
                  title="5. Kê đơn Thuốc & Liên thông Cổng Đơn thuốc Quốc gia"
                  subtitle="Kê thuốc nhỏ mắt/uống chuẩn mã BYT, in đơn QR & đẩy đơn lên donthuocquocgia.vn (Phím tắt F4)"
                  tone="teal"
                  open={openSections.prescriptions}
                  onToggle={() => toggleSection('prescriptions')}
                  summary={
                    drugRxList.length > 0 ? (
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 tabular-nums">
                        {drugRxList.length} đơn thuốc
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        Chưa kê đơn
                      </span>
                    )
                  }
                >
                  <PrescriptionPanel
                    embedded
                    autoFocusTrigger={rxFocusTrigger}
                    visitId={visit.id}
                    visitCode={visit.visitCode}
                    roomName={visit.room?.name}
                    patient={visit.patient}
                    icd10Codes={icd10Selected}
                    vitalWeight={vitals.weight}
                    existingPrescriptions={drugRxList}
                    onEditDiagnosis={() => {
                      setOpenSections((prev) => ({ ...prev, clinical_icd: true }));
                      setTimeout(() => {
                        document
                          .getElementById('doctor-diagnosis-section')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 60);
                    }}
                    onCompleted={() => {
                      void handleOpenVisit(visit.id, false);
                      void loadQueue();
                    }}
                    onNotify={notify}
                  />
                </ClinicalSectionBar>
              </div>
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
            setOpenSections((prev) => ({ ...prev, optical_rx: true }));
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

      {/* Modal: Tạo nhanh Bệnh nhân mới + tự động tạo Lượt khám & cấp STT */}
      {quickPatientModalOpen && (
        <QuickNewPatientModal
          open={quickPatientModalOpen}
          onClose={() => setQuickPatientModalOpen(false)}
          onCreated={(result: CreatePatientWithVisitResponse) => {
            const stt = String(result.visit.queueNumber).padStart(2, '0');
            void loadQueue();
            if (result.visit.status === 'WAITING_FOR_DOCTOR') {
              notify(
                'ok',
                `Đã tạo ${result.patient.patientCode} (${result.patient.fullName}) • STT #${stt} — Đã mở hồ sơ khám`,
              );
              void handleOpenVisit(result.visit.id, true);
            } else {
              notify(
                'ok',
                `Đã tạo ${result.patient.patientCode} (${result.patient.fullName}) • ${result.visit.visitCode} • STT #${stt} (Chờ thu phí công khám tại Thu ngân)`,
              );
            }
          }}
        />
      )}
    </AppShell>
  );
}
