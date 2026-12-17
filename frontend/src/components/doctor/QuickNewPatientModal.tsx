'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Baby, UserPlus, X, Zap } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { getCached, isCacheFresh, setCached } from '@/lib/client-cache';
import { useAuthStore } from '@/store/auth.store';
import { toast } from '@/store/toast.store';
import {
  ClinicConfig,
  CreatePatientWithVisitResponse,
  Doctor,
  Gender,
  Room,
  ServiceItem,
} from '@/types/his.types';

function calcAgeMonthsClient(dobStr: string): number {
  if (!dobStr) return 999;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return 999;
  const now = new Date();
  let months = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) months -= 1;
  return Math.max(0, months);
}

interface QuickNewPatientModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (result: CreatePatientWithVisitResponse) => void;
}

export function QuickNewPatientModal({ open, onClose, onCreated }: QuickNewPatientModalProps) {
  const user = useAuthStore((s) => s.user);
  const fullNameRef = useRef<HTMLInputElement>(null);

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

  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    dob: '1990-01-01',
    gender: 'FEMALE' as Gender,
    phone: '',
    cccd: '',
    address: '',
    weightKg: '',
    allergies: '',
    chiefComplaint: '',
    guardianName: '',
    guardianCccd: '',
    guardianPhone: '',
    guardianRel: 'Cha/Mẹ',
    roomId: '',
    doctorId: '',
    examServiceIds: [] as string[],
  });

  const isChild = useMemo(() => calcAgeMonthsClient(form.dob) < 72, [form.dob]);
  const selectedExamTotal = useMemo(
    () =>
      examServices
        .filter((s) => form.examServiceIds.includes(s.id))
        .reduce((sum, s) => sum + Number(s.unitPrice), 0),
    [examServices, form.examServiceIds],
  );

  // Load catalogs & preselect doctor's room/profile on open
  useEffect(() => {
    if (!open) return;

    const applyDefaults = (
      loadedRooms: Room[],
      loadedDocs: Doctor[],
      loadedSvcs: ServiceItem[],
    ) => {
      const preferredRoomId =
        user?.doctorProfile?.defaultRoomId &&
        loadedRooms.some((r) => r.id === user.doctorProfile?.defaultRoomId)
          ? user.doctorProfile.defaultRoomId
          : loadedRooms[0]?.id || '';
      const preferredDoctorId =
        user?.doctorProfile?.id ||
        loadedDocs.find((d) => d.defaultRoomId === preferredRoomId)?.id ||
        '';
      const preferredServiceId =
        loadedSvcs.find((s) => s.defaultRoomId === preferredRoomId)?.id ||
        loadedSvcs[0]?.id ||
        '';
      setForm((prev) => ({
        ...prev,
        roomId: prev.roomId || preferredRoomId,
        doctorId: prev.doctorId || preferredDoctorId,
        examServiceIds:
          prev.examServiceIds.length > 0
            ? prev.examServiceIds
            : preferredServiceId
              ? [preferredServiceId]
              : [],
      }));
    };

    const CATALOG_TTL = 3 * 60 * 1000;
    if (
      isCacheFresh('catalog:clinic-config', CATALOG_TTL) &&
      isCacheFresh('catalog:rooms:CONSULTATION', CATALOG_TTL) &&
      isCacheFresh('catalog:doctors:active', CATALOG_TTL) &&
      isCacheFresh('catalog:services:EXAMINATION', CATALOG_TTL)
    ) {
      applyDefaults(rooms, doctors, examServices);
    } else {
      void (async () => {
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
          applyDefaults(roomRes.data, docRes.data, svcRes.data);
        } catch {
          // ignore; backend still auto-resolves defaults if omitted
        }
      })();
    }

    const focusTimer = setTimeout(() => fullNameRef.current?.focus(), 60);
    return () => clearTimeout(focusTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  function getDefaultExamServiceIds(roomId: string) {
    const defaultSvc = examServices.find((s) => s.defaultRoomId === roomId) || examServices[0];
    return defaultSvc ? [defaultSvc.id] : [];
  }

  function handleRoomChange(roomId: string) {
    const defaultDoc = doctors.find((d) => d.defaultRoomId === roomId);
    const defaultIds = getDefaultExamServiceIds(roomId);
    setForm((prev) => ({
      ...prev,
      roomId,
      doctorId: defaultDoc?.id || '',
      examServiceIds: prev.examServiceIds.length > 1 ? prev.examServiceIds : defaultIds,
    }));
  }

  function toggleExamService(serviceId: string) {
    setForm((prev) => {
      const nextSet = new Set(prev.examServiceIds);
      if (nextSet.has(serviceId)) nextSet.delete(serviceId);
      else nextSet.add(serviceId);
      const ordered = examServices.map((s) => s.id).filter((id) => nextSet.has(id));
      return { ...prev, examServiceIds: ordered };
    });
  }

  function selectAllExamServices() {
    setForm((prev) => ({
      ...prev,
      examServiceIds: examServices.map((s) => s.id),
    }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (examServices.length > 0 && form.examServiceIds.length === 0) {
      toast.err('Vui lòng chọn ít nhất 1 dịch vụ công khám');
      return;
    }
    setSubmitting(true);
    try {
      const hasGuardian =
        form.guardianName.trim() || form.guardianCccd.trim() || form.guardianPhone.trim();

      const { data } = await apiClient.post<CreatePatientWithVisitResponse>(
        '/reception/patients/with-visit',
        {
          fullName: form.fullName.trim(),
          dob: form.dob,
          gender: form.gender,
          phone: form.phone.trim(),
          cccd: form.cccd.trim() || undefined,
          address: form.address.trim() || undefined,
          weightKg: form.weightKg ? Number(form.weightKg) : undefined,
          allergies: form.allergies.trim() || undefined,
          defaultGuardianInfo: hasGuardian
            ? {
                full_name: form.guardianName.trim(),
                cccd: form.guardianCccd.trim(),
                phone: form.guardianPhone.trim(),
                relationship: form.guardianRel.trim() || 'Cha/Mẹ',
              }
            : undefined,
          roomId: form.roomId || undefined,
          doctorId: form.doctorId || undefined,
          examServiceIds: form.examServiceIds.length > 0 ? form.examServiceIds : undefined,
          chiefComplaint: form.chiefComplaint.trim() || undefined,
        },
      );

      setForm((prev) => ({
        ...prev,
        fullName: '',
        dob: '1990-01-01',
        gender: 'FEMALE',
        phone: '',
        cccd: '',
        address: '',
        weightKg: '',
        allergies: '',
        chiefComplaint: '',
        guardianName: '',
        guardianCccd: '',
        guardianPhone: '',
        guardianRel: 'Cha/Mẹ',
        examServiceIds: getDefaultExamServiceIds(prev.roomId),
      }));
      onCreated(data);
      onClose();
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response
        ?.data?.message;
      toast.err(Array.isArray(msg) ? msg.join(', ') : msg || 'Không thể tạo hồ sơ & lượt khám');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-new-patient-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#CBE4EC] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#DCEBF0] bg-[#F4FAFC] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E7490] text-white">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="quick-new-patient-title" className="text-sm font-bold text-[#164E63]">
                Tạo Bệnh nhân mới &amp; Cấp STT khám ngay
              </h2>
              <p className="text-[11px] text-slate-600">
                Tự động tạo hồ sơ, lập lượt khám và cấp số thứ tự trong 1 thao tác
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-[#164E63]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Họ và tên bệnh nhân *
              </label>
              <input
                ref={fullNameRef}
                required
                placeholder="VD: Nguyễn Minh Anh"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Giới tính *
              </label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="FEMALE">Nữ</option>
                <option value="MALE">Nam</option>
                <option value="OTHER">Khác</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Ngày sinh *
              </label>
              <input
                required
                type="date"
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Số điện thoại *
              </label>
              <input
                required
                placeholder="09xxxxxxxx"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                CCCD / Định danh
              </label>
              <input
                placeholder="12 số CCCD"
                value={form.cccd}
                onChange={(e) => setForm({ ...form, cccd: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Địa chỉ</label>
              <input
                placeholder="Số nhà, đường, phường/xã..."
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Cân nặng (kg)
              </label>
              <input
                type="number"
                step="0.1"
                placeholder="VD: 55"
                value={form.weightKg}
                onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Tiền sử dị ứng (nếu có)
              </label>
              <input
                placeholder="VD: Dị ứng thuốc nhỏ mắt, Penicillin..."
                value={form.allergies}
                onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {isChild && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <Baby className="h-4 w-4" />
                Bệnh nhi &lt; 72 tháng tuổi — Nhập sẵn Người giám hộ (Bắt buộc khi kê đơn BYT)
              </div>
              <div className="grid gap-2 md:grid-cols-3">
                <input
                  required={isChild}
                  placeholder="Họ tên Cha/Mẹ/Giám hộ *"
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  required={isChild}
                  placeholder="CCCD người giám hộ *"
                  value={form.guardianCccd}
                  onChange={(e) => setForm({ ...form, guardianCccd: e.target.value })}
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  required={isChild}
                  placeholder="SĐT người giám hộ *"
                  value={form.guardianPhone}
                  onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          )}

          {/* Auto visit routing defaults */}
          <div className="rounded-xl border border-[#CBE4EC] bg-[#F4FAFC] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#164E63]">
                <Zap className="h-3.5 w-3.5 text-[#0E7490]" aria-hidden="true" />
                Thông tin lượt khám tự động
              </span>
              {clinicConfig && (
                <span className="rounded-full border border-[#CBE4EC] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0E7490]">
                  {clinicConfig.requireExamPaymentBeforeConsult
                    ? 'Thu phí khám trước khi vào phòng'
                    : 'Vào thẳng phòng khám bác sĩ'}
                </span>
              )}
            </div>

            <div className="grid gap-2 md:grid-cols-2">
              <div>
                <label className="mb-0.5 block text-[11px] font-medium text-slate-600">
                  Phòng khám
                </label>
                <select
                  value={form.roomId}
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
                  value={form.doctorId}
                  onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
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

            <div className="mt-2">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600">
                  Dịch vụ Công khám (có thể chọn nhiều dịch vụ cùng lúc) *
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  {examServices.length > 1 && form.examServiceIds.length < examServices.length && (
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
                  {form.examServiceIds.length > 0 && (
                    <span className="font-semibold text-[#164E63] tabular-nums">
                      {form.examServiceIds.length} DV • {selectedExamTotal.toLocaleString('vi-VN')}đ
                    </span>
                  )}
                </div>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {examServices.map((s) => {
                  const checked = form.examServiceIds.includes(s.id);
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
              {examServices.length > 0 && form.examServiceIds.length === 0 && (
                <p className="mt-1 text-[11px] font-medium text-amber-700">
                  Vui lòng chọn ít nhất 1 dịch vụ công khám.
                </p>
              )}
            </div>

            <input
              value={form.chiefComplaint}
              onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })}
              placeholder="Lý do đến khám (tùy chọn — VD: Mờ mắt, đo khúc xạ, cộm đỏ mắt...)"
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#155E75] disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? 'Đang tạo...' : 'Tạo bệnh nhân, Lượt khám & Cấp STT'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
