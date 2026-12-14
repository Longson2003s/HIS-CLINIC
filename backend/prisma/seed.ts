import * as path from 'path';
import * as XLSX from 'xlsx';
import {
  PrismaClient,
  UserRole,
  RoomType,
  ServiceCategory,
  DrugType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { encryptSecret } from '../src/common/utils/crypto.util';
import {
  normalizeVietnameseKey,
  validateVietnamNationalDrugCode,
} from '../src/common/utils/moh-standards.util';

const prisma = new PrismaClient();

const DATA_DIR = path.join(__dirname, 'data');
const SERVICES_XLSX_PATH = path.join(DATA_DIR, 'DMKT_PKNOI_CHUAN_BYT.xlsx');
const MEDICINES_XLSX_PATH = path.join(
  DATA_DIR,
  'Danhmucthuocnam2026_phongkhamnoi_CHUAN_BYT.xlsx',
);

function readExcelRows(filePath: string): Record<string, unknown>[] {
  const wb = XLSX.readFile(filePath);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
}

function parseNumber(raw: unknown, fallback = 0): number {
  const str = String(raw ?? '').trim();
  if (!str) return fallback;
  const cleaned = str.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return fallback;
  if (/^\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
    return Number(cleaned.replace(/[.,]/g, ''));
  }
  const num = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function parseBoolean(raw: unknown, fallback = true): boolean {
  const str = String(raw ?? '').trim();
  if (!str) return fallback;
  const n = normalizeVietnameseKey(str);
  if (['0', 'false', 'khong', 'no', 'ngung', 'khoa', 'inactive'].includes(n)) return false;
  if (['1', 'true', 'co', 'yes', 'hoat dong', 'active'].includes(n)) return true;
  return fallback;
}

function normalizeTechnicalCode(raw: unknown): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const first = trimmed.split(/[;,]/)[0].trim().toUpperCase();
  if (/^\d{5}$/.test(first)) {
    return `${first.slice(0, 2)}.${first.slice(2)}`;
  }
  return first;
}

function inferServiceCategory(rawCategory: string, chapterOrName: string): ServiceCategory {
  if (rawCategory) {
    const upper = rawCategory.trim().toUpperCase();
    if (upper === 'EXAMINATION' || upper === 'KHAM' || upper === 'KHAM BENH') {
      return ServiceCategory.EXAMINATION;
    }
    if (upper === 'LAB' || upper === 'XN' || upper === 'XET NGHIEM') {
      return ServiceCategory.LAB;
    }
    if (upper === 'IMAGING' || upper === 'CDHA' || upper === 'CHAN DOAN HINH ANH') {
      return ServiceCategory.IMAGING;
    }
    if (upper === 'PROCEDURE' || upper === 'TT' || upper === 'PTTT' || upper === 'THU THUAT') {
      return ServiceCategory.PROCEDURE;
    }
    if (upper === 'OTHER' || upper === 'KHAC') {
      return ServiceCategory.OTHER;
    }
  }

  const combined = normalizeVietnameseKey(`${rawCategory} ${chapterOrName}`);
  if (combined.includes('kham ')) return ServiceCategory.EXAMINATION;
  if (
    combined.includes('huyet hoc') ||
    combined.includes('hoa sinh') ||
    combined.includes('sinh hoa') ||
    combined.includes('vi sinh') ||
    combined.includes('mien dich') ||
    combined.includes('xet nghiem') ||
    combined.includes('test nhanh') ||
    combined.includes('dinh luong') ||
    combined.includes('te bao mau') ||
    combined.includes('glucose') ||
    combined.includes('hbs') ||
    combined.includes('hcv')
  ) {
    return ServiceCategory.LAB;
  }
  if (
    combined.includes('dien quang') ||
    combined.includes('sieu am') ||
    combined.includes('x quang') ||
    combined.includes('xquang') ||
    combined.includes('ct ') ||
    combined.includes('mri') ||
    combined.includes('dien tim') ||
    combined.includes('ecg') ||
    combined.includes('chan doan hinh anh')
  ) {
    return ServiceCategory.IMAGING;
  }
  if (
    combined.includes('thu thuat') ||
    combined.includes('ky thuat chung') ||
    combined.includes('tiem') ||
    combined.includes('truyen') ||
    combined.includes('khi dung') ||
    combined.includes('noi soi') ||
    combined.includes('canuyn') ||
    combined.includes('bop bong') ||
    combined.includes('ho hap') ||
    combined.includes('tuan hoan') ||
    combined.includes('hoi phuc nhip')
  ) {
    return ServiceCategory.PROCEDURE;
  }
  return ServiceCategory.OTHER;
}

function parseDrugType(rawType: string, nameOrActive = ''): DrugType {
  const n = normalizeVietnameseKey(rawType);
  const upper = rawType.trim().toUpperCase();
  if (upper === 'NARCOTIC' || n.includes('gay nghien') || n === 'n') {
    return DrugType.NARCOTIC;
  }
  if (upper === 'PSYCHOTROPIC' || n.includes('huong than') || n === 'h') {
    return DrugType.PSYCHOTROPIC;
  }
  if (upper === 'ANTIBIOTIC' || n.includes('khang sinh')) {
    return DrugType.ANTIBIOTIC;
  }
  if (upper === 'NORMAL' || n.includes('thong thuong') || n.includes('thuong') || n === 'c') {
    return DrugType.NORMAL;
  }
  const ingNorm = normalizeVietnameseKey(nameOrActive);
  if (['morphin', 'fentanyl', 'pethidin', 'methadon', 'codein'].some((k) => ingNorm.includes(k))) {
    return DrugType.NARCOTIC;
  }
  if (
    [
      'diazepam',
      'midazolam',
      'alprazolam',
      'zolpidem',
      'phenobarbital',
      'clonazepam',
      'lorazepam',
      'bromazepam',
    ].some((k) => ingNorm.includes(k))
  ) {
    return DrugType.PSYCHOTROPIC;
  }
  return DrugType.NORMAL;
}

async function main() {
  console.log('Seeding Phòng Khám Nội Tổng Hợp Muống Biển (BS. Bùi Ánh) database...');

  const defaultPasswordHash = await bcrypt.hash('HisClinic@123', 10);

  // 1. Clinic Config (Mã CSKCB 5 ký tự chuẩn BYT — Phòng Khám Nội Tổng Hợp Muống Biển)
  const muongBienPayload = {
    maCskcb: '79EWP',
    clinicName: 'PHÒNG KHÁM NỘI TỔNG HỢP (THUỘC CÔNG TY TNHH MUỐNG BIỂN)',
    healthDepartment: 'Sở Y tế TP. Hồ Chí Minh',
    organizationForm: 'Phòng khám Nội tổng hợp',
    province: 'Thành phố Hồ Chí Minh',
    ward: 'Phường Thạnh Lộc, Quận 12',
    address:
      '359/10 Quốc lộ 1A, Khu phố 3B, Phường Thạnh Lộc, Quận 12, Thành phố Hồ Chí Minh, Việt Nam',
    phone: '0908002651',
    secondaryPhone: '0917078142',
    email: 'lienhe@muongbien.vn',
    contactEmailPortal: 'longson20062003@gmail.com',
    website: 'muongbien.vn',
    taxCode: '0316251352',
    businessLicenseDate: '28/04/2020 (Thay đổi lần 1: 14/02/2023)',
    insuranceCode: 'EWP',
    operatingLicenseNo: '10300/HCM-GPHĐ',
    operatingLicenseDate: '29/03/2024',
    operatingLicenseIssuer: 'Sở Y tế TP. Hồ Chí Minh',
    representativeName: 'Bác sĩ Bùi Ánh',
    representativeCccd: '045070004400',
    representativeCchnNo: '001427/BTH-CCHN',
    representativeCchnDate: '07/04/2014',
    representativeCchnIssuer: 'Sở Y tế tỉnh Bình Thuận',
    workingHours: 'Thứ 2 đến Thứ 7: 17:00 - 21:00; Chủ nhật: 07:00 - 21:00',
    professionalScope:
      'Thực hiện kỹ thuật chuyên môn được Giám đốc Sở Y tế phê duyệt ban hành kèm theo Giấy phép hoạt động (Nội tổng hợp & Nội tim mạch)',
    invoiceEntityName: 'CÔNG TY TNHH MUỐNG BIỂN',
    invoiceAddress:
      '359/10 Quốc lộ 1A, Khu phố 3B, Phường Thạnh Lộc, Quận 12, Thành phố Hồ Chí Minh, Việt Nam',
    apiEndpoint: process.env.NATIONAL_RX_API_BASE_URL || 'https://donthuocquocgia.vn/api/v1',
    clinicToken: encryptSecret(process.env.SEED_CLINIC_TOKEN || 'CHANGE_ME_CLINIC_TOKEN'),
    requireExamPaymentBeforeConsult: true,
    enableNationalPrescriptionSync: true,
    vietqrBankBin: '970436',
    vietqrAccountNo: '0071001234567',
    vietqrAccountName: 'CONG TY TNHH MUONG BIEN',
    printFormTemplates: {
      header: {
        logoUrl: '',
        logoBadgeTop: 'PK NỘI',
        logoBadgeBottom: 'MUỐNG BIỂN',
        phoneLabel: 'ĐT',
        hotlineLabel: 'Hotline',
        workingHoursPrefix: 'Giờ làm việc:',
        showWebsite: true,
        showWorkingHours: true,
      },
    },
    isActive: true,
  };

  await prisma.clinicConfig.updateMany({
    where: { maCskcb: { not: '79EWP' } },
    data: { isActive: false },
  });

  await prisma.clinicConfig.upsert({
    where: { maCskcb: '79EWP' },
    update: muongBienPayload,
    create: muongBienPayload,
  });

  // 2. Rooms (Phòng khám Nội tổng hợp, Nhi, Xét nghiệm, CĐHA & Thủ thuật)
  const roomNoi = await prisma.room.upsert({
    where: { code: 'PK-NOI-01' },
    update: {
      name: 'Phòng Khám Nội Tổng Quát 01',
      department: 'Nội khoa',
      roomType: RoomType.CONSULTATION,
      isActive: true,
    },
    create: {
      code: 'PK-NOI-01',
      name: 'Phòng Khám Nội Tổng Quát 01',
      department: 'Nội khoa',
      roomType: RoomType.CONSULTATION,
    },
  });

  const roomNhi = await prisma.room.upsert({
    where: { code: 'PK-NHI-01' },
    update: {
      name: 'Phòng Khám Nhi 01',
      department: 'Nhi khoa',
      roomType: RoomType.CONSULTATION,
      isActive: true,
    },
    create: {
      code: 'PK-NHI-01',
      name: 'Phòng Khám Nhi 01',
      department: 'Nhi khoa',
      roomType: RoomType.CONSULTATION,
    },
  });

  const roomLab = await prisma.room.upsert({
    where: { code: 'CLS-XN-01' },
    update: {
      name: 'Phòng Xét Nghiệm Huyết Học - Sinh Hóa',
      department: 'Xét nghiệm',
      roomType: RoomType.LAB,
      isActive: true,
    },
    create: {
      code: 'CLS-XN-01',
      name: 'Phòng Xét Nghiệm Huyết Học - Sinh Hóa',
      department: 'Xét nghiệm',
      roomType: RoomType.LAB,
    },
  });

  const roomImaging = await prisma.room.upsert({
    where: { code: 'CLS-SA-01' },
    update: {
      name: 'Phòng Siêu Âm & Điện Tim - CĐHA',
      department: 'Chẩn đoán hình ảnh',
      roomType: RoomType.IMAGING,
      isActive: true,
    },
    create: {
      code: 'CLS-SA-01',
      name: 'Phòng Siêu Âm & Điện Tim - CĐHA',
      department: 'Chẩn đoán hình ảnh',
      roomType: RoomType.IMAGING,
    },
  });

  const roomProcedure = await prisma.room.upsert({
    where: { code: 'TT-NOI-01' },
    update: {
      name: 'Phòng Thủ Thuật Nội Khoa',
      department: 'Thủ thuật Nội khoa',
      roomType: RoomType.PROCEDURE,
      isActive: true,
    },
    create: {
      code: 'TT-NOI-01',
      name: 'Phòng Thủ Thuật Nội Khoa',
      department: 'Thủ thuật Nội khoa',
      roomType: RoomType.PROCEDURE,
    },
  });

  // 3. RBAC Users
  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@hisclinic.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'Quản trị viên Hệ thống',
      phone: '0901000001',
      role: UserRole.ADMIN,
      roles: [UserRole.ADMIN],
    },
  });

  await prisma.user.upsert({
    where: { username: 'reception01' },
    update: {},
    create: {
      username: 'reception01',
      email: 'reception01@hisclinic.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'Trần Thị Thu Hà (Lễ tân)',
      phone: '0901000002',
      role: UserRole.RECEPTIONIST,
      roles: [UserRole.RECEPTIONIST],
    },
  });

  await prisma.user.upsert({
    where: { username: 'cashier01' },
    update: {},
    create: {
      username: 'cashier01',
      email: 'cashier01@hisclinic.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'Lê Hoàng Nam (Thu ngân)',
      phone: '0901000003',
      role: UserRole.CASHIER,
      roles: [UserRole.CASHIER],
    },
  });

  const doctorUserBuiAnh = await prisma.user.upsert({
    where: { username: 'bs.buianh' },
    update: {
      fullName: 'BS. Bùi Ánh',
      phone: '0908002651',
      email: 'lienhe@muongbien.vn',
      isActive: true,
    },
    create: {
      username: 'bs.buianh',
      email: 'lienhe@muongbien.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'BS. Bùi Ánh',
      phone: '0908002651',
      role: UserRole.DOCTOR,
      roles: [UserRole.DOCTOR],
    },
  });

  const doctorUser1 = await prisma.user.upsert({
    where: { username: 'bs.quan' },
    update: {},
    create: {
      username: 'bs.quan',
      email: 'bs.quan@hisclinic.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'BS.CKII Nguyễn Minh Quân',
      phone: '0901000004',
      role: UserRole.DOCTOR,
      roles: [UserRole.DOCTOR],
    },
  });

  const doctorUser2 = await prisma.user.upsert({
    where: { username: 'bs.lan' },
    update: {},
    create: {
      username: 'bs.lan',
      email: 'bs.lan@hisclinic.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'ThS.BS Phạm Ngọc Lan',
      phone: '0901000005',
      role: UserRole.DOCTOR,
      roles: [UserRole.DOCTOR],
    },
  });

  // 4. Doctors (BS. Bùi Ánh + bác sĩ Nội / Nhi với mã liên thông BYT)
  await prisma.doctor.upsert({
    where: { maLienThongBacSi: '001427BTHCCHN' },
    update: {
      userId: doctorUserBuiAnh.id,
      fullName: 'BS. Bùi Ánh',
      dob: '15/04/1970',
      cccd: '045070004400',
      specialty: 'Nội tổng hợp - Nội tim mạch',
      licenseNumber: '001427/BTH-CCHN',
      licenseIssueDate: '07/04/2014',
      licenseIssuer: 'Sở Y tế tỉnh Bình Thuận',
      scopeAdjustmentDecision:
        'QĐ số 1236/QĐ-SYT ngày 03/08/2026 (SYT tỉnh Lâm Đồng): Bổ sung chuyên khoa Nội tim mạch',
      doctorToken: encryptSecret(process.env.SEED_DOCTOR_TOKEN || 'CHANGE_ME_DOCTOR_TOKEN'),
      defaultRoomId: roomNoi.id,
      isActive: true,
    },
    create: {
      userId: doctorUserBuiAnh.id,
      fullName: 'BS. Bùi Ánh',
      dob: '15/04/1970',
      cccd: '045070004400',
      specialty: 'Nội tổng hợp - Nội tim mạch',
      licenseNumber: '001427/BTH-CCHN',
      licenseIssueDate: '07/04/2014',
      licenseIssuer: 'Sở Y tế tỉnh Bình Thuận',
      scopeAdjustmentDecision:
        'QĐ số 1236/QĐ-SYT ngày 03/08/2026 (SYT tỉnh Lâm Đồng): Bổ sung chuyên khoa Nội tim mạch',
      maLienThongBacSi: '001427BTHCCHN',
      doctorToken: encryptSecret(process.env.SEED_DOCTOR_TOKEN || 'CHANGE_ME_DOCTOR_TOKEN'),
      defaultRoomId: roomNoi.id,
    },
  });

  await prisma.doctor.upsert({
    where: { maLienThongBacSi: '79001BS0001' },
    update: {
      userId: doctorUser1.id,
      defaultRoomId: roomNoi.id,
      isActive: true,
    },
    create: {
      userId: doctorUser1.id,
      fullName: 'BS.CKII Nguyễn Minh Quân',
      specialty: 'Nội tổng quát',
      licenseNumber: '001234/HCM-CCHN',
      maLienThongBacSi: '79001BS0001',
      doctorToken: encryptSecret('DEMO_DOCTOR_TOKEN_BS0001'),
      defaultRoomId: roomNoi.id,
    },
  });

  await prisma.doctor.upsert({
    where: { maLienThongBacSi: '79001BS0002' },
    update: {
      userId: doctorUser2.id,
      defaultRoomId: roomNhi.id,
      isActive: true,
    },
    create: {
      userId: doctorUser2.id,
      fullName: 'ThS.BS Phạm Ngọc Lan',
      specialty: 'Nhi khoa',
      licenseNumber: '005678/HCM-CCHN',
      maLienThongBacSi: '79001BS0002',
      doctorToken: encryptSecret('DEMO_DOCTOR_TOKEN_BS0002'),
      defaultRoomId: roomNhi.id,
    },
  });

  // Ẩn bác sĩ chuyên khoa Mắt cũ nếu có trong DB
  await prisma.doctor.updateMany({
    where: { maLienThongBacSi: { in: ['79EYEBS0001', '79EYEBS0002'] } },
    data: { isActive: false },
  });

  // 5. ICD-10 Nội tổng hợp & Nội tim mạch
  const internalIcd10 = [
    { code: 'J06.9', nameVi: 'Nhiễm trùng đường hô hấp trên cấp, không đặc hiệu', chapter: 'Bệnh hệ hô hấp' },
    { code: 'J02.9', nameVi: 'Viêm họng cấp, không đặc hiệu', chapter: 'Bệnh hệ hô hấp' },
    { code: 'J20.9', nameVi: 'Viêm phế quản cấp, không đặc hiệu', chapter: 'Bệnh hệ hô hấp' },
    { code: 'J45.9', nameVi: 'Hen phế quản, không đặc hiệu', chapter: 'Bệnh hệ hô hấp' },
    { code: 'I10', nameVi: 'Bệnh tăng huyết áp vô căn (nguyên phát)', chapter: 'Bệnh hệ tuần hoàn' },
    { code: 'I20.9', nameVi: 'Cơn đau thắt ngực, không đặc hiệu', chapter: 'Bệnh hệ tuần hoàn' },
    { code: 'I25.9', nameVi: 'Bệnh tim thiếu máu cục bộ mạn tính, không đặc hiệu', chapter: 'Bệnh hệ tuần hoàn' },
    { code: 'I48', nameVi: 'Rung nhĩ và cuồng động nhĩ', chapter: 'Bệnh hệ tuần hoàn' },
    { code: 'I50.9', nameVi: 'Suy tim, không đặc hiệu', chapter: 'Bệnh hệ tuần hoàn' },
    { code: 'E11.9', nameVi: 'Đái tháo đường không phụ thuộc insulin, chưa có biến chứng', chapter: 'Bệnh nội tiết' },
    { code: 'E78.5', nameVi: 'Tăng lipid máu, không đặc hiệu', chapter: 'Bệnh nội tiết' },
    { code: 'K21.9', nameVi: 'Bệnh trào ngược dạ dày - thực quản không có viêm thực quản', chapter: 'Bệnh hệ tiêu hóa' },
    { code: 'K29.7', nameVi: 'Viêm dạ dày, không đặc hiệu', chapter: 'Bệnh hệ tiêu hóa' },
    { code: 'A09', nameVi: 'Tiêu chảy và viêm dạ dày ruột do nguyên nhân nhiễm khuẩn', chapter: 'Bệnh nhiễm trùng' },
    { code: 'R50.9', nameVi: 'Sốt, không đặc hiệu', chapter: 'Triệu chứng lâm sàng' },
    { code: 'G47.0', nameVi: 'Rối loạn giấc ngủ (Mất ngủ)', chapter: 'Bệnh hệ thần kinh' },
  ];

  for (const icd of internalIcd10) {
    await prisma.icd10Catalog.upsert({
      where: { code: icd.code },
      update: { nameVi: icd.nameVi, chapter: icd.chapter, isActive: true },
      create: icd,
    });
  }

  // 6. Danh mục kỹ thuật chuẩn Bộ Y tế (TT 43/2013, TT 21/2017, TT 23/2024/TT-BYT)
  const standardTechnicals = [
    // Khám bệnh
    { code: '01.0001', name: 'Khám bệnh (Phòng khám đa khoa / Nội tổng quát)', specialtyGroup: 'Khám bệnh', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },
    { code: '01.0002', name: 'Khám chuyên khoa Nhi', specialtyGroup: 'Khám bệnh', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },
    { code: '01.0003', name: 'Khám chuyên khoa Tai Mũi Họng', specialtyGroup: 'Khám bệnh', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },
    { code: '01.0004', name: 'Khám chuyên khoa Tim mạch', specialtyGroup: 'Khám bệnh', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },
    { code: '01.0005', name: 'Khám chuyên khoa Sản phụ khoa', specialtyGroup: 'Khám bệnh', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },
    { code: '01.0006', name: 'Khám chuyên khoa Da liễu', specialtyGroup: 'Khám bệnh', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },
    { code: '01.0007', name: 'Khám chuyên khoa Mắt', specialtyGroup: 'Khám bệnh', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },
    { code: '01.0008', name: 'Khám chuyên khoa Răng Hàm Mặt', specialtyGroup: 'Khám bệnh', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },

    // Xét nghiệm Huyết học - Sinh hóa - Miễn dịch - Vi sinh
    { code: '22.0001', name: 'Tổng phân tích tế bào máu ngoại vi (bằng máy đếm laser)', specialtyGroup: 'Huyết học - Truyền máu', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 44700 },
    { code: '22.0014', name: 'Định lượng nhóm máu hệ ABO, Rh(D)', specialtyGroup: 'Huyết học - Truyền máu', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 52000 },
    { code: '22.0028', name: 'Thời gian Prothrombin (PT / INR) bằng máy tự động', specialtyGroup: 'Huyết học - Truyền máu', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 48000 },
    { code: '23.0001', name: 'Định lượng Glucose máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 24200 },
    { code: '23.0005', name: 'Định lượng HbA1c máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 103000 },
    { code: '23.0011', name: 'Định lượng Ure máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 24200 },
    { code: '23.0012', name: 'Định lượng Creatinin máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 24200 },
    { code: '23.0018', name: 'Định lượng Acid Uric máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 27400 },
    { code: '23.0021', name: 'Đo hoạt độ AST (GOT) máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 24200 },
    { code: '23.0022', name: 'Đo hoạt độ ALT (GPT) máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 24200 },
    { code: '23.0023', name: 'Đo hoạt độ GGT máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 24200 },
    { code: '23.0031', name: 'Định lượng Cholesterol toàn phần', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 27400 },
    { code: '23.0032', name: 'Định lượng Triglycerid máu', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 27400 },
    { code: '23.0033', name: 'Định lượng HDL-Cholesterol', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 32500 },
    { code: '23.0034', name: 'Định lượng LDL-Cholesterol', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 32500 },
    { code: '23.0045', name: 'Định lượng CRP (C-Reactive Protein) định lượng', specialtyGroup: 'Hóa sinh - Miễn dịch', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 68000 },
    { code: '23.0052', name: 'Tổng phân tích nước tiểu (bằng máy tự động 10 thông số)', specialtyGroup: 'Hóa sinh', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 31000 },
    { code: '24.0012', name: 'HBsAg miễn dịch tự động (Viêm gan B)', specialtyGroup: 'Vi sinh - Miễn dịch', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 82000 },
    { code: '24.0018', name: 'Test nhanh kháng nguyên cúm A/B', specialtyGroup: 'Vi sinh - Miễn dịch', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 120000 },
    { code: '24.0025', name: 'Test nhanh sốt xuất huyết Dengue NS1Ag', specialtyGroup: 'Vi sinh - Miễn dịch', category: ServiceCategory.LAB, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 115000 },

    // Chẩn đoán hình ảnh & Thăm dò chức năng
    { code: '18.0001', name: 'Siêu âm ổ bụng tổng quát', specialtyGroup: 'Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 49300 },
    { code: '18.0005', name: 'Siêu âm tuyến giáp', specialtyGroup: 'Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 49300 },
    { code: '18.0012', name: 'Siêu âm Doppler tim, van tim', specialtyGroup: 'Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 222000 },
    { code: '18.0024', name: 'Chụp X-quang ngực thẳng kỹ thuật số', specialtyGroup: 'Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 69000 },
    { code: '18.0031', name: 'Chụp X-quang cột sống thắt lưng thẳng nghiêng kỹ thuật số', specialtyGroup: 'Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 108000 },
    { code: '18.0045', name: 'Chụp CLVT (CT Scanner) sọ não không tiêm thuốc cản quang', specialtyGroup: 'Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 536000 },
    { code: '19.0001', name: 'Ghi điện tim thường (ECG 12 chuyển đạo)', specialtyGroup: 'Thăm dò chức năng', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 46500 },
    { code: '19.0015', name: 'Nội soi Tai Mũi Họng ống cứng', specialtyGroup: 'Thăm dò chức năng', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 112000 },
    { code: '19.0022', name: 'Nội soi thực quản - dạ dày - tá tràng không sinh thiết', specialtyGroup: 'Thăm dò chức năng', category: ServiceCategory.PROCEDURE, surgicalClass: 'L2', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 244000 },

    // Thủ thuật ngoại trú
    { code: '10.0008', name: 'Khí dung thuốc giãn phế quản / kháng viêm', specialtyGroup: 'Thủ thuật - Hô hấp', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 38000 },
    { code: '10.0015', name: 'Rửa vết thương, thay băng vết thương < 15cm', specialtyGroup: 'Thủ thuật - Ngoại khoa', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 55000 },
    { code: '10.0022', name: 'Khâu vết thương phần mềm nông < 5cm', specialtyGroup: 'Thủ thuật - Ngoại khoa', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 165000 },
    { code: '10.0030', name: 'Lấy dị vật tai / mũi / họng dưới nội soi', specialtyGroup: 'Thủ thuật - Tai Mũi Họng', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 145000 },
  ];

  for (const tech of standardTechnicals) {
    await prisma.standardTechnicalCatalog.upsert({
      where: { code: tech.code },
      update: {
        name: tech.name,
        specialtyGroup: tech.specialtyGroup,
        category: tech.category,
        surgicalClass: tech.surgicalClass,
        circularRef: tech.circularRef,
        referencePrice: tech.referencePrice,
        isActive: true,
      },
      create: tech,
    });
  }

  // 7. Danh mục khám & dịch vụ Phòng khám Nội tổng hợp Muống Biển (từ DMKT_PKNOI_CHUAN_BYT.xlsx)
  const defaultRoomByCategory: Record<ServiceCategory, string> = {
    [ServiceCategory.EXAMINATION]: roomNoi.id,
    [ServiceCategory.LAB]: roomLab.id,
    [ServiceCategory.IMAGING]: roomImaging.id,
    [ServiceCategory.PROCEDURE]: roomProcedure.id,
    [ServiceCategory.OTHER]: roomNoi.id,
  };

  const serviceRows = readExcelRows(SERVICES_XLSX_PATH);
  const officialServiceCodes = new Set<string>();
  let seededServicesCount = 0;

  for (let i = 0; i < serviceRows.length; i++) {
    const row = serviceRows[i];
    const name = String(row.ten_dich_vu ?? '').replace(/\s+/g, ' ').trim();
    if (!name) continue;

    const code = String(row.ma_dv ?? '').trim().toUpperCase().slice(0, 50);
    if (!code) continue;

    const rawChapter = String(row.ten_chuong ?? '').trim();
    const rawCategory = String(row.nhom_dich_vu ?? '').trim();
    const rawDecision = String(row.quyet_dinh_phe_duyet ?? '').trim() || 'TT 23/2024/TT-BYT';
    const unit = String(row.don_vi ?? '').trim() || 'Lần';
    const unitPrice = parseNumber(row.don_gia, 0);
    const isActive = parseBoolean(row.dang_hoat_dong, true);
    const category = inferServiceCategory(rawCategory, `${rawChapter} ${name}`);
    const bytCode = normalizeTechnicalCode(row.ma_ky_thuat_byt);

    if (bytCode) {
      await prisma.standardTechnicalCatalog.upsert({
        where: { code: bytCode },
        update: {
          ...(rawChapter ? { specialtyGroup: rawChapter.slice(0, 150) } : {}),
          circularRef: rawDecision.slice(0, 100),
          isActive: true,
        },
        create: {
          code: bytCode.slice(0, 50),
          name: name.slice(0, 300),
          specialtyGroup: (rawChapter || 'Kỹ thuật chuyên môn').slice(0, 150),
          category,
          surgicalClass: category === ServiceCategory.PROCEDURE ? 'L3' : 'KPL',
          circularRef: rawDecision.slice(0, 100),
          referencePrice: unitPrice > 0 ? unitPrice : null,
        },
      });
    }

    const defaultRoomId = defaultRoomByCategory[category] ?? roomNoi.id;

    await prisma.service.upsert({
      where: { code },
      update: {
        name: name.slice(0, 255),
        category,
        unit: unit.slice(0, 50),
        unitPrice,
        nationalServiceCode: bytCode || null,
        standardTechnicalCode: bytCode || null,
        defaultRoomId,
        isActive,
      },
      create: {
        code,
        name: name.slice(0, 255),
        category,
        unit: unit.slice(0, 50),
        unitPrice,
        nationalServiceCode: bytCode || null,
        standardTechnicalCode: bytCode || null,
        defaultRoomId,
        isActive,
      },
    });

    officialServiceCodes.add(code);
    seededServicesCount++;
  }

  // Xóa (nếu chưa có chỉ định) hoặc ẩn các dịch vụ ngoài danh mục Muống Biển (VD: dịch vụ Mắt cũ)
  const existingServices = await prisma.service.findMany({
    include: { _count: { select: { serviceOrders: true } } },
  });
  for (const oldSvc of existingServices) {
    if (!officialServiceCodes.has(oldSvc.code)) {
      if (oldSvc._count.serviceOrders === 0) {
        await prisma.service.delete({ where: { id: oldSvc.id } });
      } else {
        await prisma.service.update({ where: { id: oldSvc.id }, data: { isActive: false } });
      }
    }
  }

  // Dọn / ẩn các phòng chuyên khoa Mắt cũ (nếu DB trước đó từng seed Dr. Thoại)
  const muongBienRoomCodes = new Set([
    'PK-NOI-01',
    'PK-NHI-01',
    'CLS-XN-01',
    'CLS-SA-01',
    'TT-NOI-01',
  ]);
  const existingRooms = await prisma.room.findMany({
    include: {
      _count: { select: { visits: true, doctors: true, defaultServices: true, assignedOrders: true } },
    },
  });
  for (const oldRoom of existingRooms) {
    if (!muongBienRoomCodes.has(oldRoom.code)) {
      const refs =
        oldRoom._count.visits +
        oldRoom._count.doctors +
        oldRoom._count.defaultServices +
        oldRoom._count.assignedOrders;
      if (refs === 0) {
        await prisma.room.delete({ where: { id: oldRoom.id } });
      } else {
        await prisma.room.update({ where: { id: oldRoom.id }, data: { isActive: false } });
      }
    }
  }

  // 8. Danh mục thuốc năm 2026 chuẩn BYT — Phòng khám Nội tổng hợp Muống Biển
  const medicineRows = readExcelRows(MEDICINES_XLSX_PATH);
  const officialMedCodes = new Set<string>();
  let seededMedicinesCount = 0;

  for (let i = 0; i < medicineRows.length; i++) {
    const row = medicineRows[i];
    const name = String(row.ten_thuoc ?? '').replace(/\s+/g, ' ').trim();
    const rawInternalCode = String(row.ma_noi_bo ?? '').trim();
    if (!name && !rawInternalCode) continue;

    const internalCode = (rawInternalCode || `THUOC-${String(i + 1).padStart(4, '0')}`)
      .toUpperCase()
      .slice(0, 50);

    const rawNationalDrugCode = String(row.ma_duoc_quoc_gia ?? '').trim();
    const mohCheck = validateVietnamNationalDrugCode(rawNationalDrugCode);
    if (!mohCheck.valid) {
      throw new Error(
        `Invalid MOH drug code at row ${i + 2} (${internalCode} - ${name}): ${mohCheck.reason}`,
      );
    }

    const activeIngredient = (String(row.hoat_chat ?? '').trim() || name).slice(0, 255);
    const concentration = String(row.ham_luong ?? '').trim().slice(0, 100) || null;
    const dosageForm = String(row.dang_bao_che ?? '').trim().slice(0, 100) || null;
    const route = String(row.duong_dung ?? '').trim().slice(0, 100) || null;
    const unit = (String(row.don_vi ?? '').trim() || 'Viên').slice(0, 50);
    const rawDrugType = String(row.loai_thuoc ?? '').trim();
    const drugType = parseDrugType(rawDrugType, `${name} ${activeIngredient}`);
    const unitPrice = parseNumber(row.don_gia, 0);
    const stockQuantity = Math.round(parseNumber(row.ton_kho, 200));
    const isActive = parseBoolean(row.dang_hoat_dong, true);

    await prisma.medicine.upsert({
      where: { internalCode },
      update: {
        nationalDrugCode: mohCheck.normalized,
        name: name.slice(0, 255),
        activeIngredient,
        concentration,
        dosageForm,
        route,
        unit,
        drugType,
        unitPrice,
        stockQuantity,
        isActive,
      },
      create: {
        internalCode,
        nationalDrugCode: mohCheck.normalized,
        name: name.slice(0, 255),
        activeIngredient,
        concentration,
        dosageForm,
        route,
        unit,
        drugType,
        unitPrice,
        stockQuantity,
        isActive,
      },
    });

    officialMedCodes.add(internalCode);
    seededMedicinesCount++;
  }

  // Xóa (nếu chưa có đơn/hóa đơn) hoặc ẩn các thuốc ngoài danh mục Muống Biển (VD: thuốc Mắt cũ)
  const existingMeds = await prisma.medicine.findMany({
    include: { _count: { select: { prescriptionItems: true, invoiceItems: true } } },
  });
  for (const oldMed of existingMeds) {
    if (!officialMedCodes.has(oldMed.internalCode)) {
      if (oldMed._count.prescriptionItems + oldMed._count.invoiceItems === 0) {
        await prisma.medicine.delete({ where: { id: oldMed.id } });
      } else {
        await prisma.medicine.update({ where: { id: oldMed.id }, data: { isActive: false } });
      }
    }
  }

  console.log(
    `Muống Biển HIS Seed completed! Services: ${seededServicesCount}, Medicines: ${seededMedicinesCount}.`,
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
