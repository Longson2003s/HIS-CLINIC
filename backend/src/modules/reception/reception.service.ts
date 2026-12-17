import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RoomType, ServiceCategory, VisitStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import {
  calculateAgeInMonths,
  formatDateCompact,
  getLocalDateOnly,
} from '../../common/utils/date.util';
import {
  CreatePatientDto,
  CreatePatientWithVisitDto,
  UpdatePatientDto,
} from './dto/patient.dto';
import { CancelVisitDto, CreateVisitDto, ReassignRoomDto } from './dto/visit.dto';

@Injectable()
export class ReceptionService {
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
  // 1. PATIENTS: TRA CỨU DƯỚI 1 GIÂY (SĐT / CCCD / MÃ BN / HỌ TÊN) & CRUD
  // ===========================================================================

  async searchPatients(query?: string, limit = 20) {
    const q = query?.trim();
    const safeLimit = Math.min(Math.max(limit, 1), 50);

    if (!q) {
      const recent = await this.prisma.patient.findMany({
        take: safeLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: { visits: true } },
        },
      });
      return recent.map((p) => this.decoratePatient(p));
    }

    // Fast indexed lookup path: digits -> prioritize indexed phone / cccd first
    const isNumericQuery = /^[0-9]+$/.test(q);
    const whereClause: Prisma.PatientWhereInput = isNumericQuery
      ? {
          OR: [
            { phone: { startsWith: q } },
            { cccd: { startsWith: q } },
            { phone: { contains: q } },
            { cccd: { contains: q } },
            { patientCode: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {
          OR: [
            { patientCode: { startsWith: q, mode: 'insensitive' } },
            { phone: { contains: q } },
            { cccd: { contains: q } },
            { fullName: { contains: q, mode: 'insensitive' } },
          ],
        };

    const patients = await this.prisma.patient.findMany({
      where: whereClause,
      take: safeLimit,
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { visits: true } },
        visits: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: { id: true, visitCode: true, queueDate: true, status: true },
        },
      },
    });

    return patients.map((p) => this.decoratePatient(p));
  }

  async getPatientById(id: string) {
    const patient = await this.prisma.patient.findUnique({
      where: { id },
      include: {
        visits: {
          take: 15,
          orderBy: { createdAt: 'desc' },
          include: {
            room: { select: { id: true, code: true, name: true } },
            doctor: { select: { id: true, fullName: true } },
          },
        },
      },
    });
    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');
    return this.decoratePatient(patient);
  }

  private async generateUniquePatientCode(
    tx: Prisma.TransactionClient,
    compactToday: string,
  ): Promise<string> {
    const totalCount = await tx.patient.count();
    for (let offset = 1; offset <= 10; offset += 1) {
      const candidate = `BN${compactToday}${String(totalCount + offset).padStart(4, '0')}`.slice(
        0,
        20,
      );
      const exists = await tx.patient.findUnique({
        where: { patientCode: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
    }
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    return `BN${compactToday}${randomSuffix}${Date.now().toString().slice(-3)}`.slice(0, 20);
  }

  private async resolveVisitRouting(params: {
    roomId?: string;
    doctorId?: string;
    examServiceId?: string;
    examServiceIds?: string[];
    actorDoctorId?: string | null;
  }) {
    const clinicConfig = await this.prisma.clinicConfig.findFirst({ where: { isActive: true } });

    let room = null;
    if (params.roomId) {
      room = await this.prisma.room.findUnique({ where: { id: params.roomId } });
      if (!room || !room.isActive) {
        throw new NotFoundException('Phòng khám không tồn tại hoặc đã khóa');
      }
      if (room.roomType !== RoomType.CONSULTATION) {
        throw new BadRequestException('Chỉ được phân luồng tiếp nhận vào phòng khám (CONSULTATION)');
      }
    } else {
      if (params.actorDoctorId) {
        const actorDoc = await this.prisma.doctor.findUnique({
          where: { id: params.actorDoctorId },
          select: { defaultRoomId: true, isActive: true },
        });
        if (actorDoc?.isActive && actorDoc.defaultRoomId) {
          const docRoom = await this.prisma.room.findUnique({
            where: { id: actorDoc.defaultRoomId },
          });
          if (docRoom && docRoom.isActive && docRoom.roomType === RoomType.CONSULTATION) {
            room = docRoom;
          }
        }
      }
      if (!room) {
        room = await this.prisma.room.findFirst({
          where: { roomType: RoomType.CONSULTATION, isActive: true },
          orderBy: { code: 'asc' },
        });
      }
      if (!room) {
        throw new NotFoundException('Chưa có phòng khám chuyên khoa nào đang hoạt động');
      }
    }

    let doctorId: string | null = params.doctorId || null;
    if (!doctorId) {
      if (params.actorDoctorId && !params.roomId) {
        doctorId = params.actorDoctorId;
      } else {
        const defaultDoctor = await this.prisma.doctor.findFirst({
          where: { defaultRoomId: room.id, isActive: true },
        });
        doctorId = defaultDoctor?.id ?? params.actorDoctorId ?? null;
      }
    }

    const requestedExamIds = Array.from(
      new Set(
        [
          ...(params.examServiceIds ?? []),
          ...(params.examServiceId ? [params.examServiceId] : []),
        ].filter((id): id is string => Boolean(id && id.trim())),
      ),
    );

    let examServices: {
      id: string;
      name?: string;
      unitPrice: Prisma.Decimal;
      category?: ServiceCategory;
    }[] = [];

    if (requestedExamIds.length > 0) {
      const found = await this.prisma.service.findMany({
        where: { id: { in: requestedExamIds }, isActive: true },
      });
      const byId = new Map(found.map((svc) => [svc.id, svc]));
      const missingIds = requestedExamIds.filter((id) => !byId.has(id));
      if (missingIds.length > 0) {
        throw new NotFoundException('Dịch vụ công khám không tồn tại hoặc đã ngừng sử dụng');
      }
      examServices = requestedExamIds.map((id) => byId.get(id)!);
      const nonExam = examServices.find(
        (svc) => svc.category !== undefined && svc.category !== ServiceCategory.EXAMINATION,
      );
      if (nonExam) {
        throw new BadRequestException(
          `Dịch vụ "${nonExam.name || nonExam.id}" không thuộc nhóm Công khám (EXAMINATION)`,
        );
      }
    } else {
      const defaultExamService = await this.prisma.service.findFirst({
        where: {
          category: ServiceCategory.EXAMINATION,
          isActive: true,
          OR: [{ defaultRoomId: room.id }, { defaultRoomId: null }],
        },
        orderBy: { defaultRoomId: 'asc' },
      });
      if (defaultExamService) {
        examServices = [defaultExamService];
      }
    }

    const requireExamPayment = clinicConfig?.requireExamPaymentBeforeConsult ?? true;
    const initialStatus: VisitStatus = requireExamPayment
      ? VisitStatus.WAITING_PAYMENT_EXAM
      : VisitStatus.WAITING_FOR_DOCTOR;

    return { room, doctorId, examServices, initialStatus };
  }

  private async createVisitInTx(
    tx: Prisma.TransactionClient,
    params: {
      patientId: string;
      roomId: string;
      doctorId: string | null;
      actorId: string;
      initialStatus: VisitStatus;
      examServices: { id: string; name?: string; unitPrice: Prisma.Decimal }[];
      chiefComplaint?: string;
      vitalSigns?: Record<string, unknown>;
    },
  ) {
    const queueDate = getLocalDateOnly();
    const compactDate = formatDateCompact(queueDate);

    const [maxRoomQueue, todayVisitsCount] = await Promise.all([
      tx.visit.aggregate({
        where: { roomId: params.roomId, queueDate },
        _max: { queueNumber: true },
      }),
      tx.visit.count({ where: { queueDate } }),
    ]);

    const nextQueueNumber = (maxRoomQueue._max.queueNumber ?? 0) + 1;
    let seq = todayVisitsCount + 1;
    let visitCode = `LK${compactDate}-${String(seq).padStart(4, '0')}`;
    while (
      await tx.visit.findUnique({ where: { visitCode }, select: { id: true } })
    ) {
      seq += 1;
      visitCode = `LK${compactDate}-${String(seq).padStart(4, '0')}`;
    }

    const visit = await tx.visit.create({
      data: {
        visitCode,
        queueNumber: nextQueueNumber,
        queueDate,
        patientId: params.patientId,
        doctorId: params.doctorId,
        roomId: params.roomId,
        receptionistId: params.actorId,
        status: params.initialStatus,
        isExamPaid: false,
        chiefComplaint: params.chiefComplaint?.trim() || null,
        vitalSigns: params.vitalSigns
          ? (params.vitalSigns as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
      include: {
        patient: true,
        room: { select: { id: true, code: true, name: true, department: true } },
        doctor: { select: { id: true, fullName: true, specialty: true } },
      },
    });

    for (let idx = 0; idx < params.examServices.length; idx += 1) {
      const examService = params.examServices[idx];
      const suffix = idx === 0 ? 'K' : `K${idx + 1}`;
      const orderCode = `CD${compactDate}-${String(seq).padStart(4, '0')}-${suffix}`;
      await tx.serviceOrder.create({
        data: {
          orderCode,
          visitId: visit.id,
          serviceId: examService.id,
          orderedById: params.actorId,
          assignedRoomId: params.roomId,
          quantity: 1,
          unitPrice: examService.unitPrice,
          totalPrice: examService.unitPrice,
          clinicalIndication: examService.name
            ? `Công khám: ${examService.name}`
            : 'Công khám bệnh ngoại trú',
          isPaid: false,
          status: 'ORDERED',
        },
      });
    }

    return visit;
  }

  async createPatientWithVisit(
    dto: CreatePatientWithVisitDto,
    actor: { id: string; doctorId?: string | null },
    ipAddress?: string,
  ) {
    const phone = dto.phone.trim();
    const cccd = dto.cccd?.trim() || null;

    if (cccd) {
      const duplicateCccd = await this.prisma.patient.findFirst({ where: { cccd } });
      if (duplicateCccd) {
        throw new ConflictException(
          `Số CCCD ${cccd} đã tồn tại trên hồ sơ ${duplicateCccd.patientCode} (${duplicateCccd.fullName})`,
        );
      }
    }

    const { room, doctorId, examServices, initialStatus } = await this.resolveVisitRouting({
      roomId: dto.roomId,
      doctorId: dto.doctorId,
      examServiceId: dto.examServiceId,
      examServiceIds: dto.examServiceIds,
      actorDoctorId: actor.doctorId,
    });

    const dobDate = getLocalDateOnly(dto.dob);
    const compactToday = formatDateCompact(getLocalDateOnly()).slice(2); // YYMMDD

    const mergedVitals: Record<string, unknown> = { ...(dto.vitalSigns || {}) };
    if (dto.weightKg !== undefined && mergedVitals.weight === undefined) {
      mergedVitals.weight = dto.weightKg;
    }

    const { patient, visit } = await this.prisma.$transaction(async (tx) => {
      const patientCode = await this.generateUniquePatientCode(tx, compactToday);
      const createdPatient = await tx.patient.create({
        data: {
          patientCode,
          fullName: dto.fullName.trim(),
          dob: dobDate,
          gender: dto.gender,
          phone,
          cccd,
          healthInsuranceNo: dto.healthInsuranceNo?.trim() || null,
          ethnicity: dto.ethnicity?.trim() || 'Kinh',
          occupation: dto.occupation?.trim() || null,
          address: dto.address?.trim() || null,
          weightKg: dto.weightKg ?? null,
          allergies: dto.allergies?.trim() || null,
          defaultGuardianInfo: dto.defaultGuardianInfo
            ? (dto.defaultGuardianInfo as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });

      const createdVisit = await this.createVisitInTx(tx, {
        patientId: createdPatient.id,
        roomId: room.id,
        doctorId,
        actorId: actor.id,
        initialStatus,
        examServices,
        chiefComplaint: dto.chiefComplaint,
        vitalSigns: Object.keys(mergedVitals).length > 0 ? mergedVitals : undefined,
      });

      return { patient: createdPatient, visit: createdVisit };
    });

    await Promise.all([
      this.auditLog.record({
        userId: actor.id,
        action: 'PATIENT_CREATE',
        entityType: 'Patient',
        entityId: patient.id,
        newValues: {
          patientCode: patient.patientCode,
          fullName: patient.fullName,
          phone: patient.phone,
          autoCreatedVisitCode: visit.visitCode,
        },
        ipAddress,
      }),
      this.auditLog.record({
        userId: actor.id,
        action: 'VISIT_CREATE',
        entityType: 'Visit',
        entityId: visit.id,
        newValues: {
          visitCode: visit.visitCode,
          patientCode: patient.patientCode,
          roomCode: room.code,
          queueNumber: visit.queueNumber,
          status: visit.status,
          examServiceIds: examServices.map((s) => s.id),
          autoCreatedWithPatient: true,
        },
        ipAddress,
      }),
    ]);

    return {
      patient: this.decoratePatient(patient),
      visit: {
        ...visit,
        patient: this.decoratePatient(visit.patient),
      },
    };
  }

  async createPatient(dto: CreatePatientDto, actorId: string, ipAddress?: string) {
    const phone = dto.phone.trim();
    const cccd = dto.cccd?.trim() || null;

    if (cccd) {
      const duplicateCccd = await this.prisma.patient.findFirst({ where: { cccd } });
      if (duplicateCccd) {
        throw new ConflictException(
          `Số CCCD ${cccd} đã tồn tại trên hồ sơ ${duplicateCccd.patientCode} (${duplicateCccd.fullName})`,
        );
      }
    }

    const dobDate = getLocalDateOnly(dto.dob);
    const compactToday = formatDateCompact(getLocalDateOnly()).slice(2); // YYMMDD

    // Generate unique patient_code atomically
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const totalCount = await this.prisma.patient.count();
    const patientCode = `BN${compactToday}${String(totalCount + 1).padStart(4, '0')}`.slice(0, 20);

    let created;
    try {
      created = await this.prisma.patient.create({
        data: {
          patientCode,
          fullName: dto.fullName.trim(),
          dob: dobDate,
          gender: dto.gender,
          phone,
          cccd,
          healthInsuranceNo: dto.healthInsuranceNo?.trim() || null,
          ethnicity: dto.ethnicity?.trim() || 'Kinh',
          occupation: dto.occupation?.trim() || null,
          address: dto.address?.trim() || null,
          weightKg: dto.weightKg ?? null,
          allergies: dto.allergies?.trim() || null,
          defaultGuardianInfo: dto.defaultGuardianInfo
            ? (dto.defaultGuardianInfo as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });
    } catch {
      // Fallback code on race condition
      created = await this.prisma.patient.create({
        data: {
          patientCode: `BN${compactToday}${randomSuffix}${Date.now().toString().slice(-3)}`.slice(
            0,
            20,
          ),
          fullName: dto.fullName.trim(),
          dob: dobDate,
          gender: dto.gender,
          phone,
          cccd,
          healthInsuranceNo: dto.healthInsuranceNo?.trim() || null,
          ethnicity: dto.ethnicity?.trim() || 'Kinh',
          occupation: dto.occupation?.trim() || null,
          address: dto.address?.trim() || null,
          weightKg: dto.weightKg ?? null,
          allergies: dto.allergies?.trim() || null,
          defaultGuardianInfo: dto.defaultGuardianInfo
            ? (dto.defaultGuardianInfo as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'PATIENT_CREATE',
      entityType: 'Patient',
      entityId: created.id,
      newValues: {
        patientCode: created.patientCode,
        fullName: created.fullName,
        phone: created.phone,
      },
      ipAddress,
    });

    return this.decoratePatient(created);
  }

  async updatePatient(id: string, dto: UpdatePatientDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.patient.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');

    if (dto.cccd && dto.cccd.trim() !== existing.cccd) {
      const dup = await this.prisma.patient.findFirst({
        where: { cccd: dto.cccd.trim(), id: { not: id } },
      });
      if (dup) {
        throw new ConflictException(`Số CCCD ${dto.cccd} đã thuộc về hồ sơ ${dup.patientCode}`);
      }
    }

    const updated = await this.prisma.patient.update({
      where: { id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.dob !== undefined ? { dob: getLocalDateOnly(dto.dob) } : {}),
        ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.cccd !== undefined ? { cccd: dto.cccd?.trim() || null } : {}),
        ...(dto.healthInsuranceNo !== undefined
          ? { healthInsuranceNo: dto.healthInsuranceNo?.trim() || null }
          : {}),
        ...(dto.ethnicity !== undefined ? { ethnicity: dto.ethnicity?.trim() || 'Kinh' } : {}),
        ...(dto.occupation !== undefined ? { occupation: dto.occupation?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.weightKg !== undefined ? { weightKg: dto.weightKg } : {}),
        ...(dto.allergies !== undefined ? { allergies: dto.allergies?.trim() || null } : {}),
        ...(dto.defaultGuardianInfo !== undefined
          ? {
              defaultGuardianInfo:
                dto.defaultGuardianInfo === null
                  ? Prisma.JsonNull
                  : (dto.defaultGuardianInfo as unknown as Prisma.InputJsonValue),
            }
          : {}),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'PATIENT_UPDATE',
      entityType: 'Patient',
      entityId: id,
      oldValues: { fullName: existing.fullName, phone: existing.phone },
      newValues: { fullName: updated.fullName, phone: updated.phone },
      ipAddress,
    });

    return this.decoratePatient(updated);
  }

  // ===========================================================================
  // 2. VISITS: TẠO LƯỢT KHÁM, PHÂN LUỒNG PHÒNG & QUẢN LÝ HÀNG ĐỢI (QUEUE)
  // ===========================================================================

  async createVisit(dto: CreateVisitDto, actorId: string, ipAddress?: string) {
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');

    const { room, doctorId, examServices, initialStatus } = await this.resolveVisitRouting({
      roomId: dto.roomId,
      doctorId: dto.doctorId,
      examServiceId: dto.examServiceId,
      examServiceIds: dto.examServiceIds,
    });

    const createdVisit = await this.prisma.$transaction((tx) =>
      this.createVisitInTx(tx, {
        patientId: patient.id,
        roomId: room.id,
        doctorId,
        actorId,
        initialStatus,
        examServices,
        chiefComplaint: dto.chiefComplaint,
        vitalSigns: dto.vitalSigns,
      }),
    );

    await this.auditLog.record({
      userId: actorId,
      action: 'VISIT_CREATE',
      entityType: 'Visit',
      entityId: createdVisit.id,
      newValues: {
        visitCode: createdVisit.visitCode,
        patientCode: patient.patientCode,
        roomCode: room.code,
        queueNumber: createdVisit.queueNumber,
        status: createdVisit.status,
        examServiceIds: examServices.map((s) => s.id),
      },
      ipAddress,
    });

    return {
      ...createdVisit,
      patient: this.decoratePatient(createdVisit.patient),
    };
  }

  async getQueue(params: {
    date?: string;
    roomId?: string;
    status?: VisitStatus;
    search?: string;
  }) {
    const queueDate = getLocalDateOnly(params.date);
    const q = params.search?.trim();

    const visits = await this.prisma.visit.findMany({
      where: {
        queueDate,
        ...(params.roomId ? { roomId: params.roomId } : {}),
        ...(params.status ? { status: params.status } : {}),
        ...(q
          ? {
              OR: [
                { visitCode: { contains: q, mode: 'insensitive' } },
                { patient: { fullName: { contains: q, mode: 'insensitive' } } },
                { patient: { phone: { contains: q } } },
                { patient: { cccd: { contains: q } } },
                { patient: { patientCode: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        patient: true,
        room: { select: { id: true, code: true, name: true, department: true } },
        doctor: { select: { id: true, fullName: true, specialty: true } },
        serviceOrders: {
          select: {
            id: true,
            orderCode: true,
            isPaid: true,
            status: true,
            totalPrice: true,
            service: { select: { name: true, category: true } },
          },
        },
      },
      orderBy: [{ roomId: 'asc' }, { queueNumber: 'asc' }],
    });

    // Compute live status counters for the selected date/room
    const summary: Record<VisitStatus, number> = {
      WAITING_PAYMENT_EXAM: 0,
      WAITING_FOR_DOCTOR: 0,
      IN_CONSULTATION: 0,
      WAITING_FOR_CLS: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };

    for (const v of visits) {
      summary[v.status] += 1;
    }

    return {
      date: queueDate.toISOString().slice(0, 10),
      total: visits.length,
      summary,
      items: visits.map((v) => ({
        ...v,
        patient: this.decoratePatient(v.patient),
      })),
    };
  }

  async getQueueBoard(date?: string) {
    const queueDate = getLocalDateOnly(date);

    const [rooms, visits] = await Promise.all([
      this.prisma.room.findMany({
        where: { roomType: RoomType.CONSULTATION, isActive: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.visit.findMany({
        where: {
          queueDate,
          status: {
            in: [
              VisitStatus.WAITING_PAYMENT_EXAM,
              VisitStatus.WAITING_FOR_DOCTOR,
              VisitStatus.IN_CONSULTATION,
              VisitStatus.WAITING_FOR_CLS,
            ],
          },
        },
        include: {
          patient: { select: { id: true, patientCode: true, fullName: true, dob: true } },
          doctor: { select: { id: true, fullName: true } },
        },
        orderBy: { queueNumber: 'asc' },
      }),
    ]);

    return {
      date: queueDate.toISOString().slice(0, 10),
      rooms: rooms.map((room) => {
        const roomVisits = visits.filter((v) => v.roomId === room.id);
        return {
          room,
          inConsultation: roomVisits.filter((v) => v.status === VisitStatus.IN_CONSULTATION),
          waitingForDoctor: roomVisits.filter((v) => v.status === VisitStatus.WAITING_FOR_DOCTOR),
          waitingPaymentExam: roomVisits.filter(
            (v) => v.status === VisitStatus.WAITING_PAYMENT_EXAM,
          ),
          waitingForCls: roomVisits.filter((v) => v.status === VisitStatus.WAITING_FOR_CLS),
        };
      }),
    };
  }

  async reassignRoom(visitId: string, dto: ReassignRoomDto, actorId: string, ipAddress?: string) {
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId } });
    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');

    if (
      visit.status !== VisitStatus.WAITING_PAYMENT_EXAM &&
      visit.status !== VisitStatus.WAITING_FOR_DOCTOR
    ) {
      throw new BadRequestException(
        `Không thể chuyển phòng khi lượt khám đang ở trạng thái ${visit.status}`,
      );
    }

    const targetRoom = await this.prisma.room.findUnique({ where: { id: dto.targetRoomId } });
    if (!targetRoom || !targetRoom.isActive || targetRoom.roomType !== RoomType.CONSULTATION) {
      throw new BadRequestException('Phòng đích không hợp lệ hoặc không phải phòng khám');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const maxQueue = await tx.visit.aggregate({
        where: { roomId: targetRoom.id, queueDate: visit.queueDate },
        _max: { queueNumber: true },
      });
      const nextQueueNumber = (maxQueue._max.queueNumber ?? 0) + 1;

      return tx.visit.update({
        where: { id: visitId },
        data: {
          roomId: targetRoom.id,
          doctorId: dto.targetDoctorId ?? visit.doctorId,
          queueNumber: nextQueueNumber,
        },
        include: {
          patient: true,
          room: { select: { id: true, code: true, name: true } },
          doctor: { select: { id: true, fullName: true } },
        },
      });
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'VISIT_REASSIGN_ROOM',
      entityType: 'Visit',
      entityId: visitId,
      oldValues: { roomId: visit.roomId, queueNumber: visit.queueNumber },
      newValues: { roomId: updated.roomId, queueNumber: updated.queueNumber },
      ipAddress,
    });

    return {
      ...updated,
      patient: this.decoratePatient(updated.patient),
    };
  }

  async cancelVisit(visitId: string, dto: CancelVisitDto, actorId: string, ipAddress?: string) {
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId } });
    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');

    if (visit.status === VisitStatus.COMPLETED) {
      throw new BadRequestException('Không thể hủy lượt khám đã hoàn tất');
    }
    if (visit.status === VisitStatus.CANCELLED) {
      throw new BadRequestException('Lượt khám này đã được hủy trước đó');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.serviceOrder.updateMany({
        where: { visitId, status: 'ORDERED', isPaid: false },
        data: { status: 'CANCELLED' },
      });

      return tx.visit.update({
        where: { id: visitId },
        data: {
          status: VisitStatus.CANCELLED,
          clinicalNotes: visit.clinicalNotes
            ? `${visit.clinicalNotes}\n[Hủy lượt khám]: ${dto.reason}`
            : `[Hủy lượt khám]: ${dto.reason}`,
        },
      });
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'VISIT_CANCEL',
      entityType: 'Visit',
      entityId: visitId,
      oldValues: { status: visit.status },
      newValues: { status: VisitStatus.CANCELLED, reason: dto.reason },
      ipAddress,
    });

    return updated;
  }
}
