'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Building2,
  FileCode2,
  Pill,
  Plus,
  Search,
  Shield,
  Stethoscope,
  TestTube2,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { apiClient } from '@/lib/api';
import {
  AuthUser,
  ClinicConfig,
  Doctor,
  DrugType,
  Icd10Item,
  MedicineItem,
  Room,
  RoomType,
  ServiceCategory,
  ServiceItem,
  UserRole,
} from '@/types/his.types';

type AdminTab = 'clinic' | 'users' | 'doctors' | 'services' | 'medicines' | 'icd10';

const DRUG_TYPE_BADGE: Record<DrugType, string> = {
  NORMAL: 'bg-slate-100 text-slate-700',
  ANTIBIOTIC: 'bg-amber-100 text-amber-800',
  PSYCHOTROPIC: 'bg-purple-100 text-purple-800',
  NARCOTIC: 'bg-rose-100 text-rose-800',
};

export default function AdminCatalogsPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('clinic');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Data states
  const [clinic, setClinic] = useState<ClinicConfig | null>(null);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [icd10List, setIcd10List] = useState<Icd10Item[]>([]);

  // Search filters
  const [medSearch, setMedSearch] = useState('');
  const [icdSearch, setIcdSearch] = useState('');

  // Form states
  const [clinicForm, setClinicForm] = useState({
    maCskcb: '79001',
    clinicName: '',
    address: '',
    phone: '',
    taxCode: '',
    representativeName: '',
    apiEndpoint: 'https://donthuocquocgia.vn/api/v1',
    clinicToken: '',
    requireExamPaymentBeforeConsult: true,
    vietqrBankBin: '',
    vietqrAccountNo: '',
    vietqrAccountName: '',
  });

  const [newUser, setNewUser] = useState({
    username: '',
    fullName: '',
    password: '',
    phone: '',
    role: 'DOCTOR' as UserRole,
  });

  const [newRoom, setNewRoom] = useState({
    code: '',
    name: '',
    department: '',
    roomType: 'CONSULTATION' as RoomType,
  });

  const [newDoctor, setNewDoctor] = useState({
    fullName: '',
    specialty: '',
    licenseNumber: '',
    maLienThongBacSi: '',
    doctorToken: '',
    userId: '',
    defaultRoomId: '',
  });

  const [newService, setNewService] = useState({
    code: '',
    name: '',
    category: 'LAB' as ServiceCategory,
    unit: 'Lần',
    unitPrice: '100000',
    defaultRoomId: '',
  });

  const [newMedicine, setNewMedicine] = useState({
    internalCode: '',
    nationalDrugCode: '',
    name: '',
    activeIngredient: '',
    concentration: '',
    unit: 'Viên',
    drugType: 'NORMAL' as DrugType,
    unitPrice: '5000',
    stockQuantity: '100',
  });

  const [newIcd, setNewIcd] = useState({
    code: '',
    nameVi: '',
    nameEn: '',
    chapter: '',
  });

  const notify = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const loadTabData = useCallback(async (tab: AdminTab) => {
    try {
      if (tab === 'clinic') {
        const { data } = await apiClient.get<ClinicConfig | null>('/catalogs/clinic-config');
        setClinic(data);
        if (data) {
          setClinicForm({
            maCskcb: data.maCskcb,
            clinicName: data.clinicName,
            address: data.address,
            phone: data.phone || '',
            taxCode: data.taxCode || '',
            representativeName: data.representativeName || '',
            apiEndpoint: data.apiEndpoint,
            clinicToken: '',
            requireExamPaymentBeforeConsult: data.requireExamPaymentBeforeConsult,
            vietqrBankBin: data.vietqrBankBin || '',
            vietqrAccountNo: data.vietqrAccountNo || '',
            vietqrAccountName: data.vietqrAccountName || '',
          });
        }
      } else if (tab === 'users') {
        const { data } = await apiClient.get<AuthUser[]>('/auth/users');
        setUsers(data);
      } else if (tab === 'doctors') {
        const [docRes, roomRes, userRes] = await Promise.all([
          apiClient.get<Doctor[]>('/catalogs/doctors'),
          apiClient.get<Room[]>('/catalogs/rooms'),
          apiClient.get<AuthUser[]>('/auth/users', { params: { role: 'DOCTOR' } }),
        ]);
        setDoctors(docRes.data);
        setRooms(roomRes.data);
        setUsers(userRes.data);
      } else if (tab === 'services') {
        const [svcRes, roomRes] = await Promise.all([
          apiClient.get<ServiceItem[]>('/catalogs/services'),
          apiClient.get<Room[]>('/catalogs/rooms'),
        ]);
        setServices(svcRes.data);
        setRooms(roomRes.data);
      } else if (tab === 'medicines') {
        const { data } = await apiClient.get<MedicineItem[]>('/catalogs/medicines', {
          params: { search: medSearch || undefined },
        });
        setMedicines(data);
      } else if (tab === 'icd10') {
        const { data } = await apiClient.get<Icd10Item[]>('/catalogs/icd10', {
          params: { search: icdSearch || undefined, limit: 50 },
        });
        setIcd10List(data);
      }
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [medSearch, icdSearch]);

  useEffect(() => {
    void loadTabData(activeTab);
  }, [activeTab, loadTabData]);

  // Handlers
  async function handleSaveClinic(e: FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        ...clinicForm,
        clinicToken: clinicForm.clinicToken.trim() || undefined,
      };
      await apiClient.put('/catalogs/clinic-config', payload);
      notify('ok', 'Đã lưu cấu hình CSKCB & mã hóa clinic_token thành công');
      void loadTabData('clinic');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/auth/users', newUser);
      setNewUser({ username: '', fullName: '', password: '', phone: '', role: 'DOCTOR' });
      notify('ok', 'Đã tạo tài khoản nhân viên mới');
      void loadTabData('users');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCreateRoom(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/catalogs/rooms', newRoom);
      setNewRoom({ code: '', name: '', department: '', roomType: 'CONSULTATION' });
      notify('ok', 'Đã tạo phòng mới');
      void loadTabData('doctors');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCreateDoctor(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/catalogs/doctors', {
        ...newDoctor,
        userId: newDoctor.userId || undefined,
        defaultRoomId: newDoctor.defaultRoomId || undefined,
      });
      setNewDoctor({
        fullName: '',
        specialty: '',
        licenseNumber: '',
        maLienThongBacSi: '',
        doctorToken: '',
        userId: '',
        defaultRoomId: '',
      });
      notify('ok', 'Đã thêm bác sĩ & mã hóa doctor_token thành công');
      void loadTabData('doctors');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCreateService(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/catalogs/services', {
        ...newService,
        unitPrice: Number(newService.unitPrice),
        defaultRoomId: newService.defaultRoomId || undefined,
      });
      setNewService({
        code: '',
        name: '',
        category: 'LAB',
        unit: 'Lần',
        unitPrice: '100000',
        defaultRoomId: '',
      });
      notify('ok', 'Đã thêm dịch vụ kỹ thuật mới');
      void loadTabData('services');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCreateMedicine(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/catalogs/medicines', {
        ...newMedicine,
        unitPrice: Number(newMedicine.unitPrice),
        stockQuantity: Number(newMedicine.stockQuantity),
      });
      setNewMedicine({
        internalCode: '',
        nationalDrugCode: '',
        name: '',
        activeIngredient: '',
        concentration: '',
        unit: 'Viên',
        drugType: 'NORMAL',
        unitPrice: '5000',
        stockQuantity: '100',
      });
      notify('ok', 'Đã thêm thuốc chuẩn mã dược quốc gia');
      void loadTabData('medicines');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCreateIcd10(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/catalogs/icd10', newIcd);
      setNewIcd({ code: '', nameVi: '', nameEn: '', chapter: '' });
      notify('ok', 'Đã lưu mã bệnh ICD-10');
      void loadTabData('icd10');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  const tabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'clinic', label: 'Cấu hình CSKCB', icon: Building2 },
    { id: 'users', label: 'Tài khoản RBAC', icon: Shield },
    { id: 'doctors', label: 'Bác sĩ & Phòng', icon: Stethoscope },
    { id: 'services', label: 'Dịch vụ kỹ thuật', icon: TestTube2 },
    { id: 'medicines', label: 'Thuốc (Mã QG)', icon: Pill },
    { id: 'icd10', label: 'Mã bệnh ICD-10', icon: FileCode2 },
  ];

  return (
    <AppShell title="Quản trị Hệ thống & Danh mục Y tế" allowedRoles={['ADMIN']}>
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

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                active
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CLINIC CONFIG */}
      {activeTab === 'clinic' && (
        <form
          onSubmit={handleSaveClinic}
          className="max-w-3xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Cấu hình Cơ sở KCB & Cổng Đơn thuốc Quốc gia
            </h2>
            {clinic?.hasClinicToken && (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                clinic_token đã mã hóa AES-256-GCM
              </span>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mã CSKCB (5 ký tự BYT) *
              </label>
              <input
                required
                maxLength={5}
                value={clinicForm.maCskcb}
                onChange={(e) => setClinicForm({ ...clinicForm, maCskcb: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên Phòng khám *
              </label>
              <input
                required
                value={clinicForm.clinicName}
                onChange={(e) => setClinicForm({ ...clinicForm, clinicName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Địa chỉ *</label>
              <input
                required
                value={clinicForm.address}
                onChange={(e) => setClinicForm({ ...clinicForm, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                API Endpoint (donthuocquocgia.vn)
              </label>
              <input
                value={clinicForm.apiEndpoint}
                onChange={(e) => setClinicForm({ ...clinicForm, apiEndpoint: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Clinic Token (để trống nếu giữ nguyên)
              </label>
              <input
                type="password"
                placeholder="Nhập token mới để cập nhật"
                value={clinicForm.clinicToken}
                onChange={(e) => setClinicForm({ ...clinicForm, clinicToken: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                VietQR Bank BIN
              </label>
              <input
                value={clinicForm.vietqrBankBin}
                onChange={(e) => setClinicForm({ ...clinicForm, vietqrBankBin: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số tài khoản VietQR
              </label>
              <input
                value={clinicForm.vietqrAccountNo}
                onChange={(e) => setClinicForm({ ...clinicForm, vietqrAccountNo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={clinicForm.requireExamPaymentBeforeConsult}
              onChange={(e) =>
                setClinicForm({
                  ...clinicForm,
                  requireExamPaymentBeforeConsult: e.target.checked,
                })
              }
              className="h-4 w-4 accent-teal-600"
            />
            Bắt buộc thu tiền công khám (WAITING_PAYMENT_EXAM) trước khi đẩy vào hàng đợi bác sĩ
          </label>

          <button
            type="submit"
            className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Lưu cấu hình phòng khám
          </button>
        </form>
      )}

      {/* TAB 2: RBAC USERS */}
      {activeTab === 'users' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateUser}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Plus className="h-4 w-4 text-teal-600" /> Tạo tài khoản nhân viên
            </h3>
            <input
              required
              placeholder="Tên đăng nhập"
              value={newUser.username}
              onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Họ và tên"
              value={newUser.fullName}
              onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              minLength={8}
              placeholder="Mật khẩu (>= 8 ký tự)"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Số điện thoại"
              value={newUser.phone}
              onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="RECEPTIONIST">RECEPTIONIST (Lễ tân / Tiếp nhận)</option>
              <option value="DOCTOR">DOCTOR (Bác sĩ khám & kê đơn)</option>
              <option value="CASHIER">CASHIER (Thu ngân / Nhà thuốc)</option>
              <option value="ADMIN">ADMIN (Quản trị hệ thống)</option>
            </select>
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Tạo tài khoản
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-2">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Họ tên</th>
                  <th className="px-4 py-3">Vai trò RBAC</th>
                  <th className="px-4 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{u.username}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{u.fullName}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {u.isActive ? (
                        <span className="text-emerald-700">Đang hoạt động</span>
                      ) : (
                        <span className="text-rose-600">Đã khóa</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DOCTORS & ROOMS */}
      {activeTab === 'doctors' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleCreateDoctor}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
            >
              <h3 className="text-sm font-bold text-slate-900">
                Thêm Bác sĩ (Liên thông Cổng Đơn thuốc Quốc gia)
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                <input
                  required
                  placeholder="Họ tên bác sĩ *"
                  value={newDoctor.fullName}
                  onChange={(e) => setNewDoctor({ ...newDoctor, fullName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  placeholder="Chuyên khoa"
                  value={newDoctor.specialty}
                  onChange={(e) => setNewDoctor({ ...newDoctor, specialty: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Mã liên thông bác sĩ (BYT) *"
                  value={newDoctor.maLienThongBacSi}
                  onChange={(e) => setNewDoctor({ ...newDoctor, maLienThongBacSi: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                <input
                  required
                  type="password"
                  placeholder="Doctor Token (mã hóa) *"
                  value={newDoctor.doctorToken}
                  onChange={(e) => setNewDoctor({ ...newDoctor, doctorToken: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={newDoctor.defaultRoomId}
                  onChange={(e) => setNewDoctor({ ...newDoctor, defaultRoomId: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Phòng khám mặc định --</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} - {r.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newDoctor.userId}
                  onChange={(e) => setNewDoctor({ ...newDoctor, userId: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Liên kết tài khoản DOCTOR --</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.username} ({u.fullName})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Lưu hồ sơ Bác sĩ
              </button>
            </form>

            <form
              onSubmit={handleCreateRoom}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
            >
              <h3 className="text-sm font-bold text-slate-900">Thêm Phòng khám / Phòng CLS</h3>
              <div className="grid gap-3 md:grid-cols-2">
                <input
                  required
                  placeholder="Mã phòng (VD: PK-TMH-01)"
                  value={newRoom.code}
                  onChange={(e) => setNewRoom({ ...newRoom, code: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                />
                <input
                  required
                  placeholder="Tên phòng"
                  value={newRoom.name}
                  onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Chuyên khoa / Bộ phận"
                  value={newRoom.department}
                  onChange={(e) => setNewRoom({ ...newRoom, department: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={newRoom.roomType}
                  onChange={(e) => setNewRoom({ ...newRoom, roomType: e.target.value as RoomType })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="CONSULTATION">Phòng khám chuyên khoa</option>
                  <option value="LAB">Phòng Xét nghiệm</option>
                  <option value="IMAGING">Phòng CĐHA (Siêu âm / X-Quang)</option>
                  <option value="PROCEDURE">Phòng Thủ thuật</option>
                  <option value="PHARMACY">Nhà thuốc</option>
                  <option value="CASHIER">Quầy Thu ngân</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900"
              >
                Thêm phòng
              </button>
            </form>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Bác sĩ</th>
                  <th className="px-4 py-3">Mã liên thông BYT</th>
                  <th className="px-4 py-3">Phòng mặc định</th>
                  <th className="px-4 py-3">Token BYT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doctors.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-medium">
                      {d.fullName}
                      <div className="text-xs text-slate-500">{d.specialty || 'Đa khoa'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">
                      {d.maLienThongBacSi}
                    </td>
                    <td className="px-4 py-3 text-xs">{d.defaultRoom?.name || '—'}</td>
                    <td className="px-4 py-3 text-xs">
                      {d.hasDoctorToken ? (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                          Đã mã hóa
                        </span>
                      ) : (
                        <span className="text-rose-600">Chưa cấu hình</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SERVICES */}
      {activeTab === 'services' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateService}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
          >
            <h3 className="text-sm font-bold text-slate-900">Thêm Dịch vụ kỹ thuật</h3>
            <input
              required
              placeholder="Mã dịch vụ (VD: XN-HBA1C)"
              value={newService.code}
              onChange={(e) => setNewService({ ...newService, code: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
            />
            <input
              required
              placeholder="Tên dịch vụ"
              value={newService.name}
              onChange={(e) => setNewService({ ...newService, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={newService.category}
              onChange={(e) =>
                setNewService({ ...newService, category: e.target.value as ServiceCategory })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="EXAMINATION">Công khám (EXAMINATION)</option>
              <option value="LAB">Xét nghiệm (LAB)</option>
              <option value="IMAGING">Chẩn đoán hình ảnh (IMAGING)</option>
              <option value="PROCEDURE">Thủ thuật (PROCEDURE)</option>
            </select>
            <input
              required
              type="number"
              min={0}
              placeholder="Đơn giá (VNĐ)"
              value={newService.unitPrice}
              onChange={(e) => setNewService({ ...newService, unitPrice: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={newService.defaultRoomId}
              onChange={(e) => setNewService({ ...newService, defaultRoomId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">-- Phòng thực hiện mặc định --</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} - {r.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Thêm dịch vụ
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-2">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Mã DV</th>
                  <th className="px-4 py-3">Tên dịch vụ</th>
                  <th className="px-4 py-3">Nhóm</th>
                  <th className="px-4 py-3 text-right">Đơn giá</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {services.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{s.code}</td>
                    <td className="px-4 py-3 font-medium">
                      {s.name}
                      <div className="text-xs text-slate-500">{s.defaultRoom?.name || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{s.category}</td>
                    <td className="px-4 py-3 text-right font-semibold text-teal-700">
                      {Number(s.unitPrice).toLocaleString('vi-VN')} đ
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: MEDICINES */}
      {activeTab === 'medicines' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateMedicine}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Thêm Thuốc (Bắt buộc Mã dược Quốc gia)
            </h3>
            <input
              required
              placeholder="Mã nội bộ (VD: THUOC-005)"
              value={newMedicine.internalCode}
              onChange={(e) => setNewMedicine({ ...newMedicine, internalCode: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
            />
            <input
              required
              placeholder="Số ĐKLH / Mã dược QG (BẮT BUỘC) *"
              value={newMedicine.nationalDrugCode}
              onChange={(e) => setNewMedicine({ ...newMedicine, nationalDrugCode: e.target.value })}
              className="w-full rounded-lg border border-teal-400 bg-teal-50/30 px-3 py-2 font-mono text-sm"
            />
            <input
              required
              placeholder="Tên thương mại *"
              value={newMedicine.name}
              onChange={(e) => setNewMedicine({ ...newMedicine, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Hoạt chất *"
              value={newMedicine.activeIngredient}
              onChange={(e) => setNewMedicine({ ...newMedicine, activeIngredient: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Đơn vị (Viên, Gói...)"
                value={newMedicine.unit}
                onChange={(e) => setNewMedicine({ ...newMedicine, unit: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newMedicine.drugType}
                onChange={(e) =>
                  setNewMedicine({ ...newMedicine, drugType: e.target.value as DrugType })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="NORMAL">NORMAL (Đơn c)</option>
                <option value="ANTIBIOTIC">ANTIBIOTIC (Đơn c)</option>
                <option value="PSYCHOTROPIC">PSYCHOTROPIC (Đơn h)</option>
                <option value="NARCOTIC">NARCOTIC (Đơn n)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="number"
                min={0}
                placeholder="Đơn giá (VNĐ)"
                value={newMedicine.unitPrice}
                onChange={(e) => setNewMedicine({ ...newMedicine, unitPrice: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                min={0}
                placeholder="Tồn kho"
                value={newMedicine.stockQuantity}
                onChange={(e) => setNewMedicine({ ...newMedicine, stockQuantity: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Thêm thuốc chuẩn BYT
            </button>
          </form>

          <div className="space-y-3 lg:col-span-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                placeholder="Tìm theo tên thuốc, hoạt chất, số ĐKLH..."
                value={medSearch}
                onChange={(e) => setMedSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
              />
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Thuốc / Hoạt chất</th>
                    <th className="px-4 py-3">Mã dược QG</th>
                    <th className="px-4 py-3">Loại</th>
                    <th className="px-4 py-3 text-right">Giá / Tồn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {medicines.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{m.name}</div>
                        <div className="text-xs text-slate-500">{m.activeIngredient}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">
                        {m.nationalDrugCode}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${DRUG_TYPE_BADGE[m.drugType]}`}
                        >
                          {m.drugType}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-xs">
                        <div className="font-semibold">
                          {Number(m.unitPrice).toLocaleString('vi-VN')} đ/{m.unit}
                        </div>
                        <div className="text-slate-500">Tồn: {m.stockQuantity}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: ICD-10 */}
      {activeTab === 'icd10' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateIcd10}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
          >
            <h3 className="text-sm font-bold text-slate-900">Thêm / Cập nhật mã ICD-10</h3>
            <input
              required
              placeholder="Mã ICD-10 (VD: J06.9)"
              value={newIcd.code}
              onChange={(e) => setNewIcd({ ...newIcd, code: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
            />
            <input
              required
              placeholder="Tên bệnh tiếng Việt *"
              value={newIcd.nameVi}
              onChange={(e) => setNewIcd({ ...newIcd, nameVi: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Tên tiếng Anh (tùy chọn)"
              value={newIcd.nameEn}
              onChange={(e) => setNewIcd({ ...newIcd, nameEn: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Chương bệnh"
              value={newIcd.chapter}
              onChange={(e) => setNewIcd({ ...newIcd, chapter: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Lưu mã ICD-10
            </button>
          </form>

          <div className="space-y-3 lg:col-span-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                placeholder="Tra cứu nhanh theo mã (J06, I10...) hoặc tên bệnh..."
                value={icdSearch}
                onChange={(e) => setIcdSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
              />
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="w-28 px-4 py-3">Mã ICD-10</th>
                    <th className="px-4 py-3">Tên bệnh (Tiếng Việt)</th>
                    <th className="px-4 py-3">Chương</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {icd10List.map((item) => (
                    <tr key={item.code}>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-teal-700">
                        {item.code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{item.nameVi}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{item.chapter || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
