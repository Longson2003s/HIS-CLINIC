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
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { apiClient } from '@/lib/api';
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

const VISIT_STATUS_META: Record<VisitStatus, { label: string; badge: string }> = {
  WAITING_PAYMENT_EXAM: {
    label: 'Chờ thu phí khám',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  WAITING_FOR_DOCTOR: {
    label: 'Chờ bác sĩ gọi',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  IN_CONSULTATION: {
    label: 'Đang khám',
    badge: 'bg-teal-100 text-teal-800 border-teal-200',
  },
  WAITING_FOR_CLS: {
    label: 'Chờ CLS',
    badge: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  COMPLETED: {
    label: 'Hoàn tất',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badge: 'bg-slate-100 text-slate-500 border-slate-200',
  },
};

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

  // Queue state
  const [queueData, setQueueData] = useState<QueueResponse | null>(null);
  const [filterRoomId, setFilterRoomId] = useState('');
  const [filterStatus, setFilterStatus] = useState<VisitStatus | ''>('');
  const [loadingQueue, setLoadingQueue] = useState(false);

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

  // Keyboard shortcuts: F2 search, F4 new patient, F8 refresh queue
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loadQueue]);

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

  async function handleCreateVisit(e: FormEvent) {
    e.preventDefault();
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

      notify(
        'ok',
        `Tiếp nhận thành công: ${data.visitCode} • STT #${String(data.queueNumber).padStart(2, '0')} (${VISIT_STATUS_META[data.status as VisitStatus].label})`,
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
    } catch (err) {
      notify('err', extractErr(err));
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
      title="Tiếp nhận Bệnh nhân & Quản lý Hàng đợi Khám"
      allowedRoles={['RECEPTIONIST', 'ADMIN']}
    >
      {/* Shortcut Bar & Notice */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-slate-200 px-2 py-0.5 font-mono font-semibold text-slate-700">
            F2
          </span>{' '}
          Tra cứu SĐT/CCCD
          <span className="ml-2 rounded bg-slate-200 px-2 py-0.5 font-mono font-semibold text-slate-700">
            F4
          </span>{' '}
          Tạo BN mới
          <span className="ml-2 rounded bg-slate-200 px-2 py-0.5 font-mono font-semibold text-slate-700">
            F8
          </span>{' '}
          Làm mới hàng đợi
        </div>
        {clinicConfig && (
          <div className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 font-medium text-teal-800">
            Luồng thu phí khám:{' '}
            {clinicConfig.requireExamPaymentBeforeConsult
              ? 'Thu tiền trước (WAITING_PAYMENT_EXAM)'
              : 'Vào thẳng bác sĩ (WAITING_FOR_DOCTOR)'}
          </div>
        )}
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

      {/* TOP GRID: Patient Search + Visit Intake */}
      <div className="mb-6 grid gap-6 lg:grid-cols-12">
        {/* Left: Fast Patient Search (< 1s) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">1. Tra cứu / Chọn Bệnh nhân</h2>
            <button
              type="button"
              onClick={() => setShowNewPatient((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {showNewPatient ? 'Đóng form' : 'Bệnh nhân mới (F4)'}
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nhập SĐT, CCCD, Mã BN hoặc Họ tên..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div className="mt-3 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
            {searching ? (
              <div className="p-4 text-center text-xs text-slate-500">Đang tra cứu...</div>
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
                    className={`flex w-full items-start justify-between px-3.5 py-2.5 text-left transition ${
                      isSelected ? 'bg-teal-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{p.fullName}</span>
                        <span className="font-mono text-[11px] font-semibold text-teal-700">
                          {p.patientCode}
                        </span>
                        {p.isUnder72Months && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <Baby className="h-3 w-3" /> {p.ageMonths} tháng
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        SĐT: {p.phone} {p.cccd ? `• CCCD: ${p.cccd}` : ''} •{' '}
                        {p.gender === 'MALE' ? 'Nam' : p.gender === 'FEMALE' ? 'Nữ' : 'Khác'} (
                        {p.ageYears}t)
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Create Visit OR New Patient Form */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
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
                  className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Lưu hồ sơ & Chọn tiếp nhận
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleCreateVisit} className="space-y-4">
              <h2 className="text-sm font-bold text-slate-900">
                2. Tạo Lượt khám & Phân luồng Phòng chuyên khoa
              </h2>

              {selectedPatient ? (
                <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-teal-950">
                      {selectedPatient.fullName} ({selectedPatient.patientCode}) •{' '}
                      {selectedPatient.ageYears} tuổi
                    </div>
                    <div className="text-teal-800">
                      SĐT: <strong>{selectedPatient.phone}</strong>
                    </div>
                  </div>
                  {selectedPatient.allergies && (
                    <div className="mt-1 flex items-center gap-1 font-semibold text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Dị ứng: {selectedPatient.allergies}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">
                  Chọn một bệnh nhân ở cột bên trái để tạo lượt khám.
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-3">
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
                disabled={!selectedPatient}
                className="w-full rounded-lg bg-teal-600 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
              >
                Tạo Lượt khám & Cấp Số thứ tự
              </button>
            </form>
          )}
        </div>
      </div>

      {/* BOTTOM: LIVE QUEUE & STATUS SUMMARY */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-teal-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Hàng đợi Khám hôm nay ({queueData?.date || '—'}) — Tổng: {queueData?.total ?? 0} lượt
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterRoomId}
              onChange={(e) => setFilterRoomId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="">Tất cả phòng khám</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} - {r.name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as VisitStatus | '')}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="">Tất cả trạng thái</option>
              {(Object.keys(VISIT_STATUS_META) as VisitStatus[]).map((st) => (
                <option key={st} value={st}>
                  {VISIT_STATUS_META[st].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void loadQueue()}
              className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingQueue ? 'animate-spin' : ''}`} />
              Làm mới (F8)
            </button>
          </div>
        </div>

        {/* KPI Counters */}
        {queueData && (
          <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-6">
            {(Object.keys(VISIT_STATUS_META) as VisitStatus[]).map((st) => (
              <div
                key={st}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center"
              >
                <div className="text-lg font-bold text-slate-900">{queueData.summary[st]}</div>
                <div className="text-[11px] font-medium text-slate-600">
                  {VISIT_STATUS_META[st].label}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-3 py-2.5">STT</th>
                <th className="px-3 py-2.5">Mã lượt / Bệnh nhân</th>
                <th className="px-3 py-2.5">Phòng / Bác sĩ</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5">Công khám</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!queueData || queueData.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    Chưa có lượt khám nào trong ngày hôm nay.
                  </td>
                </tr>
              ) : (
                queueData.items.map((v) => {
                  const meta = VISIT_STATUS_META[v.status];
                  const canModify =
                    v.status === 'WAITING_PAYMENT_EXAM' || v.status === 'WAITING_FOR_DOCTOR';
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 font-mono text-xs font-bold text-white">
                          {String(v.queueNumber).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900">{v.patient.fullName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {v.visitCode} • {v.patient.phone} • {v.patient.ageYears}t
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <div className="font-semibold text-slate-800">{v.room.name}</div>
                        <div className="text-slate-500">{v.doctor?.fullName || 'Chưa gán BS'}</div>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {v.isExamPaid ? (
                          <span className="font-semibold text-emerald-700">Đã thu phí</span>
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
                              className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCancelVisit(v.id, v.visitCode)}
                              title="Hủy lượt khám"
                              className="rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
