'use client';

import { FormEvent, useState } from 'react';
import { Building2, Eye, EyeOff, KeyRound, Save, Shield, Stethoscope, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  ALL_USER_ROLES,
  getUserRoles,
  ROLE_BADGE_CLASSES,
  useAuthStore,
} from '@/store/auth.store';
import { AuthUser, Doctor, Room, RoomType, UserRole } from '@/types/his.types';

function extractErr(err: unknown): string {
  const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
    ?.message;
  return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
}

import { ROOM_TYPE_BADGES, ROOM_TYPE_LABELS } from '@/lib/room-meta';

export { ROOM_TYPE_BADGES, ROOM_TYPE_LABELS };

// =============================================================================
// 1. MODAL CHỈNH SỬA & PHÂN QUYỀN ĐA VAI TRÒ RBAC (2-4 ROLES / TÀI KHOẢN)
// =============================================================================

export function EditUserRbacModal({
  user,
  onClose,
  onSaved,
  onNotify,
}: {
  user: AuthUser;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}) {
  const currentUser = useAuthStore((s) => s.user);
  const hydrate = useAuthStore((s) => s.hydrate);
  const isSelf = currentUser?.id === user.id;

  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    fullName: user.fullName || '',
    phone: user.phone || '',
    email: user.email || '',
    roles: getUserRoles(user) as UserRole[],
    isActive: user.isActive ?? true,
    password: '',
  });

  function toggleRole(role: UserRole) {
    setForm((prev) => {
      const exists = prev.roles.includes(role);
      const next = exists ? prev.roles.filter((r) => r !== role) : [...prev.roles, role];
      return { ...prev, roles: next };
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (form.roles.length === 0) {
      onNotify('err', 'Vui lòng chọn ít nhất 1 vai trò RBAC cho tài khoản');
      return;
    }
    if (form.password.trim() && form.password.trim().length < 8) {
      onNotify('err', 'Mật khẩu mới phải từ 8 ký tự trở lên');
      return;
    }

    setSaving(true);
    try {
      await apiClient.patch(`/auth/users/${user.id}`, {
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        roles: form.roles,
        isActive: form.isActive,
        password: form.password.trim() || undefined,
      });

      if (isSelf) {
        await hydrate();
      }
      onNotify(
        'ok',
        `Đã cập nhật phân quyền cho tài khoản ${user.username} (${form.roles.length} vai trò)`,
      );
      onSaved();
      onClose();
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Shield className="h-4 w-4 text-teal-600" />
              Chỉnh sửa &amp; Phân quyền RBAC
            </h3>
            <p className="text-xs text-slate-500">
              Tài khoản: <span className="font-mono font-bold text-teal-700">{user.username}</span>
              {isSelf && (
                <span className="ml-2 rounded-md border border-[#CBE4EC] bg-[#ECFEFF] px-1.5 py-0.5 text-[10px] font-semibold text-[#0E7490]">
                  Tài khoản đang đăng nhập
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Họ và tên nhân viên *
              </label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số điện thoại
              </label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="0909123456"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="email@phongkham.vn"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Multi-role checkboxes */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Phân quyền đa vai trò (chọn 1, 2, 3 hoặc cả 4 vai trò) *
                </div>
                <div className="text-[11px] text-slate-500">
                  Nhân viên sẽ thấy và thao tác được trên toàn bộ phân hệ thuộc các vai trò đã chọn.
                  Hiệu lực ngay lập tức.
                </div>
              </div>
              <span className="rounded-full bg-teal-600 px-2.5 py-0.5 text-xs font-bold text-white">
                Đã chọn: {form.roles.length}/4 vai trò
              </span>
            </div>

            <div className="grid gap-2.5 md:grid-cols-2">
              {ALL_USER_ROLES.map((roleOpt) => {
                const checked = form.roles.includes(roleOpt.value);
                const lockedSelfAdmin = isSelf && roleOpt.value === 'ADMIN';
                return (
                  <label
                    key={roleOpt.value}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                      checked
                        ? 'border-teal-500 bg-white shadow-xs ring-1 ring-teal-500/30'
                        : 'border-slate-200 bg-white/70 hover:border-slate-300'
                    } ${lockedSelfAdmin ? 'opacity-80' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={lockedSelfAdmin}
                      onChange={() => toggleRole(roleOpt.value)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-teal-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${ROLE_BADGE_CLASSES[roleOpt.value]}`}
                        >
                          {roleOpt.code}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{roleOpt.label}</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-500">
                        {roleOpt.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label
                htmlFor="edit-user-new-password"
                className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700"
              >
                <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                Đặt lại mật khẩu mới (tùy chọn)
              </label>
              <div className="relative">
                <input
                  id="edit-user-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Để trống nếu giữ nguyên mật khẩu"
                  className="w-full rounded-lg border border-slate-300 py-2 pr-10 pl-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ẩn mật khẩu mới' : 'Xem mật khẩu mới'}
                  title={showPassword ? 'Ẩn mật khẩu' : 'Xem mật khẩu trước khi lưu'}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-end">
              <label
                className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold ${
                  form.isActive
                    ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800'
                    : 'border-rose-200 bg-rose-50/60 text-rose-800'
                } ${isSelf ? 'opacity-70' : 'cursor-pointer'}`}
              >
                <input
                  type="checkbox"
                  checked={form.isActive}
                  disabled={isSelf}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="h-4 w-4 accent-teal-600"
                />
                {form.isActive ? 'Tài khoản đang hoạt động' : 'Tài khoản đang bị khóa'}
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || form.roles.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Đang lưu...' : 'Lưu phân quyền & thông tin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =============================================================================
// 2. MODAL CHỈNH SỬA PHÒNG KHÁM / PHÒNG CLS
// =============================================================================

export function EditRoomModal({
  room,
  onClose,
  onSaved,
  onNotify,
}: {
  room: Room;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: room.code,
    name: room.name,
    department: room.department,
    roomType: room.roomType as RoomType,
    isActive: room.isActive,
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.patch(`/catalogs/rooms/${room.id}`, {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        department: form.department.trim(),
        roomType: form.roomType,
        isActive: form.isActive,
      });
      onNotify('ok', `Đã cập nhật phòng "${form.code.toUpperCase()} - ${form.name}"`);
      onSaved();
      onClose();
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-teal-600" />
              Chỉnh sửa Phòng khám / Phòng CLS
            </h3>
            <p className="text-xs text-slate-500">
              Mã phòng hiện tại:{' '}
              <span className="font-mono font-bold text-teal-700">{room.code}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Mã phòng *</label>
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Loại phòng *
              </label>
              <select
                value={form.roomType}
                onChange={(e) => setForm({ ...form, roomType: e.target.value as RoomType })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="CONSULTATION">Phòng khám chuyên khoa</option>
                <option value="LAB">Phòng Xét nghiệm (CLS)</option>
                <option value="IMAGING">Phòng CĐHA (Siêu âm / X-Quang)</option>
                <option value="PROCEDURE">Phòng Thủ thuật</option>
                <option value="PHARMACY">Nhà thuốc</option>
                <option value="CASHIER">Quầy Thu ngân</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tên phòng *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Chuyên khoa / Bộ phận *
            </label>
            <input
              required
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-4 w-4 accent-teal-600"
            />
            Đang hoạt động (hiển thị tại màn hình Tiếp nhận &amp; Chỉ định CLS)
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =============================================================================
// 3. MODAL CHỈNH SỬA HỒ SƠ BÁC SĨ & THÔNG TIN CCHN / LIÊN THÔNG BYT
// =============================================================================

export function EditDoctorModal({
  doctor,
  rooms,
  doctorUsers,
  onClose,
  onSaved,
  onNotify,
}: {
  doctor: Doctor;
  rooms: Room[];
  doctorUsers: AuthUser[];
  onClose: () => void;
  onSaved: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: doctor.fullName || '',
    dob: doctor.dob || '',
    cccd: doctor.cccd || '',
    specialty: doctor.specialty || '',
    licenseNumber: doctor.licenseNumber || '',
    licenseIssueDate: doctor.licenseIssueDate || '',
    licenseIssuer: doctor.licenseIssuer || '',
    scopeAdjustmentDecision: doctor.scopeAdjustmentDecision || '',
    maLienThongBacSi: doctor.maLienThongBacSi || '',
    doctorToken: '',
    digitalSignatureCert: doctor.digitalSignatureCert || '',
    defaultRoomId: doctor.defaultRoomId || '',
    userId: doctor.userId || '',
    isActive: doctor.isActive,
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.patch(`/catalogs/doctors/${doctor.id}`, {
        fullName: form.fullName.trim(),
        dob: form.dob.trim(),
        cccd: form.cccd.trim(),
        specialty: form.specialty.trim(),
        licenseNumber: form.licenseNumber.trim(),
        licenseIssueDate: form.licenseIssueDate.trim(),
        licenseIssuer: form.licenseIssuer.trim(),
        scopeAdjustmentDecision: form.scopeAdjustmentDecision.trim(),
        maLienThongBacSi: form.maLienThongBacSi.trim(),
        doctorToken: form.doctorToken.trim() || undefined,
        digitalSignatureCert: form.digitalSignatureCert.trim(),
        defaultRoomId: form.defaultRoomId || null,
        userId: form.userId || null,
        isActive: form.isActive,
      });
      onNotify('ok', `Đã cập nhật hồ sơ bác sĩ ${form.fullName}`);
      onSaved();
      onClose();
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Stethoscope className="h-4 w-4 text-teal-600" />
              Chỉnh sửa Hồ sơ Bác sĩ
            </h3>
            <p className="text-xs text-slate-500">
              Mã liên thông BYT:{' '}
              <span className="font-mono font-bold text-teal-700">{doctor.maLienThongBacSi}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Họ tên bác sĩ *
              </label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chuyên khoa / Phạm vi chuyên môn
              </label>
              <input
                value={form.specialty}
                onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                placeholder="Nội tổng hợp - Nội tim mạch"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ngày sinh (DD/MM/YYYY)
              </label>
              <input
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                placeholder="15/04/1970"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">CCCD Bác sĩ</label>
              <input
                value={form.cccd}
                onChange={(e) => setForm({ ...form, cccd: e.target.value })}
                placeholder="045070004400"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số Chứng chỉ hành nghề (CCHN)
              </label>
              <input
                value={form.licenseNumber}
                onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
                placeholder="001427/BTH-CCHN"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ngày cấp CCHN
              </label>
              <input
                value={form.licenseIssueDate}
                onChange={(e) => setForm({ ...form, licenseIssueDate: e.target.value })}
                placeholder="07/04/2014"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nơi cấp CCHN
              </label>
              <input
                value={form.licenseIssuer}
                onChange={(e) => setForm({ ...form, licenseIssuer: e.target.value })}
                placeholder="Sở Y tế tỉnh Bình Thuận"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Quyết định điều chỉnh / bổ sung phạm vi hành nghề
              </label>
              <input
                value={form.scopeAdjustmentDecision}
                onChange={(e) => setForm({ ...form, scopeAdjustmentDecision: e.target.value })}
                placeholder="VD: QĐ số 1236/QĐ-SYT ngày ... bổ sung chuyên khoa Nội tim mạch"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mã liên thông bác sĩ (BYT) *
              </label>
              <input
                required
                value={form.maLienThongBacSi}
                onChange={(e) => setForm({ ...form, maLienThongBacSi: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Đổi Doctor Token (mã hóa AES-256-GCM)
              </label>
              <input
                type="password"
                value={form.doctorToken}
                onChange={(e) => setForm({ ...form, doctorToken: e.target.value })}
                placeholder={
                  doctor.hasDoctorToken
                    ? 'Đã mã hóa — để trống nếu không đổi'
                    : 'Nhập token liên thông mới'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phòng khám mặc định
              </label>
              <select
                value={form.defaultRoomId}
                onChange={(e) => setForm({ ...form, defaultRoomId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Không gán phòng mặc định --</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} - {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Liên kết tài khoản có quyền DOCTOR
              </label>
              <select
                value={form.userId}
                onChange={(e) => setForm({ ...form, userId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">-- Chưa liên kết tài khoản --</option>
                {doctorUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.username} ({u.fullName})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chứng thư số ký đơn thuốc điện tử (tùy chọn)
              </label>
              <input
                value={form.digitalSignatureCert}
                onChange={(e) => setForm({ ...form, digitalSignatureCert: e.target.value })}
                placeholder="Serial / thông tin chữ ký số USB Token hoặc Remote Signing"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-4 w-4 accent-teal-600"
            />
            Bác sĩ đang hành nghề tại phòng khám (hiển thị tại Tiếp nhận &amp; Bàn khám)
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Đang lưu...' : 'Lưu hồ sơ bác sĩ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
