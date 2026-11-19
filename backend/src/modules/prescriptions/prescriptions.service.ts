import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  NationalSyncAction,
  NationalSyncStatus,
  PrescriptionStatus,
  Prisma,
  VisitStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { calculateAgeInMonths, getLocalDateOnly } from '../../common/utils/date.util';
import {
  NationalGatewayClient,
  NationalSyncService,
} from '../national-sync';
import {
  CancelAndRecreatePrescriptionDto,
  CancelPrescriptionDto,
  CreatePrescriptionDto,
  PrescriptionItemInputDto,
} from './dto/prescription.dto';
import {
  generateNationalPrescriptionCode,
  resolvePrescriptionType,
} from './prescription-code.util';
import { Icd10SelectionDto } from '../consultation/dto/consultation.dto';
import { GuardianInfoDto } from '../reception/dto/patient.dto';

@Injectable()
export class PrescriptionsService {
  private readonly logger = new Logger(PrescriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly nationalSyncService: NationalSyncService,
    private readonly gatewayClient: NationalGatewayClient,
  ) {}

  /**
   * STRICT PRE-VALIDATION trước khi lưu đơn thuốc:
   * 1. Bắt buộc có mã bệnh ICD-10 (và ít nhất 1 bệnh chính)
   * 2. Bắt buộc tất cả thuốc có `national_drug_code` hợp lệ
   * 3. Bệnh nhân < 72 tháng tuổi bắt buộc có `guardian_info` (Tên, CCCD, SĐT) & cân nặng
   * 4. Đầy đủ cấu hình `clinic_configs.ma_cskcb` (5 ký tự) & `doctors.ma_lien_thong_bac_si`
   */
  private async validateAndPreparePrescription(params: {
    visitId: string;
    actorDoctorId?: string | null;
    explicitDoctorId?: string;
    icd10Codes: Icd10SelectionDto[];
    items: PrescriptionItemInputDto[];
    guardianInfo?: GuardianInfoDto;
    patientWeightKg?: number;
  }) {
    const [visit, clinicConfig] = await Promise.all([
      this.prisma.visit.findUnique({
        where: { id: params.visitId },
        include: { patient: true, doctor: true },
      }),
      this.prisma.clinicConfig.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');
    if (visit.status === VisitStatus.WAITING_PAYMENT_EXAM || visit.status === VisitStatus.CANCELLED) {
      throw new BadRequestException(
        `Không thể kê đơn khi lượt khám đang ở trạng thái ${visit.status}`,
      );
    }

    if (!clinicConfig || !/^[A-Za-z0-9]{5}$/.test(clinicConfig.maCskcb)) {
      throw new BadRequestException(
        'Chưa cấu hình Mã CSKCB 5 ký tự (clinic_configs) để sinh mã đơn thuốc quốc gia',
      );
    }

    // Resolve prescribing doctor
    const resolvedDoctorId = params.explicitDoctorId || params.actorDoctorId || visit.doctorId;
    if (!resolvedDoctorId) {
      throw new BadRequestException('Không xác định được hồ sơ Bác sĩ kê đơn');
    }
    const doctor = await this.prisma.doctor.findUnique({ where: { id: resolvedDoctorId } });
    if (!doctor || !doctor.isActive) {
      throw new BadRequestException('Hồ sơ bác sĩ không tồn tại hoặc đã ngừng hoạt động');
    }
    if (!doctor.maLienThongBacSi?.trim() || !doctor.doctorToken?.trim()) {
      throw new BadRequestException(
        `Bác sĩ ${doctor.fullName} chưa cấu hình mã liên thông hoặc doctor_token BYT`,
      );
    }

    // Rule 1: ICD-10 validation
    if (!params.icd10Codes || params.icd10Codes.length === 0) {
      throw new BadRequestException(
        'PRE-VALIDATION FAILED: Bắt buộc phải có ít nhất 1 mã bệnh chuẩn ICD-10 trước khi kê đơn',
      );
    }
    const hasPrimaryIcd = params.icd10Codes.some((c) => c.is_primary);
    const normalizedIcd10 = params.icd10Codes.map((c, idx) => ({
      code: c.code.trim().toUpperCase(),
      name: c.name.trim(),
      is_primary: hasPrimaryIcd ? Boolean(c.is_primary) : idx === 0,
    }));

    // Rule 2: Medicines & national_drug_code validation
    if (!params.items || params.items.length === 0) {
      throw new BadRequestException('PRE-VALIDATION FAILED: Đơn thuốc phải có ít nhất 1 loại thuốc');
    }
    const medicineIds = [...new Set(params.items.map((i) => i.medicineId))];
    const medicines = await this.prisma.medicine.findMany({
      where: { id: { in: medicineIds }, isActive: true },
    });
    const medMap = new Map(medicines.map((m) => [m.id, m]));

    const preparedItems = params.items.map((item) => {
      const med = medMap.get(item.medicineId);
      if (!med) {
        throw new BadRequestException(`Thuốc (${item.medicineId}) không tồn tại hoặc đã khóa`);
      }
      if (!med.nationalDrugCode || !med.nationalDrugCode.trim()) {
        throw new BadRequestException(
          `PRE-VALIDATION FAILED: Thuốc "${med.name}" thiếu Mã dược quốc gia (national_drug_code), không thể liên thông donthuocquocgia.vn`,
        );
      }
      const unitPrice = Number(med.unitPrice);
      const totalPrice = Number((unitPrice * item.quantity).toFixed(2));
      return {
        medicine: med,
        medicineId: med.id,
        nationalDrugCode: med.nationalDrugCode.trim(),
        medicineName: med.name,
        unit: med.unit,
        quantity: item.quantity,
        unitPrice,
        totalPrice,
        dosageMorning: item.dosageMorning?.trim() || null,
        dosageNoon: item.dosageNoon?.trim() || null,
        dosageAfternoon: item.dosageAfternoon?.trim() || null,
        dosageEvening: item.dosageEvening?.trim() || null,
        usageInstruction: item.usageInstruction.trim(),
        days: item.days ?? null,
      };
    });

    // Rule 3: Patient < 72 months -> mandatory guardian_info (Tên, CCCD, SĐT) & weight
    const ageMonths = calculateAgeInMonths(visit.patient.dob);
    const isUnder72Months = ageMonths < 72;

    const fallbackGuardian =
      visit.patient.defaultGuardianInfo && typeof visit.patient.defaultGuardianInfo === 'object'
        ? (visit.patient.defaultGuardianInfo as unknown as GuardianInfoDto)
        : null;
    const resolvedGuardian = params.guardianInfo ?? fallbackGuardian;

    const vitalsWeight =
      visit.vitalSigns && typeof visit.vitalSigns === 'object'
        ? Number((visit.vitalSigns as Record<string, unknown>).weight || 0)
        : 0;
    const resolvedWeight =
      params.patientWeightKg ??
      (vitalsWeight > 0 ? vitalsWeight : visit.patient.weightKg ? Number(visit.patient.weightKg) : null);

    if (isUnder72Months) {
      if (
        !resolvedGuardian ||
        !resolvedGuardian.full_name?.trim() ||
        !resolvedGuardian.cccd?.trim() ||
        !resolvedGuardian.phone?.trim()
      ) {
        throw new BadRequestException(
          `PRE-VALIDATION FAILED: Bệnh nhân dưới 72 tháng tuổi (${ageMonths} tháng) bắt buộc phải có đầy đủ thông tin Người giám hộ (Họ tên, CCCD, SĐT) theo quy định donthuocquocgia.vn`,
        );
      }
      if (!resolvedWeight || resolvedWeight <= 0) {
        throw new BadRequestException(
          `PRE-VALIDATION FAILED: Bệnh nhân dưới 72 tháng tuổi (${ageMonths} tháng) bắt buộc phải nhập Cân nặng (kg)`,
        );
      }
    }

    const prescriptionType = resolvePrescriptionType(preparedItems.map((i) => i.medicine.drugType));

    // Generate collision-free 14-char BYT code
    let nationalPrescriptionCode = '';
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = generateNationalPrescriptionCode(clinicConfig.maCskcb, prescriptionType);
      const exists = await this.prisma.prescription.findUnique({
        where: { nationalPrescriptionCode: candidate },
        select: { id: true },
      });
      if (!exists) {
        nationalPrescriptionCode = candidate;
        break;
      }
    }
    if (!nationalPrescriptionCode) {
      throw new Error('Không thể sinh mã đơn thuốc quốc gia duy nhất sau 10 lần thử');
    }

    return {
      visit,
      clinicConfig,
      doctor,
      normalizedIcd10,
      preparedItems,
      resolvedGuardian,
      resolvedWeight,
      prescriptionType,
      nationalPrescriptionCode,
    };
  }

  /**
   * 1. HOÀN TẤT KHÁM & KÊ ĐƠN (Lưu DB ngay lập tức + đẩy Async Job BullMQ)
   */
  async createPrescription(
    dto: CreatePrescriptionDto,
    actorId: string,
    actorDoctorId?: string | null,
    ipAddress?: string,
  ) {
    const prep = await this.validateAndPreparePrescription({
      visitId: dto.visitId,
      actorDoctorId,
      explicitDoctorId: dto.doctorId,
      icd10Codes: dto.icd10Codes,
      items: dto.items,
      guardianInfo: dto.guardianInfo,
      patientWeightKg: dto.patientWeightKg,
    });

    const initialPayload = this.gatewayClient.buildSubmitPayload({
      clinicConfig: prep.clinicConfig,
      doctor: prep.doctor,
      patient: prep.visit.patient,
      prescription: {
        nationalPrescriptionCode: prep.nationalPrescriptionCode,
        prescriptionType: prep.prescriptionType,
        icd10Codes: prep.normalizedIcd10,
        guardianInfo: prep.resolvedGuardian,
        patientWeightKg: prep.resolvedWeight,
        advice: dto.advice || null,
        followUpDate: dto.followUpDate ? getLocalDateOnly(dto.followUpDate) : null,
        createdAt: new Date(),
        items: prep.preparedItems,
      },
    });

    const { prescription, syncLog } = await this.prisma.$transaction(async (tx) => {
      const createdRx = await tx.prescription.create({
        data: {
          visitId: prep.visit.id,
          patientId: prep.visit.patientId,
          doctorId: prep.doctor.id,
          nationalPrescriptionCode: prep.nationalPrescriptionCode,
          prescriptionType: prep.prescriptionType,
          icd10Codes: prep.normalizedIcd10 as unknown as Prisma.InputJsonValue,
          guardianInfo: prep.resolvedGuardian
            ? (prep.resolvedGuardian as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          patientWeightKg: prep.resolvedWeight,
          treatmentDays: dto.treatmentDays ?? null,
          advice: dto.advice?.trim() || null,
          followUpDate: dto.followUpDate ? getLocalDateOnly(dto.followUpDate) : null,
          status: PrescriptionStatus.ACTIVE,
          syncStatus: NationalSyncStatus.PENDING,
          items: {
            create: prep.preparedItems.map(({ medicine: _m, ...item }) => item),
          },
        },
        include: {
          items: true,
          doctor: { select: { id: true, fullName: true, maLienThongBacSi: true } },
        },
      });

      const createdLog = await tx.nationalSyncLog.create({
        data: {
          prescriptionId: createdRx.id,
          action: NationalSyncAction.SUBMIT,
          syncStatus: NationalSyncStatus.PENDING,
          retryCount: 0,
          requestPayload: initialPayload as Prisma.InputJsonValue,
        },
      });

      // Transition visit -> COMPLETED & persist final ICD-10
      await tx.visit.update({
        where: { id: prep.visit.id },
        data: {
          status: VisitStatus.COMPLETED,
          doctorId: prep.doctor.id,
          finalIcd10Codes: prep.normalizedIcd10 as unknown as Prisma.InputJsonValue,
          doctorAdvice: dto.advice?.trim() || prep.visit.doctorAdvice,
          followUpDate: dto.followUpDate ? getLocalDateOnly(dto.followUpDate) : prep.visit.followUpDate,
          completedAt: new Date(),
        },
      });

      return { prescription: createdRx, syncLog: createdLog };
    });

    // Push async BullMQ sync job (non-blocking for doctor!)
    let jobId: string | null = null;
    try {
      jobId = await this.nationalSyncService.enqueuePrescriptionSync(prescription.id, syncLog.id);
    } catch (err) {
      this.logger.error(
        `Failed to enqueue BullMQ job for ${prescription.nationalPrescriptionCode} (Redis offline?): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      await this.prisma.nationalSyncLog.update({
        where: { id: syncLog.id },
        data: {
          syncStatus: NationalSyncStatus.FAILED,
          errorMessage: 'Không thể kết nối Redis Queue để đẩy đơn thuốc quốc gia — vui lòng bấm Retry',
        },
      });
      await this.prisma.prescription.update({
        where: { id: prescription.id },
        data: { syncStatus: NationalSyncStatus.FAILED },
      });
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'PRESCRIPTION_CREATE',
      entityType: 'Prescription',
      entityId: prescription.id,
      newValues: {
        nationalPrescriptionCode: prescription.nationalPrescriptionCode,
        prescriptionType: prescription.prescriptionType,
        itemCount: prescription.items.length,
        bullmqJobId: jobId,
      },
      ipAddress,
    });

    return {
      ...prescription,
      queuedJobId: jobId,
    };
  }

  /**
   * 2. HỦY ĐƠN THUỐC (Bắt buộc gọi API Hủy trên donthuocquocgia.vn nếu đã SUCCESS)
   */
  async cancelPrescription(
    prescriptionId: string,
    dto: CancelPrescriptionDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.prescription.findUnique({
      where: { id: prescriptionId },
      include: { doctor: true },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy đơn thuốc');

    if (existing.status !== PrescriptionStatus.ACTIVE) {
      throw new BadRequestException(`Đơn thuốc đang ở trạng thái ${existing.status}, không thể hủy`);
    }
    if (existing.isDispensed) {
      throw new ForbiddenException('Không thể hủy đơn thuốc đã phát thuốc tại Nhà thuốc');
    }

    const clinicConfig = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    // Nếu đơn đã đồng bộ SUCCESS lên cổng BYT -> bắt buộc gọi API Hủy đơn trên cổng BYT trước!
    let cancelGatewayRes: Record<string, unknown> = { skipped: 'Prescription not yet synced to BYT' };
    let cancelHttpStatus: number | null = null;

    if (existing.syncStatus === NationalSyncStatus.SUCCESS) {
      if (!clinicConfig) {
        throw new BadRequestException('Thiếu cấu hình CSKCB để gọi API hủy đơn cổng BYT');
      }
      const res = await this.gatewayClient.cancelPrescription({
        apiEndpoint: clinicConfig.apiEndpoint,
        maCskcb: clinicConfig.maCskcb,
        doctorTokenEncrypted: existing.doctor.doctorToken,
        nationalPrescriptionCode: existing.nationalPrescriptionCode,
        reason: dto.reason.trim(),
      });
      cancelHttpStatus = res.httpStatus;
      cancelGatewayRes = res.responsePayload;

      if (!res.success) {
        throw new BadRequestException(
          `Hủy đơn ${existing.nationalPrescriptionCode} trên cổng donthuocquocgia.vn thất bại: ${res.errorMessage}`,
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.nationalSyncLog.create({
        data: {
          prescriptionId: existing.id,
          action: NationalSyncAction.CANCEL,
          syncStatus: NationalSyncStatus.CANCELLED,
          httpStatus: cancelHttpStatus,
          requestPayload: {
            ma_don_thuoc: existing.nationalPrescriptionCode,
            ly_do_huy: dto.reason.trim(),
          },
          responsePayload: cancelGatewayRes as Prisma.InputJsonValue,
          lastSyncedAt: new Date(),
        },
      });

      return tx.prescription.update({
        where: { id: existing.id },
        data: {
          status: PrescriptionStatus.CANCELLED,
          syncStatus: NationalSyncStatus.CANCELLED,
          cancelReason: dto.reason.trim(),
          cancelledAt: new Date(),
        },
      });
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'PRESCRIPTION_CANCEL',
      entityType: 'Prescription',
      entityId: existing.id,
      oldValues: { status: existing.status, syncStatus: existing.syncStatus },
      newValues: { status: PrescriptionStatus.CANCELLED, reason: dto.reason.trim() },
      ipAddress,
    });

    return updated;
  }

  /**
   * 3. STRICT LUỒNG SỬA ĐƠN ĐÃ LIÊN THÔNG (KHÔNG BAO GIỜ SỬA ĐÈ ĐƠN CŨ):
   * Gọi API Hủy đơn cũ trên cổng BYT -> Log CANCELLED -> Sinh mã 14 ký tự mới -> Lưu đơn mới -> Link replacedById -> Đẩy BullMQ
   */
  async cancelAndRecreate(
    oldPrescriptionId: string,
    dto: CancelAndRecreatePrescriptionDto,
    actorId: string,
    actorDoctorId?: string | null,
    ipAddress?: string,
  ) {
    const oldRx = await this.prisma.prescription.findUnique({
      where: { id: oldPrescriptionId },
      include: { doctor: true },
    });
    if (!oldRx) throw new NotFoundException('Không tìm thấy đơn thuốc cũ');

    if (oldRx.status !== PrescriptionStatus.ACTIVE) {
      throw new BadRequestException(
        `Chỉ có thể hủy & kê lại đơn đang ACTIVE (hiện tại: ${oldRx.status})`,
      );
    }
    if (oldRx.isDispensed) {
      throw new ForbiddenException('Không thể sửa/hủy đơn thuốc đã phát thuốc cho bệnh nhân');
    }

    // Pre-validate NEW prescription BEFORE cancelling old one on BYT!
    const prep = await this.validateAndPreparePrescription({
      visitId: oldRx.visitId,
      actorDoctorId: actorDoctorId || oldRx.doctorId,
      icd10Codes: dto.icd10Codes,
      items: dto.items,
      guardianInfo: dto.guardianInfo,
      patientWeightKg: dto.patientWeightKg,
    });

    // Step 1: Call BYT Cancel API for old prescription if already SUCCESS
    let cancelHttpStatus: number | null = null;
    let cancelGatewayRes: Record<string, unknown> = {
      note: 'Old prescription was not SUCCESS on BYT yet',
    };

    if (oldRx.syncStatus === NationalSyncStatus.SUCCESS) {
      const res = await this.gatewayClient.cancelPrescription({
        apiEndpoint: prep.clinicConfig.apiEndpoint,
        maCskcb: prep.clinicConfig.maCskcb,
        doctorTokenEncrypted: oldRx.doctor.doctorToken,
        nationalPrescriptionCode: oldRx.nationalPrescriptionCode,
        reason: dto.cancelReason.trim(),
      });
      cancelHttpStatus = res.httpStatus;
      cancelGatewayRes = res.responsePayload;

      if (!res.success) {
        throw new BadRequestException(
          `Không thể hủy đơn cũ ${oldRx.nationalPrescriptionCode} trên donthuocquocgia.vn (${res.errorMessage}). Đã dừng thao tác để tránh trùng đơn!`,
        );
      }
    }

    const newInitialPayload = this.gatewayClient.buildSubmitPayload({
      clinicConfig: prep.clinicConfig,
      doctor: prep.doctor,
      patient: prep.visit.patient,
      prescription: {
        nationalPrescriptionCode: prep.nationalPrescriptionCode,
        prescriptionType: prep.prescriptionType,
        icd10Codes: prep.normalizedIcd10,
        guardianInfo: prep.resolvedGuardian,
        patientWeightKg: prep.resolvedWeight,
        advice: dto.advice || null,
        followUpDate: dto.followUpDate ? getLocalDateOnly(dto.followUpDate) : null,
        createdAt: new Date(),
        items: prep.preparedItems,
      },
    });

    // Step 2 & 3: Atomic DB Transaction: mark old REPLACED/CANCELLED + create new Rx with new 14-char code
    const { newPrescription, newSyncLog } = await this.prisma.$transaction(async (tx) => {
      const createdNew = await tx.prescription.create({
        data: {
          visitId: prep.visit.id,
          patientId: prep.visit.patientId,
          doctorId: prep.doctor.id,
          nationalPrescriptionCode: prep.nationalPrescriptionCode,
          prescriptionType: prep.prescriptionType,
          icd10Codes: prep.normalizedIcd10 as unknown as Prisma.InputJsonValue,
          guardianInfo: prep.resolvedGuardian
            ? (prep.resolvedGuardian as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          patientWeightKg: prep.resolvedWeight,
          treatmentDays: dto.treatmentDays ?? null,
          advice: dto.advice?.trim() || null,
          followUpDate: dto.followUpDate ? getLocalDateOnly(dto.followUpDate) : null,
          status: PrescriptionStatus.ACTIVE,
          syncStatus: NationalSyncStatus.PENDING,
          items: {
            create: prep.preparedItems.map(({ medicine: _m, ...item }) => item),
          },
        },
        include: { items: true },
      });

      await tx.nationalSyncLog.create({
        data: {
          prescriptionId: oldRx.id,
          action: NationalSyncAction.CANCEL,
          syncStatus: NationalSyncStatus.CANCELLED,
          httpStatus: cancelHttpStatus,
          requestPayload: {
            ma_don_thuoc: oldRx.nationalPrescriptionCode,
            ly_do_huy: dto.cancelReason.trim(),
            replaced_by: createdNew.nationalPrescriptionCode,
          },
          responsePayload: cancelGatewayRes as Prisma.InputJsonValue,
          lastSyncedAt: new Date(),
        },
      });

      await tx.prescription.update({
        where: { id: oldRx.id },
        data: {
          status: PrescriptionStatus.REPLACED,
          syncStatus: NationalSyncStatus.CANCELLED,
          replacedById: createdNew.id,
          cancelReason: dto.cancelReason.trim(),
          cancelledAt: new Date(),
        },
      });

      const createdNewLog = await tx.nationalSyncLog.create({
        data: {
          prescriptionId: createdNew.id,
          action: NationalSyncAction.SUBMIT,
          syncStatus: NationalSyncStatus.PENDING,
          retryCount: 0,
          requestPayload: newInitialPayload as Prisma.InputJsonValue,
        },
      });

      await tx.visit.update({
        where: { id: prep.visit.id },
        data: {
          finalIcd10Codes: prep.normalizedIcd10 as unknown as Prisma.InputJsonValue,
          doctorAdvice: dto.advice?.trim() || prep.visit.doctorAdvice,
        },
      });

      return { newPrescription: createdNew, newSyncLog: createdNewLog };
    });

    // Step 4: Enqueue new prescription to BullMQ
    let jobId: string | null = null;
    try {
      jobId = await this.nationalSyncService.enqueuePrescriptionSync(
        newPrescription.id,
        newSyncLog.id,
      );
    } catch (err) {
      this.logger.error(
        `Failed to enqueue BullMQ job for replacement Rx ${newPrescription.nationalPrescriptionCode}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      await this.prisma.nationalSyncLog.update({
        where: { id: newSyncLog.id },
        data: {
          syncStatus: NationalSyncStatus.FAILED,
          errorMessage: 'Không thể kết nối Redis Queue — vui lòng bấm Retry',
        },
      });
      await this.prisma.prescription.update({
        where: { id: newPrescription.id },
        data: { syncStatus: NationalSyncStatus.FAILED },
      });
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'PRESCRIPTION_CANCEL_AND_RECREATE',
      entityType: 'Prescription',
      entityId: newPrescription.id,
      oldValues: {
        oldPrescriptionId: oldRx.id,
        oldCode: oldRx.nationalPrescriptionCode,
      },
      newValues: {
        newPrescriptionId: newPrescription.id,
        newCode: newPrescription.nationalPrescriptionCode,
        cancelReason: dto.cancelReason.trim(),
        bullmqJobId: jobId,
      },
      ipAddress,
    });

    return {
      cancelledCode: oldRx.nationalPrescriptionCode,
      newPrescription,
      queuedJobId: jobId,
    };
  }

  /**
   * 4. RETRY THỦ CÔNG ĐẨY ĐƠN THUỐC LÊN CỔNG BYT
   */
  async retrySync(prescriptionId: string, actorId: string) {
    const rx = await this.prisma.prescription.findUnique({
      where: { id: prescriptionId },
      include: { patient: true, doctor: true, items: true },
    });
    if (!rx) throw new NotFoundException('Không tìm thấy đơn thuốc');

    if (rx.status !== PrescriptionStatus.ACTIVE) {
      throw new BadRequestException('Chỉ có thể retry đơn thuốc đang ACTIVE');
    }
    if (rx.syncStatus === NationalSyncStatus.SUCCESS) {
      throw new BadRequestException('Đơn thuốc này đã liên thông thành công (SUCCESS)');
    }

    const clinicConfig = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!clinicConfig) throw new BadRequestException('Thiếu cấu hình CSKCB');

    const payload = this.gatewayClient.buildSubmitPayload({
      clinicConfig,
      doctor: rx.doctor,
      patient: rx.patient,
      prescription: rx,
    });

    const newLog = await this.prisma.$transaction(async (tx) => {
      await tx.prescription.update({
        where: { id: rx.id },
        data: { syncStatus: NationalSyncStatus.PENDING },
      });
      return tx.nationalSyncLog.create({
        data: {
          prescriptionId: rx.id,
          action: NationalSyncAction.SUBMIT,
          syncStatus: NationalSyncStatus.PENDING,
          retryCount: 0,
          requestPayload: payload as Prisma.InputJsonValue,
        },
      });
    });

    const jobId = await this.nationalSyncService.enqueuePrescriptionSync(rx.id, newLog.id);

    await this.auditLog.record({
      userId: actorId,
      action: 'PRESCRIPTION_MANUAL_RETRY',
      entityType: 'Prescription',
      entityId: rx.id,
      newValues: { nationalPrescriptionCode: rx.nationalPrescriptionCode, jobId },
    });

    return { prescriptionId: rx.id, nationalPrescriptionCode: rx.nationalPrescriptionCode, jobId };
  }

  /**
   * 5. NHÀ THUỐC PHÁT THUỐC (Chỉ phát sau khi đã thu tiền is_paid = true)
   */
  async dispensePrescription(prescriptionId: string, actorId: string, ipAddress?: string) {
    const rx = await this.prisma.prescription.findUnique({
      where: { id: prescriptionId },
      include: { items: true },
    });
    if (!rx) throw new NotFoundException('Không tìm thấy đơn thuốc');
    if (rx.status !== PrescriptionStatus.ACTIVE) {
      throw new BadRequestException('Đơn thuốc không còn hiệu lực');
    }
    if (!rx.isPaid) {
      throw new ForbiddenException('Bệnh nhân chưa thanh toán tiền thuốc (is_paid = false)');
    }
    if (rx.isDispensed) {
      throw new BadRequestException('Đơn thuốc này đã được phát thuốc trước đó');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const item of rx.items) {
        const qtyInt = Math.ceil(Number(item.quantity));
        await tx.medicine.update({
          where: { id: item.medicineId },
          data: {
            stockQuantity: { decrement: qtyInt },
          },
        });
      }

      return tx.prescription.update({
        where: { id: rx.id },
        data: { isDispensed: true },
      });
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'PRESCRIPTION_DISPENSE',
      entityType: 'Prescription',
      entityId: rx.id,
      newValues: { nationalPrescriptionCode: rx.nationalPrescriptionCode },
      ipAddress,
    });

