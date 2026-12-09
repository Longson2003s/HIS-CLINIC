'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Baby,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import {
  ExamFeeCollectModal,
  type ExamFeeCollectTarget,
} from '@/components/billing/ExamFeeCollectModal';
import { InvoicePrintModal } from '@/components/billing/InvoicePrintModal';
import { ReceptionQueueDesk } from '@/components/queue/ReceptionQueueDesk';
import { TicketIntakeModal } from '@/components/reception/TicketIntakeModal';
import {
  ClinicalNotice,
  KbdKey,
  VISIT_STATUS_UI,
  VisitStatusBadge,
} from '@/components/ui';
import { apiClient } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { usePublicQueue } from '@/lib/use-public-queue';
import {
  ClinicConfig,
  Doctor,
  Gender,
  PatientItem,
  QueueResponse,
  Room,
  ServiceItem,
  VisitStatus,
} from '@/types/his.types';
import type { PublicReceptionTicket, ReceptionQueueAction } from '@/types/queue.types';

const VISIT_STATUS_META = VISIT_STATUS_UI;

function calcAgeMonthsClient(dobStr: string): number {
  if (!dobStr) return 999;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return 999;
  const now = new Date();
  let months = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) months -= 1;
  return Math.max(0, months);
}

export default function ReceptionPage() {
  const { t, visitStatusLabel } = useT();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [clinicConfig, setClinicConfig] = useState<ClinicConfig | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [examServices, setExamServices] = useState<ServiceItem[]>([]);

  // Fast patient lookup
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PatientItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientItem | null>(null);

  // New patient modal toggle
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [patientForm, setPatientForm] = useState({
    fullName: '',
    dob: '1990-01-01',
    gender: 'FEMALE' as Gender,
    phone: '',
    cccd: '',
    address: '',
    weightKg: '',
    allergies: '',
    guardianName: '',
    guardianCccd: '',
    guardianPhone: '',
    guardianRel: 'Cha/Mẹ',
  });

  // Visit intake form
  const [visitForm, setVisitForm] = useState({
    roomId: '',
    doctorId: '',
    examServiceId: '',
    chiefComplaint: '',
    pulse: '',
    temperature: '',
    bpSystolic: '',
    bpDiastolic: '',
    weight: '',
  });

  // Queue state (HIS Visits)
  const [queueData, setQueueData] = useState<QueueResponse | null>(null);
  const [filterRoomId, setFilterRoomId] = useState('');
  const [filterStatus, setFilterStatus] = useState<VisitStatus | ''>('');
  const [loadingQueue, setLoadingQueue] = useState(false);

  // Unified Reception Counter Queue & TV state
  const { queue: publicQueue, connected: tvConnected, refresh: refreshPublicQueue } = usePublicQueue();
  const [callerBusy, setCallerBusy] = useState(false);
  const callerBusyRef = useRef(false);
  const [autoCompleteTicket, setAutoCompleteTicket] = useState(true);
  const [showVitals, setShowVitals] = useState(false);

  // Inline Exam Fee Collection, Ticket Intake & Receipt Print Modals
  const [intakeTicket, setIntakeTicket] = useState<PublicReceptionTicket | null>(null);
  const [collectTarget, setCollectTarget] = useState<ExamFeeCollectTarget | null>(null);
  const [printInvoiceId, setPrintInvoiceId] = useState<string | null>(null);

  const callingTicket = publicQueue?.reception.calling ?? null;

  const isNewPatientChild = useMemo(
    () => calcAgeMonthsClient(patientForm.dob) < 72,
    [patientForm.dob],
  );

  const notify = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  // Load initial catalogs
  useEffect(() => {
    async function loadMeta() {
      try {
        const [cfgRes, roomRes, docRes, svcRes] = await Promise.all([
          apiClient.get<ClinicConfig | null>('/catalogs/clinic-config'),
          apiClient.get<Room[]>('/catalogs/rooms', {
            params: { roomType: 'CONSULTATION', isActive: true },
          }),
          apiClient.get<Doctor[]>('/catalogs/doctors', { params: { isActive: true } }),
          apiClient.get<ServiceItem[]>('/catalogs/services', {
            params: { category: 'EXAMINATION', isActive: true },
          }),
        ]);
        setClinicConfig(cfgRes.data);
        setRooms(roomRes.data);
        setDoctors(docRes.data);
        setExamServices(svcRes.data);
        if (roomRes.data.length > 0) {
          const firstRoom = roomRes.data[0];
          const defaultDoc = docRes.data.find((d) => d.defaultRoomId === firstRoom.id);
          const defaultSvc = svcRes.data.find((s) => s.defaultRoomId === firstRoom.id) || svcRes.data[0];
          setVisitForm((prev) => ({
            ...prev,
            roomId: firstRoom.id,
            doctorId: defaultDoc?.id || '',
            examServiceId: defaultSvc?.id || '',
          }));
        }
      } catch (err) {
        notify('err', extractErr(err));
      }
    }
    void loadMeta();
  }, []);

  // Load queue
  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const { data } = await apiClient.get<QueueResponse>('/reception/queue', {
        params: {
          roomId: filterRoomId || undefined,
          status: filterStatus || undefined,
        },
      });
      setQueueData(data);
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setLoadingQueue(false);
    }
  }, [filterRoomId, filterStatus]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  // Debounced < 1s patient lookup
  useEffect(() => {
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await apiClient.get<PatientItem[]>('/reception/patients/search', {
          params: { q: searchQuery.trim() || undefined, limit: 10 },
        });
        setSearchResults(data);
      } catch {
        // silent on typing
      } finally {
        setSearching(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleReceptionQueueAction = useCallback(
    async (action: ReceptionQueueAction, id?: string) => {
      if (callerBusyRef.current) return;
      callerBusyRef.current = true;
      setCallerBusy(true);
      try {
        const { data } = await apiClient.post<{
          ticket?: PublicReceptionTicket | null;
          ok?: boolean;
        }>('/queue/reception/action', {
          action,
          ...(id ? { id } : {}),
        });
        await refreshPublicQueue();

        if (action === 'next') {
          if (data?.ticket) {
            notify('ok', `Đã gọi số ${data.ticket.stt} vào Quầy tiếp nhận & phát loa TV`);
          } else {
            notify('err', 'Không còn số đang chờ tại Quầy tiếp nhận');
          }
        } else if (action === 'skip') {
          if (data?.ticket) {
            notify('ok', `Đã bỏ qua và gọi số tiếp theo ${data.ticket.stt}`);
          } else {
            notify('err', 'Đã bỏ qua số hiện tại — không còn số chờ tiếp theo');
          }
        } else if (action === 'recall' && data?.ticket) {
          notify('ok', `Đã phát loa gọi lại số ${data.ticket.stt}`);
        } else if (action === 'call' && data?.ticket) {
          notify('ok', `Đã gọi số ${data.ticket.stt} lên TV`);
        } else if (action === 'complete' && data?.ticket) {
          notify('ok', `Đã hoàn tất số ${data.ticket.stt}`);
        } else if (action === 'reset') {
          notify('ok', 'Đã reset danh sách số Quầy tiếp nhận hôm nay');
        }
      } catch (err) {
        notify('err', extractErr(err));
      } finally {
        callerBusyRef.current = false;
        setCallerBusy(false);
      }
    },
    [refreshPublicQueue],
  );

  const handleReceiveTicket = useCallback(
    async (ticket: PublicReceptionTicket) => {
      if (ticket.status !== 'CALLING') {
        await handleReceptionQueueAction('call', ticket.id);
      }
      setIntakeTicket(ticket);
    },
    [handleReceptionQueueAction],
  );

  // Keyboard shortcuts: F2 search, F4 new patient, F8 refresh queue, F9 call next reception ticket
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setShowNewPatient(true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        void loadQueue();
        void refreshPublicQueue();
      } else if (e.key === 'F9') {
        e.preventDefault();
        void handleReceptionQueueAction('next');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReceptionQueueAction, loadQueue, refreshPublicQueue]);

  function handleRoomChange(roomId: string) {
    const defaultDoc = doctors.find((d) => d.defaultRoomId === roomId);
    const defaultSvc = examServices.find((s) => s.defaultRoomId === roomId) || examServices[0];
    setVisitForm((prev) => ({
      ...prev,
      roomId,
      doctorId: defaultDoc?.id || '',
      examServiceId: defaultSvc?.id || prev.examServiceId,
    }));
  }

  async function handleCreatePatient(e: FormEvent) {
    e.preventDefault();
    try {
      const hasGuardian =
        patientForm.guardianName.trim() ||
        patientForm.guardianCccd.trim() ||
        patientForm.guardianPhone.trim();

      const payload = {
        fullName: patientForm.fullName,
        dob: patientForm.dob,
        gender: patientForm.gender,
        phone: patientForm.phone,
        cccd: patientForm.cccd.trim() || undefined,
        address: patientForm.address.trim() || undefined,
        weightKg: patientForm.weightKg ? Number(patientForm.weightKg) : undefined,
        allergies: patientForm.allergies.trim() || undefined,
        defaultGuardianInfo: hasGuardian
          ? {
              full_name: patientForm.guardianName.trim(),
              cccd: patientForm.guardianCccd.trim(),
              phone: patientForm.guardianPhone.trim(),
              relationship: patientForm.guardianRel.trim() || 'Cha/Mẹ',
            }
          : undefined,
      };

      const { data } = await apiClient.post<PatientItem>('/reception/patients', payload);
      setSelectedPatient(data);
      setShowNewPatient(false);
      setPatientForm({
        fullName: '',
        dob: '1990-01-01',
        gender: 'FEMALE',
        phone: '',
        cccd: '',
        address: '',
        weightKg: '',
        allergies: '',
        guardianName: '',
        guardianCccd: '',
        guardianPhone: '',
        guardianRel: 'Cha/Mẹ',
      });
      notify('ok', `Đã tạo hồ sơ ${data.patientCode} (${data.fullName})`);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function submitCreateVisit(openCollectAfter: boolean) {
    if (!selectedPatient) {
      notify('err', 'Vui lòng chọn hoặc tạo hồ sơ bệnh nhân trước khi tiếp nhận');
      return;
    }

    const vitalSigns: Record<string, number> = {};
    if (visitForm.pulse) vitalSigns.pulse = Number(visitForm.pulse);
    if (visitForm.temperature) vitalSigns.temperature = Number(visitForm.temperature);
    if (visitForm.bpSystolic) vitalSigns.bp_systolic = Number(visitForm.bpSystolic);
    if (visitForm.bpDiastolic) vitalSigns.bp_diastolic = Number(visitForm.bpDiastolic);
    if (visitForm.weight) vitalSigns.weight = Number(visitForm.weight);

    try {
      const { data } = await apiClient.post('/reception/visits', {
        patientId: selectedPatient.id,
        roomId: visitForm.roomId,
        doctorId: visitForm.doctorId || undefined,
        examServiceId: visitForm.examServiceId || undefined,
        chiefComplaint: visitForm.chiefComplaint.trim() || undefined,
        vitalSigns: Object.keys(vitalSigns).length > 0 ? vitalSigns : undefined,
      });

      let ticketCompletedMsg = '';
      if (autoCompleteTicket && callingTicket) {
        try {
          await apiClient.post('/queue/reception/action', {
            action: 'complete',
            id: callingTicket.id,
          });
          ticketCompletedMsg = ` • Đã hoàn tất số quầy ${callingTicket.stt}`;
          void refreshPublicQueue();
        } catch {
          // Do not block visit creation success if ticket already completed
        }
      }

      notify(
        'ok',
        `Tiếp nhận thành công: ${data.visitCode} • STT phòng #${String(data.queueNumber).padStart(2, '0')} (${VISIT_STATUS_META[data.status as VisitStatus].label})${ticketCompletedMsg}`,
      );
      setVisitForm((prev) => ({
        ...prev,
        chiefComplaint: '',
        pulse: '',
        temperature: '',
        bpSystolic: '',
        bpDiastolic: '',
        weight: '',
      }));
      void loadQueue();

      if (openCollectAfter) {
        const examOrder = (
          data.serviceOrders as
            | Array<{
                id: string;
                totalPrice: number | string;
                isPaid: boolean;
                service: { name: string; category: string };
              }>
            | undefined
        )?.find((o) => o.service.category === 'EXAMINATION' && !o.isPaid);

        if (examOrder) {
          setCollectTarget({
            visitId: data.id,
            visitCode: data.visitCode,
            queueNumber: data.queueNumber,
            patientName: data.patient?.fullName || selectedPatient.fullName,
            patientCode: data.patient?.patientCode || selectedPatient.patientCode,
            roomName: data.room?.name || '',
            serviceOrderId: examOrder.id,
            serviceName: examOrder.service.name,
            subtotal: Number(examOrder.totalPrice),
          });
        }
      }
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCreateVisit(e: FormEvent) {
    e.preventDefault();
    await submitCreateVisit(false);
  }

  async function handleReassign(visitId: string, currentRoomId: string) {
    const otherRooms = rooms.filter((r) => r.id !== currentRoomId);
    if (otherRooms.length === 0) {
      notify('err', 'Không có phòng khám nào khác để chuyển');
      return;
    }
    const target = otherRooms[0];
    if (!window.confirm(`Chuyển lượt khám này sang ${target.code} - ${target.name}?`)) return;
    try {
      await apiClient.patch(`/reception/visits/${visitId}/reassign-room`, {
        targetRoomId: target.id,
      });
      notify('ok', `Đã chuyển sang ${target.name}`);
      void loadQueue();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCancelVisit(visitId: string, visitCode: string) {
    const reason = window.prompt(`Nhập lý do hủy lượt khám ${visitCode}:`);
    if (!reason || !reason.trim()) return;
    try {
      await apiClient.patch(`/reception/visits/${visitId}/cancel`, { reason: reason.trim() });
      notify('ok', `Đã hủy lượt khám ${visitCode}`);
      void loadQueue();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  return (
    <AppShell
      title={t.reception.pageTitle}
      allowedRoles={['RECEPTIONIST', 'ADMIN']}
    >
      {/* Shortcut Bar & Clinic Flow Pill */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#DCEBF0] bg-white px-4 py-2.5 text-xs text-slate-600 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0E7490]">
            <KbdKey>F9</KbdKey> Gọi số tiếp
          </span>
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>F2</KbdKey> {t.reception.shortcutSearch}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>F4</KbdKey> {t.reception.shortcutNewPatient}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <KbdKey>F8</KbdKey> {t.reception.shortcutRefresh}
          </span>
        </div>
        {clinicConfig && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE4EC] bg-[#ECFEFF] px-3 py-1 text-[11px] font-semibold text-[#164E63]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0891B2]" aria-hidden="true" />
            {t.reception.flowLabel}{' '}
            {clinicConfig.requireExamPaymentBeforeConsult
              ? t.reception.flowPrepay
              : t.reception.flowDirect}
          </div>
        )}
      </div>

      <ClinicalNotice notice={notice} />

      {/* UNIFIED 3-COLUMN FRONT-DESK WORKSPACE: Queue Caller + Patient Search + Visit Intake */}
      <div className="mb-6 grid gap-5 lg:grid-cols-12">
        {/* Column 1: Integrated Reception Queue Caller & TV Control */}
        <div className="lg:col-span-4 xl:col-span-3">
          <ReceptionQueueDesk
            queue={publicQueue}
            connected={tvConnected}
            busy={callerBusy}
            onAction={handleReceptionQueueAction}
            onReceiveTicket={(ticket) => void handleReceiveTicket(ticket)}
          />
        </div>

        {/* Column 2: Fast Patient Search (< 1s) */}
        <div className="flex flex-col rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-8 xl:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#164E63]">{t.reception.step1Title}</h2>
            <button
              type="button"
              onClick={() => setShowNewPatient((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#155E75]"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {showNewPatient ? t.reception.closeForm : t.reception.newPatientBtn}
            </button>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.reception.searchPlaceholder}
              className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-2 pr-8 pl-9 text-sm"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="mt-3 max-h-[24rem] flex-1 divide-y divide-[#E8F1F6] overflow-y-auto rounded-xl border border-[#DCEBF0]">
            {searching ? (
              <div className="p-4 text-center text-xs text-slate-500">{t.reception.searching}</div>
            ) : searchResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                Không tìm thấy hồ sơ khớp. Nhấn <strong>Bệnh nhân mới (F4)</strong> để đăng ký.
              </div>
            ) : (
              searchResults.map((p) => {
                const isSelected = selectedPatient?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPatient(p)}
                    className={`flex w-full items-start justify-between px-3.5 py-2.5 text-left transition-colors ${
                      isSelected ? 'bg-[#ECFEFF]/85' : 'hover:bg-[#F7FBFD]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#0F172A]">{p.fullName}</span>
                        <span className="font-mono text-[11px] font-semibold text-[#0E7490]">
                          {p.patientCode}
                        </span>
                        {p.isUnder72Months && (
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            <Baby className="h-3 w-3" aria-hidden="true" /> {p.ageMonths} tháng
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        SĐT: {p.phone} {p.cccd ? `• CCCD: ${p.cccd}` : ''} •{' '}
                        {p.gender === 'MALE' ? 'Nam' : p.gender === 'FEMALE' ? 'Nữ' : 'Khác'} (
                        {p.ageYears}t)
                      </div>
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0E7490]" aria-hidden="true" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Column 3: Create Visit OR New Patient Form */}
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-12 xl:col-span-5">
          {showNewPatient ? (
            <form onSubmit={handleCreatePatient} className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Đăng ký Hồ sơ Bệnh nhân mới</h2>
              <div className="grid gap-3 md:grid-cols-3">
                <input
                  required
                  placeholder="Họ và tên *"
                  value={patientForm.fullName}
                  onChange={(e) => setPatientForm({ ...patientForm, fullName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
                />
                <select
                  value={patientForm.gender}
                  onChange={(e) =>
                    setPatientForm({ ...patientForm, gender: e.target.value as Gender })
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="FEMALE">Nữ</option>
                  <option value="MALE">Nam</option>
                  <option value="OTHER">Khác</option>
                </select>
                <div>
                  <label className="mb-0.5 block text-[11px] font-medium text-slate-500">
                    Ngày sinh *
                  </label>
                  <input
                    required
                    type="date"
                    value={patientForm.dob}
                    onChange={(e) => setPatientForm({ ...patientForm, dob: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-medium text-slate-500">
                    Số điện thoại *
                  </label>
                  <input
                    required
                    placeholder="09xxxxxxxx"
                    value={patientForm.phone}
                    onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-medium text-slate-500">
                    CCCD / Định danh
                  </label>
                  <input
                    placeholder="12 số CCCD"
                    value={patientForm.cccd}
                    onChange={(e) => setPatientForm({ ...patientForm, cccd: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  placeholder="Địa chỉ"
                  value={patientForm.address}
                  onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Cân nặng (kg)"
                  value={patientForm.weightKg}
                  onChange={(e) => setPatientForm({ ...patientForm, weightKg: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  placeholder="Tiền sử dị ứng (nếu có)"
                  value={patientForm.allergies}
                  onChange={(e) => setPatientForm({ ...patientForm, allergies: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-3"
                />
              </div>

              {isNewPatientChild && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <Baby className="h-4 w-4" />
                    Bệnh nhi &lt; 72 tháng tuổi — Nên nhập sẵn Người giám hộ (Bắt buộc khi kê đơn
                    BYT)
                  </div>
                  <div className="grid gap-2 md:grid-cols-3">
                    <input
                      required={isNewPatientChild}
                      placeholder="Họ tên Cha/Mẹ/Giám hộ *"
                      value={patientForm.guardianName}
                      onChange={(e) =>
                        setPatientForm({ ...patientForm, guardianName: e.target.value })
                      }
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      required={isNewPatientChild}
                      placeholder="CCCD người giám hộ *"
                      value={patientForm.guardianCccd}
                      onChange={(e) =>
                        setPatientForm({ ...patientForm, guardianCccd: e.target.value })
                      }
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      required={isNewPatientChild}
                      placeholder="SĐT người giám hộ *"
                      value={patientForm.guardianPhone}
                      onChange={(e) =>
                        setPatientForm({ ...patientForm, guardianPhone: e.target.value })
                      }
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewPatient(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#155E75]"
                >
                  Lưu hồ sơ &amp; Chọn tiếp nhận
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleCreateVisit} className="space-y-4">
              <h2 className="text-sm font-bold text-[#164E63]">{t.reception.step2Title}</h2>

              {selectedPatient ? (
                <div className="rounded-xl border border-[#CBE4EC] bg-[#ECFEFF]/70 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-[#164E63]">
                      {selectedPatient.fullName}{' '}
                      <span className="font-mono text-[#0E7490]">
                        ({selectedPatient.patientCode})
                      </span>{' '}
                      • {selectedPatient.ageYears} tuổi
                    </div>
                    <div className="text-slate-700 tabular-nums">
                      SĐT: <strong>{selectedPatient.phone}</strong>
                    </div>
                  </div>
                  {selectedPatient.allergies && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-bold text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Cảnh báo dị ứng: {selectedPatient.allergies}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#CBE4EC] bg-[#F7FBFD] p-3.5 text-center text-xs text-slate-600">
                  Chọn một bệnh nhân ở cột bên trái để tạo lượt khám mới.
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Phòng khám *
                  </label>
                  <select
                    required
                    value={visitForm.roomId}
                    onChange={(e) => handleRoomChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} - {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Bác sĩ phụ trách
                  </label>
                  <select
                    value={visitForm.doctorId}
                    onChange={(e) => setVisitForm({ ...visitForm, doctorId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">-- Tự động theo phòng --</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Dịch vụ Công khám
                  </label>
                  <select
                    value={visitForm.examServiceId}
                    onChange={(e) => setVisitForm({ ...visitForm, examServiceId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {examServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({Number(s.unitPrice).toLocaleString('vi-VN')}đ)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lý do đến khám (Triệu chứng ban đầu)
                </label>
                <input
                  value={visitForm.chiefComplaint}
                  onChange={(e) => setVisitForm({ ...visitForm, chiefComplaint: e.target.value })}
                  placeholder="VD: Mờ mắt nhìn xa, đo khúc xạ, đỏ mắt, tái khám cận thị..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {/* Collapsible Vitals Section to keep Primary Submit CTA above the fold */}
              <div className="rounded-xl border border-[#E2EEF2] bg-[#F8FCFD]">
                <button
                  type="button"
                  onClick={() => setShowVitals((v) => !v)}
                  aria-expanded={showVitals}
                  className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]/60"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
                    Chỉ số sinh hiệu ban đầu (tùy chọn)
                  </span>
                  {showVitals ? (
                    <ChevronUp className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  )}
                </button>
                {showVitals && (
                  <div className="grid grid-cols-2 gap-2 border-t border-[#E2EEF2] p-3 sm:grid-cols-5">
                    <input
                      type="number"
                      placeholder="Mạch (l/p)"
                      value={visitForm.pulse}
                      onChange={(e) => setVisitForm({ ...visitForm, pulse: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Nhiệt độ (°C)"
                      value={visitForm.temperature}
                      onChange={(e) => setVisitForm({ ...visitForm, temperature: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="HA Tâm thu"
                      value={visitForm.bpSystolic}
                      onChange={(e) => setVisitForm({ ...visitForm, bpSystolic: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      placeholder="HA Tâm trương"
                      value={visitForm.bpDiastolic}
                      onChange={(e) => setVisitForm({ ...visitForm, bpDiastolic: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Cân nặng (kg)"
                      value={visitForm.weight}
                      onChange={(e) => setVisitForm({ ...visitForm, weight: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>

              {callingTicket && (
                <label className="flex items-center gap-2 rounded-xl border border-[#CBE4EC] bg-[#ECFEFF]/70 px-3 py-2 text-xs font-medium text-[#164E63]">
                  <input
                    type="checkbox"
                    checked={autoCompleteTicket}
                    onChange={(e) => setAutoCompleteTicket(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#0891B2] accent-[#0E7490]"
                  />
                  <span>
                    Tự động hoàn tất số quầy đang gọi (
                    <strong className="font-mono text-[#0E7490]">{callingTicket.stt}</strong>) khi
                    tạo lượt khám
                  </span>
                </label>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!selectedPatient || !visitForm.examServiceId}
                  onClick={() => void submitCreateVisit(true)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#155E75] disabled:opacity-50"
                >
                  <Banknote className="h-4 w-4" aria-hidden="true" />
                  Tạo &amp; Thu phí khám ngay
                </button>
                <button
                  type="submit"
                  disabled={!selectedPatient}
                  className="rounded-xl border border-[#CBE4EC] bg-[#ECFEFF] px-4 py-2.5 text-sm font-semibold text-[#164E63] transition hover:bg-[#CFFAFE] disabled:opacity-50"
                >
                  {t.reception.createVisitBtn}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* BOTTOM: LIVE QUEUE & STATUS SUMMARY */}
      <div className="rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFEFF] text-[#0E7490]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 className="text-sm font-bold text-[#164E63] tabular-nums">
              {t.reception.todayQueue} ({queueData?.date || '—'}) — {t.reception.totalVisits}{' '}
              {queueData?.total ?? 0} {t.reception.visitsUnit}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterRoomId}
              onChange={(e) => setFilterRoomId(e.target.value)}
              className="rounded-lg border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-1.5 text-xs"
            >
              <option value="">{t.common.allRooms}</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} - {r.name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as VisitStatus | '')}
              className="rounded-lg border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-1.5 text-xs"
            >
              <option value="">{t.common.allStatuses}</option>
              {(Object.keys(VISIT_STATUS_META) as VisitStatus[]).map((st) => (
                <option key={st} value={st}>
                  {visitStatusLabel(st)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void loadQueue()}
              className="flex items-center gap-1.5 rounded-lg border border-[#CBE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingQueue ? 'animate-spin' : ''}`} />
              {t.common.refresh} (F8)
            </button>
          </div>
        </div>

        {/* Interactive KPI Status Filters */}
        {queueData && (
          <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(VISIT_STATUS_META) as VisitStatus[]).map((st) => {
              const isActive = filterStatus === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(isActive ? '' : st)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition ${
                    isActive
                      ? 'border-[#0891B2] bg-[#ECFEFF] ring-1 ring-[#0891B2]/20'
                      : 'border-[#DCEBF0] bg-[#F8FCFD] hover:border-[#0891B2]/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-extrabold text-[#164E63] tabular-nums">
                      {queueData.summary[st]}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${VISIT_STATUS_META[st].dot}`}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-600">
                    {visitStatusLabel(st)}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#DCEBF0] bg-[#F4FAFC] text-[11px] font-bold tracking-wider text-[#164E63] uppercase">
              <tr>
                <th className="px-3 py-2.5">STT</th>
                <th className="px-3 py-2.5">Mã lượt / Bệnh nhân</th>
                <th className="px-3 py-2.5">Phòng / Bác sĩ</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5">Công khám</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F1F6]">
              {!queueData || queueData.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    Chưa có lượt khám nào phù hợp bộ lọc trong ngày hôm nay.
                  </td>
                </tr>
              ) : (
                queueData.items.map((v) => {
                  const canModify =
                    v.status === 'WAITING_PAYMENT_EXAM' || v.status === 'WAITING_FOR_DOCTOR';
                  const unpaidExamOrder = (v.serviceOrders || []).find(
                    (o) =>
                      o.service.category === 'EXAMINATION' &&
                      !o.isPaid &&
                      o.status !== 'CANCELLED',
                  );
                  const pendingVietQrExam = (v.invoices || []).find(
                    (inv) => inv.status === 'PENDING' && inv.paymentMethod === 'VIETQR',
                  );
                  const paidExamInvoice = (v.invoices || []).find((inv) => inv.status === 'PAID');

                  return (
                    <tr key={v.id} className="transition-colors hover:bg-[#F7FBFD]">
                      <td className="px-3 py-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E7490] font-mono text-xs font-bold text-white tabular-nums">
                          {String(v.queueNumber).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-[#0F172A]">{v.patient.fullName}</div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {v.visitCode} • {v.patient.phone} • {v.patient.ageYears}t
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <div className="font-semibold text-[#164E63]">{v.room.name}</div>
                        <div className="text-slate-500">{v.doctor?.fullName || 'Chưa gán BS'}</div>
                      </td>
                      <td className="px-3 py-3">
                        <VisitStatusBadge status={v.status} />
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {v.isExamPaid ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Đã thu phí
                            </span>
                            {paidExamInvoice && (
                              <button
                                type="button"
                                onClick={() => setPrintInvoiceId(paidExamInvoice.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#CBE4EC] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0E7490] transition hover:bg-[#ECFEFF]"
                              >
                                <Printer className="h-3 w-3" aria-hidden="true" />
                                In phiếu
                              </button>
                            )}
                          </div>
                        ) : pendingVietQrExam ? (
                          <button
                            type="button"
                            onClick={() =>
                              setCollectTarget({
                                visitId: v.id,
                                visitCode: v.visitCode,
                                queueNumber: v.queueNumber,
                                patientName: v.patient.fullName,
                                patientCode: v.patient.patientCode,
                                roomName: v.room.name,
                                serviceOrderId: unpaidExamOrder?.id,
                                serviceName: unpaidExamOrder?.service.name || 'Công khám bệnh',
                                subtotal: Number(pendingVietQrExam.totalAmount),
                                pendingVietQrInvoice: pendingVietQrExam,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100"
                          >
                            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                            Xác nhận VietQR
                          </button>
                        ) : unpaidExamOrder && v.status !== 'CANCELLED' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setCollectTarget({
                                visitId: v.id,
                                visitCode: v.visitCode,
                                queueNumber: v.queueNumber,
                                patientName: v.patient.fullName,
                                patientCode: v.patient.patientCode,
                                roomName: v.room.name,
                                serviceOrderId: unpaidExamOrder.id,
                                serviceName: unpaidExamOrder.service.name,
                                subtotal: Number(unpaidExamOrder.totalPrice),
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#047857] tabular-nums"
                          >
                            <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                            Thu phí ({Number(unpaidExamOrder.totalPrice).toLocaleString('vi-VN')}đ)
                          </button>
                        ) : (
                          <span className="font-semibold text-amber-700">Chưa thu</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {canModify && (
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleReassign(v.id, v.room.id)}
                              title="Chuyển phòng"
                              aria-label="Chuyển phòng"
                              className="rounded-lg border border-[#DCEBF0] p-1.5 text-slate-600 transition hover:border-[#0891B2] hover:bg-[#ECFEFF] hover:text-[#0E7490]"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCancelVisit(v.id, v.visitCode)}
                              title="Hủy lượt khám"
                              aria-label="Hủy lượt khám"
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 transition hover:bg-rose-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <TicketIntakeModal
        ticket={intakeTicket}
        rooms={rooms}
        doctors={doctors}
        examServices={examServices}
        onClose={() => setIntakeTicket(null)}
        onCompleted={({ ticketStt, visitCode, roomQueueNumber, paidInvoiceCode, paidAmount }) => {
          notify(
            'ok',
            paidInvoiceCode
              ? `Hoàn tất STT #${ticketStt} • ${visitCode} (Phòng #${String(roomQueueNumber).padStart(2, '0')}) • Đã thu ${paidAmount?.toLocaleString('vi-VN')}đ (${paidInvoiceCode})`
              : `Hoàn tất STT #${ticketStt} • Đã tạo lượt khám ${visitCode} (Phòng #${String(roomQueueNumber).padStart(2, '0')})`,
          );
          void loadQueue();
          void refreshPublicQueue();
        }}
        onPrintInvoice={(id) => setPrintInvoiceId(id)}
        onCallNextTicket={() => handleReceptionQueueAction('next')}
      />

      <ExamFeeCollectModal
        target={collectTarget}
        onClose={() => setCollectTarget(null)}
        onPaid={({ invoiceCode, totalAmount }) => {
          notify(
            'ok',
            `Đã thu công khám (${invoiceCode} • ${totalAmount.toLocaleString('vi-VN')}đ) — Bệnh nhân đã vào hàng đợi Bác sĩ`,
          );
          void loadQueue();
          void refreshPublicQueue();
        }}
        onPrintInvoice={(id) => setPrintInvoiceId(id)}
      />

      {printInvoiceId && (
        <InvoicePrintModal
          invoiceId={printInvoiceId}
          onClose={() => setPrintInvoiceId(null)}
        />
      )}
    </AppShell>
  );
}
