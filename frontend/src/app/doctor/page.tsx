'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Baby,
  CheckCircle2,
  FlaskConical,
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
  ExistingPrescription,
  PrescriptionPanel,
} from '@/components/doctor/PrescriptionPanel';
import { apiClient } from '@/lib/api';
import {
  Icd10Entry,
  Icd10Item,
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
  serviceOrders: VisitServiceOrder[];
  prescriptions?: ExistingPrescription[];
}

export default function DoctorConsultationPage() {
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
        },
      );
      hydrateChart(data);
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

  return (
    <AppShell title="Bàn khám Bác sĩ & Chỉ định Cận lâm sàng" allowedRoles={['DOCTOR', 'ADMIN']}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-200 px-2 py-0.5 font-mono font-semibold text-slate-700">
            F2
          </span>{' '}
          Gọi bệnh nhân kế tiếp
          <span className="ml-2 rounded bg-slate-200 px-2 py-0.5 font-mono font-semibold text-slate-700">
            Ctrl + S
          </span>{' '}
          Lưu bệnh án nhanh
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Làm mới hàng đợi
        </button>
      </div>

      {notice && (
        <div
          className={`mb-4 rounded-lg border px-4 py-3 text-sm font-medium ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: Doctor Room Queue */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-3">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Stethoscope className="h-4 w-4 text-teal-600" />
            Hàng đợi Phòng khám ({queue.length})
          </h2>

          <div className="max-h-[75vh] space-y-2 overflow-y-auto pr-1">
            {queue.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Chưa có bệnh nhân trong hàng đợi phòng khám.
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
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      active
                        ? 'border-teal-500 bg-teal-50'
                        : 'border-slate-200 bg-white hover:border-teal-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-teal-700">
                        STT #{String(item.queueNumber).padStart(2, '0')}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {item.status}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {item.patient.fullName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.patient.ageYears} tuổi • {item.visitCode}
                    </div>
                    {item.clsStats.total > 0 && (
                      <div className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold">
                        <FlaskConical className="h-3 w-3 text-purple-600" />
                        {item.clsStats.allCompleted ? (
                          <span className="text-emerald-700">
                            Đã đủ KQ CLS ({item.clsStats.completed}/{item.clsStats.total})
                          </span>
                        ) : (
                          <span className="text-purple-700">
                            CLS: {item.clsStats.completed}/{item.clsStats.total} xong (Đã thu:{' '}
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
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
              Chọn một bệnh nhân bên trái hoặc nhấn <kbd className="rounded bg-slate-200 px-2 py-0.5 font-mono">F2</kbd> để gọi bệnh nhân kế tiếp vào khám.
            </div>
          ) : (
            <>
              {/* Patient Header Banner */}
              <div className="rounded-xl border border-teal-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900">
                        {visit.patient.fullName}
                      </h2>
                      <span className="font-mono text-xs font-semibold text-teal-700">
                        {visit.patient.patientCode} • {visit.visitCode}
                      </span>
                      {visit.patient.isUnder72Months && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          <Baby className="h-3.5 w-3.5" /> Trẻ {visit.patient.ageMonths} tháng (Cần
                          Người giám hộ khi kê đơn)
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {visit.patient.gender === 'MALE' ? 'Nam' : 'Nữ'} • {visit.patient.ageYears}{' '}
                      tuổi • SĐT: {visit.patient.phone} • Phòng: {visit.room.name}
                    </div>
                    {visit.patient.allergies && (
                      <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5" /> Dị ứng: {visit.patient.allergies}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveClinical()}
                      className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <Save className="h-3.5 w-3.5" /> Lưu bệnh án (Ctrl+S)
                    </button>
                    {visit.status !== 'COMPLETED' && (
                      <button
                        type="button"
                        onClick={() => void handleCompleteNoRx()}
                        className="flex items-center gap-1.5 rounded-lg border border-emerald-600 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Hoàn tất khám
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Vital Signs & Clinical Notes */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900">1. Sinh hiệu (JSONB) & Bệnh sử</h3>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Mạch (l/p)</label>
                    <input
                      type="number"
                      value={vitals.pulse ?? ''}
                      onChange={(e) =>
                        setVitals({ ...vitals, pulse: e.target.value ? Number(e.target.value) : undefined })
                      }
                      className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Nhiệt độ (°C)</label>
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
                      className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">HA Tâm thu</label>
                    <input
                      type="number"
                      value={vitals.bp_systolic ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          bp_systolic: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">HA Tâm trương</label>
                    <input
                      type="number"
                      value={vitals.bp_diastolic ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          bp_diastolic: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">SpO2 (%)</label>
                    <input
                      type="number"
                      value={vitals.spo2 ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          spo2: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Cân nặng (kg)</label>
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
                      className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Chiều cao (cm)</label>
                    <input
                      type="number"
                      value={vitals.height ?? ''}
                      onChange={(e) =>
                        setVitals({
                          ...vitals,
                          height: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Lý do khám
                    </label>
                    <input
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Chẩn đoán sơ bộ
                    </label>
                    <input
                      value={preliminaryDiagnosis}
                      onChange={(e) => setPreliminaryDiagnosis(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Bệnh sử & Khám lâm sàng
                    </label>
                    <textarea
                      rows={3}
                      value={clinicalNotes}
                      onChange={(e) => setClinicalNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="Nhập diễn biến bệnh, khám tim phổi, họng, bụng..."
                    />
                  </div>
                </div>

                {/* ICD-10 Autocomplete Selector */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Chẩn đoán chuẩn ICD-10 (Bệnh chính & Bệnh kèm)
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                      value={icdQuery}
                      onChange={(e) => setIcdQuery(e.target.value)}
                      placeholder="Gõ mã ICD-10 (VD: J06, I10) hoặc tên bệnh..."
                      className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
                    />
                    {icdSuggestions.length > 0 && (
                      <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                        {icdSuggestions.map((s) => (
                          <button
                            key={s.code}
                            type="button"
                            onClick={() => addIcd10(s)}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-teal-50"
                          >
                            <span className="font-mono font-bold text-teal-700">{s.code}</span>
                            <span className="text-slate-800">{s.nameVi}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {icd10Selected.map((entry) => (
                      <span
                        key={entry.code}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                          entry.is_primary
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        <span className="font-mono">{entry.code}</span> — {entry.name}
                        {entry.is_primary && <span className="text-[10px] opacity-80">(Chính)</span>}
                        <button type="button" onClick={() => removeIcd10(entry.code)}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* CLS Service Orders & Results */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <FlaskConical className="h-4 w-4 text-purple-600" />
                  2. Chỉ định Cận lâm sàng (CLS) & Kết quả trả về
                </h3>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedClsServiceId}
                    onChange={(e) => setSelectedClsServiceId(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                    className="w-60 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddClsOrder()}
                    className="flex items-center gap-1 rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-700"
                  >
                    <Plus className="h-4 w-4" /> Chỉ định CLS
                  </button>
                </div>

                {clsOrders.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    Chưa có chỉ định cận lâm sàng nào cho lượt khám này.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {clsOrders.map((order) => (
                      <div
                        key={order.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono text-xs font-semibold text-slate-500">
                              {order.orderCode}
                            </span>{' '}
                            <span className="text-sm font-bold text-slate-900">
                              {order.service.name}
                            </span>
                            {order.assignedRoom && (
                              <span className="ml-2 text-xs text-slate-500">
                                ({order.assignedRoom.name})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                order.isPaid
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {order.isPaid ? 'Đã đóng tiền (is_paid)' : 'Chưa đóng tiền'}
                            </span>
                            <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                              {order.status}
                            </span>
                            {!order.isPaid && order.status === 'ORDERED' && (
                              <button
                                type="button"
                                onClick={() => void handleCancelOrder(order.id)}
                                className="rounded p-1 text-rose-600 hover:bg-rose-100"
                                title="Hủy chỉ định"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {order.result && (
                          <div
                            className={`mt-2.5 rounded-lg border p-3 text-xs ${
                              order.result.isAbnormal
                                ? 'border-rose-300 bg-rose-50 text-rose-900'
                                : 'border-emerald-200 bg-white text-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold">
                              <span>
                                Kết luận CLS {order.result.isAbnormal ? '(BẤT THƯỜNG)' : ''}:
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
                                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px]"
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
    </AppShell>
  );
}