    return updated;
  }

  /**
   * 6. DỮ LIỆU IN ĐƠN THUỐC KÈM MÃ ĐƠN QUỐC GIA (QR) & LOG ĐỒNG BỘ
   */
  async getPrescriptionDetail(prescriptionId: string) {
    const [rx, clinicConfig] = await Promise.all([
      this.prisma.prescription.findUnique({
        where: { id: prescriptionId },
        include: {
          patient: true,
          doctor: {
            select: {
              id: true,
              fullName: true,
              specialty: true,
              licenseNumber: true,
              maLienThongBacSi: true,
            },
          },
          visit: {
            select: { id: true, visitCode: true, queueDate: true, vitalSigns: true },
          },
          items: true,
          syncLogs: {
            orderBy: { createdAt: 'desc' },
            take: 10,
          },
          replacedBy: {
            select: { id: true, nationalPrescriptionCode: true, createdAt: true },
          },
        },
      }),
      this.prisma.clinicConfig.findFirst({
        where: { isActive: true },
        select: { maCskcb: true, clinicName: true, address: true, phone: true },
      }),
    ]);

    if (!rx) throw new NotFoundException('Không tìm thấy đơn thuốc');

    const qrVerifyUrl = `https://donthuocquocgia.vn/tra-cuu?ma_don_thuoc=${encodeURIComponent(
      rx.nationalPrescriptionCode,
    )}`;

    return {
      ...rx,
      clinic: clinicConfig,
      qrVerifyUrl,
      qrImageUrl: `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
        rx.nationalPrescriptionCode,
      )}`,
      totalAmount: rx.items.reduce((sum, i) => sum + Number(i.totalPrice), 0),
    };
  }

  async listSyncLogs(params: { syncStatus?: NationalSyncStatus; limit?: number }) {
    return this.prisma.nationalSyncLog.findMany({
      where: {
        ...(params.syncStatus ? { syncStatus: params.syncStatus } : {}),
      },
      include: {
        prescription: {
          select: {
            id: true,
            nationalPrescriptionCode: true,
            prescriptionType: true,
            status: true,
            syncStatus: true,
            patient: { select: { patientCode: true, fullName: true, phone: true } },
            doctor: { select: { fullName: true, maLienThongBacSi: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: params.limit ? Math.min(params.limit, 200) : 50,
    });
  }
}
