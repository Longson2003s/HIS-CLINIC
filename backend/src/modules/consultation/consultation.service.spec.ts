import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma, ServiceOrderStatus, VisitStatus } from '@prisma/client';
import { ConsultationService } from './consultation.service';

describe('ConsultationService - Cardiology exam & clinical history', () => {
  const mockAuditLog = { record: jest.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function buildService() {
    const tx = {
      visit: {
        update: jest.fn().mockResolvedValue({ id: 'visit-1' }),
      },
      eyeExamRecord: {
        upsert: jest.fn(),
      },
      serviceResult: {
        upsert: jest.fn().mockResolvedValue({
          id: 'res-1',
          serviceOrderId: 'order-1',
          resultSummary: 'Nhịp xoang đều 76 l/p',
          isAbnormal: false,
        }),
      },
      serviceOrder: {
        update: jest.fn().mockResolvedValue({
          id: 'order-1',
          status: ServiceOrderStatus.COMPLETED,
        }),
      },
    };

    const prisma = {
      serviceOrder: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'order-1',
          orderCode: 'CLS261212-0001',
          isPaid: false,
          status: ServiceOrderStatus.ORDERED,
          service: { id: 'svc-1', name: 'Ghi điện tim thường' },
        }),
        update: jest.fn().mockResolvedValue({
          id: 'order-1',
          orderCode: 'CLS261212-0001',
          isPaid: false,
          status: ServiceOrderStatus.IN_PROGRESS,
        }),
      },
      visit: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'visit-1',
          patientId: 'patient-1',
          status: VisitStatus.IN_CONSULTATION,
          vitalSigns: { bp_systolic: 145, bp_diastolic: 92 },
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'visit-1',
            visitCode: 'LK2612120001',
            status: VisitStatus.COMPLETED,
            vitalSigns: { bp_systolic: 145, bp_diastolic: 92, pulse: 78 },
            cardiologyExam: { nyhaClass: 'II', rhythm: 'REGULAR' },
            serviceOrders: [],
            prescriptions: [
              {
                id: 'rx-1',
                nationalPrescriptionCode: '79EWP0000001-c',
                status: 'ACTIVE',
                items: [
                  {
                    id: 'item-1',
                    medicineId: 'med-1',
                    nationalDrugCode: '893110172124',
                    medicineName: 'Amlodipin 5mg',
                    unit: 'Viên',
                    quantity: 30,
                    dosageMorning: '1',
                    dosageNoon: null,
                    dosageAfternoon: null,
                    dosageEvening: null,
                    usageInstruction: 'Uống sáng 1 viên sau ăn',
                    days: 30,
                  },
                ],
              },
            ],
          },
        ]),
      },
      patient: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'patient-1',
          patientCode: 'BN0001',
          fullName: 'Nguyễn Văn Tim',
          dob: new Date('1965-04-10'),
        }),
      },
      clinicConfig: {
        findFirst: jest.fn().mockResolvedValue({
          maCskcb: '79EWP',
          clinicName: 'PHÒNG KHÁM NỘI TỔNG HỢP (THUỘC CÔNG TY TNHH MUỐNG BIỂN)',
        }),
      },
      eyeExamRecord: {
        count: jest.fn().mockResolvedValue(0),
      },
      $transaction: jest.fn().mockImplementation(async (cb) => cb(tx)),
    };

    const service = new ConsultationService(prisma as never, mockAuditLog as never);
    return { service, prisma, tx };
  }

  it('persists cardiologyExam and calculates BMI without clobbering unspecified fields', async () => {
    const { service, prisma, tx } = buildService();
    // Mock getVisitDetail after saveClinicalNotes
    prisma.visit.findUnique
      .mockResolvedValueOnce({
        id: 'visit-1',
        patientId: 'patient-1',
        status: VisitStatus.IN_CONSULTATION,
      })
      .mockResolvedValueOnce({
        id: 'visit-1',
        patient: {
          id: 'patient-1',
          dob: new Date('1965-04-10'),
        },
        cardiologyExam: {
          nyhaClass: 'II',
          rhythm: 'REGULAR',
          symptoms: ['chest_pain', 'dyspnea'],
        },
      });

    await service.saveClinicalNotes(
      'visit-1',
      {
        vitalSigns: { bp_systolic: 150, bp_diastolic: 95, weight: 70, height: 170 },
        cardiologyExam: {
          nyhaClass: 'II',
          rhythm: 'REGULAR',
          symptoms: ['chest_pain', 'dyspnea'],
        },
      },
      'actor-1',
    );

    expect(tx.visit.update).toHaveBeenCalledWith({
      where: { id: 'visit-1' },
      data: expect.objectContaining({
        vitalSigns: expect.objectContaining({
          bp_systolic: 150,
          bp_diastolic: 95,
          bmi: 24.2,
        }),
        cardiologyExam: {
          nyhaClass: 'II',
          rhythm: 'REGULAR',
          symptoms: ['chest_pain', 'dyspnea'],
        },
      }),
    });
    expect(tx.visit.update.mock.calls[0][0].data).not.toHaveProperty('finalIcd10Codes');
  });

  it('clears cardiologyExam with Prisma.JsonNull when explicitly passed null', async () => {
    const { service, prisma, tx } = buildService();
    prisma.visit.findUnique
      .mockResolvedValueOnce({
        id: 'visit-1',
        patientId: 'patient-1',
        status: VisitStatus.IN_CONSULTATION,
      })
      .mockResolvedValueOnce({
        id: 'visit-1',
        patient: { id: 'patient-1', dob: new Date('1965-04-10') },
        cardiologyExam: null,
      });

    await service.saveClinicalNotes('visit-1', { cardiologyExam: null }, 'actor-1');

    expect(tx.visit.update).toHaveBeenCalledWith({
      where: { id: 'visit-1' },
      data: { cardiologyExam: Prisma.JsonNull },
    });
  });

  it('rejects clinical updates on cancelled visits', async () => {
    const { service, prisma } = buildService();
    prisma.visit.findUnique.mockResolvedValueOnce({
      id: 'visit-1',
      status: VisitStatus.CANCELLED,
    });

    await expect(
      service.saveClinicalNotes('visit-1', { cardiologyExam: { nyhaClass: 'I' } }, 'actor-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns patient clinical history with full prescription items and service orders', async () => {
    const { service, prisma } = buildService();

    const result = await service.getPatientClinicalHistory('patient-1');

    expect(result.patient.patientCode).toBe('BN0001');
    expect(result.clinic?.maCskcb).toBe('79EWP');
    expect(result.visits).toHaveLength(1);
    expect(result.visits[0].prescriptions[0].items[0].medicineId).toBe('med-1');
    expect(prisma.visit.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { patientId: 'patient-1', status: { not: VisitStatus.CANCELLED } },
        take: 20,
      }),
    );
  });

  it('throws NotFoundException when patient does not exist in clinical history', async () => {
    const { service, prisma } = buildService();
    prisma.patient.findUnique.mockResolvedValueOnce(null);

    await expect(service.getPatientClinicalHistory('missing-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('allows starting an unpaid CLS order so fees can be collected later at Cashier', async () => {
    const { service, prisma } = buildService();

    const updated = await service.startClsOrder('order-1', 'actor-1');

    expect(updated.status).toBe(ServiceOrderStatus.IN_PROGRESS);
    expect(prisma.serviceOrder.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: { status: ServiceOrderStatus.IN_PROGRESS },
    });
  });

  it('allows submitting CLS results for an unpaid order and marks it COMPLETED', async () => {
    const { service, tx } = buildService();

    const result = await service.submitClsResult(
      'order-1',
      { resultSummary: 'Nhịp xoang đều 76 l/p', isAbnormal: false },
      'actor-1',
    );

    expect(result.resultSummary).toBe('Nhịp xoang đều 76 l/p');
    expect(tx.serviceOrder.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: { status: ServiceOrderStatus.COMPLETED },
    });
  });
});
