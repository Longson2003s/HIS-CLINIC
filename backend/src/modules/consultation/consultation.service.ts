import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ServiceCategory,
  ServiceOrderStatus,
  VisitStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import {
  calculateAgeInMonths,
  formatDateCompact,
  getLocalDateOnly,
} from '../../common/utils/date.util';
import {
  CreateServiceOrdersDto,
  SaveClinicalDto,
  SubmitClsResultDto,
} from './dto/consultation.dto';

@Injectable()
export class ConsultationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  private decoratePatient<T extends { dob: Date }>(patient: T) {
    const ageMonths = calculateAgeInMonths(patient.dob);
    return {
      ...patient,
      ageMonths,
      ageYears: Math.floor(ageMonths / 12),
      isUnder72Months: ageMonths < 72,
    };
  }

  // ===========================================================================
  // 1. HÀNG ĐỢI BÁC SĨ & CHI TIẾT PHIẾU KHÁM
  // ===========================================================================

  async getDoctorQueue(params: { date?: string; roomId?: string; doctorId?: string | null }) {
    const queueDate = getLocalDateOnly(params.date);
    let roomId = params.roomId;

    if (!roomId && params.doctorId) {
      const doctor = await this.prisma.doctor.findUnique({
        where: { id: params.doctorId },
        select: { defaultRoomId: true },
      });
      roomId = doctor?.defaultRoomId ?? undefined;
    }

    const visits = await this.prisma.visit.findMany({
      where: {
        queueDate,
        ...(roomId ? { roomId } : {}),
        status: {
          in: [
            VisitStatus.WAITING_FOR_DOCTOR,
            VisitStatus.IN_CONSULTATION,
            VisitStatus.WAITING_FOR_CLS,
            VisitStatus.COMPLETED,
          ],
        },
      },
      include: {
        patient: true,
        room: { select: { id: true, code: true, name: true } },
        doctor: { select: { id: true, fullName: true } },
        serviceOrders: {
          where: {
            status: { not: ServiceOrderStatus.CANCELLED },
            service: { category: { not: ServiceCategory.EXAMINATION } },
          },
          select: { id: true, isPaid: true, status: true },
        },
      },
      orderBy: [{ queueNumber: 'asc' }],
    });

    return visits.map((v) => {
      const clsOrders = v.serviceOrders;
      const totalCls = clsOrders.length;
      const completedCls = clsOrders.filter((o) => o.status === ServiceOrderStatus.COMPLETED).length;
      const paidCls = clsOrders.filter((o) => o.isPaid).length;

      return {
        ...v,
        patient: this.decoratePatient(v.patient),
        clsStats: {
          total: totalCls,
          paid: paidCls,
          completed: completedCls,
          allCompleted: totalCls > 0 && completedCls === totalCls,
        },
      };
    });
  }

  async getVisitDetail(visitId: string) {
    const [visit, clinic] = await Promise.all([
      this.prisma.visit.findUnique({
        where: { id: visitId },
        include: {
          patient: true,
          room: { select: { id: true, code: true, name: true, department: true } },
          doctor: {
            select: {
              id: true,
              fullName: true,
              specialty: true,
              licenseNumber: true,
              maLienThongBacSi: true,
            },
          },
          eyeExam: true,
          opticalPrescriptions: {
            include: {
              doctor: { select: { id: true, fullName: true } },
              lensProduct: {
                select: { id: true, sku: true, name: true, sellPrice: true, stockQuantity: true },
              },
              frameProduct: {
                select: { id: true, sku: true, name: true, sellPrice: true, stockQuantity: true },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
          serviceOrders: {
            where: { status: { not: ServiceOrderStatus.CANCELLED } },
            include: {
              service: {
                select: { id: true, code: true, name: true, category: true, unit: true, referenceRange: true },
              },
              assignedRoom: { select: { id: true, code: true, name: true } },
              result: {
                include: {
                  performedBy: { select: { id: true, fullName: true } },
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
          prescriptions: {
            include: {
              items: true,
              syncLogs: {
                take: 5,
                orderBy: { createdAt: 'desc' },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      this.prisma.clinicConfig.findFirst({
        where: { isActive: true },
        select: {
          maCskcb: true,
          clinicName: true,
          healthDepartment: true,
          address: true,
          phone: true,
          secondaryPhone: true,
          website: true,
          workingHours: true,
          printFormTemplates: true,
        },
      }),
    ]);

    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');

    return {
      ...visit,
      clinic,
      patient: this.decoratePatient(visit.patient),
    };
  }

  /**
   * Tra cứu bệnh án mắt (lịch sử các phiếu đo khúc xạ, thị lực, nhãn áp & đơn kính theo bệnh nhân)
   */
  async getPatientEyeHistory(patientId: string) {
    const [patient, visits, clinic] = await Promise.all([
      this.prisma.patient.findUnique({ where: { id: patientId } }),
      this.prisma.visit.findMany({
        where: {
          patientId,
          status: { not: VisitStatus.CANCELLED },
        },
        include: {
          doctor: { select: { id: true, fullName: true, specialty: true } },
          room: { select: { id: true, code: true, name: true } },
          eyeExam: true,
          opticalPrescriptions: {
            orderBy: { createdAt: 'desc' },
          },
          prescriptions: {
            select: {
              id: true,
              nationalPrescriptionCode: true,
              status: true,
              createdAt: true,
              items: { select: { medicineName: true, quantity: true, unit: true, eyeSide: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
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

    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');

    return {
      patient: this.decoratePatient(patient),
      clinic,
      visits,
    };
  }

  /**
   * Tra cứu bệnh án & diễn tiến Nội Tim Mạch (lịch sử sinh hiệu, khám tim mạch, ICD-10, CLS & đơn thuốc chi tiết)
   */
  async getPatientClinicalHistory(patientId: string) {
    const [patient, visits, clinic] = await Promise.all([
      this.prisma.patient.findUnique({ where: { id: patientId } }),
      this.prisma.visit.findMany({
        where: {
          patientId,
          status: { not: VisitStatus.CANCELLED },
        },
        include: {
          doctor: { select: { id: true, fullName: true, specialty: true } },
          room: { select: { id: true, code: true, name: true } },
          serviceOrders: {
            where: { status: { not: ServiceOrderStatus.CANCELLED } },
            include: {
              service: { select: { id: true, code: true, name: true, category: true, unit: true } },
              assignedRoom: { select: { id: true, code: true, name: true } },
              result: {
                include: {
                  performedBy: { select: { fullName: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
          prescriptions: {
            select: {
              id: true,
              nationalPrescriptionCode: true,
              prescriptionType: true,
              status: true,
              advice: true,
              treatmentDays: true,
              createdAt: true,
              items: {
                select: {
                  id: true,
                  medicineId: true,
                  nationalDrugCode: true,
                  medicineName: true,
                  unit: true,
                  quantity: true,
                  dosageMorning: true,
                  dosageNoon: true,
                  dosageAfternoon: true,
                  dosageEvening: true,
                  usageInstruction: true,
                  days: true,
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.clinicConfig.findFirst({
        where: { isActive: true },
        select: {
          maCskcb: true,
          clinicName: true,
          healthDepartment: true,
          address: true,
          phone: true,
          secondaryPhone: true,
          website: true,
          workingHours: true,
          printFormTemplates: true,
        },
      }),
    ]);

    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');

    return {
      patient: this.decoratePatient(patient),
      clinic,
      visits,
    };
  }

  // ===========================================================================
  // 2. BẮT ĐẦU KHÁM & LƯU BỆNH ÁN LÂM SÀNG (STATE-DRIVEN)
  // ===========================================================================

  async startConsultation(visitId: string, actorId: string, doctorId?: string | null) {
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId } });
    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');

    if (visit.status === VisitStatus.WAITING_PAYMENT_EXAM) {
      throw new ForbiddenException(
        'Bệnh nhân chưa thanh toán tiền công khám (WAITING_PAYMENT_EXAM). Vui lòng hướng dẫn qua quầy Thu ngân!',
      );
    }

    if (visit.status === VisitStatus.CANCELLED) {
      throw new BadRequestException('Lượt khám đã bị hủy');
    }

    if (visit.status === VisitStatus.COMPLETED) {
      return this.getVisitDetail(visitId);
    }

    await this.prisma.visit.update({
      where: { id: visitId },
      data: {
        status: VisitStatus.IN_CONSULTATION,
        doctorId: visit.doctorId ?? doctorId ?? null,
        startedAt: visit.startedAt ?? new Date(),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'VISIT_START_CONSULTATION',
      entityType: 'Visit',
      entityId: visitId,
      oldValues: { status: visit.status },
      newValues: { status: VisitStatus.IN_CONSULTATION },
    });

    return this.getVisitDetail(visitId);
  }

  async saveClinicalNotes(visitId: string, dto: SaveClinicalDto, actorId: string) {
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId } });
    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');

    if (
      visit.status === VisitStatus.WAITING_PAYMENT_EXAM ||
      visit.status === VisitStatus.CANCELLED
    ) {
      throw new BadRequestException(`Không thể cập nhật lâm sàng ở trạng thái ${visit.status}`);
    }

    // Auto-calculate BMI if weight (kg) & height (cm) are provided
    let normalizedVitals = dto.vitalSigns ? { ...dto.vitalSigns } : undefined;
    if (
      normalizedVitals &&
      typeof normalizedVitals.weight === 'number' &&
      typeof normalizedVitals.height === 'number' &&
      normalizedVitals.height > 0
    ) {
      const heightM = normalizedVitals.height / 100;
      normalizedVitals.bmi = Number((normalizedVitals.weight / (heightM * heightM)).toFixed(1));
    }

    const compactDate = formatDateCompact(getLocalDateOnly());
    const eyeExamCount = dto.eyeExam ? await this.prisma.eyeExamRecord.count() : 0;

    await this.prisma.$transaction(async (tx) => {
      await tx.visit.update({
        where: { id: visitId },
        data: {
          ...(normalizedVitals !== undefined
            ? { vitalSigns: normalizedVitals as Prisma.InputJsonValue }
            : {}),
          ...(dto.cardiologyExam !== undefined
            ? {
                cardiologyExam:
                  dto.cardiologyExam === null
                    ? Prisma.JsonNull
                    : (dto.cardiologyExam as unknown as Prisma.InputJsonValue),
              }
            : {}),
          ...(dto.chiefComplaint !== undefined ? { chiefComplaint: dto.chiefComplaint } : {}),
          ...(dto.clinicalNotes !== undefined ? { clinicalNotes: dto.clinicalNotes } : {}),
          ...(dto.preliminaryDiagnosis !== undefined
            ? { preliminaryDiagnosis: dto.preliminaryDiagnosis }
            : {}),
          ...(dto.finalIcd10Codes !== undefined
            ? { finalIcd10Codes: dto.finalIcd10Codes as unknown as Prisma.InputJsonValue }
            : {}),
          ...(dto.doctorAdvice !== undefined ? { doctorAdvice: dto.doctorAdvice } : {}),
          ...(dto.followUpDate !== undefined
            ? { followUpDate: dto.followUpDate ? getLocalDateOnly(dto.followUpDate) : null }
            : {}),
        },
      });

      if (dto.eyeExam) {
        const ex = dto.eyeExam;
        const formCode = `KX${compactDate}-${String(eyeExamCount + 1).padStart(4, '0')}`;
        const hasIop = ex.iopOd !== undefined && ex.iopOd !== null || ex.iopOs !== undefined && ex.iopOs !== null;

        await tx.eyeExamRecord.upsert({
          where: { visitId },
          create: {
            formCode,
            visitId,
            patientId: visit.patientId,
            oldGlass: ex.oldGlass ? (ex.oldGlass as Prisma.InputJsonValue) : Prisma.JsonNull,
            currentRefraction: ex.currentRefraction
              ? (ex.currentRefraction as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            cycloplegicRefraction: ex.cycloplegicRefraction
              ? (ex.cycloplegicRefraction as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            skiascopyOd: ex.skiascopyOd?.trim() || null,
            skiascopyOs: ex.skiascopyOs?.trim() || null,
            recommendedGlass: ex.recommendedGlass
              ? (ex.recommendedGlass as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            iopOd: ex.iopOd ?? null,
            iopOs: ex.iopOs ?? null,
            iopMethod: ex.iopMethod?.trim() || null,
            iopMeasuredAt: hasIop ? new Date() : null,
            slitLamp: ex.slitLamp ? (ex.slitLamp as Prisma.InputJsonValue) : Prisma.JsonNull,
            conclusion: ex.conclusion?.trim() || null,
            refractionAdvice: ex.refractionAdvice?.trim() || null,
            ocularHistory: ex.ocularHistory?.trim() || null,
          },
          update: {
            ...(ex.oldGlass !== undefined
              ? {
                  oldGlass: ex.oldGlass
                    ? (ex.oldGlass as Prisma.InputJsonValue)
                    : Prisma.JsonNull,
                }
              : {}),
            ...(ex.currentRefraction !== undefined
              ? {
                  currentRefraction: ex.currentRefraction
                    ? (ex.currentRefraction as Prisma.InputJsonValue)
                    : Prisma.JsonNull,
                }
              : {}),
            ...(ex.cycloplegicRefraction !== undefined
              ? {
                  cycloplegicRefraction: ex.cycloplegicRefraction
                    ? (ex.cycloplegicRefraction as Prisma.InputJsonValue)
                    : Prisma.JsonNull,
                }
              : {}),
            ...(ex.skiascopyOd !== undefined ? { skiascopyOd: ex.skiascopyOd?.trim() || null } : {}),
            ...(ex.skiascopyOs !== undefined ? { skiascopyOs: ex.skiascopyOs?.trim() || null } : {}),
            ...(ex.recommendedGlass !== undefined
              ? {
                  recommendedGlass: ex.recommendedGlass
                    ? (ex.recommendedGlass as Prisma.InputJsonValue)
                    : Prisma.JsonNull,
                }
              : {}),
            ...(ex.iopOd !== undefined ? { iopOd: ex.iopOd } : {}),
            ...(ex.iopOs !== undefined ? { iopOs: ex.iopOs } : {}),
            ...(ex.iopMethod !== undefined ? { iopMethod: ex.iopMethod?.trim() || null } : {}),
            ...(hasIop ? { iopMeasuredAt: new Date() } : {}),
            ...(ex.slitLamp !== undefined
              ? {
                  slitLamp: ex.slitLamp
                    ? (ex.slitLamp as Prisma.InputJsonValue)
                    : Prisma.JsonNull,
                }
              : {}),
            ...(ex.conclusion !== undefined ? { conclusion: ex.conclusion?.trim() || null } : {}),
            ...(ex.refractionAdvice !== undefined
              ? { refractionAdvice: ex.refractionAdvice?.trim() || null }
              : {}),
            ...(ex.ocularHistory !== undefined
              ? { ocularHistory: ex.ocularHistory?.trim() || null }
              : {}),
          },
        });
      }
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'VISIT_UPDATE_CLINICAL',
      entityType: 'Visit',
      entityId: visitId,
      newValues: {
        hasVitals: Boolean(normalizedVitals),
        hasEyeExam: Boolean(dto.eyeExam),
        icd10Count: dto.finalIcd10Codes?.length ?? null,
      },
    });

    return this.getVisitDetail(visitId);
  }

  // ===========================================================================
  // 3. CHỈ ĐỊNH CẬN LÂM SÀNG (IN_CONSULTATION -> WAITING_FOR_CLS)
  // ===========================================================================

  async createClsOrders(visitId: string, dto: CreateServiceOrdersDto, actorId: string) {
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId } });
    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');

    if (
      visit.status !== VisitStatus.IN_CONSULTATION &&
      visit.status !== VisitStatus.WAITING_FOR_CLS
    ) {
      throw new BadRequestException(
        'Bác sĩ cần bắt đầu khám (IN_CONSULTATION) trước khi tạo chỉ định CLS',
      );
    }

    const serviceIds = dto.items.map((i) => i.serviceId);
    const services = await this.prisma.service.findMany({
      where: { id: { in: serviceIds }, isActive: true },
    });

    const serviceMap = new Map(services.map((s) => [s.id, s]));
    for (const item of dto.items) {
      if (!serviceMap.has(item.serviceId)) {
        throw new NotFoundException(`Dịch vụ ${item.serviceId} không tồn tại hoặc đã ngừng dùng`);
      }
    }

    const compactDate = formatDateCompact(getLocalDateOnly());
    const baseCount = await this.prisma.serviceOrder.count();

    const createdOrders = await this.prisma.$transaction(async (tx) => {
      const created = [];
      for (let idx = 0; idx < dto.items.length; idx++) {
        const item = dto.items[idx];
        const svc = serviceMap.get(item.serviceId)!;
        const qty = item.quantity ?? 1;
        const unitPrice = Number(svc.unitPrice);
        const totalPrice = unitPrice * qty;
        const orderCode = `CLS${compactDate}-${String(baseCount + idx + 1).padStart(4, '0')}`;

        const order = await tx.serviceOrder.create({
          data: {
            orderCode,
            visitId,
            serviceId: svc.id,
            orderedById: actorId,
            assignedRoomId: svc.defaultRoomId,
            quantity: qty,
            unitPrice,
            totalPrice,
            clinicalIndication: item.clinicalIndication?.trim() || null,
            isPaid: false,
            status: ServiceOrderStatus.ORDERED,
          },
          include: {
            service: { select: { id: true, code: true, name: true, category: true } },
            assignedRoom: { select: { id: true, code: true, name: true } },
          },
        });
        created.push(order);
      }

      // Transition visit -> WAITING_FOR_CLS
      await tx.visit.update({
        where: { id: visitId },
        data: { status: VisitStatus.WAITING_FOR_CLS },
      });

      return created;
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'CLS_ORDERS_CREATE',
      entityType: 'Visit',
      entityId: visitId,
      newValues: {
        orderCodes: createdOrders.map((o) => o.orderCode),
        newVisitStatus: VisitStatus.WAITING_FOR_CLS,
      },
    });

    return this.getVisitDetail(visitId);
  }

  async cancelServiceOrder(orderId: string, actorId: string) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Không tìm thấy chỉ định dịch vụ');

    if (order.isPaid) {
      throw new ForbiddenException(
        'Không thể xóa chỉ định đã thanh toán. Vui lòng thực hiện quy trình hủy phiếu thu tại Thu ngân.',
      );
    }
    if (order.status !== ServiceOrderStatus.ORDERED) {
      throw new BadRequestException('Chỉ có thể hủy chỉ định ở trạng thái mới chỉ định (ORDERED)');
    }

    const updated = await this.prisma.serviceOrder.update({
      where: { id: orderId },
      data: { status: ServiceOrderStatus.CANCELLED },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'CLS_ORDER_CANCEL',
      entityType: 'ServiceOrder',
      entityId: orderId,
      newValues: { orderCode: order.orderCode, status: ServiceOrderStatus.CANCELLED },
    });

    return updated;
  }

  async completeVisit(visitId: string, actorId: string) {
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId } });
    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');

    if (
      visit.status !== VisitStatus.IN_CONSULTATION &&
      visit.status !== VisitStatus.WAITING_FOR_CLS
    ) {
      throw new BadRequestException(`Không thể hoàn tất lượt khám ở trạng thái ${visit.status}`);
    }

    await this.prisma.visit.update({
      where: { id: visitId },
      data: {
        status: VisitStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'VISIT_COMPLETE',
      entityType: 'Visit',
      entityId: visitId,
      oldValues: { status: visit.status },
      newValues: { status: VisitStatus.COMPLETED },
    });

    return this.getVisitDetail(visitId);
  }

  // ===========================================================================
  // 4. PHÒNG CẬN LÂM SÀNG (CLS): KIỂM SOÁT CHẶT CỜ is_paid = true & TRẢ KẾT QUẢ
  // ===========================================================================

  async listClsOrders(params: {
    date?: string;
    roomId?: string;
    status?: ServiceOrderStatus;
    onlyPaid?: boolean;
  }) {
    const queueDate = getLocalDateOnly(params.date);

    return this.prisma.serviceOrder.findMany({
      where: {
        service: { category: { not: ServiceCategory.EXAMINATION } },
        status: params.status ? params.status : { not: ServiceOrderStatus.CANCELLED },
        ...(params.roomId ? { assignedRoomId: params.roomId } : {}),
        ...(params.onlyPaid ? { isPaid: true } : {}),
        visit: { queueDate },
      },
      include: {
        service: {
          select: { id: true, code: true, name: true, category: true, unit: true, referenceRange: true },
        },
        assignedRoom: { select: { id: true, code: true, name: true } },
        visit: {
          select: {
            id: true,
            visitCode: true,
            queueNumber: true,
            status: true,
            patient: { select: { id: true, patientCode: true, fullName: true, dob: true, gender: true, phone: true } },
            doctor: { select: { id: true, fullName: true } },
          },
        },
        result: {
          include: { performedBy: { select: { id: true, fullName: true } } },
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    });
  }

  async startClsOrder(orderId: string, actorId: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id: orderId },
      include: { service: true },
    });
    if (!order) throw new NotFoundException('Không tìm thấy chỉ định CLS');

    if (order.status === ServiceOrderStatus.CANCELLED) {
      throw new BadRequestException('Chỉ định CLS đã bị hủy');
    }

    if (order.status === ServiceOrderStatus.COMPLETED) {
      throw new BadRequestException('Chỉ định CLS này đã hoàn tất trả kết quả');
    }

    const updated = await this.prisma.serviceOrder.update({
      where: { id: orderId },
      data: { status: ServiceOrderStatus.IN_PROGRESS },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'CLS_ORDER_START',
      entityType: 'ServiceOrder',
      entityId: orderId,
      newValues: {
        orderCode: order.orderCode,
        status: ServiceOrderStatus.IN_PROGRESS,
        isPaid: order.isPaid,
      },
    });

    return updated;
  }

  async submitClsResult(orderId: string, dto: SubmitClsResultDto, actorId: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id: orderId },
      include: { service: true },
    });
    if (!order) throw new NotFoundException('Không tìm thấy chỉ định CLS');

    if (order.status === ServiceOrderStatus.CANCELLED) {
      throw new BadRequestException('Chỉ định CLS đã bị hủy');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const savedResult = await tx.serviceResult.upsert({
        where: { serviceOrderId: orderId },
        update: {
          performedById: actorId,
          resultSummary: dto.resultSummary.trim(),
          resultData: dto.resultData
            ? (dto.resultData as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          attachments: dto.attachments
            ? (dto.attachments as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          isAbnormal: dto.isAbnormal ?? false,
          performedAt: new Date(),
        },
        create: {
          serviceOrderId: orderId,
          performedById: actorId,
          resultSummary: dto.resultSummary.trim(),
          resultData: dto.resultData
            ? (dto.resultData as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          attachments: dto.attachments
            ? (dto.attachments as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          isAbnormal: dto.isAbnormal ?? false,
          performedAt: new Date(),
        },
      });

      await tx.serviceOrder.update({
        where: { id: orderId },
        data: { status: ServiceOrderStatus.COMPLETED },
      });

      return savedResult;
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'CLS_RESULT_SUBMIT',
      entityType: 'ServiceOrder',
      entityId: orderId,
      newValues: {
        orderCode: order.orderCode,
        isAbnormal: result.isAbnormal,
      },
    });

    return result;
  }
}
