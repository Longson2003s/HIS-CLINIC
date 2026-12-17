'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Baby,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  UserPlus,
  XCircle,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import {
  KbdKey,
  VISIT_STATUS_UI,
  VisitStatusBadge,
} from '@/components/ui';
import { toast } from '@/store/toast.store';
import { apiClient } from '@/lib/api';
import { getCached, isCacheFresh, setCached } from '@/lib/client-cache';
import { useT } from '@/lib/i18n';
import {
  ClinicConfig,
  CreatePatientWithVisitResponse,
  Doctor,
  Gender,
  PatientItem,
  QueueResponse,
  Room,
  ServiceItem,
  VisitStatus,
} from '@/types/his.types';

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

  const [clinicConfig, setClinicConfig] = useState<ClinicConfig | null>(
    () => getCached<ClinicConfig | null>('catalog:clinic-config') ?? null,
  );
  const [rooms, setRooms] = useState<Room[]>(
    () => getCached<Room[]>('catalog:rooms:CONSULTATION') ?? [],
  );
  const [doctors, setDoctors] = useState<Doctor[]>(
    () => getCached<Doctor[]>('catalog:doctors:active') ?? [],
  );
  const [examServices, setExamServices] = useState<ServiceItem[]>(
    () => getCached<ServiceItem[]>('catalog:services:EXAMINATION') ?? [],
  );

  // Fast patient lookup
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PatientItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientItem | null>(null);

  // New patient modal toggle
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [autoCreateVisit, setAutoCreateVisit] = useState(true);
  const [submittingPatient, setSubmittingPatient] = useState(false);
  const [submittingVisit, setSubmittingVisit] = useState(false);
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
  const [visitForm, setVisitForm] = useState(() => {
    const cachedRooms = getCached<Room[]>('catalog:rooms:CONSULTATION') ?? [];
    const cachedDocs = getCached<Doctor[]>('catalog:doctors:active') ?? [];
    const cachedSvcs = getCached<ServiceItem[]>('catalog:services:EXAMINATION') ?? [];
    const firstRoom = cachedRooms[0];
    const defaultDoc = firstRoom ? cachedDocs.find((d) => d.defaultRoomId === firstRoom.id) : undefined;
    const defaultSvc =
      (firstRoom ? cachedSvcs.find((s) => s.defaultRoomId === firstRoom.id) : undefined) ||
      cachedSvcs[0];
    return {
      roomId: firstRoom?.id || '',
      doctorId: defaultDoc?.id || '',
      examServiceIds: defaultSvc ? [defaultSvc.id] : ([] as string[]),
      chiefComplaint: '',
      pulse: '',
      temperature: '',
      bpSystolic: '',
      bpDiastolic: '',
      weight: '',
    };
  });

  // Queue state
  const [queueData, setQueueData] = useState<QueueResponse | null>(
    () => getCached<QueueResponse>('reception:queue::') ?? null,
  );
  const [filterRoomId, setFilterRoomId] = useState('');
  const [filterStatus, setFilterStatus] = useState<VisitStatus | ''>('');
  const [loadingQueue, setLoadingQueue] = useState(false);

  const isNewPatientChild = useMemo(
    () => calcAgeMonthsClient(patientForm.dob) < 72,
    [patientForm.dob],
  );

  const notify = (type: 'ok' | 'err', text: string) => {
    toast.notify(type, text);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  // Load initial catalogs (cached 3 minutes for instant tab switching)
  useEffect(() => {
    const CATALOG_TTL = 3 * 60 * 1000;
    if (
      isCacheFresh('catalog:clinic-config', CATALOG_TTL) &&
      isCacheFresh('catalog:rooms:CONSULTATION', CATALOG_TTL) &&
      isCacheFresh('catalog:doctors:active', CATALOG_TTL) &&
      isCacheFresh('catalog:services:EXAMINATION', CATALOG_TTL)
    ) {
      return;
    }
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
        setCached('catalog:clinic-config', cfgRes.data);
        setCached('catalog:rooms:CONSULTATION', roomRes.data);
        setCached('catalog:doctors:active', docRes.data);
        setCached('catalog:services:EXAMINATION', svcRes.data);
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
            roomId: prev.roomId || firstRoom.id,
            doctorId: prev.doctorId || defaultDoc?.id || '',
            examServiceIds:
              prev.examServiceIds.length > 0
                ? prev.examServiceIds
                : defaultSvc
                  ? [defaultSvc.id]
                  : [],
          }));
        }
      } catch (err) {
        notify('err', extractErr(err));
      }
    }
    void loadMeta();
  }, []);

  // Load queue (stale-while-revalidate: shows cached snapshot instantly, then refreshes)
  const loadQueue = useCallback(async () => {
    const cacheKey = `reception:queue:${filterRoomId}:${filterStatus}`;
    const cached = getCached<QueueResponse>(cacheKey);
    if (cached) {
      setQueueData(cached);
    } else {
      setLoadingQueue(true);
    }
    try {
      const { data } = await apiClient.get<QueueResponse>('/reception/queue', {
        params: {
          roomId: filterRoomId || undefined,
          status: filterStatus || undefined,
        },
      });
      setCached(cacheKey, data);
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

  const openNewPatientForm = useCallback(() => {
    const q = searchQuery.trim();
    if (q) {
      const isNumeric = /^[0-9]+$/.test(q);
      setPatientForm((prev) => ({
        ...prev,
        phone: isNumeric && !prev.phone ? q : prev.phone,
        fullName: !isNumeric && !prev.fullName ? q : prev.fullName,
      }));
    }
    setShowNewPatient(true);
  }, [searchQuery]);

  // Keyboard shortcuts: F2 search, F4 new patient, F8 refresh queue
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        openNewPatientForm();
      } else if (e.key === 'F8') {
        e.preventDefault();
        void loadQueue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loadQueue, openNewPatientForm]);

  function getDefaultExamServiceIds(roomId: string, services: ServiceItem[] = examServices) {
    const defaultSvc = services.find((s) => s.defaultRoomId === roomId) || services[0];
    return defaultSvc ? [defaultSvc.id] : [];
  }

  function handleRoomChange(roomId: string) {
    const defaultDoc = doctors.find((d) => d.defaultRoomId === roomId);
    const defaultIds = getDefaultExamServiceIds(roomId);
    setVisitForm((prev) => ({
      ...prev,
      roomId,
      doctorId: defaultDoc?.id || '',
      examServiceIds: prev.examServiceIds.length > 1 ? prev.examServiceIds : defaultIds,
    }));
  }

  function toggleExamService(serviceId: string) {
    setVisitForm((prev) => {
      const exists = prev.examServiceIds.includes(serviceId);
      const nextSet = new Set(prev.examServiceIds);
      if (exists) nextSet.delete(serviceId);
      else nextSet.add(serviceId);
      const ordered = examServices.map((s) => s.id).filter((id) => nextSet.has(id));
      return { ...prev, examServiceIds: ordered };
    });
  }

  function selectAllExamServices() {
    setVisitForm((prev) => ({
      ...prev,
      examServiceIds: examServices.map((s) => s.id),
    }));
  }

  const selectedExamTotal = useMemo(
    () =>
      examServices
        .filter((s) => visitForm.examServiceIds.includes(s.id))
        .reduce((sum, s) => sum + Number(s.unitPrice), 0),
    [examServices, visitForm.examServiceIds],
  );

  async function handleCreatePatient(e: FormEvent) {
    e.preventDefault();
    if (submittingPatient) return;
    setSubmittingPatient(true);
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

      const resetPatientForm = () => {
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
      };

      if (autoCreateVisit) {
        if (examServices.length > 0 && visitForm.examServiceIds.length === 0) {
          notify('err', 'Vui lòng chọn ít nhất 1 dịch vụ công khám');
          setSubmittingPatient(false);
          return;
        }
        const { data } = await apiClient.post<CreatePatientWithVisitResponse>(
          '/reception/patients/with-visit',
          {
            ...payload,
            roomId: visitForm.roomId || undefined,
            doctorId: visitForm.doctorId || undefined,
            examServiceIds:
              visitForm.examServiceIds.length > 0 ? visitForm.examServiceIds : undefined,
            chiefComplaint: visitForm.chiefComplaint.trim() || undefined,
          },
        );
        setSelectedPatient(data.patient);
        setSearchResults((prev) => [
          data.patient,
          ...prev.filter((item) => item.id !== data.patient.id),
        ]);
        setShowNewPatient(false);
        resetPatientForm();
        setVisitForm((prev) => ({
          ...prev,
          chiefComplaint: '',
          examServiceIds: getDefaultExamServiceIds(prev.roomId),
        }));
        notify(
          'ok',
          `Đã tạo ${data.patient.patientCode} (${data.patient.fullName}) • ${data.visit.visitCode} • STT #${String(data.visit.queueNumber).padStart(2, '0')} (${visitStatusLabel(data.visit.status)})`,
        );
        void loadQueue();
      } else {
        const { data } = await apiClient.post<PatientItem>('/reception/patients', payload);
        setSelectedPatient(data);
        setSearchResults((prev) => [data, ...prev.filter((item) => item.id !== data.id)]);
        setShowNewPatient(false);
        resetPatientForm();
        notify('ok', `Đã tạo hồ sơ ${data.patientCode} (${data.fullName})`);
      }
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setSubmittingPatient(false);
    }
  }

  async function handleCreateVisit(e: FormEvent) {
    e.preventDefault();
    if (submittingVisit) return;
    if (!selectedPatient) {
      notify('err', 'Vui lòng chọn hoặc tạo hồ sơ bệnh nhân trước khi tiếp nhận');
      return;
    }
    if (examServices.length > 0 && visitForm.examServiceIds.length === 0) {
      notify('err', 'Vui lòng chọn ít nhất 1 dịch vụ công khám');
      return;
    }

    const vitalSigns: Record<string, number> = {};
    if (visitForm.pulse) vitalSigns.pulse = Number(visitForm.pulse);
    if (visitForm.temperature) vitalSigns.temperature = Number(visitForm.temperature);
    if (visitForm.bpSystolic) vitalSigns.bp_systolic = Number(visitForm.bpSystolic);
    if (visitForm.bpDiastolic) vitalSigns.bp_diastolic = Number(visitForm.bpDiastolic);
    if (visitForm.weight) vitalSigns.weight = Number(visitForm.weight);

    setSubmittingVisit(true);
    try {
      const { data } = await apiClient.post('/reception/visits', {
        patientId: selectedPatient.id,
        roomId: visitForm.roomId,
        doctorId: visitForm.doctorId || undefined,
        examServiceIds:
          visitForm.examServiceIds.length > 0 ? visitForm.examServiceIds : undefined,
        chiefComplaint: visitForm.chiefComplaint.trim() || undefined,
        vitalSigns: Object.keys(vitalSigns).length > 0 ? vitalSigns : undefined,
      });

      notify(
        'ok',
        `Tiếp nhận thành công: ${data.visitCode} • STT #${String(data.queueNumber).padStart(2, '0')} (${visitStatusLabel(data.status as VisitStatus)})`,
      );
      setVisitForm((prev) => ({
        ...prev,
        examServiceIds: getDefaultExamServiceIds(prev.roomId),
        chiefComplaint: '',
        pulse: '',
        temperature: '',
        bpSystolic: '',
        bpDiastolic: '',
        weight: '',
      }));
      void loadQueue();
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setSubmittingVisit(false);
    }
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

      {/* TOP GRID: Patient Search + Visit Intake */}
      <div className="mb-6 grid gap-5 lg:grid-cols-12">
        {/* Left: Fast Patient Search (< 1s) */}
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#164E63]">{t.reception.step1Title}</h2>
            <button
              type="button"
              onClick={() => (showNewPatient ? setShowNewPatient(false) : openNewPatientForm())}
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
              className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-2 pr-3 pl-9 text-sm"
            />
          </div>

          <div className="mt-3 max-h-64 divide-y divide-[#E8F1F6] overflow-y-auto rounded-xl border border-[#DCEBF0]">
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

        {/* Right: Create Visit OR New Patient Form */}
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-7">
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

              {/* Auto-create visit & queue number block */}
              <div className="rounded-xl border border-[#CBE4EC] bg-[#F4FAFC] p-3">
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-[#164E63]">
                    <input
                      type="checkbox"
                      checked={autoCreateVisit}
                      onChange={(e) => setAutoCreateVisit(e.target.checked)}
                      className="h-4 w-4 rounded border-[#0E7490] accent-[#0E7490]"
                    />
                    <Zap className="h-3.5 w-3.5 text-[#0E7490]" aria-hidden="true" />
                    {t.reception.autoCreateVisitToggle}
                  </span>
                  {autoCreateVisit && clinicConfig && (
                    <span className="rounded-full border border-[#CBE4EC] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0E7490]">
                      {clinicConfig.requireExamPaymentBeforeConsult
                        ? t.reception.flowPrepay
                        : t.reception.flowDirect}
                    </span>
                  )}
                </label>

                {autoCreateVisit && (
                  <div className="mt-2.5 space-y-2 border-t border-[#DCEBF0] pt-2.5">
                    <div className="grid gap-2 md:grid-cols-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] font-medium text-slate-600">
                          Phòng khám *
                        </label>
                        <select
                          required
                          value={visitForm.roomId}
                          onChange={(e) => handleRoomChange(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {rooms.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.code} - {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] font-medium text-slate-600">
                          Bác sĩ phụ trách
                        </label>
                        <select
                          value={visitForm.doctorId}
                          onChange={(e) =>
                            setVisitForm({ ...visitForm, doctorId: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">-- Tự động theo phòng --</option>
                          {doctors.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.fullName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-600">
                          Dịch vụ Công khám (có thể chọn nhiều dịch vụ cùng lúc) *
                        </span>
                        <div className="flex items-center gap-2 text-[11px]">
                          {examServices.length > 1 &&
                            visitForm.examServiceIds.length < examServices.length && (
                              <button
                                type="button"
                                onClick={selectAllExamServices}
                                className="font-semibold text-[#0E7490] hover:underline"
                              >
                                {examServices.length === 2
                                  ? 'Chọn cả 2 dịch vụ'
                                  : `Chọn tất cả (${examServices.length})`}
                              </button>
                            )}
                          {visitForm.examServiceIds.length > 0 && (
                            <span className="font-semibold text-[#164E63] tabular-nums">
                              {visitForm.examServiceIds.length} DV •{' '}
                              {selectedExamTotal.toLocaleString('vi-VN')}đ
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {examServices.map((s) => {
                          const checked = visitForm.examServiceIds.includes(s.id);
                          return (
                            <label
                              key={s.id}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                                checked
                                  ? 'border-[#0891B2] bg-[#ECFEFF] text-[#164E63] ring-1 ring-[#0891B2]/20'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-[#0891B2]/60'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleExamService(s.id)}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-[#0E7490] accent-[#0E7490]"
                                />
                                <span className="truncate font-medium">{s.name}</span>
                              </span>
                              <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums">
                                {Number(s.unitPrice).toLocaleString('vi-VN')}đ
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      {examServices.length > 0 && visitForm.examServiceIds.length === 0 && (
                        <p className="mt-1 text-[11px] font-medium text-amber-700">
                          Vui lòng chọn ít nhất 1 dịch vụ công khám.
                        </p>
                      )}
                    </div>

                    <input
                      value={visitForm.chiefComplaint}
                      onChange={(e) =>
                        setVisitForm({ ...visitForm, chiefComplaint: e.target.value })
                      }
                      placeholder="Lý do đến khám (tùy chọn — VD: Mờ mắt, đo khúc xạ, đỏ mắt...)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>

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
                  disabled={submittingPatient}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#155E75] disabled:opacity-50"
                >
                  {autoCreateVisit && <Zap className="h-3.5 w-3.5" aria-hidden="true" />}
                  {submittingPatient
                    ? 'Đang lưu...'
                    : autoCreateVisit
                      ? t.reception.createPatientAndVisitBtn
                      : t.reception.createPatientOnlyBtn}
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

              <div className="grid gap-3 md:grid-cols-2">
                <div>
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
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Dịch vụ Công khám *{' '}
                    <span className="font-normal text-slate-500">
                      (chọn 1 hoặc nhiều dịch vụ cùng lúc)
                    </span>
                  </span>
                  <div className="flex items-center gap-2.5 text-xs">
                    {examServices.length > 1 &&
                      visitForm.examServiceIds.length < examServices.length && (
                        <button
                          type="button"
                          onClick={selectAllExamServices}
                          className="font-semibold text-[#0E7490] hover:underline"
                        >
                          {examServices.length === 2
                            ? 'Chọn cả 2 dịch vụ'
                            : `Chọn tất cả (${examServices.length})`}
                        </button>
                      )}
                    {visitForm.examServiceIds.length > 0 && (
                      <span className="rounded-full border border-[#CBE4EC] bg-[#ECFEFF] px-2.5 py-0.5 font-semibold text-[#164E63] tabular-nums">
                        {visitForm.examServiceIds.length} DV •{' '}
                        {selectedExamTotal.toLocaleString('vi-VN')}đ
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {examServices.map((s) => {
                    const checked = visitForm.examServiceIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm transition ${
                          checked
                            ? 'border-[#0891B2] bg-[#ECFEFF]/85 text-[#164E63] ring-1 ring-[#0891B2]/20'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-[#0891B2]/60 hover:bg-[#F7FBFD]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleExamService(s.id)}
                            className="h-4 w-4 shrink-0 rounded border-[#0E7490] accent-[#0E7490]"
                          />
                          <span className="truncate font-semibold">{s.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-xs font-bold text-[#0E7490] tabular-nums">
                          {Number(s.unitPrice).toLocaleString('vi-VN')}đ
                        </span>
                      </label>
                    );
                  })}
                </div>
                {examServices.length > 0 && visitForm.examServiceIds.length === 0 && (
                  <p className="mt-1 text-xs font-medium text-amber-700">
                    Vui lòng chọn ít nhất 1 dịch vụ công khám.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lý do đến khám (Triệu chứng ban đầu)
                </label>
                <input
                  value={visitForm.chiefComplaint}
                  onChange={(e) => setVisitForm({ ...visitForm, chiefComplaint: e.target.value })}
                  placeholder="VD: Sốt nhẹ, ho khan 2 ngày, đau họng..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
                <input
                  type="number"
                  placeholder="Mạch (l/p)"
                  value={visitForm.pulse}
                  onChange={(e) => setVisitForm({ ...visitForm, pulse: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Nhiệt độ (°C)"
                  value={visitForm.temperature}
                  onChange={(e) => setVisitForm({ ...visitForm, temperature: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="HA Tâm thu"
                  value={visitForm.bpSystolic}
                  onChange={(e) => setVisitForm({ ...visitForm, bpSystolic: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="HA Tâm trương"
                  value={visitForm.bpDiastolic}
                  onChange={(e) => setVisitForm({ ...visitForm, bpDiastolic: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Cân nặng (kg)"
                  value={visitForm.weight}
                  onChange={(e) => setVisitForm({ ...visitForm, weight: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={!selectedPatient || submittingVisit}
                className="w-full rounded-xl bg-[#0E7490] py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#155E75] disabled:opacity-50"
              >
                {submittingVisit ? 'Đang tạo lượt khám...' : t.reception.createVisitBtn}
              </button>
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
                        {(() => {
                          const examOrders = (v.serviceOrders || []).filter(
                            (o) => o.service.category === 'EXAMINATION' && o.status !== 'CANCELLED',
                          );
                          const paidExamCount = examOrders.filter((o) => o.isPaid).length;
                          const totalExamFee = examOrders.reduce(
                            (sum, o) => sum + Number(o.totalPrice),
                            0,
                          );
                          return (
                            <div className="space-y-1">
                              {v.isExamPaid ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Đã thu phí
                                </span>
                              ) : paidExamCount > 0 && paidExamCount < examOrders.length ? (
                                <span className="font-semibold text-amber-700 tabular-nums">
                                  Đã thu {paidExamCount}/{examOrders.length}
                                </span>
                              ) : (
                                <span className="font-semibold text-amber-700 tabular-nums">
                                  Chưa thu
                                  {totalExamFee > 0
                                    ? ` (${totalExamFee.toLocaleString('vi-VN')}đ)`
                                    : ''}
                                </span>
                              )}
                              {examOrders.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {examOrders.map((o) => (
                                    <span
                                      key={o.id}
                                      className="inline-flex rounded-md border border-[#DCEBF0] bg-[#F8FCFD] px-1.5 py-0.5 text-[10px] font-medium text-[#164E63]"
                                    >
                                      {o.service.name}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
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
    </AppShell>
  );
}
