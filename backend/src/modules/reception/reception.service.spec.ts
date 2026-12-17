import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Gender, Prisma, RoomType, ServiceCategory, VisitStatus } from '@prisma/client';
import { ReceptionService } from './reception.service';

describe('ReceptionService - createPatientWithVisit', () => {
  const mockAuditLog = { record: jest.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function buildService(options?: {
    requireExamPayment?: boolean;
    existingCccd?: { patientCode: string; fullName: string } | null;
    maxQueueNumber?: number | null;
    actorDefaultRoomId?: string | null;
    roomsExist?: boolean;
    servicesCatalog?: {
      id: string;
      name: string;
      category: ServiceCategory;
      unitPrice: Prisma.Decimal;
    }[];
  }) {
    const room1 = {
      id: 'room-1',
      code: 'PK-MAT-01',
      name: 'Phòng Khám Mắt 01',
      department: 'Chuyên khoa Mắt',
      roomType: RoomType.CONSULTATION,
      isActive: true,
    };

    const examService1 = {
      id: 'svc-exam-1',
      name: 'Khám mắt tổng quát',
      category: ServiceCategory.EXAMINATION,
      unitPrice: new Prisma.Decimal(300000),
    };
    const examService2 = {
      id: 'svc-exam-2',
      name: 'Khám, tư vấn khúc xạ',
      category: ServiceCategory.EXAMINATION,
      unitPrice: new Prisma.Decimal(300000),
    };
    const catalog = options?.servicesCatalog ?? [examService1, examService2];

    const tx = {
      patient: {
        count: jest.fn().mockResolvedValue(4),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'patient-new-1',
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        })),
      },
      visit: {
        aggregate: jest.fn().mockResolvedValue({
          _max: {
            queueNumber:
              options && 'maxQueueNumber' in options ? options.maxQueueNumber : 2,
          },
        }),
        count: jest.fn().mockResolvedValue(2),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'visit-new-1',
          ...data,
          patient: {
            id: 'patient-new-1',
            patientCode: 'BN2612120005',
            fullName: 'Nguyễn Văn A',
            dob: new Date('1995-05-10'),
            gender: Gender.MALE,
            phone: '0909123456',
          },
          room: {
            id: room1.id,
            code: room1.code,
            name: room1.name,
            department: room1.department,
          },
          doctor: {
            id: data.doctorId || 'doc-1',
            fullName: 'BS. Nguyễn Thanh Thoại',
            specialty: 'Chuyên khoa Mắt',
          },
        })),
      },
      serviceOrder: {
        create: jest.fn().mockResolvedValue({ id: 'order-1' }),
      },
    };

    const mockPrisma = {
      patient: {
        findFirst: jest.fn().mockResolvedValue(options?.existingCccd ?? null),
        findUnique: jest.fn().mockResolvedValue({
          id: 'patient-existing-1',
          patientCode: 'BN2612120001',
          fullName: 'Nguyễn Văn A',
          dob: new Date('1995-05-10'),
          gender: Gender.MALE,
          phone: '0909123456',
        }),
      },
      clinicConfig: {
        findFirst: jest.fn().mockResolvedValue({
          requireExamPaymentBeforeConsult: options?.requireExamPayment ?? true,
        }),
      },
      room: {
        findUnique: jest.fn().mockResolvedValue(options?.roomsExist === false ? null : room1),
        findFirst: jest.fn().mockResolvedValue(options?.roomsExist === false ? null : room1),
      },
      doctor: {
        findUnique: jest.fn().mockResolvedValue(
          options?.actorDefaultRoomId
            ? { defaultRoomId: options.actorDefaultRoomId, isActive: true }
            : null,
        ),
        findFirst: jest.fn().mockResolvedValue({ id: 'doc-1', fullName: 'BS. Nguyễn Thanh Thoại' }),
      },
      service: {
        findUnique: jest.fn().mockResolvedValue(examService1),
        findFirst: jest.fn().mockResolvedValue(examService1),
        findMany: jest.fn().mockImplementation(async ({ where }) => {
          const ids: string[] = where?.id?.in ?? [];
          return catalog.filter((s) => ids.includes(s.id));
        }),
      },
      $transaction: jest.fn().mockImplementation(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    };

    const service = new ReceptionService(mockPrisma as never, mockAuditLog as never);
    return { service, mockPrisma, tx };
  }

  it('creates patient, visit, next queue number, and exam order atomically when prepay is required', async () => {
    const { service, tx } = buildService({ requireExamPayment: true, maxQueueNumber: 5 });

    const result = await service.createPatientWithVisit(
      {
        fullName: 'Nguyễn Văn A',
        dob: '1995-05-10',
        gender: Gender.MALE,
        phone: '0909123456',
        weightKg: 65,
        chiefComplaint: 'Mờ mắt phải',
      },
      { id: 'user-1', doctorId: null },
      '127.0.0.1',
    );

    expect(result.patient.fullName).toBe('Nguyễn Văn A');
    expect(result.visit.queueNumber).toBe(6);
    expect(result.visit.status).toBe(VisitStatus.WAITING_PAYMENT_EXAM);
    expect(result.visit.room.code).toBe('PK-MAT-01');
    expect(tx.serviceOrder.create).toHaveBeenCalledTimes(1);
    expect(tx.visit.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          queueNumber: 6,
          status: VisitStatus.WAITING_PAYMENT_EXAM,
          chiefComplaint: 'Mờ mắt phải',
          vitalSigns: { weight: 65 },
        }),
      }),
    );
    expect(mockAuditLog.record).toHaveBeenCalledTimes(2);
  });

  it('sets WAITING_FOR_DOCTOR and resolves doctor default room when clinic allows direct consult', async () => {
    const { service, mockPrisma } = buildService({
      requireExamPayment: false,
      maxQueueNumber: null,
      actorDefaultRoomId: 'room-1',
    });

    const result = await service.createPatientWithVisit(
      {
        fullName: 'Trần Thị B',
        dob: '2000-01-20',
        gender: Gender.FEMALE,
        phone: '0912345678',
      },
      { id: 'doctor-user-1', doctorId: 'doc-1' },
    );

    expect(result.visit.queueNumber).toBe(1);
    expect(result.visit.status).toBe(VisitStatus.WAITING_FOR_DOCTOR);
    expect(result.visit.doctor?.id).toBe('doc-1');
    expect(mockPrisma.doctor.findUnique).toHaveBeenCalledWith({
      where: { id: 'doc-1' },
      select: { defaultRoomId: true, isActive: true },
    });
  });

  it('rejects duplicate CCCD before creating patient or visit', async () => {
    const { service, mockPrisma } = buildService({
      existingCccd: { patientCode: 'BN2612010001', fullName: 'Hồ Sơ Cũ' },
    });

    await expect(
      service.createPatientWithVisit(
        {
          fullName: 'Trùng CCCD',
          dob: '1990-01-01',
          gender: Gender.FEMALE,
          phone: '0901112222',
          cccd: '079090001234',
        },
        { id: 'user-1' },
      ),
    ).rejects.toThrow(ConflictException);

    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when no active consultation room exists', async () => {
    const { service } = buildService({ roomsExist: false });

    await expect(
      service.createPatientWithVisit(
        {
          fullName: 'Nguyễn Văn C',
          dob: '1990-01-01',
          gender: Gender.MALE,
          phone: '0903334444',
        },
        { id: 'user-1' },
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('creates two distinct service orders when both consultation and refraction services are selected in createVisit', async () => {
    const { service, tx } = buildService({ requireExamPayment: true, maxQueueNumber: 3 });

    const visit = await service.createVisit(
      {
        patientId: 'patient-existing-1',
        roomId: 'room-1',
        examServiceIds: ['svc-exam-1', 'svc-exam-2'],
        chiefComplaint: 'Khám mắt và đo khúc xạ cắt kính',
      },
      'user-1',
      '127.0.0.1',
    );

    expect(visit.queueNumber).toBe(4);
    expect(tx.serviceOrder.create).toHaveBeenCalledTimes(2);
    const firstOrderData = tx.serviceOrder.create.mock.calls[0][0].data;
    const secondOrderData = tx.serviceOrder.create.mock.calls[1][0].data;

    expect(firstOrderData.serviceId).toBe('svc-exam-1');
    expect(secondOrderData.serviceId).toBe('svc-exam-2');
    expect(firstOrderData.orderCode).toMatch(/-K$/);
    expect(secondOrderData.orderCode).toMatch(/-K2$/);
    expect(firstOrderData.orderCode).not.toBe(secondOrderData.orderCode);
    expect(mockAuditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'VISIT_CREATE',
        newValues: expect.objectContaining({
          examServiceIds: ['svc-exam-1', 'svc-exam-2'],
        }),
      }),
    );
  });

  it('creates two exam orders atomically in createPatientWithVisit when examServiceIds has 2 services', async () => {
    const { service, tx } = buildService({ requireExamPayment: true, maxQueueNumber: 0 });

    await service.createPatientWithVisit(
      {
        fullName: 'Lê Thị D',
        dob: '1998-08-15',
        gender: Gender.FEMALE,
        phone: '0908887777',
        examServiceIds: ['svc-exam-1', 'svc-exam-2'],
      },
      { id: 'user-1' },
    );

    expect(tx.serviceOrder.create).toHaveBeenCalledTimes(2);
  });

  it('rejects non-EXAMINATION services in examServiceIds', async () => {
    const { service } = buildService({
      servicesCatalog: [
        {
          id: 'svc-exam-1',
          name: 'Khám mắt tổng quát',
          category: ServiceCategory.EXAMINATION,
          unitPrice: new Prisma.Decimal(300000),
        },
        {
          id: 'svc-cls-1',
          name: 'Đo nhãn áp',
          category: ServiceCategory.IMAGING,
          unitPrice: new Prisma.Decimal(100000),
        },
      ],
    });

    await expect(
      service.createVisit(
        {
          patientId: 'patient-existing-1',
          roomId: 'room-1',
          examServiceIds: ['svc-exam-1', 'svc-cls-1'],
        },
        'user-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException when an examServiceId does not exist or is inactive', async () => {
    const { service } = buildService();

    await expect(
      service.createVisit(
        {
          patientId: 'patient-existing-1',
          roomId: 'room-1',
          examServiceIds: ['svc-exam-1', 'svc-missing'],
        },
        'user-1',
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
