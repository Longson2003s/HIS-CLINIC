import { PrismaClient, UserRole, RoomType, ServiceCategory, DrugType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { encryptSecret } from '../src/common/utils/crypto.util';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding HIS Outpatient Clinic database...');

  const defaultPasswordHash = await bcrypt.hash('HisClinic@123', 10);

  // 1. Clinic Config (Mã CSKCB 5 ký tự chuẩn BYT)
  await prisma.clinicConfig.upsert({
    where: { maCskcb: '79001' },
    update: {},
    create: {
      maCskcb: '79001',
      clinicName: 'Phòng Khám Đa Khoa Quốc Tế Demo HIS',
      address: '123 Nguyễn Văn Trỗi, Quận Phú Nhuận, TP. Hồ Chí Minh',
      phone: '02838445566',
      taxCode: '0312345678',
      representativeName: 'BS.CKII Nguyễn Minh Quân',
      apiEndpoint: process.env.NATIONAL_RX_API_BASE_URL || 'https://donthuocquocgia.vn/api/v1',
      clinicToken: encryptSecret('DEMO_CLINIC_TOKEN_79001'),
      requireExamPaymentBeforeConsult: true,
      vietqrBankBin: '970436',
      vietqrAccountNo: '0071001234567',
      vietqrAccountName: 'PHONG KHAM DA KHOA HIS DEMO',
    },
  });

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
    },
  });

  // 4. Doctors (với mã liên thông BYT & doctor_token đã mã hóa)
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

  // 6. Services (Công khám & CLS)
  const services = [
    { code: 'DV-KHAM-NOI', name: 'Khám Nội tổng quát', category: ServiceCategory.EXAMINATION, unitPrice: 150000, defaultRoomId: roomNoi.id },
    { code: 'DV-KHAM-NHI', name: 'Khám Nhi khoa', category: ServiceCategory.EXAMINATION, unitPrice: 180000, defaultRoomId: roomNhi.id },
    { code: 'XN-CTM', name: 'Tổng phân tích tế bào máu ngoại vi (CBC)', category: ServiceCategory.LAB, unitPrice: 120000, defaultRoomId: roomLab.id },
    { code: 'XN-GLU', name: 'Định lượng Glucose máu đói', category: ServiceCategory.LAB, unitPrice: 60000, defaultRoomId: roomLab.id },
    { code: 'XN-CRP', name: 'Định lượng CRP (C-Reactive Protein)', category: ServiceCategory.LAB, unitPrice: 150000, defaultRoomId: roomLab.id },
    { code: 'CDHA-SAB', name: 'Siêu âm ổ bụng tổng quát', category: ServiceCategory.IMAGING, unitPrice: 200000, defaultRoomId: roomImaging.id },
    { code: 'CDHA-XQN', name: 'Chụp X-quang ngực thẳng kỹ thuật số', category: ServiceCategory.IMAGING, unitPrice: 180000, defaultRoomId: roomImaging.id },
  ];

  for (const svc of services) {
    await prisma.service.upsert({
      where: { code: svc.code },
      update: {},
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
