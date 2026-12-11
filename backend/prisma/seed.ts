import {
  PrismaClient,
  UserRole,
  RoomType,
  ServiceCategory,
  OpticalBrandScope,
  OpticalProductCategory,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { encryptSecret } from '../src/common/utils/crypto.util';
import { officialMedicines } from './data/official-medicines';
import { officialLensBrands, officialLensProducts } from './data/official-optical-lenses';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding ClinicEyes HIS (Ophthalmology & Optical Clinic) database...');

  const defaultPasswordHash = await bcrypt.hash('HisClinic@123', 10);

  // 1. Clinic Config (HỘ KINH DOANH PHÒNG KHÁM MẮT BÁC SĨ THOẠI — chỉnh sửa tự do trong /admin)
  const clinicPayload = {
    maCskcb: '79EYE',
    clinicName: 'PHÒNG KHÁM MẮT BÁC SĨ THOẠI',
    healthDepartment: 'Sở Y tế TP. Hồ Chí Minh',
    organizationForm: 'Phòng khám chuyên khoa Mắt',
    province: 'TP.HCM',
    ward: 'Phường Tân Hưng',
    address: '2/4 Đường 79, phường Tân Hưng, TP.HCM',
    phone: '0909 997 989',
    secondaryPhone: '0866 123 168',
    email: 'lienhe@cliniceyes.vn',
    contactEmailPortal: 'cliniceyes@hisclinic.vn',
    website: null,
    taxCode: '41G8041059',
    businessLicenseDate: '13/06/2019',
    insuranceCode: 'EYE',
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
    apiEndpoint: process.env.NATIONAL_RX_API_BASE_URL || 'https://donthuocquocgia.vn/api/v1',
    clinicToken: encryptSecret(process.env.SEED_CLINIC_TOKEN || 'CHANGE_ME_CLINIC_TOKEN'),
    requireExamPaymentBeforeConsult: true,
    enableNationalPrescriptionSync: true,
    vietqrBankBin: '970436',
    vietqrAccountNo: '0071001234567',
    vietqrAccountName: 'PHONG KHAM MAT BAC SI THOAI',
    printFormTemplates: {
      header: {
        logoUrl: '/clinic-logo.jpg',
        logoBadgeTop: 'DR',
        logoBadgeBottom: 'THOẠI',
        phoneLabel: 'ĐT',
        hotlineLabel: 'Hotline',
        workingHoursPrefix: 'Giờ làm việc:',
        showWebsite: true,
        showWorkingHours: true,
      },
    },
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
    update: {
      fullName: 'BS. Nguyễn Thanh Thoại',
      phone: '0909997989',
    },
    create: {
      username: 'bs.mat01',
      email: 'bs.mat01@cliniceyes.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'BS. Nguyễn Thanh Thoại',
      phone: '0909997989',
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
      fullName: 'BS. Nguyễn Thanh Thoại',
      dob: '28/12/1973',
      cccd: '082073000270',
      specialty: 'Chuyên khoa Mắt',
      licenseNumber: '012368/HCM-CCHN',
      licenseIssueDate: '04/12/2013',
      licenseIssuer: 'Sở Y tế TP.HCM',
      defaultRoomId: roomMat1.id,
    },
    create: {
      userId: doctorUser1.id,
      fullName: 'BS. Nguyễn Thanh Thoại',
      dob: '28/12/1973',
      cccd: '082073000270',
      specialty: 'Chuyên khoa Mắt',
      licenseNumber: '012368/HCM-CCHN',
      licenseIssueDate: '04/12/2013',
      licenseIssuer: 'Sở Y tế TP.HCM',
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
    { code: '15.0013', name: 'Soi đáy mắt chuyên sâu (có giãn đồng tử)', specialtyGroup: 'Mắt - Thăm dò chức năng', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 120000 },
    { code: '15.0015', name: 'Siêu âm mắt A / B đánh giá bán phần sau', specialtyGroup: 'Mắt - Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 120000 },
    { code: '15.0018', name: 'Đo công suất thể thủy tinh nhân tạo (Biometry / IOL Master)', specialtyGroup: 'Mắt - Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 220000 },
    { code: '15.0020', name: 'Đo thị trường tự động (Humphrey Visual Field)', specialtyGroup: 'Mắt - Thăm dò chức năng', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 240000 },
    { code: '15.0025', name: 'Chụp bản đồ giác mạc (Pentacam / Corneal Topography)', specialtyGroup: 'Mắt - Chẩn đoán hình ảnh', category: ServiceCategory.IMAGING, surgicalClass: 'KPL', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 320000 },
    { code: '15.0101', name: 'Lấy dị vật giác mạc / kết mạc nông dưới sinh hiển vi', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 120000 },
    { code: '15.0105', name: 'Bơm rửa lệ đạo thông tắc lệ đạo', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 95000 },
    { code: '15.0110', name: 'Chích chắp / nặn lẹo mí mắt', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 185000 },
    { code: '15.0115', name: 'Rửa cùng đồ mắt, lấy sạn vôi kết mạc', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 85000 },
    { code: '15.0120', name: 'Nhổ lông xiêu', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 60000 },
    { code: '15.0125', name: 'Cắt chỉ khâu da mi / quanh mắt', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 100000 },
    { code: '15.0130', name: 'Nặn tuyến bờ mi (tuyến Meibomius)', specialtyGroup: 'Mắt - Thủ thuật', category: ServiceCategory.PROCEDURE, surgicalClass: 'L3', circularRef: 'TT 23/2024/TT-BYT', referencePrice: 150000 },
  ];

  for (const tech of standardTechnicals) {
    await prisma.standardTechnicalCatalog.upsert({
      where: { code: tech.code },
      update: tech,
      create: tech,
    });
  }

  // 7. Services (Bảng giá dịch vụ chính thức — Phòng khám Mắt Bác sĩ Thoại)
  const services = [
    { code: 'DV-KHAM-MAT', nationalServiceCode: '01.0007', standardTechnicalCode: '01.0007', name: 'Khám mắt tổng quát', category: ServiceCategory.EXAMINATION, unit: 'Lần', unitPrice: 300000, defaultRoomId: roomMat1.id },
    { code: 'DV-KHAM-KX', nationalServiceCode: '01.0007', standardTechnicalCode: '01.0007', name: 'Khám, tư vấn khúc xạ', category: ServiceCategory.EXAMINATION, unit: 'Lần', unitPrice: 300000, defaultRoomId: roomMat1.id },
    { code: 'CLS-NHAN-AP', nationalServiceCode: '15.0005', standardTechnicalCode: '15.0005', name: 'Đo nhãn áp', category: ServiceCategory.IMAGING, unit: 'Lần', unitPrice: 100000, defaultRoomId: roomClsMat.id },
    { code: 'CLS-SOI-DAY-MAT', nationalServiceCode: '15.0013', standardTechnicalCode: '15.0013', name: 'Soi đáy mắt chuyên sâu (Dãn đồng tử)', category: ServiceCategory.IMAGING, unit: 'Lần', unitPrice: 200000, defaultRoomId: roomClsMat.id },
    { code: 'TT-DVKM', nationalServiceCode: '15.0101', standardTechnicalCode: '15.0101', name: 'Lấy dị vật kết mạc', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 100000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-DVGM-NONG', nationalServiceCode: '15.0101', standardTechnicalCode: '15.0101', name: 'Lấy dị vật giác mạc nông', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 100000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-DVGM-SAU', nationalServiceCode: '15.0101', standardTechnicalCode: '15.0101', name: 'Lấy dị vật giác mạc sâu', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 200000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-NHO-LONG-XIEU', nationalServiceCode: '15.0120', standardTechnicalCode: '15.0120', name: 'Nhổ lông xiêu', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 100000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-RUA-CUNG-DO', nationalServiceCode: '15.0115', standardTechnicalCode: '15.0115', name: 'Rửa cùng đồ', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 100000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-SOI-GIAC-MAC', nationalServiceCode: '15.0101', standardTechnicalCode: '15.0101', name: 'Lấy sợi giác mạc', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 200000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-SANVOI', nationalServiceCode: '15.0115', standardTechnicalCode: '15.0115', name: 'Lấy sạn vôi', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 200000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-CAT-CHI', nationalServiceCode: '15.0125', standardTechnicalCode: '15.0125', name: 'Cắt chỉ khâu da', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 200000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-THONG-LE-DAO', nationalServiceCode: '15.0105', standardTechnicalCode: '15.0105', name: 'Thông lệ đạo 1 mắt', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 300000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-NAN-TUYEN-BO-MI', nationalServiceCode: '15.0130', standardTechnicalCode: '15.0130', name: 'Nặn tuyến bờ mi', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 300000, defaultRoomId: roomThuThuatMat.id },
    { code: 'TT-CHICH-CHAP', nationalServiceCode: '15.0110', standardTechnicalCode: '15.0110', name: 'Chích chắp', category: ServiceCategory.PROCEDURE, unit: 'Lần', unitPrice: 300000, defaultRoomId: roomThuThuatMat.id },
  ];

  for (const svc of services) {
    await prisma.service.upsert({
      where: { code: svc.code },
      update: {
        name: svc.name,
        category: svc.category,
        unit: svc.unit,
        unitPrice: svc.unitPrice,
        nationalServiceCode: svc.nationalServiceCode,
        standardTechnicalCode: svc.standardTechnicalCode,
        defaultRoomId: svc.defaultRoomId,
        isActive: true,
      },
      create: svc,
    });
  }

  const officialServiceCodes = new Set(services.map((s) => s.code));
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

  // 8. Thuốc & Bảng giá chính thức (106 thuốc từ danh mục chính thức)
  for (const med of officialMedicines) {
    await prisma.medicine.upsert({
      where: { internalCode: med.internalCode },
      update: {
        nationalDrugCode: med.nationalDrugCode,
        name: med.name,
        activeIngredient: med.activeIngredient,
        concentration: med.concentration,
        dosageForm: med.dosageForm,
        route: med.route,
        unit: med.unit,
        drugType: med.drugType,
        unitPrice: med.unitPrice,
        isActive: true,
      },
      create: med,
    });
  }

  const officialMedCodes = new Set(officialMedicines.map((m) => m.internalCode));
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

  // 9. Master Data Kính thuốc: Hãng kính (OpticalBrand)
  const brandsData = [
    ...officialLensBrands,
    { code: 'ZEISS', name: 'Zeiss', country: 'Đức', scope: OpticalBrandScope.LENS, defaultMarginPct: 35, contactNote: 'Tròng kính Đức & phụ kiện chăm sóc kính' },
    { code: 'HOYA', name: 'Hoya', country: 'Nhật Bản', scope: OpticalBrandScope.LENS, defaultMarginPct: 32, contactNote: 'Tròng kính Nhật Bản' },
    { code: 'RAYBAN', name: 'Ray-Ban', country: 'Ý', scope: OpticalBrandScope.FRAME, defaultMarginPct: 38, contactNote: 'Gọng kính chính hãng Luxottica' },
    { code: 'BOLON', name: 'Bolon', country: 'Pháp / EssilorLuxottica', scope: OpticalBrandScope.FRAME, defaultMarginPct: 40, contactNote: 'Gọng kính Titanium & Acetate thời trang' },
    { code: 'CHARMANT', name: 'Charmant', country: 'Nhật Bản', scope: OpticalBrandScope.FRAME, defaultMarginPct: 35, contactNote: 'Gọng Titanium siêu nhẹ Line Art / Z-Titanium' },
  ];

  const brandMap = new Map<string, string>();
  for (const b of brandsData) {
    const saved = await prisma.opticalBrand.upsert({
      where: { code: b.code },
      update: {
        name: b.name,
        country: b.country,
        scope: b.scope,
        defaultMarginPct: b.defaultMarginPct,
        contactNote: b.contactNote,
        isActive: true,
      },
      create: b,
    });
    brandMap.set(b.code, saved.id);
  }

  // 10. Master Data Tròng kính (từ bảng giá chính thức các hãng) & Gọng kính / Phụ kiện
  for (const lens of officialLensProducts) {
    const brandId = brandMap.get(lens.brandCode)!;
    const { brandCode: _bc, ...rest } = lens;
    await prisma.opticalProduct.upsert({
      where: { sku: lens.sku },
      update: {
        brandId,
        category: rest.category,
        name: rest.name,
        unit: rest.unit,
        refractiveIndex: rest.refractiveIndex ?? null,
        lensDesign: rest.lensDesign ?? null,
        coatings: rest.coatings ?? [],
        sphMin: rest.sphMin ?? null,
        sphMax: rest.sphMax ?? null,
        cylMin: rest.cylMin ?? null,
        cylMax: rest.cylMax ?? null,
        isRxOrder: rest.isRxOrder ?? false,
        manufacturerPrice: rest.manufacturerPrice,
        sellPrice: rest.sellPrice,
        notes: rest.notes ?? null,
        isActive: true,
        lastPriceUpdatedAt: new Date(),
      },
      create: {
        ...rest,
        brandId,
        lastPriceUpdatedAt: new Date(),
      },
    });
  }

  const officialLensSkus = new Set(officialLensProducts.map((l) => l.sku));
  const existingLenses = await prisma.opticalProduct.findMany({
    where: { category: OpticalProductCategory.LENS },
    include: {
      _count: { select: { invoiceItems: true, lensPrescriptions: true, framePrescriptions: true } },
    },
  });
  for (const oldLens of existingLenses) {
    if (!officialLensSkus.has(oldLens.sku)) {
      const refs =
        oldLens._count.invoiceItems +
        oldLens._count.lensPrescriptions +
        oldLens._count.framePrescriptions;
      if (refs === 0) {
        await prisma.opticalProduct.delete({ where: { id: oldLens.id } });
      } else {
        await prisma.opticalProduct.update({ where: { id: oldLens.id }, data: { isActive: false } });
      }
    }
  }

  const frameAndAccessoryProducts = [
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

  for (const prod of frameAndAccessoryProducts) {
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
