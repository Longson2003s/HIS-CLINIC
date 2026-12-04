import {
  PrismaClient,
  UserRole,
  RoomType,
  ServiceCategory,
  DrugType,
  OpticalBrandScope,
  OpticalProductCategory,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { encryptSecret } from '../src/common/utils/crypto.util';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding ClinicEyes HIS (Ophthalmology & Optical Clinic) database...');

  const defaultPasswordHash = await bcrypt.hash('HisClinic@123', 10);

  // 1. Clinic Config (Phòng khám Chuyên khoa Mắt ClinicEyes — chỉnh sửa tự do trong /admin)
  const clinicPayload = {
    maCskcb: '79EYE',
    clinicName: 'PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES',
    healthDepartment: 'Sở Y tế TP. Hồ Chí Minh',
    organizationForm: 'Phòng khám chuyên khoa Mắt',
    province: 'Thành phố Hồ Chí Minh',
    ward: 'Phường 11, Quận 3',
    address: '355 - 365 Ngô Gia Tự, Phường Vườn Lài, TP. Hồ Chí Minh, Việt Nam',
    phone: '02838300999',
    secondaryPhone: '0789980999',
    email: 'lienhe@cliniceyes.vn',
    contactEmailPortal: 'cliniceyes@hisclinic.vn',
    website: 'www.cliniceyes.vn',
    taxCode: '0318889990',
    businessLicenseDate: '01/01/2025',
    insuranceCode: 'EYE',
    operatingLicenseNo: '10888/HCM-GPHĐ',
    operatingLicenseDate: '15/01/2025',
    operatingLicenseIssuer: 'Sở Y tế TP. Hồ Chí Minh',
    representativeName: 'BS.CKII Trần Minh Khôi',
    representativeCccd: '079082001234',
    representativeCchnNo: '002888/HCM-CCHN',
    representativeCchnDate: '12/05/2016',
    representativeCchnIssuer: 'Sở Y tế TP. Hồ Chí Minh',
    workingHours: 'Thứ 2 đến Thứ 7: 07:30 - 17:30; Chủ nhật: 07:30 - 12:00',
    professionalScope:
      'Khám, chẩn đoán, điều trị ngoại trú các bệnh lý chuyên khoa Mắt; Đo thị lực, đo khúc xạ, kê đơn kính, thực hiện chẩn đoán hình ảnh mắt (OCT, chụp đáy mắt, siêu âm mắt A/B) và thủ thuật mắt theo phê duyệt Sở Y tế.',
    invoiceEntityName: 'CÔNG TY TNHH PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES',
    invoiceAddress: '355 - 365 Ngô Gia Tự, Phường Vườn Lài, TP. Hồ Chí Minh, Việt Nam',
    apiEndpoint: process.env.NATIONAL_RX_API_BASE_URL || 'https://donthuocquocgia.vn/api/v1',
    clinicToken: encryptSecret(process.env.SEED_CLINIC_TOKEN || 'CHANGE_ME_CLINIC_TOKEN'),
    requireExamPaymentBeforeConsult: true,
    vietqrBankBin: '970436',
    vietqrAccountNo: '0071001234567',
    vietqrAccountName: 'PHONG KHAM MAT CLINICEYES',
  };

  await prisma.clinicConfig.upsert({
    where: { maCskcb: '79EYE' },
    update: clinicPayload,
    create: clinicPayload,
  });

  // 2. Rooms (Phòng chuyên khoa Mắt, CĐHA Mắt, Thủ thuật Mắt, Quầy Kính thuốc)
  const roomMat1 = await prisma.room.upsert({
    where: { code: 'PK-MAT-01' },
    update: {},
    create: {
      code: 'PK-MAT-01',
      name: 'Phòng Khám Mắt & Đo Khúc Xạ 01',
      department: 'Chuyên khoa Mắt',
      roomType: RoomType.CONSULTATION,
    },
  });

  const roomMat2 = await prisma.room.upsert({
    where: { code: 'PK-MAT-02' },
    update: {},
    create: {
      code: 'PK-MAT-02',
      name: 'Phòng Khám Mắt Chuyên Sâu (Đáy Mắt - Glôcôm) 02',
      department: 'Chuyên khoa Mắt',
      roomType: RoomType.CONSULTATION,
    },
  });

  const roomClsMat = await prisma.room.upsert({
    where: { code: 'CLS-MAT-01' },
    update: {},
    create: {
      code: 'CLS-MAT-01',
      name: 'Phòng CĐHA Mắt (OCT - Đáy Mắt - Siêu Âm A/B - Thị Trường)',
      department: 'Chẩn đoán hình ảnh Mắt',
      roomType: RoomType.IMAGING,
    },
  });

  const roomThuThuatMat = await prisma.room.upsert({
    where: { code: 'TT-MAT-01' },
    update: {},
    create: {
      code: 'TT-MAT-01',
      name: 'Phòng Thủ Thuật Nhãn Khoa',
      department: 'Thủ thuật Mắt',
      roomType: RoomType.PROCEDURE,
    },
  });

  await prisma.room.upsert({
    where: { code: 'QUAY-KINH-01' },
    update: {},
    create: {
      code: 'QUAY-KINH-01',
      name: 'Quầy Kính Thuốc & Phòng Mài Lắp Kính',
      department: 'Kính thuốc',
      roomType: RoomType.OPTICAL,
    },
  });

  // 3. RBAC Users
  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@cliniceyes.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'Quản trị viên Hệ thống ClinicEyes',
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
      email: 'reception01@cliniceyes.vn',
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
      email: 'cashier01@cliniceyes.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'Lê Hoàng Nam (Thu ngân / Quầy Kính)',
      phone: '0901000003',
      role: UserRole.CASHIER,
      roles: [UserRole.CASHIER],
    },
  });

  const doctorUser1 = await prisma.user.upsert({
    where: { username: 'bs.mat01' },
    update: {},
    create: {
      username: 'bs.mat01',
      email: 'bs.mat01@cliniceyes.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'BS.CKII Trần Minh Khôi',
      phone: '0901000011',
      role: UserRole.DOCTOR,
      roles: [UserRole.DOCTOR],
    },
  });

  const doctorUser2 = await prisma.user.upsert({
    where: { username: 'bs.mat02' },
    update: {},
    create: {
      username: 'bs.mat02',
      email: 'bs.mat02@cliniceyes.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'ThS.BS Võ Ngọc Quế Trâm',
      phone: '0901000012',
      role: UserRole.DOCTOR,
      roles: [UserRole.DOCTOR],
    },
  });

  // 4. Doctors (Chuyên khoa Mắt + Mã liên thông BYT)
  await prisma.doctor.upsert({
    where: { maLienThongBacSi: '79EYEBS0001' },
    update: {
      userId: doctorUser1.id,
      defaultRoomId: roomMat1.id,
    },
    create: {
      userId: doctorUser1.id,
      fullName: 'BS.CKII Trần Minh Khôi',
      specialty: 'Chuyên khoa Mắt — Khúc xạ & Bán phần trước',
      licenseNumber: '002888/HCM-CCHN',
      licenseIssueDate: '12/05/2016',
      licenseIssuer: 'Sở Y tế TP. Hồ Chí Minh',
      maLienThongBacSi: '79EYEBS0001',
      doctorToken: encryptSecret('DEMO_DOCTOR_TOKEN_EYE01'),
      defaultRoomId: roomMat1.id,
    },
  });

  await prisma.doctor.upsert({
    where: { maLienThongBacSi: '79EYEBS0002' },
    update: {
      userId: doctorUser2.id,
      defaultRoomId: roomMat2.id,
    },
    create: {
      userId: doctorUser2.id,
      fullName: 'ThS.BS Võ Ngọc Quế Trâm',
      specialty: 'Chuyên khoa Mắt — Khúc xạ & Dịch kính Võng mạc',
      licenseNumber: '004512/HCM-CCHN',
      licenseIssueDate: '20/08/2019',
      licenseIssuer: 'Sở Y tế TP. Hồ Chí Minh',
      maLienThongBacSi: '79EYEBS0002',
      doctorToken: encryptSecret('DEMO_DOCTOR_TOKEN_EYE02'),
      defaultRoomId: roomMat2.id,
    },
  });

  // 5. ICD-10 Chuyên khoa Mắt (Chương VII: Bệnh mắt và phần phụ của mắt H00–H59)
  const eyeIcd10 = [
    { code: 'H52.1', nameVi: 'Cận thị', nameEn: 'Myopia', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H52.2', nameVi: 'Loạn thị', nameEn: 'Astigmatism', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H52.0', nameVi: 'Viễn thị', nameEn: 'Hypermetropia', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H52.4', nameVi: 'Lão thị', nameEn: 'Presbyopia', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H52.3', nameVi: 'Bất đồng khúc xạ và bất đồng ảnh', nameEn: 'Anisometropia and aniseikonia', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H52.7', nameVi: 'Rối loạn khúc xạ, không đặc hiệu', nameEn: 'Disorder of refraction, unspecified', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H53.0', nameVi: 'Nhược thị do mất kích thích (Nhược thị)', nameEn: 'Amblyopia ex anopsia', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H53.1', nameVi: 'Rối loạn thị giác chủ quan (Mỏi điều tiết)', nameEn: 'Subjective visual disturbances', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H04.1', nameVi: 'Các rối loạn khác của tuyến lệ (Hội chứng khô mắt)', nameEn: 'Other disorders of lacrimal gland (Dry eye)', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H10.9', nameVi: 'Viêm kết mạc, không đặc hiệu', nameEn: 'Conjunctivitis, unspecified', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H10.1', nameVi: 'Viêm kết mạc dị ứng cấp', nameEn: 'Acute atopic conjunctivitis', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H00.0', nameVi: 'Lẹo và viêm sâu khác của mí mắt', nameEn: 'Hordeolum and other deep inflammation of eyelid', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H00.1', nameVi: 'Chắp mí mắt', nameEn: 'Chalazion', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H01.0', nameVi: 'Viêm bờ mi', nameEn: 'Blepharitis', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H11.0', nameVi: 'Mộng thịt (Pterygium)', nameEn: 'Pterygium', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H11.3', nameVi: 'Xuất huyết kết mạc', nameEn: 'Conjunctival haemorrhage', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H16.9', nameVi: 'Viêm giác mạc, không đặc hiệu', nameEn: 'Keratitis, unspecified', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H25.9', nameVi: 'Đục thủy tinh thể tuổi già, không đặc hiệu', nameEn: 'Senile cataract, unspecified', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H26.9', nameVi: 'Đục thủy tinh thể khác, không đặc hiệu', nameEn: 'Cataract, unspecified', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H40.1', nameVi: 'Glôcôm góc mở nguyên phát', nameEn: 'Primary open-angle glaucoma', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H40.2', nameVi: 'Glôcôm góc đóng nguyên phát', nameEn: 'Primary angle-closure glaucoma', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H40.0', nameVi: 'Nghi ngờ Glôcôm (Tăng nhãn áp)', nameEn: 'Glaucoma suspect', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H35.3', nameVi: 'Thoái hóa hoàng điểm và cực sau (AMD)', nameEn: 'Degeneration of macula and posterior pole', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H36.0', nameVi: 'Bệnh võng mạc đái tháo đường', nameEn: 'Diabetic retinopathy', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H43.3', nameVi: 'Đục dịch kính khác (Ruồi bay)', nameEn: 'Other vitreous opacities', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'H50.9', nameVi: 'Lác mắt, không đặc hiệu', nameEn: 'Strabismus, unspecified', chapter: 'Bệnh mắt và phần phụ của mắt' },
    { code: 'T15.0', nameVi: 'Dị vật ở giác mạc', nameEn: 'Foreign body on cornea', chapter: 'Chấn thương mắt' },
    { code: 'T15.1', nameVi: 'Dị vật ở túi cùng kết mạc', nameEn: 'Foreign body in conjunctival sac', chapter: 'Chấn thương mắt' },
  ];

  for (const icd of eyeIcd10) {
    await prisma.icd10Catalog.upsert({
      where: { code: icd.code },
      update: { nameVi: icd.nameVi, nameEn: icd.nameEn, chapter: icd.chapter },
      create: icd,
    });
  }

  // 6. Danh mục kỹ thuật chuẩn Bộ Y tế chuyên khoa Mắt (TT 23/2024/TT-BYT)
  const standardTechnicals = [
    { code: '01.0007', name: 'Khám chuyên khoa Mắt', specialtyGroup: 'Khám bệnh - Mắt', category: ServiceCategory.EXAMINATION, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 42100 },
    { code: '15.0001', name: 'Đo thị lực và đo khúc xạ khách quan bằng máy tự động', specialtyGroup: 'Mắt - Khúc xạ', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 45000 },
    { code: '15.0002', name: 'Đo khúc xạ chủ quan & thử kính (có/không liệt điều tiết)', specialtyGroup: 'Mắt - Khúc xạ', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 65000 },
    { code: '15.0005', name: 'Đo nhãn áp (nhãn áp hơi / Goldmann / iCare)', specialtyGroup: 'Mắt - Thăm dò chức năng', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 35000 },
    { code: '15.0010', name: 'Chụp cắt lớp võng mạc (OCT) hoàng điểm / gai thị RNFL', specialtyGroup: 'Mắt - Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 280000 },
    { code: '15.0012', name: 'Chụp ảnh màu đáy mắt không giãn đồng tử (Fundus)', specialtyGroup: 'Mắt - Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 150000 },
    { code: '15.0015', name: 'Siêu âm mắt A / B đánh giá bán phần sau', specialtyGroup: 'Mắt - Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 120000 },
    { code: '15.0018', name: 'Đo công suất thể thủy tinh nhân tạo (Biometry / IOL Master)', specialtyGroup: 'Mắt - Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 220000 },
    { code: '15.0020', name: 'Đo thị trường tự động (Humphrey Visual Field)', specialtyGroup: 'Mắt - Thăm dò chức năng', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 240000 },
    { code: '15.0025', name: 'Chụp bản đồ giác mạc (Pentacam / Corneal Topography)', specialtyGroup: 'Mắt - Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 320000 },
    { code: '15.0101', name: 'Lấy dị vật giác mạc / kết mạc nông dưới sinh hiển vi', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 120000 },
    { code: '15.0105', name: 'Bơm rửa lệ đạo thông tắc lệ đạo', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 95000 },
    { code: '15.0110', name: 'Chích chắp / nặn lẹo mí mắt', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 185000 },
    { code: '15.0115', name: 'Rửa cùng đồ mắt, lấy sạn vôi kết mạc', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 85000 },
  ];

  for (const tech of standardTechnicals) {
    await prisma.standardTechnicalCatalog.upsert({
      where: { code: tech.code },
      update: tech,
      create: tech,
    });
  }

  // 7. Services (Dịch vụ Khám Mắt, CĐHA Mắt, Thủ thuật Mắt)
  const services = [
    { code: 'DV-KHAM-MAT', nationalServiceCode: '01.0007', standardTechnicalCode: '01.0007', name: 'Khám chuyên khoa Mắt & Đo khúc xạ', category: ServiceCategory.EXAMINATION, unitPrice: 150000, defaultRoomId: roomMat1.id },
    { code: 'DV-KHAM-MAT-CS', nationalServiceCode: '01.0007', standardTechnicalCode: '01.0007', name: 'Khám Mắt chuyên sâu (Đáy mắt - Glôcôm)', category: ServiceCategory.EXAMINATION, unitPrice: 250000, defaultRoomId: roomMat2.id },
    { code: 'CLS-OCT', nationalServiceCode: '15.0010', standardTechnicalCode: '15.0010', name: 'Chụp cắt lớp võng mạc OCT (2 mắt)', category: ServiceCategory.IMAGING, unitPrice: 450000, defaultRoomId: roomClsMat.id },
    { code: 'CLS-FUNDUS', nationalServiceCode: '15.0012', standardTechnicalCode: '15.0012', name: 'Chụp ảnh màu đáy mắt (Fundus 2 mắt)', category: ServiceCategory.IMAGING, unitPrice: 250000, defaultRoomId: roomClsMat.id },
    { code: 'CLS-SAMAT', nationalServiceCode: '15.0015', standardTechnicalCode: '15.0015', name: 'Siêu âm mắt A/B (2 mắt)', category: ServiceCategory.IMAGING, unitPrice: 200000, defaultRoomId: roomClsMat.id },
    { code: 'CLS-IOL', nationalServiceCode: '15.0018', standardTechnicalCode: '15.0018', name: 'Đo công suất thủy tinh thể nhân tạo (IOL Master)', category: ServiceCategory.IMAGING, unitPrice: 350000, defaultRoomId: roomClsMat.id },
    { code: 'CLS-VF', nationalServiceCode: '15.0020', standardTechnicalCode: '15.0020', name: 'Đo thị trường tự động (Humphrey 2 mắt)', category: ServiceCategory.IMAGING, unitPrice: 350000, defaultRoomId: roomClsMat.id },
    { code: 'CLS-TOPO', nationalServiceCode: '15.0025', standardTechnicalCode: '15.0025', name: 'Chụp bản đồ giác mạc (Pentacam)', category: ServiceCategory.IMAGING, unitPrice: 500000, defaultRoomId: roomClsMat.id },
    { code: 'TT-DVGM', nationalServiceCode: '15.0101', standardTechnicalCode: '15.0101', name: 'Lấy dị vật giác mạc / kết mạc', category: ServiceCategory.PROCEDURE, unitPrice: 250000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-BRLD', nationalServiceCode: '15.0105', standardTechnicalCode: '15.0105', name: 'Bơm rửa lệ đạo (2 mắt)', category: ServiceCategory.PROCEDURE, unitPrice: 180000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-CHICH-CHAP', nationalServiceCode: '15.0110', standardTechnicalCode: '15.0110', name: 'Chích chắp / nặn lẹo mí mắt', category: ServiceCategory.PROCEDURE, unitPrice: 350000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-SANVOI', nationalServiceCode: '15.0115', standardTechnicalCode: '15.0115', name: 'Lấy sạn vôi kết mạc & rửa cùng đồ', category: ServiceCategory.PROCEDURE, unitPrice: 150000, defaultRoomId: roomThuThuatMat.id },
  ];

  for (const svc of services) {
    await prisma.service.upsert({
      where: { code: svc.code },
      update: {
        nationalServiceCode: svc.nationalServiceCode,
        standardTechnicalCode: svc.standardTechnicalCode,
        defaultRoomId: svc.defaultRoomId,
      },
      create: svc,
    });
  }

  // 8. Thuốc Chuyên khoa Mắt chuẩn ĐKLH / Mã dược quốc gia BYT
  const eyeMedicines = [
    {
      internalCode: 'EYE-MED-001',
      nationalDrugCode: 'VN-20856-17',
      name: 'Sanlein 0.1% (Nước mắt nhân tạo 5ml)',
      activeIngredient: 'Natri hyaluronat',
      concentration: '0.1% (5ml)',
      dosageForm: 'Dung dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.NORMAL,
      unitPrice: 78000,
      stockQuantity: 200,
    },
    {
      internalCode: 'EYE-MED-002',
      nationalDrugCode: 'VN-22411-19',
      name: 'Systane Ultra 10ml (Nhỏ mắt khô mắt)',
      activeIngredient: 'Polyethylene glycol 400 + Propylene glycol',
      concentration: '0.4% / 0.3% (10ml)',
      dosageForm: 'Dung dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.NORMAL,
      unitPrice: 115000,
      stockQuantity: 180,
    },
    {
      internalCode: 'EYE-MED-003',
      nationalDrugCode: 'VN-21678-19',
      name: 'Cravit 0.5% (Kháng sinh nhỏ mắt 5ml)',
      activeIngredient: 'Levofloxacin',
      concentration: '0.5% (5ml)',
      dosageForm: 'Dung dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.ANTIBIOTIC,
      unitPrice: 105000,
      stockQuantity: 150,
    },
    {
      internalCode: 'EYE-MED-004',
      nationalDrugCode: 'VN-19442-15',
      name: 'Vigamox 0.5% (Kháng sinh nhỏ mắt 5ml)',
      activeIngredient: 'Moxifloxacin',
      concentration: '0.5% (5ml)',
      dosageForm: 'Dung dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.ANTIBIOTIC,
      unitPrice: 145000,
      stockQuantity: 120,
    },
    {
      internalCode: 'EYE-MED-005',
      nationalDrugCode: 'VN-18655-15',
      name: 'Tobrex 0.3% (Dung dịch nhỏ mắt 5ml)',
      activeIngredient: 'Tobramycin',
      concentration: '0.3% (5ml)',
      dosageForm: 'Dung dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.ANTIBIOTIC,
      unitPrice: 58000,
      stockQuantity: 220,
    },
    {
      internalCode: 'EYE-MED-006',
      nationalDrugCode: 'VN-19801-16',
      name: 'Tobradex 5ml (Kháng sinh + Kháng viêm mắt)',
      activeIngredient: 'Tobramycin + Dexamethason',
      concentration: '0.3% / 0.1% (5ml)',
      dosageForm: 'Hỗn dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.ANTIBIOTIC,
      unitPrice: 92000,
      stockQuantity: 140,
    },
    {
      internalCode: 'EYE-MED-007',
      nationalDrugCode: 'VN-20112-16',
      name: 'FML 0.1% (Kháng viêm nhỏ mắt 5ml)',
      activeIngredient: 'Fluorometholon',
      concentration: '0.1% (5ml)',
      dosageForm: 'Hỗn dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.NORMAL,
      unitPrice: 85000,
      stockQuantity: 100,
    },
    {
      internalCode: 'EYE-MED-008',
      nationalDrugCode: 'VN-21234-18',
      name: 'Pataday 0.2% (Nhỏ mắt dị ứng 2.5ml)',
      activeIngredient: 'Olopatadin',
      concentration: '0.2% (2.5ml)',
      dosageForm: 'Dung dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.NORMAL,
      unitPrice: 175000,
      stockQuantity: 90,
    },
    {
      internalCode: 'EYE-MED-009',
      nationalDrugCode: 'VD-29450-18',
      name: 'Timolol 0.5% (Hạ nhãn áp 5ml)',
      activeIngredient: 'Timolol maleat',
      concentration: '0.5% (5ml)',
      dosageForm: 'Dung dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.NORMAL,
      unitPrice: 42000,
      stockQuantity: 130,
    },
    {
      internalCode: 'EYE-MED-010',
      nationalDrugCode: 'VN-22098-19',
      name: 'Xalatan 0.005% (Hạ nhãn áp Glôcôm 2.5ml)',
      activeIngredient: 'Latanoprost',
      concentration: '50mcg/ml (2.5ml)',
      dosageForm: 'Dung dịch nhỏ mắt',
      route: 'Nhỏ mắt',
      unit: 'Lọ',
      drugType: DrugType.NORMAL,
      unitPrice: 285000,
      stockQuantity: 80,
    },
    {
      internalCode: 'EYE-MED-011',
      nationalDrugCode: 'VN-19220-15',
      name: 'Tobrex Ointment 3.5g (Mỡ tra mắt)',
      activeIngredient: 'Tobramycin',
      concentration: '0.3% (3.5g)',
      dosageForm: 'Thuốc mỡ tra mắt',
      route: 'Tra mắt',
      unit: 'Tuýp',
      drugType: DrugType.ANTIBIOTIC,
      unitPrice: 74000,
      stockQuantity: 110,
    },
    {
      internalCode: 'EYE-MED-012',
      nationalDrugCode: 'VD-31554-19',
      name: 'Ocuvite Lutein (Viên uống bổ mắt)',
      activeIngredient: 'Lutein + Zeaxanthin + Vitamin C, E, Kẽm',
      concentration: 'Lutein 6mg',
      dosageForm: 'Viên nang mềm',
      route: 'Uống',
      unit: 'Viên',
      drugType: DrugType.NORMAL,
      unitPrice: 9500,
      stockQuantity: 600,
    },
  ];

  for (const med of eyeMedicines) {
    await prisma.medicine.upsert({
      where: { internalCode: med.internalCode },
      update: {},
      create: med,
    });
  }

  // 9. Master Data Kính thuốc: Hãng kính (OpticalBrand)
  const brandsData = [
    { code: 'ESSILOR', name: 'Essilor', country: 'Pháp', scope: OpticalBrandScope.LENS, defaultMarginPct: 35, contactNote: 'Tròng kính cao cấp: Crizal, Stellest, Varilux, Transitions' },
    { code: 'ZEISS', name: 'Zeiss', country: 'Đức', scope: OpticalBrandScope.LENS, defaultMarginPct: 35, contactNote: 'Tròng kính Đức: DuraVision, MyoCare, SmartLife' },
    { code: 'HOYA', name: 'Hoya', country: 'Nhật Bản', scope: OpticalBrandScope.LENS, defaultMarginPct: 32, contactNote: 'Tròng kính Nhật Bản: Stellify, MiYOSMART, Sensity' },
    { code: 'CHEMI', name: 'Chemi', country: 'Hàn Quốc', scope: OpticalBrandScope.LENS, defaultMarginPct: 40, contactNote: 'Tròng kính phổ thông U2, U6 chống ánh sáng xanh' },
    { code: 'RAYBAN', name: 'Ray-Ban', country: 'Ý', scope: OpticalBrandScope.FRAME, defaultMarginPct: 38, contactNote: 'Gọng kính chính hãng Luxottica' },
    { code: 'BOLON', name: 'Bolon', country: 'Pháp / EssilorLuxottica', scope: OpticalBrandScope.FRAME, defaultMarginPct: 40, contactNote: 'Gọng kính Titanium & Acetate thời trang' },
    { code: 'CHARMANT', name: 'Charmant', country: 'Nhật Bản', scope: OpticalBrandScope.FRAME, defaultMarginPct: 35, contactNote: 'Gọng Titanium siêu nhẹ Line Art / Z-Titanium' },
  ];

  const brandMap = new Map<string, string>();
  for (const b of brandsData) {
    const saved = await prisma.opticalBrand.upsert({
      where: { code: b.code },
      update: { name: b.name, country: b.country, scope: b.scope, defaultMarginPct: b.defaultMarginPct },
      create: b,
    });
    brandMap.set(b.code, saved.id);
  }

  // 10. Master Data Tròng kính & Gọng kính (OpticalProduct)
  const productsData = [
    // --- TRÒNG KÍNH (LENS) ---
    {
      sku: 'ESS-CRZ-156',
      brandCode: 'ESSILOR',
      category: OpticalProductCategory.LENS,
      name: 'Essilor Crizal Easy Pro 1.56 (Đơn tròng chống chói UV)',
      unit: 'Cặp',
      refractiveIndex: '1.56',
      lensDesign: 'SINGLE_VISION',
      coatings: ['ANTI_GLARE', 'UV400', 'WATER_REPELLENT'],
      sphMin: -6.0,
      sphMax: 4.0,
      cylMin: -2.0,
      cylMax: 0,
      manufacturerPrice: 1180000,
      costPrice: 710000,
      sellPrice: 1080000,
      stockQuantity: 35,
    },
    {
      sku: 'ESS-CRZ-160',
      brandCode: 'ESSILOR',
      category: OpticalProductCategory.LENS,
      name: 'Essilor Crizal Rock 1.60 AS (Siêu chống trầy, lọc ánh sáng xanh)',
      unit: 'Cặp',
      refractiveIndex: '1.60',
      lensDesign: 'SINGLE_VISION',
      coatings: ['ANTI_GLARE', 'BLUE_CUT', 'UV400', 'SCRATCH_RESISTANT'],
      sphMin: -10.0,
      sphMax: 6.0,
      cylMin: -4.0,
      cylMax: 0,
      manufacturerPrice: 2280000,
      costPrice: 1380000,
      sellPrice: 2050000,
      stockQuantity: 28,
    },
    {
      sku: 'ESS-STELLEST-159',
      brandCode: 'ESSILOR',
      category: OpticalProductCategory.LENS,
      name: 'Essilor Stellest 1.59 Polycarbonate (Kiểm soát cận thị trẻ em)',
      unit: 'Cặp',
      refractiveIndex: '1.59',
      lensDesign: 'MYOPIA_CONTROL',
      coatings: ['HALT_TECH', 'UV400', 'ANTI_GLARE'],
      sphMin: -10.0,
      sphMax: 0,
      cylMin: -4.0,
      cylMax: 0,
      isRxOrder: true,
      manufacturerPrice: 8280000,
      costPrice: 5400000,
      sellPrice: 7850000,
      stockQuantity: 12,
    },
    {
      sku: 'ESS-VARILUX-160',
      brandCode: 'ESSILOR',
      category: OpticalProductCategory.LENS,
      name: 'Essilor Varilux Comfort Max 1.60 (Đa tròng lão thị)',
      unit: 'Cặp',
      refractiveIndex: '1.60',
      lensDesign: 'PROGRESSIVE',
      coatings: ['ANTI_GLARE', 'BLUE_CUT', 'UV400'],
      sphMin: -10.0,
      sphMax: 6.0,
      cylMin: -4.0,
      cylMax: 0,
      isRxOrder: true,
      manufacturerPrice: 6880000,
      costPrice: 4400000,
      sellPrice: 6500000,
      stockQuantity: 10,
    },
    {
      sku: 'ESS-TRANS-160',
      brandCode: 'ESSILOR',
      category: OpticalProductCategory.LENS,
      name: 'Essilor Transitions Gen S 1.60 (Tròng đổi màu chống chói)',
      unit: 'Cặp',
      refractiveIndex: '1.60',
      lensDesign: 'SINGLE_VISION',
      coatings: ['PHOTOCHROMIC', 'BLUE_CUT', 'UV400'],
      sphMin: -8.0,
      sphMax: 6.0,
      cylMin: -2.0,
      cylMax: 0,
      manufacturerPrice: 4580000,
      costPrice: 2950000,
      sellPrice: 4250000,
      stockQuantity: 16,
    },
    {
      sku: 'ZEISS-DVBP-160',
      brandCode: 'ZEISS',
      category: OpticalProductCategory.LENS,
      name: 'Zeiss ClearView 1.60 DuraVision BlueProtect (Mỏng phẳng)',
      unit: 'Cặp',
      refractiveIndex: '1.60',
      lensDesign: 'SINGLE_VISION',
      coatings: ['BLUE_CUT', 'ANTI_GLARE', 'UV400'],
      sphMin: -10.0,
      sphMax: 6.0,
      cylMin: -4.0,
      cylMax: 0,
      manufacturerPrice: 2980000,
      costPrice: 1850000,
      sellPrice: 2750000,
      stockQuantity: 22,
    },
    {
      sku: 'ZEISS-DV-167',
      brandCode: 'ZEISS',
      category: OpticalProductCategory.LENS,
      name: 'Zeiss ClearView 1.67 DuraVision Platinum (Chiết suất cao)',
      unit: 'Cặp',
      refractiveIndex: '1.67',
      lensDesign: 'SINGLE_VISION',
      coatings: ['ANTI_GLARE', 'UV400', 'SCRATCH_RESISTANT'],
      sphMin: -12.0,
      sphMax: 6.0,
      cylMin: -4.0,
      cylMax: 0,
      manufacturerPrice: 4680000,
      costPrice: 2980000,
      sellPrice: 4350000,
      stockQuantity: 15,
    },
    {
      sku: 'ZEISS-MYOCARE-159',
      brandCode: 'ZEISS',
      category: OpticalProductCategory.LENS,
      name: 'Zeiss MyoCare 1.59 (Kiểm soát tiến triển cận thị)',
      unit: 'Cặp',
      refractiveIndex: '1.59',
      lensDesign: 'MYOPIA_CONTROL',
      coatings: ['CARE_TECH', 'UV400', 'ANTI_GLARE'],
      sphMin: -9.0,
      sphMax: 0,
      cylMin: -4.0,
      cylMax: 0,
      isRxOrder: true,
      manufacturerPrice: 6900000,
      costPrice: 4500000,
      sellPrice: 6500000,
      stockQuantity: 10,
    },
    {
      sku: 'HOYA-MIYOSMART-159',
      brandCode: 'HOYA',
      category: OpticalProductCategory.LENS,
      name: 'Hoya MiYOSMART 1.59 D.I.M.S (Kiểm soát cận thị Nhật Bản)',
      unit: 'Cặp',
      refractiveIndex: '1.59',
      lensDesign: 'MYOPIA_CONTROL',
      coatings: ['DIMS_TECH', 'UV400', 'WATER_REPELLENT'],
      sphMin: -10.0,
      sphMax: 0,
      cylMin: -4.0,
      cylMax: 0,
      isRxOrder: true,
      manufacturerPrice: 8600000,
      costPrice: 5600000,
      sellPrice: 8200000,
      stockQuantity: 10,
    },
    {
      sku: 'HOYA-STEL-167',
      brandCode: 'HOYA',
      category: OpticalProductCategory.LENS,
      name: 'Hoya Stellify 1.67 BlueControl (Siêu mỏng lọc ánh sáng xanh)',
      unit: 'Cặp',
      refractiveIndex: '1.67',
      lensDesign: 'SINGLE_VISION',
      coatings: ['BLUE_CUT', 'ANTI_GLARE', 'UV400'],
      sphMin: -12.0,
      sphMax: 6.0,
      cylMin: -4.0,
      cylMax: 0,
      manufacturerPrice: 2650000,
      costPrice: 1650000,
      sellPrice: 2450000,
      stockQuantity: 20,
    },
    {
      sku: 'CHEMI-U6-160',
      brandCode: 'CHEMI',
      category: OpticalProductCategory.LENS,
      name: 'Chemi U6 1.60 Perfect UV420 (Chống ánh sáng xanh Hàn Quốc)',
      unit: 'Cặp',
      refractiveIndex: '1.60',
      lensDesign: 'SINGLE_VISION',
      coatings: ['BLUE_CUT', 'UV420', 'HMC'],
      sphMin: -10.0,
      sphMax: 6.0,
      cylMin: -2.0,
      cylMax: 0,
      manufacturerPrice: 920000,
      costPrice: 520000,
      sellPrice: 850000,
      stockQuantity: 50,
    },
    {
      sku: 'CHEMI-U2-174',
      brandCode: 'CHEMI',
      category: OpticalProductCategory.LENS,
      name: 'Chemi U2 1.74 AS (Siêu mỏng cho độ cận cao)',
      unit: 'Cặp',
      refractiveIndex: '1.74',
      lensDesign: 'SINGLE_VISION',
      coatings: ['HMC', 'UV400'],
      sphMin: -15.0,
      sphMax: 6.0,
      cylMin: -4.0,
      cylMax: 0,
      manufacturerPrice: 2680000,
      costPrice: 1650000,
      sellPrice: 2450000,
      stockQuantity: 14,
    },
    // --- GỌNG KÍNH (FRAME) ---
    {
      sku: 'RB-5154-2000',
      brandCode: 'RAYBAN',
      category: OpticalProductCategory.FRAME,
      name: 'Gọng Ray-Ban Clubmaster RX5154-2000 (Đen / Bạc)',
      unit: 'Chiếc',
      frameMaterial: 'Acetate + Kim loại',
      frameStyle: 'Nửa viền Browline',
      frameColor: 'Đen / Bạc',
      frameSize: '51-21-145',
      targetGender: 'Unisex',
      manufacturerPrice: 4390000,
      costPrice: 2750000,
      sellPrice: 3950000,
      stockQuantity: 10,
    },
    {
      sku: 'RB-6489-2500',
      brandCode: 'RAYBAN',
      category: OpticalProductCategory.FRAME,
      name: 'Gọng Ray-Ban Aviator Optics RX6489 (Vàng Gold)',
      unit: 'Chiếc',
      frameMaterial: 'Kim loại cao cấp',
      frameStyle: 'Nguyên khung',
      frameColor: 'Vàng Gold',
      frameSize: '55-14-140',
      targetGender: 'Unisex',
      manufacturerPrice: 3890000,
      costPrice: 2400000,
      sellPrice: 3500000,
      stockQuantity: 8,
    },
    {
      sku: 'BL-BJ7188-B10',
      brandCode: 'BOLON',
      category: OpticalProductCategory.FRAME,
      name: 'Gọng Bolon BJ7188 Titanium siêu nhẹ (Đen nhám)',
      unit: 'Chiếc',
      frameMaterial: 'Beta-Titanium',
      frameStyle: 'Nguyên khung',
      frameColor: 'Đen nhám',
      frameSize: '52-18-145',
      targetGender: 'Nam',
      manufacturerPrice: 3280000,
      costPrice: 1950000,
      sellPrice: 2950000,
      stockQuantity: 14,
    },
    {
      sku: 'BL-BJ5130-B90',
      brandCode: 'BOLON',
      category: OpticalProductCategory.FRAME,
      name: 'Gọng Bolon BJ5130 Acetate dáng tròn thanh lịch (Nâu đồi mồi)',
      unit: 'Chiếc',
      frameMaterial: 'Acetate',
      frameStyle: 'Nguyên khung',
      frameColor: 'Nâu đồi mồi',
      frameSize: '50-19-142',
      targetGender: 'Nữ',
      manufacturerPrice: 2980000,
      costPrice: 1780000,
      sellPrice: 2680000,
      stockQuantity: 12,
    },
    {
      sku: 'CHM-ZT27012-GR',
      brandCode: 'CHARMANT',
      category: OpticalProductCategory.FRAME,
      name: 'Gọng Charmant Z-Titanium ZT27012 (Xám Titan — Nửa khung)',
      unit: 'Chiếc',
      frameMaterial: 'Z-Titanium',
      frameStyle: 'Nửa khung',
      frameColor: 'Xám Titan',
      frameSize: '54-17-145',
      targetGender: 'Nam',
      manufacturerPrice: 5450000,
      costPrice: 3500000,
      sellPrice: 4950000,
      stockQuantity: 6,
    },
    {
      sku: 'CHM-XL1602-PK',
      brandCode: 'CHARMANT',
      category: OpticalProductCategory.FRAME,
      name: 'Gọng Charmant Line Art XL1602 (Hồng Vàng — Không viền)',
      unit: 'Chiếc',
      frameMaterial: 'Excellence Titan',
      frameStyle: 'Khoan ốc (Không viền)',
      frameColor: 'Hồng Vàng',
      frameSize: '52-16-138',
      targetGender: 'Nữ',
      manufacturerPrice: 6800000,
      costPrice: 4400000,
      sellPrice: 6200000,
      stockQuantity: 5,
    },
    {
      sku: 'BL-KID-TR90-01',
      brandCode: 'BOLON',
      category: OpticalProductCategory.FRAME,
      name: 'Gọng trẻ em Bolon Kids TR90 dẻo chống gãy (Xanh Navy)',
      unit: 'Chiếc',
      frameMaterial: 'TR90 dẻo',
      frameStyle: 'Nguyên khung',
      frameColor: 'Xanh Navy',
      frameSize: '46-16-132',
      targetGender: 'Trẻ em',
      manufacturerPrice: 1250000,
      costPrice: 720000,
      sellPrice: 1100000,
      stockQuantity: 20,
    },
    {
      sku: 'ACC-SPRAY-CLEAN',
      brandCode: 'ZEISS',
      category: OpticalProductCategory.ACCESSORY,
      name: 'Bộ xịt rửa tròng kính Zeiss Lens Cleaning Kit 60ml + Khăn Microfiber',
      unit: 'Bộ',
      manufacturerPrice: 180000,
      costPrice: 95000,
      sellPrice: 150000,
      stockQuantity: 60,
    },
  ];

  for (const prod of productsData) {
    const brandId = brandMap.get(prod.brandCode)!;
    const { brandCode: _bc, ...rest } = prod;
    await prisma.opticalProduct.upsert({
      where: { sku: prod.sku },
      update: {},
      create: {
        ...rest,
        brandId,
        lastPriceUpdatedAt: new Date(),
      },
    });
  }

  console.log('ClinicEyes HIS Seed completed successfully!');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
