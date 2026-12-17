'use client';

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  CloudUpload,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Glasses,
  Link2,
  Pencil,
  Pill,
  Plus,
  Search,
  Shield,
  Sparkles,
  Stethoscope,
  TestTube2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { XlsxImportReportBanner } from '@/components/admin/XlsxImportReportBanner';
import { hasRole, useAuthStore } from '@/store/auth.store';
import { toast } from '@/store/toast.store';
import { ROOM_TYPE_BADGES, ROOM_TYPE_LABELS } from '@/lib/room-meta';
import { apiClient } from '@/lib/api';
import { invalidateCache } from '@/lib/client-cache';

const NationalRxSyncTab = dynamic(
  () => import('@/components/admin/NationalRxSyncTab').then((m) => m.NationalRxSyncTab),
  { ssr: false },
);
const OpticalMasterDataTab = dynamic(
  () => import('@/components/admin/OpticalMasterDataTab').then((m) => m.OpticalMasterDataTab),
  { ssr: false },
);
const PrintFormTemplatesTab = dynamic(
  () => import('@/components/admin/PrintFormTemplatesTab').then((m) => m.PrintFormTemplatesTab),
  { ssr: false },
);
const EditMedicineModal = dynamic(
  () => import('@/components/admin/CatalogEditModals').then((m) => m.EditMedicineModal),
  { ssr: false },
);
const EditServiceModal = dynamic(
  () => import('@/components/admin/CatalogEditModals').then((m) => m.EditServiceModal),
  { ssr: false },
);
const EditStandardTechnicalModal = dynamic(
  () => import('@/components/admin/CatalogEditModals').then((m) => m.EditStandardTechnicalModal),
  { ssr: false },
);
const EditDoctorModal = dynamic(
  () => import('@/components/admin/AdminEntityModals').then((m) => m.EditDoctorModal),
  { ssr: false },
);
const EditRoomModal = dynamic(
  () => import('@/components/admin/AdminEntityModals').then((m) => m.EditRoomModal),
  { ssr: false },
);
const EditUserRbacModal = dynamic(
  () => import('@/components/admin/AdminEntityModals').then((m) => m.EditUserRbacModal),
  { ssr: false },
);
import { useT } from '@/lib/i18n';
import { ALL_USER_ROLES, getUserRoles, ROLE_BADGE_CLASSES } from '@/store/auth.store';
import {
  AuthUser,
  ClinicConfig,
  DavDrugLookupItem,
  Doctor,
  DrugType,
  Icd10Item,
  MedicineItem,
  Room,
  RoomType,
  ServiceCategory,
  ServiceItem,
  StandardTechnicalItem,
  UserRole,
  XlsxImportReport,
} from '@/types/his.types';

type AdminTab =
  | 'clinic'
  | 'print-forms'
  | 'users'
  | 'doctors'
  | 'optical'
  | 'services'
  | 'standard-technicals'
  | 'medicines'
  | 'national-rx'
  | 'icd10';

const DRUG_TYPE_BADGE: Record<DrugType, string> = {
  NORMAL: 'bg-slate-100 text-slate-700 border border-slate-200',
  ANTIBIOTIC: 'bg-amber-50 text-amber-800 border border-amber-200',
  PSYCHOTROPIC: 'bg-orange-50 text-orange-800 border border-orange-200',
  NARCOTIC: 'bg-rose-50 text-rose-800 border border-rose-200',
};

