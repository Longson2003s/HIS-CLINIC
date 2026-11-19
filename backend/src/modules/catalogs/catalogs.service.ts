import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DrugType, Prisma, RoomType, ServiceCategory } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { encryptSecret } from '../../common/utils/crypto.util';
import { UpsertClinicConfigDto } from './dto/clinic-config.dto';
import { CreateRoomDto, UpdateRoomDto } from './dto/room.dto';
import { CreateDoctorDto, UpdateDoctorDto } from './dto/doctor.dto';
import { CreateServiceDto, UpdateServiceDto } from './dto/service.dto';
import { CreateMedicineDto, UpdateMedicineDto } from './dto/medicine.dto';
import { BulkImportIcd10Dto, CreateIcd10Dto, UpdateIcd10Dto } from './dto/icd10.dto';

@Injectable()
export class CatalogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  // ===========================================================================
  // 1. CLINIC CONFIG (CSKCB & CỔNG ĐƠN THUỐC QUỐC GIA)
  // ===========================================================================

  async getClinicConfig() {
    const config = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!config) return null;

    const { clinicToken, ...safeConfig } = config;
    return {
      ...safeConfig,
      hasClinicToken: Boolean(clinicToken && clinicToken.length > 0),
    };
  }

  async upsertClinicConfig(dto: UpsertClinicConfigDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!existing && (!dto.clinicToken || !dto.clinicToken.trim())) {
      throw new BadRequestException('Cần nhập clinic_token khi thiết lập cấu hình phòng khám lần đầu');
    }

    const encryptedToken = dto.clinicToken?.trim()
      ? encryptSecret(dto.clinicToken.trim())
      : existing!.clinicToken;

    const payload = {
      maCskcb: dto.maCskcb.trim().toUpperCase(),
      clinicName: dto.clinicName.trim(),
      address: dto.address.trim(),
      phone: dto.phone?.trim() || null,
      taxCode: dto.taxCode?.trim() || null,
      representativeName: dto.representativeName?.trim() || null,
      apiEndpoint: dto.apiEndpoint?.trim() || 'https://donthuocquocgia.vn/api/v1',
      clinicToken: encryptedToken,
      requireExamPaymentBeforeConsult:
        dto.requireExamPaymentBeforeConsult ?? existing?.requireExamPaymentBeforeConsult ?? true,
      vietqrBankBin: dto.vietqrBankBin?.trim() || null,
      vietqrAccountNo: dto.vietqrAccountNo?.trim() || null,
      vietqrAccountName: dto.vietqrAccountName?.trim() || null,
    };

    const saved = existing
      ? await this.prisma.clinicConfig.update({
          where: { id: existing.id },
          data: payload,
        })
      : await this.prisma.clinicConfig.create({
          data: payload,
        });

    await this.auditLog.record({
      userId: actorId,
      action: 'CLINIC_CONFIG_UPSERT',
      entityType: 'ClinicConfig',
      entityId: saved.id,
      newValues: {
        maCskcb: saved.maCskcb,
        clinicName: saved.clinicName,
        apiEndpoint: saved.apiEndpoint,
        requireExamPaymentBeforeConsult: saved.requireExamPaymentBeforeConsult,
        tokenRotated: Boolean(dto.clinicToken?.trim()),
      },
      ipAddress,
    });

    const { clinicToken: _hidden, ...safeResult } = saved;
    return {
      ...safeResult,
      hasClinicToken: true,
    };
  }

  // ===========================================================================
  // 2. ROOMS (PHÒNG KHÁM & PHÒNG CLS)
  // ===========================================================================

  async listRooms(params: { roomType?: RoomType; isActive?: boolean }) {
    return this.prisma.room.findMany({
      where: {
        ...(params.roomType ? { roomType: params.roomType } : {}),
        ...(typeof params.isActive === 'boolean' ? { isActive: params.isActive } : {}),
      },
      orderBy: [{ roomType: 'asc' }, { code: 'asc' }],
    });
  }

  async createRoom(dto: CreateRoomDto, actorId: string, ipAddress?: string) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.prisma.room.findUnique({ where: { code } });
    if (exists) {
      throw new ConflictException(`Mã phòng ${code} đã tồn tại`);
    }

    const created = await this.prisma.room.create({
      data: {
        code,
        name: dto.name.trim(),
        department: dto.department.trim(),
        roomType: dto.roomType,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'ROOM_CREATE',
      entityType: 'Room',
      entityId: created.id,
      newValues: { code: created.code, name: created.name, roomType: created.roomType },
      ipAddress,
    });

    return created;
  }

  async updateRoom(id: string, dto: UpdateRoomDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.room.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy phòng');

    const updated = await this.prisma.room.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.department !== undefined ? { department: dto.department.trim() } : {}),
        ...(dto.roomType !== undefined ? { roomType: dto.roomType } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'ROOM_UPDATE',
      entityType: 'Room',
      entityId: id,
      oldValues: { name: existing.name, isActive: existing.isActive },
      newValues: { name: updated.name, isActive: updated.isActive },
      ipAddress,
    });

    return updated;
  }

  // ===========================================================================
  // 3. DOCTORS (DANH MỤC BÁC SĨ & TOKEN LIÊN THÔNG BYT)
  // ===========================================================================

  async listDoctors(params: { isActive?: boolean; search?: string }) {
    const doctors = await this.prisma.doctor.findMany({
      where: {
        ...(typeof params.isActive === 'boolean' ? { isActive: params.isActive } : {}),
        ...(params.search
          ? {
              OR: [
                { fullName: { contains: params.search, mode: 'insensitive' } },
                { maLienThongBacSi: { contains: params.search, mode: 'insensitive' } },
                { specialty: { contains: params.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        user: { select: { id: true, username: true, role: true, isActive: true } },
        defaultRoom: { select: { id: true, code: true, name: true, department: true } },
      },
      orderBy: { fullName: 'asc' },
    });

    return doctors.map(({ doctorToken, ...safe }) => ({
      ...safe,
      hasDoctorToken: Boolean(doctorToken && doctorToken.length > 0),
    }));
  }

  async createDoctor(dto: CreateDoctorDto, actorId: string, ipAddress?: string) {
    const maLienThong = dto.maLienThongBacSi.trim();
    const exists = await this.prisma.doctor.findUnique({
      where: { maLienThongBacSi: maLienThong },
    });
    if (exists) {
      throw new ConflictException(`Mã liên thông bác sĩ ${maLienThong} đã tồn tại`);
    }

    if (dto.userId) {
      const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
      if (!user) throw new NotFoundException('Không tìm thấy tài khoản người dùng liên kết');
      if (user.role !== 'DOCTOR') {
        throw new BadRequestException('Tài khoản liên kết hồ sơ bác sĩ phải có vai trò DOCTOR');
      }
    }

    const created = await this.prisma.doctor.create({
      data: {
        userId: dto.userId || null,
        fullName: dto.fullName.trim(),
        specialty: dto.specialty?.trim() || null,
        licenseNumber: dto.licenseNumber?.trim() || null,
        maLienThongBacSi: maLienThong,
        doctorToken: encryptSecret(dto.doctorToken.trim()),
        digitalSignatureCert: dto.digitalSignatureCert?.trim() || null,
        defaultRoomId: dto.defaultRoomId || null,
        isActive: dto.isActive ?? true,
      },
      include: {
        user: { select: { id: true, username: true, role: true } },
        defaultRoom: { select: { id: true, code: true, name: true } },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'DOCTOR_CREATE',
      entityType: 'Doctor',
      entityId: created.id,
      newValues: {
        fullName: created.fullName,
        maLienThongBacSi: created.maLienThongBacSi,
        defaultRoomId: created.defaultRoomId,
      },
      ipAddress,
    });

    const { doctorToken: _hidden, ...safe } = created;
    return { ...safe, hasDoctorToken: true };
  }

  async updateDoctor(id: string, dto: UpdateDoctorDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.doctor.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy bác sĩ');

    if (dto.userId) {
      const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
      if (!user || user.role !== 'DOCTOR') {
        throw new BadRequestException('Tài khoản liên kết không hợp lệ hoặc không có vai trò DOCTOR');
      }
    }

    const updated = await this.prisma.doctor.update({
      where: { id },
      data: {
        ...(dto.userId !== undefined ? { userId: dto.userId } : {}),
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.specialty !== undefined ? { specialty: dto.specialty?.trim() || null } : {}),
        ...(dto.licenseNumber !== undefined ? { licenseNumber: dto.licenseNumber?.trim() || null } : {}),
        ...(dto.maLienThongBacSi !== undefined
          ? { maLienThongBacSi: dto.maLienThongBacSi.trim() }
          : {}),
        ...(dto.doctorToken?.trim()
          ? { doctorToken: encryptSecret(dto.doctorToken.trim()) }
          : {}),
        ...(dto.digitalSignatureCert !== undefined
          ? { digitalSignatureCert: dto.digitalSignatureCert?.trim() || null }
          : {}),
        ...(dto.defaultRoomId !== undefined ? { defaultRoomId: dto.defaultRoomId } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        user: { select: { id: true, username: true, role: true } },
        defaultRoom: { select: { id: true, code: true, name: true } },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'DOCTOR_UPDATE',
      entityType: 'Doctor',
      entityId: id,
      oldValues: {
        fullName: existing.fullName,
        maLienThongBacSi: existing.maLienThongBacSi,
        isActive: existing.isActive,
      },
      newValues: {
        fullName: updated.fullName,
        maLienThongBacSi: updated.maLienThongBacSi,
        isActive: updated.isActive,
        tokenRotated: Boolean(dto.doctorToken?.trim()),
      },
      ipAddress,
    });

    const { doctorToken: _hidden, ...safe } = updated;
    return { ...safe, hasDoctorToken: true };
  }

  // ===========================================================================
  // 4. SERVICES (CÔNG KHÁM & DỊCH VỤ CẬN LÂM SÀNG)
  // ===========================================================================

  async listServices(params: {
    category?: ServiceCategory;
    isActive?: boolean;
    search?: string;
  }) {
    return this.prisma.service.findMany({
      where: {
        ...(params.category ? { category: params.category } : {}),
        ...(typeof params.isActive === 'boolean' ? { isActive: params.isActive } : {}),
        ...(params.search
          ? {
              OR: [
                { code: { contains: params.search, mode: 'insensitive' } },
                { name: { contains: params.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        defaultRoom: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async createService(dto: CreateServiceDto, actorId: string, ipAddress?: string) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.prisma.service.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Mã dịch vụ ${code} đã tồn tại`);

    const created = await this.prisma.service.create({
      data: {
        code,
        nationalServiceCode: dto.nationalServiceCode?.trim() || null,
        name: dto.name.trim(),
        category: dto.category,
        unit: dto.unit?.trim() || 'Lần',
        unitPrice: dto.unitPrice,
        defaultRoomId: dto.defaultRoomId || null,
        referenceRange: (dto.referenceRange as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        isActive: dto.isActive ?? true,
      },
      include: {
        defaultRoom: { select: { id: true, code: true, name: true } },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'SERVICE_CREATE',
      entityType: 'Service',
      entityId: created.id,
      newValues: { code: created.code, name: created.name, unitPrice: Number(created.unitPrice) },
      ipAddress,
    });

    return created;
  }

  async updateService(id: string, dto: UpdateServiceDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.service.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy dịch vụ');

    const updated = await this.prisma.service.update({
      where: { id },
      data: {
        ...(dto.nationalServiceCode !== undefined
          ? { nationalServiceCode: dto.nationalServiceCode?.trim() || null }
          : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
        ...(dto.unitPrice !== undefined ? { unitPrice: dto.unitPrice } : {}),
        ...(dto.defaultRoomId !== undefined ? { defaultRoomId: dto.defaultRoomId } : {}),
        ...(dto.referenceRange !== undefined
          ? {
              referenceRange:
                dto.referenceRange === null
                  ? Prisma.JsonNull
                  : (dto.referenceRange as Prisma.InputJsonValue),
            }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        defaultRoom: { select: { id: true, code: true, name: true } },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'SERVICE_UPDATE',
      entityType: 'Service',
      entityId: id,
      oldValues: { name: existing.name, unitPrice: Number(existing.unitPrice) },
      newValues: { name: updated.name, unitPrice: Number(updated.unitPrice) },
      ipAddress,
    });

    return updated;
  }

  // ===========================================================================
  // 5. MEDICINES (DANH MỤC THUỐC BẮT BUỘC MÃ DƯỢC QUỐC GIA)
  // ===========================================================================

  async listMedicines(params: {
    drugType?: DrugType;
    isActive?: boolean;
    search?: string;
    limit?: number;
  }) {
    return this.prisma.medicine.findMany({
      where: {
        ...(params.drugType ? { drugType: params.drugType } : {}),
        ...(typeof params.isActive === 'boolean' ? { isActive: params.isActive } : {}),
        ...(params.search
          ? {
              OR: [
                { name: { contains: params.search, mode: 'insensitive' } },
                { activeIngredient: { contains: params.search, mode: 'insensitive' } },
                { internalCode: { contains: params.search, mode: 'insensitive' } },
                { nationalDrugCode: { contains: params.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      take: params.limit && params.limit > 0 ? Math.min(params.limit, 200) : 100,
      orderBy: { name: 'asc' },
    });
  }

  async createMedicine(dto: CreateMedicineDto, actorId: string, ipAddress?: string) {
    const internalCode = dto.internalCode.trim().toUpperCase();
    const nationalDrugCode = dto.nationalDrugCode.trim();
    if (!nationalDrugCode) {
      throw new BadRequestException('Bắt buộc phải nhập Mã dược quốc gia / Số ĐKLH');
    }

    const exists = await this.prisma.medicine.findUnique({ where: { internalCode } });
    if (exists) throw new ConflictException(`Mã thuốc nội bộ ${internalCode} đã tồn tại`);

    const created = await this.prisma.medicine.create({
      data: {
        internalCode,
        nationalDrugCode,
        name: dto.name.trim(),
        activeIngredient: dto.activeIngredient.trim(),
        concentration: dto.concentration?.trim() || null,
        dosageForm: dto.dosageForm?.trim() || null,
        route: dto.route?.trim() || null,
        unit: dto.unit.trim(),
        drugType: dto.drugType,
        unitPrice: dto.unitPrice,
        stockQuantity: dto.stockQuantity ?? 0,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'MEDICINE_CREATE',
      entityType: 'Medicine',
      entityId: created.id,
      newValues: {
        internalCode: created.internalCode,
        nationalDrugCode: created.nationalDrugCode,
        name: created.name,
        drugType: created.drugType,
      },
      ipAddress,
    });

    return created;
  }

  async updateMedicine(id: string, dto: UpdateMedicineDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.medicine.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy thuốc');

    if (dto.nationalDrugCode !== undefined && !dto.nationalDrugCode.trim()) {
      throw new BadRequestException('Mã dược quốc gia / Số ĐKLH không được phép để trống');
    }

    const updated = await this.prisma.medicine.update({
      where: { id },
      data: {
        ...(dto.nationalDrugCode !== undefined
          ? { nationalDrugCode: dto.nationalDrugCode.trim() }
          : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.activeIngredient !== undefined
          ? { activeIngredient: dto.activeIngredient.trim() }
          : {}),
        ...(dto.concentration !== undefined
          ? { concentration: dto.concentration?.trim() || null }
          : {}),
        ...(dto.dosageForm !== undefined ? { dosageForm: dto.dosageForm?.trim() || null } : {}),
        ...(dto.route !== undefined ? { route: dto.route?.trim() || null } : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
        ...(dto.drugType !== undefined ? { drugType: dto.drugType } : {}),
        ...(dto.unitPrice !== undefined ? { unitPrice: dto.unitPrice } : {}),
        ...(dto.stockQuantity !== undefined ? { stockQuantity: dto.stockQuantity } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'MEDICINE_UPDATE',
      entityType: 'Medicine',
      entityId: id,
      oldValues: {
        nationalDrugCode: existing.nationalDrugCode,
        unitPrice: Number(existing.unitPrice),
        stockQuantity: existing.stockQuantity,
      },
      newValues: {
        nationalDrugCode: updated.nationalDrugCode,
        unitPrice: Number(updated.unitPrice),
        stockQuantity: updated.stockQuantity,
      },
      ipAddress,
    });

    return updated;
  }

  // ===========================================================================
  // 6. ICD-10 CATALOG (TRA CỨU NHANH MÃ BỆNH CHO BÁC SĨ < 30s)
  // ===========================================================================

  async searchIcd10(params: { search?: string; isActive?: boolean; limit?: number }) {
    const q = params.search?.trim();
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 100) : 30;

    return this.prisma.icd10Catalog.findMany({
      where: {
        ...(typeof params.isActive === 'boolean' ? { isActive: params.isActive } : { isActive: true }),
        ...(q
          ? {
              OR: [
                { code: { startsWith: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
                { nameVi: { contains: q, mode: 'insensitive' } },
                { nameEn: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      take: limit,
      orderBy: { code: 'asc' },
    });
  }

  async createIcd10(dto: CreateIcd10Dto, actorId: string, ipAddress?: string) {
    const code = dto.code.trim().toUpperCase();
    const saved = await this.prisma.icd10Catalog.upsert({
      where: { code },
      update: {
        nameVi: dto.nameVi.trim(),
        nameEn: dto.nameEn?.trim() || null,
        chapter: dto.chapter?.trim() || null,
        isActive: dto.isActive ?? true,
      },
      create: {
        code,
        nameVi: dto.nameVi.trim(),
        nameEn: dto.nameEn?.trim() || null,
        chapter: dto.chapter?.trim() || null,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'ICD10_UPSERT',
      entityType: 'Icd10Catalog',
      entityId: saved.code,
      newValues: { code: saved.code, nameVi: saved.nameVi },
      ipAddress,
    });

    return saved;
  }

  async bulkImportIcd10(dto: BulkImportIcd10Dto, actorId: string, ipAddress?: string) {
    const results = await this.prisma.$transaction(
      dto.items.map((item) => {
        const code = item.code.trim().toUpperCase();
        return this.prisma.icd10Catalog.upsert({
          where: { code },
          update: {
            nameVi: item.nameVi.trim(),
            nameEn: item.nameEn?.trim() || null,
            chapter: item.chapter?.trim() || null,
            isActive: item.isActive ?? true,
          },
          create: {
            code,
            nameVi: item.nameVi.trim(),
            nameEn: item.nameEn?.trim() || null,
            chapter: item.chapter?.trim() || null,
            isActive: item.isActive ?? true,
          },
        });
      }),
    );

    await this.auditLog.record({
      userId: actorId,
      action: 'ICD10_BULK_IMPORT',
      entityType: 'Icd10Catalog',
      entityId: 'BULK',
      newValues: { importedCount: results.length },
      ipAddress,
    });

    return { importedCount: results.length };
  }

  async updateIcd10(codeParam: string, dto: UpdateIcd10Dto, actorId: string, ipAddress?: string) {
    const code = codeParam.trim().toUpperCase();
    const existing = await this.prisma.icd10Catalog.findUnique({ where: { code } });
    if (!existing) throw new NotFoundException(`Không tìm thấy mã ICD-10 ${code}`);

    const updated = await this.prisma.icd10Catalog.update({
      where: { code },
      data: {
        ...(dto.nameVi !== undefined ? { nameVi: dto.nameVi.trim() } : {}),
        ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn?.trim() || null } : {}),
        ...(dto.chapter !== undefined ? { chapter: dto.chapter?.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'ICD10_UPDATE',
      entityType: 'Icd10Catalog',
      entityId: code,
      oldValues: { nameVi: existing.nameVi, isActive: existing.isActive },
      newValues: { nameVi: updated.nameVi, isActive: updated.isActive },
      ipAddress,
    });

    return updated;
  }
}
