import { PrismaClient, UserRole, RoomType, ServiceCategory, DrugType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { encryptSecret } from '../src/common/utils/crypto.util';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding HIS Outpatient Clinic database...');

  const defaultPasswordHash = await bcrypt.hash('HisClinic@123', 10);

  // 1. Clinic Config (Mã CSKCB 5 ký tự chuẩn BYT — Phòng Khám Nội Tổng Hợp Muống Biển)
  const existingDemoConfig = await prisma.clinicConfig.findUnique({ where: { maCskcb: '79001' } });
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
    vietqrBankBin: '970436',
    vietqrAccountNo: '0071001234567',
    vietqrAccountName: 'CONG TY TNHH MUONG BIEN',
  };

  if (existingDemoConfig) {
    await prisma.clinicConfig.update({
      where: { id: existingDemoConfig.id },
      data: muongBienPayload,
    });
  } else {
    await prisma.clinicConfig.upsert({
      where: { maCskcb: '79EWP' },
      update: muongBienPayload,
      create: muongBienPayload,
    });
  }

  // 2. Rooms
  const roomNoi = await prisma.room.upsert({
    where: { code: 'PK-NOI-01' },
    update: {},
    create: {
      code: 'PK-NOI-01',
      name: 'Phòng Khám Nội Tổng Quát 01',
      department: 'Nội khoa',
      roomType: RoomType.CONSULTATION,
    },
  });

  const roomNhi = await prisma.room.upsert({
    where: { code: 'PK-NHI-01' },
    update: {},
    create: {
      code: 'PK-NHI-01',
      name: 'Phòng Khám Nhi 01',
      department: 'Nhi khoa',
      roomType: RoomType.CONSULTATION,
    },
  });

  const roomLab = await prisma.room.upsert({
    where: { code: 'CLS-XN-01' },
    update: {},
    create: {
      code: 'CLS-XN-01',
      name: 'Phòng Xét Nghiệm Huyết Học - Sinh Hóa',
      department: 'Xét nghiệm',
      roomType: RoomType.LAB,
    },
  });

  const roomImaging = await prisma.room.upsert({
    where: { code: 'CLS-SA-01' },
    update: {},
    create: {
      code: 'CLS-SA-01',
      name: 'Phòng Siêu Âm & X-Quang',
      department: 'Chẩn đoán hình ảnh',
      roomType: RoomType.IMAGING,
    },
  });

  // 3. RBAC Users (4 roles)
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

  const doctorUserBuiAnh = await prisma.user.upsert({
    where: { username: 'bs.buianh' },
    update: {
      fullName: 'BS. Bùi Ánh',
      phone: '0908002651',
      email: 'lienhe@muongbien.vn',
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

  // 4. Doctors (với mã liên thông BYT & doctor_token đã mã hóa)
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
    update: {},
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
    update: {},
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

  // 5. Sample ICD-10 Catalog
  const sampleIcd10 = [
    { code: 'J06.9', nameVi: 'Nhiễm trùng đường hô hấp trên cấp, không đặc hiệu', chapter: 'Bệnh hệ hô hấp' },
    { code: 'J02.9', nameVi: 'Viêm họng cấp, không đặc hiệu', chapter: 'Bệnh hệ hô hấp' },
    { code: 'J20.9', nameVi: 'Viêm phế quản cấp, không đặc hiệu', chapter: 'Bệnh hệ hô hấp' },
    { code: 'I10', nameVi: 'Bệnh tăng huyết áp vô căn (nguyên phát)', chapter: 'Bệnh hệ tuần hoàn' },
    { code: 'E11.9', nameVi: 'Đái tháo đường không phụ thuộc insulin, chưa có biến chứng', chapter: 'Bệnh nội tiết' },
    { code: 'K29.7', nameVi: 'Viêm dạ dày, không đặc hiệu', chapter: 'Bệnh hệ tiêu hóa' },
    { code: 'A09', nameVi: 'Tiêu chảy và viêm dạ dày ruột do nguyên nhân nhiễm khuẩn', chapter: 'Bệnh nhiễm trùng' },
    { code: 'R50.9', nameVi: 'Sốt, không đặc hiệu', chapter: 'Triệu chứng lâm sàng' },
    { code: 'G47.0', nameVi: 'Rối loạn giấc ngủ (Mất ngủ)', chapter: 'Bệnh hệ thần kinh' },
  ];

  for (const icd of sampleIcd10) {
    await prisma.icd10Catalog.upsert({
      where: { code: icd.code },
      update: {},
      create: icd,
    });
  }

  // 5b. Danh mục kỹ thuật chuẩn Bộ Y tế (TT 43/2013, TT 21/2017, TT 23/2024/TT-BYT)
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

    // Xét nghiệm Huyết học - Sinh hóa - Miễn dịch - Vi sinh (Chương 22-24 TT 43/2013 & TT 23/2024)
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

    // Chẩn đoán hình ảnh & Thăm dò chức năng (Chương 18-19 TT 43/2013 & TT 23/2024)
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
      },
      create: tech,
    });
  }

  // 6. Services (Công khám & CLS — liên kết Danh mục kỹ thuật chuẩn BYT)
  const services = [
    { code: 'DV-KHAM-NOI', nationalServiceCode: '01.0001', standardTechnicalCode: '01.0001', name: 'Khám Nội tổng quát', category: ServiceCategory.EXAMINATION, unitPrice: 150000, defaultRoomId: roomNoi.id },
    { code: 'DV-KHAM-NHI', nationalServiceCode: '01.0002', standardTechnicalCode: '01.0002', name: 'Khám Nhi khoa', category: ServiceCategory.EXAMINATION, unitPrice: 180000, defaultRoomId: roomNhi.id },
    { code: 'XN-CTM', nationalServiceCode: '22.0001', standardTechnicalCode: '22.0001', name: 'Tổng phân tích tế bào máu ngoại vi (CBC)', category: ServiceCategory.LAB, unitPrice: 120000, defaultRoomId: roomLab.id },
    { code: 'XN-GLU', nationalServiceCode: '23.0001', standardTechnicalCode: '23.0001', name: 'Định lượng Glucose máu đói', category: ServiceCategory.LAB, unitPrice: 60000, defaultRoomId: roomLab.id },
    { code: 'XN-CRP', nationalServiceCode: '23.0045', standardTechnicalCode: '23.0045', name: 'Định lượng CRP (C-Reactive Protein)', category: ServiceCategory.LAB, unitPrice: 150000, defaultRoomId: roomLab.id },
    { code: 'CDHA-SAB', nationalServiceCode: '18.0001', standardTechnicalCode: '18.0001', name: 'Siêu âm ổ bụng tổng quát', category: ServiceCategory.IMAGING, unitPrice: 200000, defaultRoomId: roomImaging.id },
    { code: 'CDHA-XQN', nationalServiceCode: '18.0024', standardTechnicalCode: '18.0024', name: 'Chụp X-quang ngực thẳng kỹ thuật số', category: ServiceCategory.IMAGING, unitPrice: 180000, defaultRoomId: roomImaging.id },
  ];

  for (const svc of services) {
    await prisma.service.upsert({
      where: { code: svc.code },
      update: {
        nationalServiceCode: svc.nationalServiceCode,
        standardTechnicalCode: svc.standardTechnicalCode,
      },
      create: svc,
    });
  }

  // 7. Medicines (Bắt buộc có nationalDrugCode)
  const medicines = [
    {
      internalCode: 'THUOC-001',
      nationalDrugCode: 'VD-28345-17',
      name: 'Hapacol 500mg',
      activeIngredient: 'Paracetamol',
      concentration: '500mg',
      dosageForm: 'Viên nén',
      route: 'Uống',
      unit: 'Viên',
      drugType: DrugType.NORMAL,
      unitPrice: 1500,
      stockQuantity: 1000,
    },
    {
      internalCode: 'THUOC-002',
      nationalDrugCode: 'VN-21567-18',
      name: 'Augmentin 1g',
      activeIngredient: 'Amoxicillin + Acid Clavulanic',
      concentration: '875mg/125mg',
      dosageForm: 'Viên nén bao phim',
      route: 'Uống',
      unit: 'Viên',
      drugType: DrugType.ANTIBIOTIC,
      unitPrice: 18500,
      stockQuantity: 500,
    },
    {
      internalCode: 'THUOC-003',
      nationalDrugCode: 'VD-31098-18',
      name: 'Oresol 245',
      activeIngredient: 'Natri clorid + Kali clorid + Natri citrat + Glucose',
      concentration: 'Gói pha 200ml',
      dosageForm: 'Bột pha dung dịch uống',
      route: 'Uống',
      unit: 'Gói',
      drugType: DrugType.NORMAL,
      unitPrice: 3000,
      stockQuantity: 800,
    },
    {
      internalCode: 'THUOC-004',
      nationalDrugCode: 'VN-19882-16',
      name: 'Seduxen 5mg (Hướng thần)',
      activeIngredient: 'Diazepam',
      concentration: '5mg',
      dosageForm: 'Viên nén',
      route: 'Uống',
      unit: 'Viên',
      drugType: DrugType.PSYCHOTROPIC,
      unitPrice: 4500,
      stockQuantity: 100,
    },
  ];

  for (const med of medicines) {
    await prisma.medicine.upsert({
      where: { internalCode: med.internalCode },
      update: {},
      create: med,
    });
  }

  console.log('Seed completed successfully!');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
