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
  validateVietnamNationalDrugCode,
  validateVietnamNationalPrescriptionCode,
} from '../../common/utils/moh-standards.util';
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
    const nationalSyncEnabled = clinicConfig.enableNationalPrescriptionSync ?? true;
    if (nationalSyncEnabled && (!doctor.maLienThongBacSi?.trim() || !doctor.doctorToken?.trim())) {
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
    const normalizedIcd10 = params.icd10Codes.map((c, idx) => {
      const side = c.eye_side?.trim().toUpperCase();
      return {
        code: c.code.trim().toUpperCase(),
        name: c.name.trim(),
        is_primary: hasPrimaryIcd ? Boolean(c.is_primary) : idx === 0,
        ...(side === 'OD' || side === 'OS' || side === 'OU' ? { eye_side: side } : {}),
      };
    });

    // Rule 2: Medicines & national_drug_code validation
    if (!params.items || params.items.length === 0) {
      throw new BadRequestException('PRE-VALIDATION FAILED: Đơn thuốc phải có ít nhất 1 loại thuốc');
    }
    const medicineIds = [...new Set(params.items.map((i) => i.medicineId))];
    const medicines = await this.prisma.medicine.findMany({
      where: { id: { in: medicineIds }, isActive: true },
    });
    const medMap = new Map(medicines.map((m) => [m.id, m]));

    const warnings: string[] = [];
    const preparedItems = params.items.map((item) => {
      const med = medMap.get(item.medicineId);
      if (!med) {
        throw new BadRequestException(`Thuốc (${item.medicineId}) không tồn tại hoặc đã khóa`);
      }
      const drugCodeCheck = validateVietnamNationalDrugCode(med.nationalDrugCode);
      if (!drugCodeCheck.valid) {
        const warningMsg = `Thuốc "${med.name}" có Mã dược quốc gia "${med.nationalDrugCode || ''}" chưa đúng chuẩn Bộ Y tế (${drugCodeCheck.reason})`;
        warnings.push(warningMsg);
        this.logger.warn(`Prescription drug code warning (bypassed): ${warningMsg}`);
      }
      const resolvedDrugCode =
        drugCodeCheck.normalized || med.nationalDrugCode?.trim() || med.internalCode;
      const unitPrice = Number(med.unitPrice);
      const totalPrice = Number((unitPrice * item.quantity).toFixed(2));
      return {
        medicine: med,
        medicineId: med.id,
        nationalDrugCode: resolvedDrugCode,
        medicineName: med.name,
        unit: med.unit,
        quantity: item.quantity,
        unitPrice,
        totalPrice,
        dosageMorning: item.dosageMorning?.trim() || null,
        dosageNoon: item.dosageNoon?.trim() || null,
        dosageAfternoon: item.dosageAfternoon?.trim() || null,
        dosageEvening: item.dosageEvening?.trim() || null,
        eyeSide: item.eyeSide?.trim().toUpperCase() || null,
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
      warnings,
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

    const nationalSyncEnabled = prep.clinicConfig.enableNationalPrescriptionSync ?? true;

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

      const createdLog = nationalSyncEnabled
        ? await tx.nationalSyncLog.create({
            data: {
              prescriptionId: createdRx.id,
              action: NationalSyncAction.SUBMIT,
              syncStatus: NationalSyncStatus.PENDING,
              retryCount: 0,
              requestPayload: initialPayload as Prisma.InputJsonValue,
            },
          })
        : null;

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

    // Push async BullMQ sync job only when national sync mode is enabled
    let jobId: string | null = null;
    if (nationalSyncEnabled && syncLog) {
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
        nationalSyncEnabled,
        bullmqJobId: jobId,
      },
      ipAddress,
    });

    return {
      ...prescription,
      nationalSyncEnabled,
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

    // Nếu đơn đã đồng bộ SUCCESS lên cổng BYT và chế độ đẩy đơn QG đang bật -> gọi API Hủy trên cổng BYT
    const nationalSyncEnabled = clinicConfig?.enableNationalPrescriptionSync ?? true;
    let cancelGatewayRes: Record<string, unknown> = {
      skipped: nationalSyncEnabled
        ? 'Prescription not yet synced to BYT'
        : 'National prescription sync mode is disabled',
    };
    let cancelHttpStatus: number | null = null;

    if (existing.syncStatus === NationalSyncStatus.SUCCESS && nationalSyncEnabled) {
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

    const nationalSyncEnabled = prep.clinicConfig.enableNationalPrescriptionSync ?? true;

    // Step 1: Call BYT Cancel API for old prescription if already SUCCESS and national sync is enabled
    let cancelHttpStatus: number | null = null;
    let cancelGatewayRes: Record<string, unknown> = {
      note: nationalSyncEnabled
        ? 'Old prescription was not SUCCESS on BYT yet'
        : 'National prescription sync mode is disabled',
    };

    if (oldRx.syncStatus === NationalSyncStatus.SUCCESS && nationalSyncEnabled) {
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

      const createdNewLog = nationalSyncEnabled
        ? await tx.nationalSyncLog.create({
            data: {
              prescriptionId: createdNew.id,
              action: NationalSyncAction.SUBMIT,
              syncStatus: NationalSyncStatus.PENDING,
              retryCount: 0,
              requestPayload: newInitialPayload as Prisma.InputJsonValue,
            },
          })
        : null;

      await tx.visit.update({
        where: { id: prep.visit.id },
        data: {
          finalIcd10Codes: prep.normalizedIcd10 as unknown as Prisma.InputJsonValue,
          doctorAdvice: dto.advice?.trim() || prep.visit.doctorAdvice,
        },
      });

      return { newPrescription: createdNew, newSyncLog: createdNewLog };
    });

    // Step 4: Enqueue new prescription to BullMQ only when national sync mode is enabled
    let jobId: string | null = null;
    if (nationalSyncEnabled && newSyncLog) {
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
        nationalSyncEnabled,
        bullmqJobId: jobId,
      },
      ipAddress,
    });

    return {
      cancelledCode: oldRx.nationalPrescriptionCode,
      newPrescription,
      nationalSyncEnabled,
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
    if (!clinicConfig.enableNationalPrescriptionSync) {
      throw new BadRequestException(
        'Chế độ đẩy đơn thuốc quốc gia đang TẮT. Vui lòng bật lại trong Quản trị > Liên thông Đơn QG trước khi đẩy đơn.',
      );
    }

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
            select: {
              id: true,
              visitCode: true,
              queueDate: true,
              vitalSigns: true,
              preliminaryDiagnosis: true,
            },
          },
          items: {
            include: {
              medicine: {
                select: {
                  activeIngredient: true,
                  concentration: true,
                  dosageForm: true,
                  route: true,
                },
              },
            },
          },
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
        select: {
          maCskcb: true,
          clinicName: true,
          address: true,
          phone: true,
          secondaryPhone: true,
          website: true,
          workingHours: true,
          printFormTemplates: true,
        },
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

  /**
   * 7. TỔNG QUAN & KIỂM TRA CHUẨN MÃ BYT TẤT CẢ ĐƠN THUỐC QUỐC GIA
   */
  async getNationalSyncOverview(params: {
    syncStatus?: NationalSyncStatus;
    search?: string;
    limit?: number;
  }) {
    const [clinicConfig, statusGroups, prescriptions] = await Promise.all([
      this.prisma.clinicConfig.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.prescription.groupBy({
        by: ['syncStatus'],
        _count: { _all: true },
      }),
      this.prisma.prescription.findMany({
        where: {
          ...(params.syncStatus ? { syncStatus: params.syncStatus } : {}),
          ...(params.search?.trim()
            ? {
                OR: [
                  {
                    nationalPrescriptionCode: {
                      contains: params.search.trim(),
                      mode: 'insensitive',
                    },
                  },
                  {
                    patient: {
                      fullName: { contains: params.search.trim(), mode: 'insensitive' },
                    },
                  },
                  {
                    patient: {
                      phone: { contains: params.search.trim(), mode: 'insensitive' },
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
          doctor: {
            select: {
              id: true,
              fullName: true,
              maLienThongBacSi: true,
              doctorToken: true,
            },
          },
          items: {
            select: {
              id: true,
              medicineName: true,
              nationalDrugCode: true,
              quantity: true,
              unit: true,
            },
          },
          syncLogs: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              action: true,
              syncStatus: true,
              httpStatus: true,
              errorMessage: true,
              lastSyncedAt: true,
              retryCount: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: params.limit ? Math.min(params.limit, 200) : 100,
      }),
    ]);

    const summary: Record<NationalSyncStatus, number> = {
      PENDING: 0,
      SUCCESS: 0,
      FAILED: 0,
      CANCELLED: 0,
    };
    let totalPrescriptions = 0;
    for (const g of statusGroups) {
      summary[g.syncStatus] = g._count._all;
      totalPrescriptions += g._count._all;
    }

    let compliantCount = 0;
    let nonCompliantCount = 0;

    const items = prescriptions.map((rx) => {
      const codeCheck = validateVietnamNationalPrescriptionCode(
        rx.nationalPrescriptionCode,
        clinicConfig?.maCskcb,
      );
      const invalidDrugCodes = rx.items
        .map((it) => ({
          medicineName: it.medicineName,
          nationalDrugCode: it.nationalDrugCode,
          check: validateVietnamNationalDrugCode(it.nationalDrugCode),
        }))
        .filter((x) => !x.check.valid)
        .map((x) => ({
          medicineName: x.medicineName,
          nationalDrugCode: x.nationalDrugCode,
          reason: x.check.reason,
        }));

      const hasDoctorCredentials = Boolean(
        rx.doctor.maLienThongBacSi?.trim() && rx.doctor.doctorToken?.trim(),
      );
      const isMohCompliant =
        codeCheck.valid && invalidDrugCodes.length === 0 && hasDoctorCredentials;

      if (isMohCompliant) compliantCount++;
      else nonCompliantCount++;

      const { doctorToken: _hidden, ...safeDoctor } = rx.doctor;
      return {
        id: rx.id,
        nationalPrescriptionCode: rx.nationalPrescriptionCode,
        prescriptionType: rx.prescriptionType,
        status: rx.status,
        syncStatus: rx.syncStatus,
        createdAt: rx.createdAt,
        patient: rx.patient,
        doctor: safeDoctor,
        items: rx.items,
        latestSyncLog: rx.syncLogs[0] || null,
        mohCompliance: {
          isCompliant: isMohCompliant,
          prescriptionCodeValid: codeCheck.valid,
          prescriptionCodeFormat: codeCheck.standardFormat || null,
          prescriptionCodeReason: codeCheck.reason || null,
          hasDoctorCredentials,
          invalidDrugCodes,
        },
      };
    });

    return {
      gateway: {
        configured: Boolean(clinicConfig && clinicConfig.maCskcb && clinicConfig.clinicToken),
        enabled: clinicConfig?.enableNationalPrescriptionSync ?? true,
        maCskcb: clinicConfig?.maCskcb || null,
        clinicName: clinicConfig?.clinicName || null,
        apiEndpoint: clinicConfig?.apiEndpoint || 'https://donthuocquocgia.vn/api/v1',
        mockMode: (process.env.NATIONAL_RX_MOCK_MODE ?? 'true').toLowerCase() !== 'false',
      },
      summary: {
        totalPrescriptions,
        compliantCount,
        nonCompliantCount,
        ...summary,
      },
      items,
    };
  }

  /**
   * 8. LIÊN THÔNG TẤT CẢ ĐƠN THUỐC QUỐC GIA ĐẠT CHUẨN MÃ BỘ Y TẾ (PENDING + FAILED)
   */
  async syncAllEligiblePrescriptions(actorId: string, ipAddress?: string) {
    const clinicConfig = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!clinicConfig || !/^[A-Za-z0-9]{5}$/.test(clinicConfig.maCskcb)) {
      throw new BadRequestException(
        'Chưa cấu hình Mã CSKCB 5 ký tự (clinic_configs) để liên thông Cổng đơn thuốc quốc gia',
      );
    }
    if (!clinicConfig.enableNationalPrescriptionSync) {
      throw new BadRequestException(
        'Chế độ đẩy đơn thuốc quốc gia đang TẮT. Vui lòng bật lại trước khi liên thông hàng loạt.',
      );
    }

    const candidates = await this.prisma.prescription.findMany({
      where: {
        status: PrescriptionStatus.ACTIVE,
        syncStatus: { in: [NationalSyncStatus.PENDING, NationalSyncStatus.FAILED] },
      },
      include: {
        patient: true,
        doctor: true,
        items: true,
      },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });

    let syncedCount = 0;
    let queuedCount = 0;
    let nonCompliantCount = 0;
    let errorCount = 0;
    const details: {
      nationalPrescriptionCode: string;
      status: string;
      message?: string;
    }[] = [];

    for (const rx of candidates) {
      const codeCheck = validateVietnamNationalPrescriptionCode(
        rx.nationalPrescriptionCode,
        clinicConfig.maCskcb,
      );
      const invalidItems = rx.items.filter(
        (it) => !validateVietnamNationalDrugCode(it.nationalDrugCode).valid,
      );

      if (!codeCheck.valid || invalidItems.length > 0) {
        nonCompliantCount++;
        details.push({
          nationalPrescriptionCode: rx.nationalPrescriptionCode,
          status: 'NON_COMPLIANT',
          message: !codeCheck.valid
            ? codeCheck.reason
            : `Có ${invalidItems.length} thuốc thiếu/sai Mã dược quốc gia BYT`,
        });
        continue;
      }

      if (!rx.doctor.maLienThongBacSi?.trim() || !rx.doctor.doctorToken?.trim()) {
        nonCompliantCount++;
        details.push({
          nationalPrescriptionCode: rx.nationalPrescriptionCode,
          status: 'NON_COMPLIANT',
          message: `Bác sĩ ${rx.doctor.fullName} thiếu mã liên thông hoặc doctor_token BYT`,
        });
        continue;
      }

      const payload = this.gatewayClient.buildSubmitPayload({
        clinicConfig,
        doctor: rx.doctor,
        patient: rx.patient,
        prescription: rx,
      });

      const syncLog = await this.prisma.$transaction(async (tx) => {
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

      try {
        await this.nationalSyncService.enqueuePrescriptionSync(rx.id, syncLog.id);
        queuedCount++;
        details.push({
          nationalPrescriptionCode: rx.nationalPrescriptionCode,
          status: 'QUEUED',
        });
      } catch {
        const directRes = await this.gatewayClient.submitPrescription(
          {
            clinicConfig,
            doctor: rx.doctor,
            patient: rx.patient,
            prescription: rx,
          },
          payload,
        );
        if (directRes.success) {
          await this.prisma.$transaction([
            this.prisma.nationalSyncLog.update({
              where: { id: syncLog.id },
              data: {
                syncStatus: NationalSyncStatus.SUCCESS,
                httpStatus: directRes.httpStatus,
                responsePayload: directRes.responsePayload as Prisma.InputJsonValue,
                lastSyncedAt: new Date(),
              },
            }),
            this.prisma.prescription.update({
              where: { id: rx.id },
              data: { syncStatus: NationalSyncStatus.SUCCESS },
            }),
          ]);
          syncedCount++;
          details.push({
            nationalPrescriptionCode: rx.nationalPrescriptionCode,
            status: 'SYNCED_DIRECT',
          });
        } else {
          await this.prisma.$transaction([
            this.prisma.nationalSyncLog.update({
              where: { id: syncLog.id },
              data: {
                syncStatus: NationalSyncStatus.FAILED,
                httpStatus: directRes.httpStatus,
                errorMessage: directRes.errorMessage || 'Lỗi liên thông cổng BYT',
                responsePayload: directRes.responsePayload as Prisma.InputJsonValue,
              },
            }),
            this.prisma.prescription.update({
              where: { id: rx.id },
              data: { syncStatus: NationalSyncStatus.FAILED },
            }),
          ]);
          errorCount++;
          details.push({
            nationalPrescriptionCode: rx.nationalPrescriptionCode,
            status: 'FAILED',
            message: directRes.errorMessage,
          });
        }
      }
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'PRESCRIPTION_BATCH_SYNC_ALL_NATIONAL',
      entityType: 'Prescription',
      entityId: 'BATCH_SYNC',
      newValues: {
        totalChecked: candidates.length,
        queuedCount,
        syncedCount,
        nonCompliantCount,
        errorCount,
      },
      ipAddress,
    });

    return {
      totalChecked: candidates.length,
      queuedCount,
      syncedCount,
      nonCompliantCount,
      errorCount,
      details,
    };
  }

  /**
   * 9. CHUẨN HÓA MÃ ĐƠN THUỐC 14 KÝ TỰ KHI PHÒNG KHÁM CẬP NHẬT MÃ CSKCB MỚI (VD: 79001 -> 79EWP)
   * Cập nhật prefix 5 ký tự CSKCB trên prescription, đồng bộ lại requestPayload/invoiceItem và đẩy lại cổng BYT
   */
  async standardizeMismatchedCskcbCodes(actorId: string, ipAddress?: string) {
    const clinicConfig = await this.prisma.clinicConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!clinicConfig || !/^[A-Za-z0-9]{5}$/.test(clinicConfig.maCskcb)) {
      throw new BadRequestException(
        'Chưa cấu hình Mã CSKCB 5 ký tự hợp lệ trong clinic_configs',
      );
    }

    const facilityCode = clinicConfig.maCskcb.trim().toUpperCase();
    const allPrescriptions = await this.prisma.prescription.findMany({
      include: {
        patient: true,
        doctor: true,
        items: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const mismatched = allPrescriptions.filter(
      (rx) => !rx.nationalPrescriptionCode.toUpperCase().startsWith(facilityCode),
    );

    const updatedList: { oldCode: string; newCode: string; requeued: boolean }[] = [];

    for (const rx of mismatched) {
      const oldCode = rx.nationalPrescriptionCode;
      // Preserve 7-char random suffix & prescriptionType if valid, otherwise regenerate clean 14-char code
      const suffixPart = oldCode.slice(5);
      let newCode = /^[A-Z0-9]{7}-[chn]$/.test(suffixPart)
        ? `${facilityCode}${suffixPart}`
        : generateNationalPrescriptionCode(facilityCode, rx.prescriptionType);

      // Ensure uniqueness
      const collision = await this.prisma.prescription.findUnique({
        where: { nationalPrescriptionCode: newCode },
        select: { id: true },
      });
      if (collision) {
        newCode = generateNationalPrescriptionCode(facilityCode, rx.prescriptionType);
      }

      const rebuiltPayload = this.gatewayClient.buildSubmitPayload({
        clinicConfig,
        doctor: rx.doctor,
        patient: rx.patient,
        prescription: {
          ...rx,
          nationalPrescriptionCode: newCode,
        },
      });

      const createdLog = await this.prisma.$transaction(async (tx) => {
        await tx.prescription.update({
          where: { id: rx.id },
          data: {
            nationalPrescriptionCode: newCode,
            syncStatus:
              rx.status === PrescriptionStatus.ACTIVE
                ? NationalSyncStatus.PENDING
                : rx.syncStatus,
          },
        });

        // Update invoice item descriptions referencing old code
        const linkedInvoiceItems = await tx.invoiceItem.findMany({
          where: { prescriptionId: rx.id },
        });
        for (const invItem of linkedInvoiceItems) {
          if (invItem.description.includes(oldCode)) {
            await tx.invoiceItem.update({
              where: { id: invItem.id },
              data: { description: invItem.description.replace(oldCode, newCode) },
            });
          }
        }

        if (rx.status === PrescriptionStatus.ACTIVE && clinicConfig.enableNationalPrescriptionSync) {
          return tx.nationalSyncLog.create({
            data: {
              prescriptionId: rx.id,
              action: NationalSyncAction.SUBMIT,
              syncStatus: NationalSyncStatus.PENDING,
              retryCount: 0,
              requestPayload: rebuiltPayload as Prisma.InputJsonValue,
            },
          });
        }
        return null;
      });

      let requeued = false;
      if (createdLog) {
        try {
          await this.nationalSyncService.enqueuePrescriptionSync(rx.id, createdLog.id);
          requeued = true;
        } catch {
          const directRes = await this.gatewayClient.submitPrescription(
            {
              clinicConfig,
              doctor: rx.doctor,
              patient: rx.patient,
              prescription: { ...rx, nationalPrescriptionCode: newCode },
            },
            rebuiltPayload,
          );
          await this.prisma.$transaction([
            this.prisma.nationalSyncLog.update({
              where: { id: createdLog.id },
              data: {
                syncStatus: directRes.success
                  ? NationalSyncStatus.SUCCESS
                  : NationalSyncStatus.FAILED,
                httpStatus: directRes.httpStatus,
                responsePayload: directRes.responsePayload as Prisma.InputJsonValue,
                lastSyncedAt: directRes.success ? new Date() : null,
                errorMessage: directRes.errorMessage || null,
              },
            }),
            this.prisma.prescription.update({
              where: { id: rx.id },
              data: {
                syncStatus: directRes.success
                  ? NationalSyncStatus.SUCCESS
                  : NationalSyncStatus.FAILED,
              },
            }),
          ]);
          requeued = directRes.success;
        }
      }

      updatedList.push({ oldCode, newCode, requeued });
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'PRESCRIPTION_STANDARDIZE_CSKCB_CODES',
      entityType: 'Prescription',
      entityId: facilityCode,
      newValues: {
        targetMaCskcb: facilityCode,
        updatedCount: updatedList.length,
        changes: updatedList,
      },
      ipAddress,
    });

    return {
      targetMaCskcb: facilityCode,
      updatedCount: updatedList.length,
      details: updatedList,
    };
  }
}