export default function AdminCatalogsPage() {
  const { t } = useT();
  const user = useAuthStore((s) => s.user);
  const isAdmin = hasRole(user, 'ADMIN');
  const [activeTab, setActiveTab] = useState<AdminTab>('clinic');

  // Data states
  const [clinic, setClinic] = useState<ClinicConfig | null>(null);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [standardTechnicals, setStandardTechnicals] = useState<StandardTechnicalItem[]>([]);
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [icd10List, setIcd10List] = useState<Icd10Item[]>([]);

  // Search filters
  const [svcSearch, setSvcSearch] = useState('');
  const [stdSearch, setStdSearch] = useState('');
  const [medSearch, setMedSearch] = useState('');
  const [icdSearch, setIcdSearch] = useState('');
  const [icdChapterFilter, setIcdChapterFilter] = useState('');

  // Excel import states
  const serviceFileInputRef = useRef<HTMLInputElement | null>(null);
  const stdTechFileInputRef = useRef<HTMLInputElement | null>(null);
  const medicineFileInputRef = useRef<HTMLInputElement | null>(null);
  const [importingKind, setImportingKind] = useState<'services' | 'std' | 'medicines' | null>(null);
  const [importReport, setImportReport] = useState<{
    title: string;
    report: XlsxImportReport;
  } | null>(null);

  // Quick link modal for Service -> Standard Technical Catalog
  const [linkingService, setLinkingService] = useState<ServiceItem | null>(null);
  const [linkModalQuery, setLinkModalQuery] = useState('');

  // Edit modals (Cập nhật tên, điều chỉnh giá, phân quyền RBAC, phòng khám & bác sĩ)
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [editingStdTech, setEditingStdTech] = useState<StandardTechnicalItem | null>(null);
  const [editingMedicine, setEditingMedicine] = useState<MedicineItem | null>(null);

  // Live DAV (Cục Quản lý Dược BYT) lookup state in Medicines tab
  const [davQuery, setDavQuery] = useState('');
  const [davLoading, setDavLoading] = useState(false);
  const [davResults, setDavResults] = useState<DavDrugLookupItem[]>([]);

  // Form states
  const [clinicForm, setClinicForm] = useState({
    maCskcb: '79EYE',
    clinicName: 'PHÒNG KHÁM MẮT BÁC SĨ THOẠI',
    healthDepartment: 'Sở Y tế TP. Hồ Chí Minh',
    organizationForm: 'Phòng khám chuyên khoa Mắt',
    province: 'TP.HCM',
    ward: 'Phường Tân Hưng',
    address: '2/4 Đường 79, phường Tân Hưng, TP.HCM',
    phone: '0909 997 989',
    secondaryPhone: '0866 123 168',
    email: '',
    contactEmailPortal: '',
    website: '',
    taxCode: '41G8041059',
    businessLicenseDate: '13/06/2019',
    insuranceCode: '',
    operatingLicenseNo: '07746/HCM-GPHĐ',
    operatingLicenseDate: '18/09/2019',
    operatingLicenseIssuer: 'Sở Y tế TP. Hồ Chí Minh',
    representativeName: 'Bác sĩ Nguyễn Thanh Thoại',
    representativeCccd: '082073000270',
    representativeCchnNo: '012368/HCM-CCHN',
    representativeCchnDate: '04/12/2013',
    representativeCchnIssuer: 'Sở Y tế TP.HCM',
    workingHours: 'Thứ 2 - Thứ 6: 17g00 - 20g00; Thứ 7: 08g00 - 12g00',
    professionalScope:
      'Thực hiện kỹ thuật chuyên môn được Giám đốc Sở Y tế phê duyệt ban hành kèm theo Giấy phép hoạt động.',
    invoiceEntityName: 'HỘ KINH DOANH PHÒNG KHÁM MẮT BÁC SĨ THOẠI',
    invoiceAddress: '2/4 Đường 79, phường Tân Hưng, TP.HCM',
    apiEndpoint: 'https://donthuocquocgia.vn/api/v1',
    clinicToken: '',
    requireExamPaymentBeforeConsult: true,
    enableNationalPrescriptionSync: true,
    vietqrBankBin: '',
    vietqrAccountNo: '',
    vietqrAccountName: '',
  });

  const [newUser, setNewUser] = useState({
    username: '',
    fullName: '',
    password: '',
    phone: '',
    email: '',
    roles: ['DOCTOR'] as UserRole[],
  });

  const [newRoom, setNewRoom] = useState({
    code: '',
    name: '',
    department: '',
    roomType: 'CONSULTATION' as RoomType,
  });

  const [newDoctor, setNewDoctor] = useState({
    fullName: '',
    dob: '',
    cccd: '',
    specialty: '',
    licenseNumber: '',
    licenseIssueDate: '',
    licenseIssuer: '',
    scopeAdjustmentDecision: '',
    maLienThongBacSi: '',
    doctorToken: '',
    userId: '',
    defaultRoomId: '',
  });

  const [newService, setNewService] = useState({
    code: '',
    standardTechnicalCode: '',
    nationalServiceCode: '',
    name: '',
    category: 'LAB' as ServiceCategory,
    unit: 'Lần',
    unitPrice: '100000',
    defaultRoomId: '',
  });

  const [newStdTech, setNewStdTech] = useState({
    code: '',
    name: '',
    specialtyGroup: '',
    category: 'LAB' as ServiceCategory,
    surgicalClass: 'KPL',
    circularRef: 'TT 23/2024/TT-BYT',
    referencePrice: '',
  });

  const [newMedicine, setNewMedicine] = useState({
    internalCode: '',
    nationalDrugCode: '',
    name: '',
    activeIngredient: '',
    concentration: '',
    dosageForm: '',
    route: 'Uống',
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
    if (type === 'ok') {
      invalidateCache('catalog:');
    }
    toast.notify(type, text);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const loadTabData = useCallback(async (tab: AdminTab) => {
    if (!isAdmin) return;
    try {
      if (tab === 'clinic') {
        const { data } = await apiClient.get<ClinicConfig | null>('/catalogs/clinic-config');
        setClinic(data);
        if (data) {
          setClinicForm({
            maCskcb: data.maCskcb,
            clinicName: data.clinicName,
            healthDepartment: data.healthDepartment || '',
            organizationForm: data.organizationForm || '',
            province: data.province || '',
            ward: data.ward || '',
            address: data.address,
            phone: data.phone || '',
            secondaryPhone: data.secondaryPhone || '',
            email: data.email || '',
            contactEmailPortal: data.contactEmailPortal || '',
            website: data.website || '',
            taxCode: data.taxCode || '',
            businessLicenseDate: data.businessLicenseDate || '',
            insuranceCode: data.insuranceCode || '',
            operatingLicenseNo: data.operatingLicenseNo || '',
            operatingLicenseDate: data.operatingLicenseDate || '',
            operatingLicenseIssuer: data.operatingLicenseIssuer || '',
            representativeName: data.representativeName || '',
            representativeCccd: data.representativeCccd || '',
            representativeCchnNo: data.representativeCchnNo || '',
            representativeCchnDate: data.representativeCchnDate || '',
            representativeCchnIssuer: data.representativeCchnIssuer || '',
            workingHours: data.workingHours || '',
            professionalScope: data.professionalScope || '',
            invoiceEntityName: data.invoiceEntityName || '',
            invoiceAddress: data.invoiceAddress || '',
            apiEndpoint: data.apiEndpoint,
            clinicToken: '',
            requireExamPaymentBeforeConsult: data.requireExamPaymentBeforeConsult,
            enableNationalPrescriptionSync: data.enableNationalPrescriptionSync ?? true,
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
        const [svcRes, roomRes, stdRes] = await Promise.all([
          apiClient.get<ServiceItem[]>('/catalogs/services', {
            params: { search: svcSearch || undefined },
          }),
          apiClient.get<Room[]>('/catalogs/rooms'),
          apiClient.get<StandardTechnicalItem[]>('/catalogs/standard-technicals', {
            params: { limit: 300 },
          }),
        ]);
        setServices(svcRes.data);
        setRooms(roomRes.data);
        setStandardTechnicals(stdRes.data);
      } else if (tab === 'standard-technicals') {
        const { data } = await apiClient.get<StandardTechnicalItem[]>(
          '/catalogs/standard-technicals',
          {
            params: { search: stdSearch || undefined, limit: 300 },
          },
        );
        setStandardTechnicals(data);
      } else if (tab === 'medicines') {
        const { data } = await apiClient.get<MedicineItem[]>('/catalogs/medicines', {
          params: { search: medSearch || undefined, limit: 600 },
        });
        setMedicines(data);
      } else if (tab === 'icd10') {
        const { data } = await apiClient.get<Icd10Item[]>('/catalogs/icd10', {
          params: { search: icdSearch || undefined, limit: 500 },
        });
        setIcd10List(data);
      }
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [isAdmin, svcSearch, stdSearch, medSearch, icdSearch]);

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
    if (newUser.roles.length === 0) {
      notify('err', 'Vui lòng chọn ít nhất 1 vai trò RBAC cho tài khoản');
      return;
    }
    try {
      await apiClient.post('/auth/users', {
        username: newUser.username.trim(),
        fullName: newUser.fullName.trim(),
        password: newUser.password,
        phone: newUser.phone.trim() || undefined,
        email: newUser.email.trim() || undefined,
        roles: newUser.roles,
      });
      setNewUser({
        username: '',
        fullName: '',
        password: '',
        phone: '',
        email: '',
        roles: ['DOCTOR'],
      });
      notify('ok', 'Đã tạo tài khoản nhân viên mới với phân quyền RBAC');
      void loadTabData('users');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  function toggleNewUserRole(role: UserRole) {
    setNewUser((prev) => {
      const exists = prev.roles.includes(role);
      const next = exists ? prev.roles.filter((r) => r !== role) : [...prev.roles, role];
      return { ...prev, roles: next };
    });
  }

  async function handleDeleteRoom(room: Room) {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa phòng "${room.code} - ${room.name}"?\nLưu ý: Phòng đã có lượt khám hoặc chỉ định CLS sẽ không thể xóa (chỉ nên ngưng hoạt động).`,
      )
    ) {
      return;
    }
    try {
      const { data } = await apiClient.delete<{ message?: string }>(`/catalogs/rooms/${room.id}`);
      notify('ok', data?.message || `Đã xóa phòng ${room.code}`);
      void loadTabData('doctors');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleDeleteDoctor(doctor: Doctor) {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa hồ sơ bác sĩ "${doctor.fullName}" (Mã LT: ${doctor.maLienThongBacSi})?\nLưu ý: Bác sĩ đã có lượt khám hoặc đơn thuốc quốc gia sẽ không thể xóa.`,
      )
    ) {
      return;
    }
    try {
      const { data } = await apiClient.delete<{ message?: string }>(
        `/catalogs/doctors/${doctor.id}`,
      );
      notify('ok', data?.message || `Đã xóa hồ sơ bác sĩ ${doctor.fullName}`);
      void loadTabData('doctors');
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
        dob: '',
        cccd: '',
        specialty: '',
        licenseNumber: '',
        licenseIssueDate: '',
        licenseIssuer: '',
        scopeAdjustmentDecision: '',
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
        standardTechnicalCode: newService.standardTechnicalCode.trim() || undefined,
        nationalServiceCode:
          newService.nationalServiceCode.trim() ||
          newService.standardTechnicalCode.trim() ||
          undefined,
        unitPrice: Number(newService.unitPrice),
        defaultRoomId: newService.defaultRoomId || undefined,
      });
      setNewService({
        code: '',
        standardTechnicalCode: '',
        nationalServiceCode: '',
        name: '',
        category: 'LAB',
        unit: 'Lần',
        unitPrice: '100000',
        defaultRoomId: '',
      });
      notify('ok', 'Đã thêm dịch vụ kỹ thuật mới & liên kết chuẩn BYT');
      void loadTabData('services');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCreateStandardTechnical(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/catalogs/standard-technicals', {
        ...newStdTech,
        referencePrice: newStdTech.referencePrice ? Number(newStdTech.referencePrice) : undefined,
      });
      setNewStdTech({
        code: '',
        name: '',
        specialtyGroup: '',
        category: 'LAB',
        surgicalClass: 'KPL',
        circularRef: 'TT 23/2024/TT-BYT',
        referencePrice: '',
      });
      notify('ok', 'Đã lưu mã Danh mục kỹ thuật chuẩn Bộ Y tế');
      void loadTabData('standard-technicals');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleDownloadTemplate(endpoint: string, filename: string) {
    try {
      const res = await apiClient.get(endpoint, { responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleImportXlsx(
    kind: 'services' | 'std' | 'medicines',
    e: ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const endpoint =
      kind === 'services'
        ? '/catalogs/services/import-xlsx'
        : kind === 'std'
          ? '/catalogs/standard-technicals/import-xlsx'
          : '/catalogs/medicines/import-xlsx';

    const title =
      kind === 'services'
        ? `Kết quả Import Excel Danh mục kỹ thuật (${file.name})`
        : kind === 'std'
          ? `Kết quả Import Excel DMKT Chuẩn BYT (${file.name})`
          : `Kết quả Import Excel Danh mục thuốc BYT (${file.name})`;

    setImportingKind(kind);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await apiClient.post<XlsxImportReport>(endpoint, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setImportReport({ title, report: data });
      notify(
        data.errors.length > 0 ? 'err' : 'ok',
        `Import hoàn tất: ${data.createdCount} mới, ${data.updatedCount} cập nhật, ${data.skippedCount} lỗi/bỏ qua`,
      );
      if (kind === 'services') void loadTabData('services');
      else if (kind === 'std') void loadTabData('standard-technicals');
      else void loadTabData('medicines');
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setImportingKind(null);
    }
  }

  async function handleAutoLinkServices() {
    try {
      const { data } = await apiClient.post<{
        checkedCount: number;
        linkedCount: number;
        unmatchedCount: number;
      }>('/catalogs/services/auto-link-standard');
      notify(
        'ok',
        `Tự động liên kết chuẩn BYT: đã ghép ${data.linkedCount}/${data.checkedCount} dịch vụ (còn ${data.unmatchedCount} chưa khớp)`,
      );
      void loadTabData('services');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleLinkServiceToStandard(serviceId: string, standardTechnicalCode: string | null) {
    try {
      await apiClient.patch(`/catalogs/services/${serviceId}/link-standard`, {
        standardTechnicalCode,
      });
      setLinkingService(null);
      setLinkModalQuery('');
      notify(
        'ok',
        standardTechnicalCode
          ? `Đã liên kết dịch vụ với mã chuẩn BYT ${standardTechnicalCode}`
          : 'Đã gỡ liên kết mã chuẩn BYT',
      );
      void loadTabData('services');
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleLookupDav() {
    if (davQuery.trim().length < 2) {
      notify('err', 'Nhập tối thiểu 2 ký tự tên thuốc để tra cứu Cổng Cục Quản lý Dược');
      return;
    }
    setDavLoading(true);
    try {
      const { data } = await apiClient.get<DavDrugLookupItem[]>('/catalogs/medicines/dav-lookup', {
        params: { q: davQuery.trim(), limit: 10 },
      });
      setDavResults(data);
      if (data.length === 0) {
        notify('err', `Không tìm thấy thuốc "${davQuery}" trên Cổng Cục Quản lý Dược BYT`);
      }
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setDavLoading(false);
    }
  }

  function handleApplyDavItem(item: DavDrugLookupItem) {
    const sdk = item.soDangKy || item.soDangKyCu;
    setNewMedicine((prev) => ({
      ...prev,
      nationalDrugCode: sdk,
      name: item.hamLuong && !item.tenThuoc.toLowerCase().includes(item.hamLuong.toLowerCase())
        ? `${item.tenThuoc} ${item.hamLuong}`
        : item.tenThuoc,
      activeIngredient: item.hoatChatChinh || prev.activeIngredient || item.tenThuoc,
      concentration: item.hamLuong || prev.concentration,
      dosageForm: item.dangBaoChe || prev.dosageForm,
      route: item.tenDuongDung || prev.route,
    }));
    setDavResults([]);
    notify('ok', `Đã điền thông tin chuẩn Cục QLD BYT (${sdk}) — ${item.tenThuoc}`);
  }

  async function handleCreateMedicine(e: FormEvent) {
    e.preventDefault();
    try {
      await apiClient.post('/catalogs/medicines', {
        ...newMedicine,
        concentration: newMedicine.concentration.trim() || undefined,
        dosageForm: newMedicine.dosageForm.trim() || undefined,
        route: newMedicine.route.trim() || undefined,
        unitPrice: Number(newMedicine.unitPrice),
        stockQuantity: Number(newMedicine.stockQuantity),
      });
      setNewMedicine({
        internalCode: '',
        nationalDrugCode: '',
        name: '',
        activeIngredient: '',
        concentration: '',
        dosageForm: '',
        route: 'Uống',
        unit: 'Viên',
        drugType: 'NORMAL',
        unitPrice: '5000',
        stockQuantity: '100',
      });
      notify('ok', 'Đã thêm thuốc chuẩn mã dược quốc gia BYT');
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
    { id: 'print-forms', label: 'Mẫu Form Phiếu In', icon: FileText },
    { id: 'users', label: 'Tài khoản RBAC', icon: Shield },
    { id: 'doctors', label: 'Bác sĩ & Phòng', icon: Stethoscope },
    { id: 'optical', label: 'Kính thuốc & Giá hãng', icon: Glasses },
    { id: 'services', label: 'Dịch vụ kỹ thuật', icon: TestTube2 },
    { id: 'standard-technicals', label: 'DMKT Chuẩn BYT', icon: BookOpenCheck },
    { id: 'medicines', label: 'Thuốc (Mã QG)', icon: Pill },
    { id: 'national-rx', label: 'Liên thông Đơn QG', icon: CloudUpload },
    { id: 'icd10', label: 'Mã bệnh ICD-10', icon: FileCode2 },
  ];

  return (
    <AppShell title={t.admin.pageTitle} allowedRoles={['ADMIN']}>
      {importReport && (
        <XlsxImportReportBanner
          title={importReport.title}
          report={importReport.report}
          onClose={() => setImportReport(null)}
        />
      )}

      {/* Hidden file inputs for .xlsx imports */}
      <input
        ref={serviceFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(e) => void handleImportXlsx('services', e)}
        className="hidden"
      />
      <input
        ref={stdTechFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(e) => void handleImportXlsx('std', e)}
        className="hidden"
      />
      <input
        ref={medicineFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(e) => void handleImportXlsx('medicines', e)}
        className="hidden"
      />

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-[#DCEBF0] pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-[#0E7490] text-white shadow-xs'
                  : 'border border-[#DCEBF0] bg-white text-slate-600 hover:border-[#0891B2]/60 hover:bg-[#ECFEFF] hover:text-[#164E63]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB: PRINT FORM TEMPLATES (MASTER DATA BIỂU MẪU PHIẾU IN) */}
      {activeTab === 'print-forms' && <PrintFormTemplatesTab onNotify={notify} />}

      {/* TAB: OPTICAL MASTER DATA & BRAND PRICING */}
      {activeTab === 'optical' && <OpticalMasterDataTab onNotify={notify} />}

      {/* TAB 1: CLINIC CONFIG & KHAI BÁO SYT */}
      {activeTab === 'clinic' && (
        <form
          onSubmit={handleSaveClinic}
          className="max-w-5xl space-y-6 rounded-2xl border border-[#DCEBF0] bg-white p-6 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F1F6] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#164E63]">
                Hồ sơ Cơ sở KCB — Khai báo Sở Y tế &amp; Cổng Đơn thuốc Quốc gia (donthuocquocgia.vn)
              </h2>
              <p className="text-xs text-slate-500">
                Thông tin đồng bộ theo Giấy phép hoạt động KCB, Giấy chứng nhận ĐKDN &amp; Tài khoản liên
                thông Bộ Y tế
              </p>
            </div>
            {clinic?.hasClinicToken && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                Mật khẩu / Token CSKCB đã mã hóa AES-256-GCM
              </span>
            )}
          </div>

          {/* 1. Thông tin chung & Sở Y tế */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold tracking-wider text-[#0E7490] uppercase">
              1. Thông tin chung &amp; Giấy phép hoạt động KCB (Khai báo SYT)
            </h3>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Sở Y tế quản lý *
                </label>
                <input
                  value={clinicForm.healthDepartment}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, healthDepartment: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên Cơ sở KCB (theo GPHĐ) *
                </label>
                <input
                  required
                  value={clinicForm.clinicName}
                  onChange={(e) => setClinicForm({ ...clinicForm, clinicName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Hình thức tổ chức
                </label>
                <input
                  value={clinicForm.organizationForm}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, organizationForm: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tỉnh / TP</label>
                <input
                  value={clinicForm.province}
                  onChange={(e) => setClinicForm({ ...clinicForm, province: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Phường / Xã / Quận
                </label>
                <input
                  value={clinicForm.ward}
                  onChange={(e) => setClinicForm({ ...clinicForm, ward: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Địa điểm hành nghề (đúng theo GPHĐ & ĐKKD) *
                </label>
                <input
                  required
                  value={clinicForm.address}
                  onChange={(e) => setClinicForm({ ...clinicForm, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Số Giấy phép hoạt động *
                </label>
                <input
                  value={clinicForm.operatingLicenseNo}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, operatingLicenseNo: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ngày cấp GPHĐ
                </label>
                <input
                  value={clinicForm.operatingLicenseDate}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, operatingLicenseDate: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mã bảo hiểm / Mã tắt CSKCB
                </label>
                <input
                  value={clinicForm.insuranceCode}
                  onChange={(e) => setClinicForm({ ...clinicForm, insuranceCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Điện thoại chính (ĐKKD)
                </label>
                <input
                  value={clinicForm.phone}
                  onChange={(e) => setClinicForm({ ...clinicForm, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  SĐT liên hệ phụ (Cổng SYT)
                </label>
                <input
                  value={clinicForm.secondaryPhone}
                  onChange={(e) => setClinicForm({ ...clinicForm, secondaryPhone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Website</label>
                <input
                  value={clinicForm.website}
                  onChange={(e) => setClinicForm({ ...clinicForm, website: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Email phòng khám (ĐKKD)
                </label>
                <input
                  value={clinicForm.email}
                  onChange={(e) => setClinicForm({ ...clinicForm, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Email khai báo Cổng SYT / ĐTQG
                </label>
                <input
                  value={clinicForm.contactEmailPortal}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, contactEmailPortal: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Thời gian làm việc đăng ký SYT
                </label>
                <input
                  value={clinicForm.workingHours}
                  onChange={(e) => setClinicForm({ ...clinicForm, workingHours: e.target.value })}
                  placeholder="Thứ 2 - Thứ 7: 17g - 21g; CN, Ngày Lễ: Nghỉ"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Phạm vi hoạt động chuyên môn
                </label>
                <input
                  value={clinicForm.professionalScope}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, professionalScope: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* 2. Người chịu trách nhiệm chuyên môn & Pháp nhân */}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold tracking-wider text-teal-800 uppercase">
              2. Người chịu trách nhiệm chuyên môn & Thông tin Xuất hóa đơn (ĐKDN)
            </h3>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Người chịu trách nhiệm CMKT / Giám đốc
                </label>
                <input
                  value={clinicForm.representativeName}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, representativeName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  CCCD người đại diện
                </label>
                <input
                  value={clinicForm.representativeCccd}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, representativeCccd: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Số CCHN người phụ trách
                </label>
                <input
                  value={clinicForm.representativeCchnNo}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, representativeCchnNo: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ngày cấp CCHN
                </label>
                <input
                  value={clinicForm.representativeCchnDate}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, representativeCchnDate: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nơi cấp CCHN
                </label>
                <input
                  value={clinicForm.representativeCchnIssuer}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, representativeCchnIssuer: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ngày ĐKDN
                </label>
                <input
                  value={clinicForm.businessLicenseDate}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, businessLicenseDate: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên đơn vị xuất hóa đơn (ĐKDN)
                </label>
                <input
                  value={clinicForm.invoiceEntityName}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, invoiceEntityName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mã số thuế / Mã số doanh nghiệp
                </label>
                <input
                  value={clinicForm.taxCode}
                  onChange={(e) => setClinicForm({ ...clinicForm, taxCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Địa chỉ hóa đơn
                </label>
                <input
                  value={clinicForm.invoiceAddress}
                  onChange={(e) => setClinicForm({ ...clinicForm, invoiceAddress: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* 3. Liên thông Đơn thuốc Quốc gia & VietQR */}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-xs font-bold tracking-wider text-teal-800 uppercase">
              3. Thông tin Liên thông Đơn thuốc Điện tử Quốc gia & Thanh toán VietQR
            </h3>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-teal-800">
                  Mã liên thông CSKCB (5 ký tự BYT) *
                </label>
                <input
                  required
                  maxLength={5}
                  value={clinicForm.maCskcb}
                  onChange={(e) => setClinicForm({ ...clinicForm, maCskcb: e.target.value })}
                  className="w-full rounded-lg border border-teal-400 bg-teal-50/40 px-3 py-2 font-mono text-sm font-bold uppercase text-teal-900"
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
                  Mật khẩu / Token CSKCB (trống = giữ nguyên)
                </label>
                <input
                  type="password"
                  placeholder="Nhập mật khẩu/token mới để cập nhật"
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
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, vietqrAccountNo: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên tài khoản VietQR
                </label>
                <input
                  value={clinicForm.vietqrAccountName}
                  onChange={(e) =>
                    setClinicForm({ ...clinicForm, vietqrAccountName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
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

            <label className="flex items-start gap-2.5 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={clinicForm.enableNationalPrescriptionSync}
                onChange={(e) =>
                  setClinicForm({
                    ...clinicForm,
                    enableNationalPrescriptionSync: e.target.checked,
                  })
                }
                className="mt-0.5 h-4 w-4 accent-teal-600"
              />
              <span>
                Bật chế độ đẩy đơn thuốc lên Cổng đơn thuốc quốc gia (donthuocquocgia.vn)
                <span className="mt-0.5 block text-xs font-normal text-slate-500">
                  Khi tắt, đơn thuốc vẫn được kê, in và thu tiền bình thường tại phòng khám nhưng sẽ không tự động đẩy lên cổng Bộ Y tế.
                </span>
              </span>
            </label>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Lưu cấu hình CSKCB & Khai báo SYT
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
              placeholder="Tên đăng nhập *"
              value={newUser.username}
              onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Họ và tên *"
              value={newUser.fullName}
              onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              minLength={8}
              placeholder="Mật khẩu (>= 8 ký tự) *"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Số điện thoại"
                value={newUser.phone}
                onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                placeholder="Email (tùy chọn)"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Phân quyền RBAC (chọn 1–4 vai trò) *
                </span>
                <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                  {newUser.roles.length} vai trò
                </span>
              </div>
              <div className="space-y-1.5">
                {ALL_USER_ROLES.map((roleOpt) => {
                  const checked = newUser.roles.includes(roleOpt.value);
                  return (
                    <label
                      key={roleOpt.value}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                        checked
                          ? 'border-teal-400 bg-white font-semibold text-slate-900 shadow-2xs'
                          : 'border-transparent bg-transparent text-slate-600 hover:bg-white/70'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleNewUserRole(roleOpt.value)}
                        className="h-4 w-4 accent-teal-600"
                      />
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${ROLE_BADGE_CLASSES[roleOpt.value]}`}
                      >
                        {roleOpt.code}
                      </span>
                      <span className="truncate">{roleOpt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={newUser.roles.length === 0}
              className="w-full rounded-lg bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              Tạo tài khoản
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="text-xs font-bold text-slate-800">
                Danh sách tài khoản RBAC ({users.length}) — Hỗ trợ phân nhiều vai trò trên 1 tài
                khoản
              </div>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Họ tên &amp; Liên hệ</th>
                  <th className="px-4 py-3">Vai trò RBAC</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const userRoles = getUserRoles(u);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {u.username}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{u.fullName}</div>
                        {(u.phone || u.email) && (
                          <div className="text-[11px] text-slate-500">
                            {u.phone || ''}
                            {u.phone && u.email ? ' · ' : ''}
                            {u.email || ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {userRoles.map((r) => (
                            <span
                              key={r}
                              className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${ROLE_BADGE_CLASSES[r]}`}
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {u.isActive ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                            Đang hoạt động
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-600">
                            Đã khóa
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingUser(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Phân quyền / Sửa
                        </button>
                      </td>
                    </tr>
                  );
                })}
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
                  placeholder="Số CCHN (VD: 001427/BTH-CCHN)"
                  value={newDoctor.licenseNumber}
                  onChange={(e) => setNewDoctor({ ...newDoctor, licenseNumber: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                <input
                  placeholder="Ngày cấp CCHN (VD: 07/04/2014)"
                  value={newDoctor.licenseIssueDate}
                  onChange={(e) => setNewDoctor({ ...newDoctor, licenseIssueDate: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  placeholder="CCCD Bác sĩ"
                  value={newDoctor.cccd}
                  onChange={(e) => setNewDoctor({ ...newDoctor, cccd: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                <input
                  placeholder="Nơi cấp CCHN"
                  value={newDoctor.licenseIssuer}
                  onChange={(e) => setNewDoctor({ ...newDoctor, licenseIssuer: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  placeholder="QĐ điều chỉnh phạm vi hành nghề (nếu có)"
                  value={newDoctor.scopeAdjustmentDecision}
                  onChange={(e) =>
                    setNewDoctor({ ...newDoctor, scopeAdjustmentDecision: e.target.value })
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:col-span-2"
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

          {/* Danh sách Hồ sơ Bác sĩ */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Stethoscope className="h-4 w-4 text-teal-600" />
                Danh sách Hồ sơ Bác sĩ ({doctors.length})
              </div>
              <span className="text-xs text-slate-500">
                Chỉnh sửa CCHN, phạm vi hành nghề, phòng mặc định, liên kết tài khoản hoặc xóa hồ sơ
              </span>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Bác sĩ &amp; Phạm vi hành nghề</th>
                  <th className="px-4 py-3">Số CCHN &amp; QĐ Điều chỉnh</th>
                  <th className="px-4 py-3">Mã liên thông &amp; Tài khoản</th>
                  <th className="px-4 py-3">Phòng mặc định</th>
                  <th className="px-4 py-3">Token &amp; Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doctors.map((d) => (
                  <tr key={d.id} className="align-top hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium">
                      <div className="font-semibold text-slate-900">{d.fullName}</div>
                      <div className="text-xs text-teal-700">{d.specialty || 'Đa khoa'}</div>
                      {(d.dob || d.cccd) && (
                        <div className="text-[11px] text-slate-500">
                          {d.dob ? `NS: ${d.dob}` : ''}
                          {d.cccd ? ` · CCCD: ${d.cccd}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-mono font-semibold text-slate-800">
                        {d.licenseNumber || '—'}
                      </div>
                      {(d.licenseIssueDate || d.licenseIssuer) && (
                        <div className="text-[11px] text-slate-500">
                          Cấp {d.licenseIssueDate || '—'} · {d.licenseIssuer || ''}
                        </div>
                      )}
                      {d.scopeAdjustmentDecision && (
                        <div className="mt-1 max-w-xs rounded bg-teal-50 px-2 py-0.5 text-[11px] text-teal-800">
                          {d.scopeAdjustmentDecision}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-mono font-semibold text-teal-700">
                        {d.maLienThongBacSi}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        TK: {d.user ? <span className="font-mono font-semibold text-slate-700">{d.user.username}</span> : 'Chưa liên kết'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {d.defaultRoom ? (
                        <div>
                          <div className="font-medium text-slate-800">{d.defaultRoom.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {d.defaultRoom.code}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="flex flex-col items-start gap-1">
                        {d.hasDoctorToken ? (
                          <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                            Token đã mã hóa
                          </span>
                        ) : (
                          <span className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-600">
                            Chưa cấu hình token
                          </span>
                        )}
                        {d.isActive ? (
                          <span className="text-[11px] font-medium text-emerald-700">
                            ● Đang hành nghề
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-rose-600">
                            ● Ngưng hoạt động
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingDoctor(d)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDoctor(d)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {doctors.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                      Chưa có hồ sơ bác sĩ nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Danh sách Phòng khám & Phòng CLS */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Building2 className="h-4 w-4 text-teal-600" />
                Danh sách Phòng khám &amp; Phòng CLS ({rooms.length})
              </div>
              <span className="text-xs text-slate-500">
                Cập nhật tên, chuyên khoa, loại phòng hoặc xóa phòng chưa phát sinh lượt khám
              </span>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Mã phòng</th>
                  <th className="px-4 py-3">Tên phòng</th>
                  <th className="px-4 py-3">Chuyên khoa / Bộ phận</th>
                  <th className="px-4 py-3">Loại phòng</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rooms.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-teal-700">
                      {r.code}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.department}</td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ROOM_TYPE_BADGES[r.roomType]}`}
                      >
                        {ROOM_TYPE_LABELS[r.roomType]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {r.isActive ? (
                        <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                          Đang hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-600">
                          Ngưng hoạt động
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingRoom(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRoom(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {rooms.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                      Chưa có phòng khám / phòng CLS nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SERVICES */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          {/* Toolbar Import Excel + Auto-Link BYT */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-teal-600" />
              <div className="text-sm font-bold text-slate-900">
                Danh mục Kỹ thuật Phòng khám ({services.length})
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                Đã liên kết chuẩn BYT:{' '}
                {services.filter((s) => Boolean(s.standardTechnicalCode)).length}/{services.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void handleDownloadTemplate(
                    '/catalogs/services/import-template',
                    'Mau_Import_Danh_Muc_Ky_Thuat.xlsx',
                  )
                }
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Tải mẫu .xlsx
              </button>
              <button
                type="button"
                disabled={importingKind === 'services'}
                onClick={() => serviceFileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {importingKind === 'services' ? 'Đang import...' : 'Import Excel (.xlsx)'}
              </button>
              <button
                type="button"
                onClick={() => void handleAutoLinkServices()}
                className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <Sparkles className="h-3.5 w-3.5" /> Tự động liên kết chuẩn BYT
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateService}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
            >
              <h3 className="text-sm font-bold text-slate-900">
                Thêm Dịch vụ & Liên kết chuẩn BYT
              </h3>

              {/* Standard Technical Catalog Picker */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-teal-800">
                  Chọn từ Danh mục Kỹ thuật Chuẩn BYT (TT 23/2024)
                </label>
                <select
                  value={newService.standardTechnicalCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    const found = standardTechnicals.find((t) => t.code === code);
                    setNewService((prev) => ({
                      ...prev,
                      standardTechnicalCode: code,
                      nationalServiceCode: code,
                      ...(found
                        ? {
                            name: prev.name || found.name,
                            category: found.category,
                            unitPrice:
                              found.referencePrice && Number(found.referencePrice) > 0
                                ? String(Math.round(Number(found.referencePrice)))
                                : prev.unitPrice,
                          }
                        : {}),
                    }));
                  }}
                  className="w-full rounded-lg border border-teal-300 bg-teal-50/40 px-3 py-2 text-xs"
                >
                  <option value="">-- Chọn mã kỹ thuật chuẩn BYT (tùy chọn) --</option>
                  {standardTechnicals.map((t) => (
                    <option key={t.code} value={t.code}>
                      [{t.code}] {t.name} ({t.specialtyGroup})
                    </option>
                  ))}
                </select>
              </div>

              <input
                required
                placeholder="Mã dịch vụ nội bộ (VD: XN-HBA1C)"
                value={newService.code}
                onChange={(e) => setNewService({ ...newService, code: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
              />
              <input
                placeholder="Mã tương đương / Mã kỹ thuật BYT (VD: 23.0005)"
                value={newService.nationalServiceCode}
                onChange={(e) =>
                  setNewService({ ...newService, nationalServiceCode: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
              <input
                required
                placeholder="Tên dịch vụ *"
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
                <option value="OTHER">Khác (OTHER)</option>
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
                Thêm dịch vụ kỹ thuật
              </button>
            </form>

            <div className="space-y-3 lg:col-span-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  placeholder="Tìm theo mã DV, tên dịch vụ hoặc mã kỹ thuật chuẩn BYT..."
                  value={svcSearch}
                  onChange={(e) => setSvcSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Mã DV</th>
                      <th className="px-4 py-3">Tên dịch vụ</th>
                      <th className="px-4 py-3">Liên kết DMKT chuẩn BYT</th>
                      <th className="px-4 py-3 text-right">Đơn giá</th>
                      <th className="px-4 py-3 text-right">Sửa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {services.map((s) => (
                      <tr key={s.id} className={`align-top ${!s.isActive ? 'bg-slate-50/70 opacity-65' : ''}`}>
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-semibold">{s.code}</div>
                          <div className="text-[11px] text-slate-400">{s.category}</div>
                          {!s.isActive && (
                            <span className="mt-0.5 inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              Ngưng
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          <div className="text-slate-900">{s.name}</div>
                          <div className="text-xs text-slate-500">{s.defaultRoom?.name || ''}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {s.standardTechnical ? (
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {s.standardTechnical.code}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {s.standardTechnical.circularRef}
                                </span>
                              </div>
                              <div className="max-w-xs truncate text-[11px] text-slate-600">
                                {s.standardTechnical.name}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setLinkingService(s);
                                  setLinkModalQuery(s.name.slice(0, 20));
                                }}
                                className="text-[11px] font-medium text-teal-700 hover:underline"
                              >
                                Đổi liên kết
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setLinkingService(s);
                                setLinkModalQuery(s.name.slice(0, 20));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              <Link2 className="h-3.5 w-3.5" /> Liên kết chuẩn BYT
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-teal-700">
                          {Number(s.unitPrice).toLocaleString('vi-VN')} đ
                          <div className="text-[11px] font-normal text-slate-400">/{s.unit}</div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setEditingService(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800"
                          >
                            <Pencil className="h-3 w-3" /> Sửa / Giá
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Modal Quick Link Service -> Standard Technical Catalog */}
          {linkingService && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Liên kết Danh mục Kỹ thuật Chuẩn Bộ Y tế
                    </h3>
                    <p className="text-xs text-slate-600">
                      Dịch vụ: <strong>{linkingService.code}</strong> — {linkingService.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLinkingService(null)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3">
                  <input
                    placeholder="Nhập mã BYT (VD: 18.15, 22.120...) hoặc tên kỹ thuật chuẩn..."
                    value={linkModalQuery}
                    onChange={(e) => setLinkModalQuery(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                  {standardTechnicals
                    .filter((t) => {
                      const q = linkModalQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        t.code.toLowerCase().includes(q) ||
                        t.name.toLowerCase().includes(q) ||
                        t.specialtyGroup.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 40)
                    .map((t) => (
                      <div
                        key={t.code}
                        className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-teal-50/40"
                      >
                        <div className="text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-teal-700">{t.code}</span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              {t.specialtyGroup}
                            </span>
                            <span className="text-[10px] text-slate-400">{t.circularRef}</span>
                          </div>
                          <div className="mt-0.5 font-medium text-slate-900">{t.name}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleLinkServiceToStandard(linkingService.id, t.code)}
                          className="shrink-0 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          Chọn gắn mã
                        </button>
                      </div>
                    ))}
                </div>

                <div className="mt-3 flex justify-between">
                  {linkingService.standardTechnicalCode ? (
                    <button
                      type="button"
                      onClick={() => void handleLinkServiceToStandard(linkingService.id, null)}
                      className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Gỡ liên kết hiện tại
                    </button>
                  ) : (
                    <div />
                  )}
                  <button
                    type="button"
                    onClick={() => setLinkingService(null)}
                    className="rounded-lg border border-slate-300 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4B: STANDARD TECHNICAL CATALOG (DMKT CHUẨN BỘ Y TẾ) */}
      {activeTab === 'standard-technicals' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-5 w-5 text-teal-600" />
              <div className="text-sm font-bold text-slate-900">
                Danh mục Kỹ thuật Chuẩn Bộ Y tế — TT 43/2013 & TT 23/2024/TT-BYT (
                {standardTechnicals.length} mã)
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void handleDownloadTemplate(
                    '/catalogs/standard-technicals/import-template',
                    'Mau_DMKT_Chuan_BYT.xlsx',
                  )
                }
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Tải mẫu .xlsx
              </button>
              <button
                type="button"
                disabled={importingKind === 'std'}
                onClick={() => stdTechFileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {importingKind === 'std' ? 'Đang import...' : 'Import DMKT chuẩn (.xlsx)'}
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateStandardTechnical}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
            >
              <h3 className="text-sm font-bold text-slate-900">Thêm / Cập nhật Mã KT Chuẩn BYT</h3>
              <input
                required
                placeholder="Mã kỹ thuật chuẩn (VD: 18.15, 22.0001) *"
                value={newStdTech.code}
                onChange={(e) => setNewStdTech({ ...newStdTech, code: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
              />
              <input
                required
                placeholder="Tên kỹ thuật chuẩn theo Phụ lục BYT *"
                value={newStdTech.name}
                onChange={(e) => setNewStdTech({ ...newStdTech, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Chương / Chuyên khoa (VD: 23. Điện quang) *"
                value={newStdTech.specialtyGroup}
                onChange={(e) => setNewStdTech({ ...newStdTech, specialtyGroup: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newStdTech.category}
                  onChange={(e) =>
                    setNewStdTech({ ...newStdTech, category: e.target.value as ServiceCategory })
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="EXAMINATION">Khám bệnh</option>
                  <option value="LAB">Xét nghiệm</option>
                  <option value="IMAGING">CĐHA / Điện quang</option>
                  <option value="PROCEDURE">Thủ thuật</option>
                  <option value="OTHER">Khác</option>
                </select>
                <select
                  value={newStdTech.surgicalClass}
                  onChange={(e) => setNewStdTech({ ...newStdTech, surgicalClass: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="KPL">KPL (Không PL)</option>
                  <option value="L3">PTTT Loại 3</option>
                  <option value="L2">PTTT Loại 2</option>
                  <option value="L1">PTTT Loại 1</option>
                  <option value="DB">PTTT Đặc biệt</option>
                </select>
              </div>
              <input
                placeholder="Văn bản / Quyết định (VD: TT 23/2024/TT-BYT)"
                value={newStdTech.circularRef}
                onChange={(e) => setNewStdTech({ ...newStdTech, circularRef: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                placeholder="Giá tham chiếu BHYT/BYT (VNĐ)"
                value={newStdTech.referencePrice}
                onChange={(e) => setNewStdTech({ ...newStdTech, referencePrice: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-teal-600 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Lưu mã kỹ thuật chuẩn BYT
              </button>
            </form>

            <div className="space-y-3 lg:col-span-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  placeholder="Tìm mã kỹ thuật chuẩn (01.0001, 18.15, 22.120...), tên kỹ thuật, chuyên khoa..."
                  value={stdSearch}
                  onChange={(e) => setStdSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Mã KT BYT</th>
                      <th className="px-4 py-3">Tên kỹ thuật chuẩn</th>
                      <th className="px-4 py-3">Chương / Văn bản</th>
                      <th className="px-4 py-3 text-right">DV liên kết</th>
                      <th className="px-4 py-3 text-right">Sửa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {standardTechnicals.map((t) => (
                      <tr key={t.code} className={!t.isActive ? 'bg-slate-50/70 opacity-65' : ''}>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-teal-700">
                          {t.code}
                          {!t.isActive && (
                            <div className="mt-0.5 text-[10px] font-semibold text-slate-500">
                              Ngưng
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-900">
                          {t.name}
                          <div className="text-[11px] text-slate-500">
                            {t.category} · PTTT: {t.surgicalClass || 'KPL'}
                            {t.referencePrice
                              ? ` · Giá TC: ${Number(t.referencePrice).toLocaleString('vi-VN')} đ`
                              : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <div>{t.specialtyGroup}</div>
                          <div className="text-[11px] text-slate-400">{t.circularRef}</div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              (t._count?.services || 0) > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {t._count?.services || 0} DV
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setEditingStdTech(t)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800"
                          >
                            <Pencil className="h-3 w-3" /> Sửa
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MEDICINES */}
      {activeTab === 'medicines' && (
        <div className="space-y-4">
          {/* Toolbar Import Excel + MOH Compliance Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Pill className="h-5 w-5 text-teal-600" />
              <div className="text-sm font-bold text-slate-900">
                Danh mục Thuốc chuẩn Mã Dược Quốc gia ({medicines.length})
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                Đạt chuẩn BYT:{' '}
                {medicines.filter((m) => m.mohCodeCompliance?.valid !== false).length}/
                {medicines.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void handleDownloadTemplate(
                    '/catalogs/medicines/import-template',
                    'Mau_Import_Thuoc_Chuan_BYT.xlsx',
                  )
                }
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Tải mẫu .xlsx
              </button>
              <button
                type="button"
                disabled={importingKind === 'medicines'}
                onClick={() => medicineFileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {importingKind === 'medicines' ? 'Đang import...' : 'Import Excel Thuốc (.xlsx)'}
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-4">
              {/* Live Lookup from Cục Quản lý Dược Bộ Y tế */}
              <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
                <div className="text-xs font-bold text-teal-900">
                  Tra cứu trực tiếp Cổng Cục Quản lý Dược BYT
                </div>
                <div className="flex gap-2">
                  <input
                    placeholder="Nhập tên thuốc (VD: Medrol, Augmentin)..."
                    value={davQuery}
                    onChange={(e) => setDavQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLookupDav();
                      }
                    }}
                    className="flex-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={davLoading}
                    onClick={() => void handleLookupDav()}
                    className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                  >
                    {davLoading ? 'Đang tra...' : 'Tra Cổng'}
                  </button>
                </div>
                {davResults.length > 0 && (
                  <div className="max-h-48 divide-y divide-teal-100 overflow-y-auto rounded-lg border border-teal-200 bg-white text-xs">
                    {davResults.map((item, idx) => (
                      <button
                        key={`${item.soDangKy}-${idx}`}
                        type="button"
                        onClick={() => handleApplyDavItem(item)}
                        className="block w-full px-2.5 py-2 text-left hover:bg-teal-50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{item.tenThuoc}</span>
                          <span className="font-mono text-[11px] font-bold text-teal-700">
                            {item.soDangKy || item.soDangKyCu}
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {item.hoatChatChinh} · {item.hamLuong} · {item.congTySanXuat}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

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
                  placeholder="Số ĐKLH / Mã dược QG (VD: VD-28345-17 hoặc 893...) *"
                  value={newMedicine.nationalDrugCode}
                  onChange={(e) =>
                    setNewMedicine({ ...newMedicine, nationalDrugCode: e.target.value })
                  }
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
                  onChange={(e) =>
                    setNewMedicine({ ...newMedicine, activeIngredient: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Hàm lượng (500mg...)"
                    value={newMedicine.concentration}
                    onChange={(e) =>
                      setNewMedicine({ ...newMedicine, concentration: e.target.value })
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Đường dùng (Uống, Tiêm)"
                    value={newMedicine.route}
                    onChange={(e) => setNewMedicine({ ...newMedicine, route: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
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
                    onChange={(e) =>
                      setNewMedicine({ ...newMedicine, stockQuantity: e.target.value })
                    }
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
            </div>

            <div className="space-y-3 lg:col-span-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  placeholder="Tìm theo tên thuốc, hoạt chất, mã nội bộ hoặc số ĐKLH..."
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
                />
              </div>

              <div className="max-h-[680px] overflow-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Thuốc / Hoạt chất</th>
                      <th className="px-4 py-3">Mã dược QG (BYT)</th>
                      <th className="px-4 py-3">Loại</th>
                      <th className="px-4 py-3 text-right">Giá / Tồn</th>
                      <th className="px-4 py-3 text-right">Sửa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {medicines.map((m) => {
                      const validMoh = m.mohCodeCompliance?.valid !== false;
                      return (
                        <tr key={m.id} className={!m.isActive ? 'bg-slate-50/70 opacity-65' : ''}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-slate-400">
                                {m.internalCode}
                              </span>
                              <span className="font-semibold text-slate-900">{m.name}</span>
                              {!m.isActive && (
                                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  Ngưng
                                </span>
                              )}
                            </div>
                            <div className="max-w-md truncate text-xs text-slate-500">
                              {m.activeIngredient}
                              {m.concentration ? ` · ${m.concentration}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-mono text-xs font-semibold text-teal-700">
                              {m.nationalDrugCode}
                            </div>
                            {validMoh ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" /> Chuẩn BYT
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                                <AlertTriangle className="h-3 w-3" /> Chưa chuẩn hóa
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${DRUG_TYPE_BADGE[m.drugType]}`}
                            >
                              {m.drugType}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-xs">
                            <div className="font-semibold text-teal-700">
                              {Number(m.unitPrice).toLocaleString('vi-VN')} đ/{m.unit}
                            </div>
                            <div className="text-slate-500">Tồn: {m.stockQuantity}</div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setEditingMedicine(m)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800"
                            >
                              <Pencil className="h-3 w-3" /> Sửa / Giá
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5B: NATIONAL PRESCRIPTION SYNC (LIÊN THÔNG TẤT CẢ ĐƠN THUỐC QUỐC GIA) */}
      {activeTab === 'national-rx' && <NationalRxSyncTab onNotify={notify} />}

      {/* TAB 6: ICD-10 */}
      {activeTab === 'icd10' && (() => {
        const icdChapters = Array.from(
          new Set(icd10List.map((i) => i.chapter).filter((c): c is string => Boolean(c))),
        );
        const filteredIcdList = icdChapterFilter
          ? icd10List.filter((i) => i.chapter === icdChapterFilter)
          : icd10List;
        return (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateIcd10}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 self-start"
          >
            <h3 className="text-sm font-bold text-slate-900">Thêm / Cập nhật mã ICD-10</h3>
            <input
              required
              placeholder="Mã ICD-10 (VD: H52.1, H25.9)"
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
              placeholder="Nhóm / Chương bệnh (VD: H49-H52: Bệnh cơ vận nhãn, điều tiết và khúc xạ)"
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
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  placeholder="Tra cứu mã H00–H59 (VD: H52.1, H10.1, đục thủy tinh thể, glôcôm)..."
                  value={icdSearch}
                  onChange={(e) => setIcdSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
                />
              </div>
              <select
                value={icdChapterFilter}
                onChange={(e) => setIcdChapterFilter(e.target.value)}
                aria-label="Lọc theo nhóm bệnh ICD-10"
                className="max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
              >
                <option value="">Tất cả nhóm bệnh ({icd10List.length} mã)</option>
                {icdChapters.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Hiển thị <strong className="text-slate-800">{filteredIcdList.length}</strong> mã ICD-10
                (Chương VII H00–H59 chuẩn Bộ Y tế / icd10.kcb.vn)
              </span>
            </div>

            <div className="max-h-[65vh] overflow-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="w-24 px-4 py-3">Mã ICD-10</th>
                    <th className="px-4 py-3">Tên bệnh (Tiếng Việt / Tiếng Anh)</th>
                    <th className="px-4 py-3">Nhóm bệnh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredIcdList.map((item) => (
                    <tr key={item.code} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-xs font-bold text-teal-700">
                        {item.code}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{item.nameVi}</div>
                        {item.nameEn && (
                          <div className="text-xs text-slate-400">{item.nameEn}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{item.chapter || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        );
      })()}
      {/* Edit Modals: Phân quyền RBAC, Phòng khám/CLS, Bác sĩ, Dịch vụ, DMKT chuẩn BYT & Thuốc */}
      {editingUser && (
        <EditUserRbacModal
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onSaved={() => void loadTabData('users')}
          onNotify={notify}
        />
      )}
      {editingRoom && (
        <EditRoomModal
          room={editingRoom}
          onClose={() => setEditingRoom(null)}
          onSaved={() => void loadTabData('doctors')}
          onNotify={notify}
        />
      )}
      {editingDoctor && (
        <EditDoctorModal
          doctor={editingDoctor}
          rooms={rooms}
          doctorUsers={users}
          onClose={() => setEditingDoctor(null)}
          onSaved={() => void loadTabData('doctors')}
          onNotify={notify}
        />
      )}
      {editingService && (
        <EditServiceModal
          service={editingService}
          rooms={rooms}
          standardTechnicals={standardTechnicals}
          onClose={() => setEditingService(null)}
          onSaved={() => void loadTabData('services')}
          onNotify={notify}
        />
      )}
      {editingStdTech && (
        <EditStandardTechnicalModal
          item={editingStdTech}
          onClose={() => setEditingStdTech(null)}
          onSaved={() => void loadTabData('standard-technicals')}
          onNotify={notify}
        />
      )}
      {editingMedicine && (
        <EditMedicineModal
          medicine={editingMedicine}
          onClose={() => setEditingMedicine(null)}
          onSaved={() => void loadTabData('medicines')}
          onNotify={notify}
        />
      )}
    </AppShell>
  );
}
