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
import {
  normalizeVietnameseKey,
  validateVietnamNationalDrugCode,
} from '../../common/utils/moh-standards.util';
import { UpsertClinicConfigDto } from './dto/clinic-config.dto';
import { UpdatePrintFormTemplatesDto } from './dto/print-form-templates.dto';
import { CreateRoomDto, UpdateRoomDto } from './dto/room.dto';
import { CreateDoctorDto, UpdateDoctorDto } from './dto/doctor.dto';
import { CreateServiceDto, UpdateServiceDto } from './dto/service.dto';
import { CreateMedicineDto, UpdateMedicineDto } from './dto/medicine.dto';
import { BulkImportIcd10Dto, CreateIcd10Dto, UpdateIcd10Dto } from './dto/icd10.dto';
import {
  CreateStandardTechnicalDto,
  UpdateStandardTechnicalDto,
} from './dto/standard-technical.dto';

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
      healthDepartment: dto.healthDepartment?.trim() || null,
      organizationForm: dto.organizationForm?.trim() || null,
      province: dto.province?.trim() || null,
      ward: dto.ward?.trim() || null,
      address: dto.address.trim(),
      phone: dto.phone?.trim() || null,
      secondaryPhone: dto.secondaryPhone?.trim() || null,
      email: dto.email?.trim() || null,
      contactEmailPortal: dto.contactEmailPortal?.trim() || null,
      website: dto.website?.trim() || null,
      taxCode: dto.taxCode?.trim() || null,
      businessLicenseDate: dto.businessLicenseDate?.trim() || null,
      insuranceCode: dto.insuranceCode?.trim() || null,
      operatingLicenseNo: dto.operatingLicenseNo?.trim() || null,
      operatingLicenseDate: dto.operatingLicenseDate?.trim() || null,
      operatingLicenseIssuer: dto.operatingLicenseIssuer?.trim() || null,
      representativeName: dto.representativeName?.trim() || null,
      representativeCccd: dto.representativeCccd?.trim() || null,
      representativeCchnNo: dto.representativeCchnNo?.trim() || null,
      representativeCchnDate: dto.representativeCchnDate?.trim() || null,
      representativeCchnIssuer: dto.representativeCchnIssuer?.trim() || null,
      workingHours: dto.workingHours?.trim() || null,
      professionalScope: dto.professionalScope?.trim() || null,
      invoiceEntityName: dto.invoiceEntityName?.trim() || null,
      invoiceAddress: dto.invoiceAddress?.trim() || null,
      apiEndpoint: dto.apiEndpoint?.trim() || 'https://donthuocquocgia.vn/api/v1',
      clinicToken: encryptedToken,
      requireExamPaymentBeforeConsult:
        dto.requireExamPaymentBeforeConsult ?? existing?.requireExamPaymentBeforeConsult ?? true,
      enableNationalPrescriptionSync:
        dto.enableNationalPrescriptionSync ?? existing?.enableNationalPrescriptionSync ?? true,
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
        enableNationalPrescriptionSync: saved.enableNationalPrescriptionSync,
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

  async updateNationalSyncMode(
    enableNationalPrescriptionSync: boolean,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!existing) {
      throw new BadRequestException(
        'Chưa có cấu hình Cơ sở KCB. Vui lòng thiết lập tab "Cấu hình CSKCB" trước.',
      );
    }

    const updated = await this.prisma.clinicConfig.update({
      where: { id: existing.id },
      data: { enableNationalPrescriptionSync },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'NATIONAL_RX_SYNC_MODE_TOGGLE',
      entityType: 'ClinicConfig',
      entityId: updated.id,
      oldValues: {
        enableNationalPrescriptionSync: existing.enableNationalPrescriptionSync,
      },
      newValues: {
        enableNationalPrescriptionSync: updated.enableNationalPrescriptionSync,
      },
      ipAddress,
    });

    return {
      enableNationalPrescriptionSync: updated.enableNationalPrescriptionSync,
    };
  }

  async getPrintFormTemplates() {
    const config = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        maCskcb: true,
        clinicName: true,
        address: true,
        phone: true,
        secondaryPhone: true,
        website: true,
        workingHours: true,
        taxCode: true,
        printFormTemplates: true,
      },
    });
    return {
      clinic: config
        ? {
            maCskcb: config.maCskcb,
            clinicName: config.clinicName,
            address: config.address,
            phone: config.phone,
            secondaryPhone: config.secondaryPhone,
            website: config.website,
            workingHours: config.workingHours,
            taxCode: config.taxCode,
          }
        : null,
      templates: (config?.printFormTemplates as Record<string, unknown> | null) || {},
    };
  }

  async updatePrintFormTemplates(
    dto: UpdatePrintFormTemplatesDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!existing) {
      throw new BadRequestException(
        'Chưa có cấu hình Cơ sở KCB. Vui lòng thiết lập tab "Cấu hình CSKCB" trước khi cấu hình mẫu form phiếu.',
      );
    }

    const current =
      existing.printFormTemplates && typeof existing.printFormTemplates === 'object'
        ? (existing.printFormTemplates as Record<string, Record<string, unknown>>)
        : {};

    const merged: Record<string, unknown> = {
      ...current,
      ...(dto.header ? { header: { ...(current.header || {}), ...dto.header } } : {}),
      ...(dto.prescription
        ? { prescription: { ...(current.prescription || {}), ...dto.prescription } }
        : {}),
      ...(dto.ophthalmology
        ? { ophthalmology: { ...(current.ophthalmology || {}), ...dto.ophthalmology } }
        : {}),
      ...(dto.invoice ? { invoice: { ...(current.invoice || {}), ...dto.invoice } } : {}),
    };

    const updated = await this.prisma.clinicConfig.update({
      where: { id: existing.id },
      data: {
        printFormTemplates: merged as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        maCskcb: true,
        clinicName: true,
        address: true,
        phone: true,
        secondaryPhone: true,
        website: true,
        workingHours: true,
        taxCode: true,
        printFormTemplates: true,
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'PRINT_FORM_TEMPLATES_UPDATE',
      entityType: 'ClinicConfig',
      entityId: updated.id,
      newValues: {
        sectionsUpdated: Object.keys(dto).filter(
          (k) => (dto as Record<string, unknown>)[k] !== undefined,
        ),
      },
      ipAddress,
    });

    return {
      clinic: {
        maCskcb: updated.maCskcb,
        clinicName: updated.clinicName,
        address: updated.address,
        phone: updated.phone,
        secondaryPhone: updated.secondaryPhone,
        website: updated.website,
        workingHours: updated.workingHours,
        taxCode: updated.taxCode,
      },
      templates: (updated.printFormTemplates as Record<string, unknown> | null) || {},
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

    let nextCode: string | undefined;
    if (dto.code !== undefined) {
      nextCode = dto.code.trim().toUpperCase();
      if (!nextCode) {
        throw new BadRequestException('Mã phòng không được để trống');
      }
      if (nextCode !== existing.code) {
        const conflict = await this.prisma.room.findUnique({ where: { code: nextCode } });
        if (conflict) {
          throw new ConflictException(`Mã phòng ${nextCode} đã tồn tại`);
        }
      }
    }

    const updated = await this.prisma.room.update({
      where: { id },
      data: {
        ...(nextCode !== undefined ? { code: nextCode } : {}),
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
      oldValues: {
        code: existing.code,
        name: existing.name,
        department: existing.department,
        roomType: existing.roomType,
        isActive: existing.isActive,
      },
      newValues: {
        code: updated.code,
        name: updated.name,
        department: updated.department,
        roomType: updated.roomType,
        isActive: updated.isActive,
      },
      ipAddress,
    });

    return updated;
  }

  async deleteRoom(id: string, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.room.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy phòng');

    const [visitCount, orderCount] = await Promise.all([
      this.prisma.visit.count({ where: { roomId: id } }),
      this.prisma.serviceOrder.count({ where: { assignedRoomId: id } }),
    ]);

    if (visitCount > 0 || orderCount > 0) {
      throw new ConflictException(
        `Không thể xóa phòng "${existing.name}" vì đang có ${visitCount} lượt khám và ${orderCount} phiếu chỉ định CLS liên kết. Vui lòng chuyển sang trạng thái "Ngưng hoạt động" để bảo toàn lịch sử khám bệnh.`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.doctor.updateMany({
        where: { defaultRoomId: id },
        data: { defaultRoomId: null },
      }),
      this.prisma.service.updateMany({
        where: { defaultRoomId: id },
        data: { defaultRoomId: null },
      }),
      this.prisma.room.delete({ where: { id } }),
    ]);

    await this.auditLog.record({
      userId: actorId,
      action: 'ROOM_DELETE',
      entityType: 'Room',
      entityId: id,
      oldValues: {
        code: existing.code,
        name: existing.name,
        department: existing.department,
        roomType: existing.roomType,
      },
      ipAddress,
    });

    return {
      deleted: true,
      id,
      message: `Đã xóa phòng ${existing.code} - ${existing.name}`,
    };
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
        user: { select: { id: true, username: true, role: true, roles: true, isActive: true } },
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
      const user = await this.prisma.user.findUnique({
        where: { id: dto.userId },
        include: { doctorProfile: { select: { id: true, fullName: true } } },
      });
      if (!user) throw new NotFoundException('Không tìm thấy tài khoản người dùng liên kết');
      const userRoles = user.roles?.length ? user.roles : [user.role];
      if (!userRoles.includes('DOCTOR')) {
        throw new BadRequestException('Tài khoản liên kết hồ sơ bác sĩ phải có vai trò DOCTOR');
      }
      if (user.doctorProfile) {
        throw new ConflictException(
          `Tài khoản ${user.username} đã được liên kết với bác sĩ ${user.doctorProfile.fullName}`,
        );
      }
    }

    const created = await this.prisma.doctor.create({
      data: {
        userId: dto.userId || null,
        fullName: dto.fullName.trim(),
        dob: dto.dob?.trim() || null,
        cccd: dto.cccd?.trim() || null,
        specialty: dto.specialty?.trim() || null,
        licenseNumber: dto.licenseNumber?.trim() || null,
        licenseIssueDate: dto.licenseIssueDate?.trim() || null,
        licenseIssuer: dto.licenseIssuer?.trim() || null,
        scopeAdjustmentDecision: dto.scopeAdjustmentDecision?.trim() || null,
        maLienThongBacSi: maLienThong,
        doctorToken: encryptSecret(dto.doctorToken.trim()),
        digitalSignatureCert: dto.digitalSignatureCert?.trim() || null,
        defaultRoomId: dto.defaultRoomId || null,
        isActive: dto.isActive ?? true,
      },
      include: {
        user: { select: { id: true, username: true, role: true, roles: true } },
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

    if (dto.maLienThongBacSi !== undefined) {
      const nextMa = dto.maLienThongBacSi.trim();
      if (!nextMa) {
        throw new BadRequestException('Mã liên thông bác sĩ không được để trống');
      }
      if (nextMa !== existing.maLienThongBacSi) {
        const conflict = await this.prisma.doctor.findUnique({
          where: { maLienThongBacSi: nextMa },
        });
        if (conflict) {
          throw new ConflictException(`Mã liên thông bác sĩ ${nextMa} đã tồn tại`);
        }
      }
    }

    if (dto.userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: dto.userId },
        include: { doctorProfile: { select: { id: true, fullName: true } } },
      });
      const userRoles = user ? (user.roles?.length ? user.roles : [user.role]) : [];
      if (!user || !userRoles.includes('DOCTOR')) {
        throw new BadRequestException('Tài khoản liên kết không hợp lệ hoặc không có vai trò DOCTOR');
      }
      if (user.doctorProfile && user.doctorProfile.id !== id) {
        throw new ConflictException(
          `Tài khoản ${user.username} đã được liên kết với bác sĩ ${user.doctorProfile.fullName}`,
        );
      }
    }

    const updated = await this.prisma.doctor.update({
      where: { id },
      data: {
        ...(dto.userId !== undefined ? { userId: dto.userId || null } : {}),
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.dob !== undefined ? { dob: dto.dob?.trim() || null } : {}),
        ...(dto.cccd !== undefined ? { cccd: dto.cccd?.trim() || null } : {}),
        ...(dto.specialty !== undefined ? { specialty: dto.specialty?.trim() || null } : {}),
        ...(dto.licenseNumber !== undefined ? { licenseNumber: dto.licenseNumber?.trim() || null } : {}),
        ...(dto.licenseIssueDate !== undefined
          ? { licenseIssueDate: dto.licenseIssueDate?.trim() || null }
          : {}),
        ...(dto.licenseIssuer !== undefined
          ? { licenseIssuer: dto.licenseIssuer?.trim() || null }
          : {}),
        ...(dto.scopeAdjustmentDecision !== undefined
          ? { scopeAdjustmentDecision: dto.scopeAdjustmentDecision?.trim() || null }
          : {}),
        ...(dto.maLienThongBacSi !== undefined
          ? { maLienThongBacSi: dto.maLienThongBacSi.trim() }
          : {}),
        ...(dto.doctorToken?.trim()
          ? { doctorToken: encryptSecret(dto.doctorToken.trim()) }
          : {}),
        ...(dto.digitalSignatureCert !== undefined
          ? { digitalSignatureCert: dto.digitalSignatureCert?.trim() || null }
          : {}),
        ...(dto.defaultRoomId !== undefined ? { defaultRoomId: dto.defaultRoomId || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        user: { select: { id: true, username: true, role: true, roles: true } },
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

  async deleteDoctor(id: string, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.doctor.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ bác sĩ');

    const [visitCount, prescriptionCount] = await Promise.all([
      this.prisma.visit.count({ where: { doctorId: id } }),
      this.prisma.prescription.count({ where: { doctorId: id } }),
    ]);

    if (visitCount > 0 || prescriptionCount > 0) {
      throw new ConflictException(
        `Không thể xóa hồ sơ bác sĩ "${existing.fullName}" vì đã có ${visitCount} lượt khám và ${prescriptionCount} đơn thuốc liên thông quốc gia. Vui lòng chuyển sang trạng thái "Ngưng hoạt động" để bảo toàn hồ sơ bệnh án.`,
      );
    }

    await this.prisma.doctor.delete({ where: { id } });

    await this.auditLog.record({
      userId: actorId,
      action: 'DOCTOR_DELETE',
      entityType: 'Doctor',
      entityId: id,
      oldValues: {
        fullName: existing.fullName,
        maLienThongBacSi: existing.maLienThongBacSi,
        licenseNumber: existing.licenseNumber,
      },
      ipAddress,
    });

    return {
      deleted: true,
      id,
      message: `Đã xóa hồ sơ bác sĩ ${existing.fullName}`,
    };
  }

  // ===========================================================================
  // 4. SERVICES & STANDARD TECHNICAL CATALOG (DANH MỤC KỸ THUẬT CHUẨN BYT)
  // ===========================================================================

  async listStandardTechnicals(params: {
    category?: ServiceCategory;
    isActive?: boolean;
    search?: string;
    limit?: number;
  }) {
    const q = params.search?.trim();
    return this.prisma.standardTechnicalCatalog.findMany({
      where: {
        ...(typeof params.isActive === 'boolean' ? { isActive: params.isActive } : {}),
        ...(params.category ? { category: params.category } : {}),
        ...(q
          ? {
              OR: [
                { code: { contains: q, mode: 'insensitive' } },
                { name: { contains: q, mode: 'insensitive' } },
                { specialtyGroup: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        _count: { select: { services: true } },
      },
      take: params.limit && params.limit > 0 ? Math.min(params.limit, 500) : 200,
      orderBy: [{ code: 'asc' }],
    });
  }

  async createStandardTechnical(
    dto: CreateStandardTechnicalDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const code = dto.code.trim().toUpperCase();
    const saved = await this.prisma.standardTechnicalCatalog.upsert({
      where: { code },
      update: {
        name: dto.name.trim(),
        specialtyGroup: dto.specialtyGroup.trim(),
        category: dto.category,
        surgicalClass: dto.surgicalClass?.trim() || 'KPL',
        circularRef: dto.circularRef?.trim() || 'TT 23/2024/TT-BYT',
        referencePrice: dto.referencePrice ?? null,
        isActive: dto.isActive ?? true,
      },
      create: {
        code,
        name: dto.name.trim(),
        specialtyGroup: dto.specialtyGroup.trim(),
        category: dto.category,
        surgicalClass: dto.surgicalClass?.trim() || 'KPL',
        circularRef: dto.circularRef?.trim() || 'TT 23/2024/TT-BYT',
        referencePrice: dto.referencePrice ?? null,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'STANDARD_TECHNICAL_UPSERT',
      entityType: 'StandardTechnicalCatalog',
      entityId: saved.code,
      newValues: {
        code: saved.code,
        name: saved.name,
        category: saved.category,
        referencePrice: saved.referencePrice ? Number(saved.referencePrice) : null,
      },
      ipAddress,
    });

    return saved;
  }

  async updateStandardTechnical(
    codeParam: string,
    dto: UpdateStandardTechnicalDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const code = decodeURIComponent(codeParam).trim().toUpperCase();
    const existing = await this.prisma.standardTechnicalCatalog.findUnique({ where: { code } });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy mã kỹ thuật chuẩn BYT ${code}`);
    }

    const updated = await this.prisma.standardTechnicalCatalog.update({
      where: { code },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.specialtyGroup !== undefined
          ? { specialtyGroup: dto.specialtyGroup.trim() }
          : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.surgicalClass !== undefined
          ? { surgicalClass: dto.surgicalClass?.trim() || null }
          : {}),
        ...(dto.circularRef !== undefined ? { circularRef: dto.circularRef.trim() } : {}),
        ...(dto.referencePrice !== undefined ? { referencePrice: dto.referencePrice } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        _count: { select: { services: true } },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'STANDARD_TECHNICAL_UPDATE',
      entityType: 'StandardTechnicalCatalog',
      entityId: code,
      oldValues: {
        name: existing.name,
        referencePrice: existing.referencePrice ? Number(existing.referencePrice) : null,
        isActive: existing.isActive,
      },
      newValues: {
        name: updated.name,
        referencePrice: updated.referencePrice ? Number(updated.referencePrice) : null,
        isActive: updated.isActive,
      },
      ipAddress,
    });

    return updated;
  }

  async listServices(params: {
    category?: ServiceCategory;
    isActive?: boolean;
    search?: string;
    linkedOnly?: boolean;
  }) {
    return this.prisma.service.findMany({
      where: {
        ...(params.category ? { category: params.category } : {}),
        ...(typeof params.isActive === 'boolean' ? { isActive: params.isActive } : {}),
        ...(params.linkedOnly === true ? { standardTechnicalCode: { not: null } } : {}),
        ...(params.linkedOnly === false ? { standardTechnicalCode: null } : {}),
        ...(params.search
          ? {
              OR: [
                { code: { contains: params.search, mode: 'insensitive' } },
                { name: { contains: params.search, mode: 'insensitive' } },
                { nationalServiceCode: { contains: params.search, mode: 'insensitive' } },
                { standardTechnicalCode: { contains: params.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        defaultRoom: { select: { id: true, code: true, name: true } },
        standardTechnical: {
          select: {
            code: true,
            name: true,
            specialtyGroup: true,
            surgicalClass: true,
            circularRef: true,
            referencePrice: true,
          },
        },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async createService(dto: CreateServiceDto, actorId: string, ipAddress?: string) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.prisma.service.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Mã dịch vụ ${code} đã tồn tại`);

    let standardTechnicalCode: string | null = dto.standardTechnicalCode?.trim().toUpperCase() || null;
    if (standardTechnicalCode) {
      const std = await this.prisma.standardTechnicalCatalog.findUnique({
        where: { code: standardTechnicalCode },
      });
      if (!std) {
        throw new BadRequestException(
          `Mã kỹ thuật chuẩn BYT "${standardTechnicalCode}" chưa tồn tại trong danh mục kỹ thuật chuẩn`,
        );
      }
    } else if (dto.nationalServiceCode?.trim()) {
      const candidate = dto.nationalServiceCode.trim().toUpperCase();
      const std = await this.prisma.standardTechnicalCatalog.findUnique({
        where: { code: candidate },
      });
      if (std) {
        standardTechnicalCode = std.code;
      }
    }

    const created = await this.prisma.service.create({
      data: {
        code,
        nationalServiceCode: dto.nationalServiceCode?.trim().toUpperCase() || standardTechnicalCode,
        standardTechnicalCode,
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
        standardTechnical: {
          select: {
            code: true,
            name: true,
            specialtyGroup: true,
            surgicalClass: true,
            circularRef: true,
            referencePrice: true,
          },
        },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'SERVICE_CREATE',
      entityType: 'Service',
      entityId: created.id,
      newValues: {
        code: created.code,
        name: created.name,
        standardTechnicalCode: created.standardTechnicalCode,
        unitPrice: Number(created.unitPrice),
      },
      ipAddress,
    });

    return created;
  }

  async updateService(id: string, dto: UpdateServiceDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.service.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy dịch vụ');

    let resolvedStandardCode: string | null | undefined = undefined;
    if (dto.standardTechnicalCode !== undefined) {
      if (dto.standardTechnicalCode === null || dto.standardTechnicalCode.trim() === '') {
        resolvedStandardCode = null;
      } else {
        const candidate = dto.standardTechnicalCode.trim().toUpperCase();
        const std = await this.prisma.standardTechnicalCatalog.findUnique({
          where: { code: candidate },
        });
        if (!std) {
          throw new BadRequestException(
            `Mã kỹ thuật chuẩn BYT "${candidate}" không tồn tại trong Danh mục kỹ thuật chuẩn`,
          );
        }
        resolvedStandardCode = std.code;
      }
    }

    const updated = await this.prisma.service.update({
      where: { id },
      data: {
        ...(dto.nationalServiceCode !== undefined
          ? { nationalServiceCode: dto.nationalServiceCode?.trim().toUpperCase() || null }
          : resolvedStandardCode !== undefined
            ? { nationalServiceCode: resolvedStandardCode }
            : {}),
        ...(resolvedStandardCode !== undefined
          ? { standardTechnicalCode: resolvedStandardCode }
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
        standardTechnical: {
          select: {
            code: true,
            name: true,
            specialtyGroup: true,
            surgicalClass: true,
            circularRef: true,
            referencePrice: true,
          },
        },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'SERVICE_UPDATE',
      entityType: 'Service',
      entityId: id,
      oldValues: {
        name: existing.name,
        standardTechnicalCode: existing.standardTechnicalCode,
        unitPrice: Number(existing.unitPrice),
      },
      newValues: {
        name: updated.name,
        standardTechnicalCode: updated.standardTechnicalCode,
        unitPrice: Number(updated.unitPrice),
      },
      ipAddress,
    });

    return updated;
  }

  async linkServiceToStandardTechnical(
    serviceId: string,
    standardTechnicalCode: string | null | undefined,
    actorId: string,
    ipAddress?: string,
  ) {
    return this.updateService(
      serviceId,
      {
        standardTechnicalCode: standardTechnicalCode || null,
        nationalServiceCode: standardTechnicalCode || undefined,
      },
      actorId,
      ipAddress,
    );
  }

  async autoLinkAllServicesToStandardTechnical(actorId: string, ipAddress?: string) {
    const [unlinkedServices, standardCatalog] = await Promise.all([
      this.prisma.service.findMany({
        where: { standardTechnicalCode: null },
      }),
      this.prisma.standardTechnicalCatalog.findMany({ where: { isActive: true } }),
    ]);

    const stdByCode = new Map(standardCatalog.map((s) => [s.code.toUpperCase(), s]));
    const stdEntries = standardCatalog.map((s) => ({
      ...s,
      normName: normalizeVietnameseKey(s.name),
    }));

    let linkedCount = 0;
    const matchedDetails: { serviceCode: string; serviceName: string; standardCode: string }[] = [];

    for (const svc of unlinkedServices) {
      let matchedCode: string | null = null;

      if (svc.nationalServiceCode) {
        const direct = stdByCode.get(svc.nationalServiceCode.trim().toUpperCase());
        if (direct) matchedCode = direct.code;
      }

      if (!matchedCode) {
        const svcNorm = normalizeVietnameseKey(svc.name);
        const exact = stdEntries.find((s) => s.normName === svcNorm);
        if (exact) {
          matchedCode = exact.code;
        } else {
          const partial = stdEntries.find(
            (s) =>
              s.category === svc.category &&
              ((svcNorm.length >= 8 && s.normName.includes(svcNorm)) ||
                (s.normName.length >= 8 && svcNorm.includes(s.normName))),
          );
          if (partial) matchedCode = partial.code;
        }
      }

      if (matchedCode) {
        await this.prisma.service.update({
          where: { id: svc.id },
          data: {
            standardTechnicalCode: matchedCode,
            nationalServiceCode: matchedCode,
          },
        });
        linkedCount++;
        matchedDetails.push({
          serviceCode: svc.code,
          serviceName: svc.name,
          standardCode: matchedCode,
        });
      }
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'SERVICE_AUTO_LINK_STANDARD_TECHNICAL',
      entityType: 'Service',
      entityId: 'AUTO_LINK',
      newValues: { checkedCount: unlinkedServices.length, linkedCount },
      ipAddress,
    });

    return {
      checkedCount: unlinkedServices.length,
      linkedCount,
      unmatchedCount: unlinkedServices.length - linkedCount,
      details: matchedDetails,
    };
  }

  // ===========================================================================
  // 5. MEDICINES (DANH MỤC THUỐC BẮT BUỘC MÃ DƯỢC QUỐC GIA CHUẨN BYT)
  // ===========================================================================

  async listMedicines(params: {
    drugType?: DrugType;
    isActive?: boolean;
    search?: string;
    limit?: number;
  }) {
    const items = await this.prisma.medicine.findMany({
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
      take: params.limit && params.limit > 0 ? Math.min(params.limit, 1000) : 500,
      orderBy: { name: 'asc' },
    });

    return items.map((med) => ({
      ...med,
      mohCodeCompliance: validateVietnamNationalDrugCode(med.nationalDrugCode),
    }));
  }

  async createMedicine(dto: CreateMedicineDto, actorId: string, ipAddress?: string) {
    const internalCode = dto.internalCode.trim().toUpperCase();
    const mohCheck = validateVietnamNationalDrugCode(dto.nationalDrugCode);
    if (!mohCheck.valid) {
      throw new BadRequestException(
        mohCheck.reason || 'Bắt buộc phải nhập Mã dược quốc gia / Số ĐKLH chuẩn Bộ Y tế',
      );
    }

    const exists = await this.prisma.medicine.findUnique({ where: { internalCode } });
    if (exists) throw new ConflictException(`Mã thuốc nội bộ ${internalCode} đã tồn tại`);

    const created = await this.prisma.medicine.create({
      data: {
        internalCode,
        nationalDrugCode: mohCheck.normalized,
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

    return { ...created, mohCodeCompliance: mohCheck };
  }

  async updateMedicine(id: string, dto: UpdateMedicineDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.medicine.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy thuốc');

    let normalizedDrugCode: string | undefined = undefined;
    if (dto.nationalDrugCode !== undefined) {
      const mohCheck = validateVietnamNationalDrugCode(dto.nationalDrugCode);
      if (!mohCheck.valid) {
        throw new BadRequestException(
          mohCheck.reason || 'Mã dược quốc gia / Số ĐKLH không đúng chuẩn Bộ Y tế',
        );
      }
      normalizedDrugCode = mohCheck.normalized;
    }

    const updated = await this.prisma.medicine.update({
      where: { id },
      data: {
        ...(normalizedDrugCode !== undefined ? { nationalDrugCode: normalizedDrugCode } : {}),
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
        name: existing.name,
        nationalDrugCode: existing.nationalDrugCode,
        unitPrice: Number(existing.unitPrice),
        stockQuantity: existing.stockQuantity,
        isActive: existing.isActive,
      },
      newValues: {
        name: updated.name,
        nationalDrugCode: updated.nationalDrugCode,
        unitPrice: Number(updated.unitPrice),
        stockQuantity: updated.stockQuantity,
        isActive: updated.isActive,
      },
      ipAddress,
    });

    return {
      ...updated,
      mohCodeCompliance: validateVietnamNationalDrugCode(updated.nationalDrugCode),
    };
  }

  // ===========================================================================
  // 6. ICD-10 CATALOG (TRA CỨU NHANH MÃ BỆNH CHO BÁC SĨ < 30s)
  // ===========================================================================

  async searchIcd10(params: { search?: string; isActive?: boolean; limit?: number }) {
    const q = params.search?.trim();
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 500) : 30;
    const isActiveFilter = typeof params.isActive === 'boolean' ? params.isActive : true;

    if (!q) {
      return this.prisma.icd10Catalog.findMany({
        where: { isActive: isActiveFilter },
        take: limit,
        orderBy: { code: 'asc' },
      });
    }

    const directMatches = await this.prisma.icd10Catalog.findMany({
      where: {
        isActive: isActiveFilter,
        OR: [
          { code: { startsWith: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
          { nameVi: { contains: q, mode: 'insensitive' } },
          { nameEn: { contains: q, mode: 'insensitive' } },
          { chapter: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: limit,
      orderBy: { code: 'asc' },
    });

    const normQ = normalizeVietnameseKey(q);
    if (!normQ || directMatches.length >= limit) {
      const qUpper = q.toUpperCase();
      return directMatches.sort((a, b) => {
        const aStarts = a.code.toUpperCase().startsWith(qUpper) ? 0 : 1;
        const bStarts = b.code.toUpperCase().startsWith(qUpper) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.code.localeCompare(b.code);
      });
    }

    const allActive = await this.prisma.icd10Catalog.findMany({
      where: { isActive: isActiveFilter },
      orderBy: { code: 'asc' },
    });

    const seen = new Set(directMatches.map((item) => item.code));
    const accentMatches = allActive.filter((item) => {
      if (seen.has(item.code)) return false;
      const codeNorm = normalizeVietnameseKey(item.code);
      const viNorm = normalizeVietnameseKey(item.nameVi);
      const enNorm = item.nameEn ? normalizeVietnameseKey(item.nameEn) : '';
      const chapterNorm = item.chapter ? normalizeVietnameseKey(item.chapter) : '';
      return (
        codeNorm.includes(normQ) ||
        viNorm.includes(normQ) ||
        enNorm.includes(normQ) ||
        chapterNorm.includes(normQ)
      );
    });

    const qUpper = q.toUpperCase();
    return [...directMatches, ...accentMatches]
      .sort((a, b) => {
        const aStarts = a.code.toUpperCase().startsWith(qUpper) ? 0 : 1;
        const bStarts = b.code.toUpperCase().startsWith(qUpper) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.code.localeCompare(b.code);
      })
      .slice(0, limit);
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
