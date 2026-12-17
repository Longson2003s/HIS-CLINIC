import { BadRequestException } from '@nestjs/common';
import {
  InvoiceItemType,
  InvoiceStatus,
  InvoiceType,
  OpticalOrderStatus,
  PaymentMethod,
  ServiceCategory,
  ServiceOrderStatus,
  VisitStatus,
} from '@prisma/client';
import { BillingService } from './billing.service';

describe('BillingService - Combined Patient Collection (Thu tổng tiền bệnh nhân)', () => {
  const mockAuditLog = { record: jest.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function buildService(overrides?: Record<string, unknown>) {
    const mockPrisma: Record<string, unknown> = {
      patient: {
        findUnique: jest.fn(),
      },
      visit: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      serviceOrder: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        count: jest.fn().mockResolvedValue(0),
      },
      prescription: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      opticalPrescription: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      opticalProduct: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      clinicConfig: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      invoice: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
      },
      invoiceItem: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockPrisma)),
      ...overrides,
    };

    const service = new BillingService(mockPrisma as never, mockAuditLog as never);
    return { service, mockPrisma };
  }

  it('groups exam, CLS, optical prescription, and medicine charges by patient in getPendingCharges', async () => {
    const patientA = {
      id: 'patient-a',
      patientCode: 'BN0001',
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
    };
    const patientB = {
      id: 'patient-b',
      patientCode: 'BN0002',
      fullName: 'Trần Thị B',
      phone: '0909876543',
    };

    const { service } = buildService({
      serviceOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'ord-exam-a',
            orderCode: 'CD-001',
            totalPrice: 150000,
            service: { id: 'svc-1', code: 'KHAM', name: 'Khám mắt chuyên khoa', category: ServiceCategory.EXAMINATION },
            visit: {
              id: 'visit-a1',
              visitCode: 'LK20261212-0001',
              queueNumber: 1,
              status: VisitStatus.WAITING_PAYMENT_EXAM,
              patient: patientA,
              room: { id: 'room-1', code: 'PK01', name: 'Phòng khám Mắt 1' },
            },
          },
          {
            id: 'ord-cls-a',
            orderCode: 'CD-002',
            totalPrice: 300000,
            service: { id: 'svc-2', code: 'OCT', name: 'Chụp OCT võng mạc', category: ServiceCategory.IMAGING },
            visit: {
              id: 'visit-a1',
              visitCode: 'LK20261212-0001',
              queueNumber: 1,
              status: VisitStatus.WAITING_FOR_CLS,
              patient: patientA,
              room: { id: 'room-1', code: 'PK01', name: 'Phòng khám Mắt 1' },
            },
          },
          {
            id: 'ord-exam-b',
            orderCode: 'CD-003',
            totalPrice: 150000,
            service: { id: 'svc-1', code: 'KHAM', name: 'Khám mắt chuyên khoa', category: ServiceCategory.EXAMINATION },
            visit: {
              id: 'visit-b1',
              visitCode: 'LK20261212-0002',
              queueNumber: 2,
              status: VisitStatus.WAITING_PAYMENT_EXAM,
              patient: patientB,
              room: { id: 'room-1', code: 'PK01', name: 'Phòng khám Mắt 1' },
            },
          },
        ]),
      },
      prescription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'rx-a',
            nationalPrescriptionCode: '79001ABC1234-c',
            patient: patientA,
            visit: { id: 'visit-a1', visitCode: 'LK20261212-0001', status: VisitStatus.COMPLETED },
            doctor: { id: 'doc-1', fullName: 'BS. Thoại' },
            items: [
              { id: 'rxi-1', medicineName: 'Sanlein 0.1%', quantity: 2, totalPrice: 140000 },
              { id: 'rxi-2', medicineName: 'Cravit 0.5%', quantity: 1, totalPrice: 110000 },
            ],
          },
        ]),
      },
      opticalPrescription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'opt-a',
            code: 'DK20261212-0001',
            lensProductName: '[Essilor] Crizal Rock 1.60',
            lensQuantity: 1,
            lensUnitPrice: 1500000,
            frameProductName: '[Ray-Ban] RB5154',
            frameUnitPrice: 1200000,
            assemblyFee: 100000,
            totalAmount: 2800000,
            patient: patientA,
            visit: { id: 'visit-a1', visitCode: 'LK20261212-0001', status: VisitStatus.COMPLETED },
            doctor: { id: 'doc-1', fullName: 'BS. Thoại' },
          },
        ]),
      },
    });

    const result = await service.getPendingCharges('2026-12-12');

    expect(result.pendingByPatient).toHaveLength(2);
    const groupA = result.pendingByPatient.find((g) => g.patient.id === 'patient-a')!;
    expect(groupA).toBeDefined();
    expect(groupA.totals).toEqual({
      examination: 150000,
      cls: 300000,
      medicine: 250000,
      optical: 2800000,
      grandTotal: 3500000,
      itemCount: 4,
    });
    expect(groupA.visits).toHaveLength(1);
    expect(groupA.visits[0].visitCode).toBe('LK20261212-0001');

    const groupB = result.pendingByPatient.find((g) => g.patient.id === 'patient-b')!;
    expect(groupB.totals.grandTotal).toBe(150000);
    expect(groupB.totals.itemCount).toBe(1);
  });

  it('creates a COMBINED invoice for Patient A across exam + optical + medicine (even across visits) and settles all entities', async () => {
    const patientA = {
      id: 'patient-a',
      patientCode: 'BN0001',
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
    };

    const createdInvoiceItems = [
      {
        id: 'ii-1',
        itemType: InvoiceItemType.EXAMINATION,
        serviceOrderId: 'ord-exam-a',
        serviceOrder: { visitId: 'visit-a2' },
        quantity: 1,
        unitPrice: 150000,
        totalPrice: 150000,
      },
      {
        id: 'ii-2',
        itemType: InvoiceItemType.MEDICINE,
        prescriptionId: 'rx-a',
        serviceOrder: null,
        quantity: 1,
        unitPrice: 250000,
        totalPrice: 250000,
      },
      {
        id: 'ii-3',
        itemType: InvoiceItemType.OPTICAL_PRODUCT,
        opticalPrescriptionId: 'opt-a',
        opticalProductId: 'lens-1',
        serviceOrder: null,
        quantity: 1,
        unitPrice: 1500000,
        totalPrice: 1500000,
      },
      {
        id: 'ii-4',
        itemType: InvoiceItemType.OPTICAL_PRODUCT,
        opticalPrescriptionId: 'opt-a',
        opticalProductId: 'frame-1',
        serviceOrder: null,
        quantity: 1,
        unitPrice: 1200000,
        totalPrice: 1200000,
      },
      {
        id: 'ii-5',
        itemType: InvoiceItemType.OPTICAL_PRODUCT,
        opticalPrescriptionId: 'opt-a',
        opticalProductId: null,
        serviceOrder: null,
        quantity: 1,
        unitPrice: 100000,
        totalPrice: 100000,
      },
    ];

    const { service, mockPrisma } = buildService({
      patient: {
        findUnique: jest.fn().mockResolvedValue(patientA),
      },
      visit: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'visit-a2',
          status: VisitStatus.WAITING_PAYMENT_EXAM,
          patientId: patientA.id,
        }),
        update: jest.fn().mockResolvedValue({ id: 'visit-a2', status: VisitStatus.WAITING_FOR_DOCTOR }),
      },
      serviceOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'ord-exam-a',
            visitId: 'visit-a2',
            quantity: 1,
            unitPrice: 150000,
            totalPrice: 150000,
            isPaid: false,
            status: 'ORDERED',
            service: { name: 'Khám mắt chuyên khoa', category: ServiceCategory.EXAMINATION },
          },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        count: jest.fn().mockResolvedValue(0),
      },
      prescription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'rx-a',
            visitId: 'visit-a2',
            nationalPrescriptionCode: '79001ABC1234-c',
            isPaid: false,
            status: 'ACTIVE',
            items: [{ totalPrice: 140000 }, { totalPrice: 110000 }],
          },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        count: jest.fn().mockResolvedValue(0),
      },
      opticalPrescription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'opt-a',
            visitId: 'visit-a1', // From an earlier visit of the same patient!
            code: 'DK20261211-0003',
            lensProductId: 'lens-1',
            lensProductName: 'Essilor 1.60',
            lensQuantity: 1,
            lensUnitPrice: 1500000,
            frameProductId: 'frame-1',
            frameProductName: 'Ray-Ban',
            frameUnitPrice: 1200000,
            assemblyFee: 100000,
            totalAmount: 2800000,
            isPaid: false,
            status: OpticalOrderStatus.ORDERED,
          },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        count: jest.fn().mockResolvedValue(0),
      },
      opticalProduct: {
        findUnique: jest.fn().mockResolvedValue({ stockQuantity: 10 }),
        update: jest.fn().mockResolvedValue({}),
      },
      invoice: {
        count: jest.fn().mockResolvedValue(4),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'inv-combined-1',
          ...data,
          items: createdInvoiceItems,
        })),
      },
      invoiceItem: {
        findMany: jest.fn().mockResolvedValue(createdInvoiceItems),
      },
    });

    const invoice = await service.createInvoice(
      {
        patientId: 'patient-a',
        invoiceType: InvoiceType.COMBINED,
        paymentMethod: PaymentMethod.CASH,
        serviceOrderIds: ['ord-exam-a'],
        prescriptionIds: ['rx-a'],
        opticalPrescriptionIds: ['opt-a'],
        discountAmount: 50000,
      },
      'cashier-1',
    );

    expect(invoice.invoiceType).toBe(InvoiceType.COMBINED);
    expect(invoice.status).toBe(InvoiceStatus.PAID);
    expect(invoice.visitId).toBeNull(); // Spans visit-a1 and visit-a2
    expect(invoice.patientId).toBe('patient-a');
    expect(invoice.subtotalAmount).toBe(3200000); // 150k + 250k + 1500k + 1200k + 100k
    expect(invoice.totalAmount).toBe(3150000); // - 50k discount

    expect((mockPrisma.serviceOrder as { updateMany: jest.Mock }).updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['ord-exam-a'] } },
      }),
    );
    expect((mockPrisma.prescription as { updateMany: jest.Mock }).updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['rx-a'] } },
      data: { isPaid: true },
    });
    expect(
      (mockPrisma.opticalPrescription as { updateMany: jest.Mock }).updateMany,
    ).toHaveBeenCalledWith({
      where: { id: { in: ['opt-a'] } },
      data: { isPaid: true, status: OpticalOrderStatus.PAID },
    });
    expect((mockPrisma.opticalProduct as { update: jest.Mock }).update).toHaveBeenCalledTimes(2);
    expect((mockPrisma.visit as { update: jest.Mock }).update).toHaveBeenCalledWith({
      where: { id: 'visit-a2' },
      data: { isExamPaid: true, status: VisitStatus.WAITING_FOR_DOCTOR },
    });
  });

  it('rejects createInvoice when neither visitId nor patientId is provided', async () => {
    const { service } = buildService();
    await expect(
      service.createInvoice(
        {
          invoiceType: InvoiceType.COMBINED,
          paymentMethod: PaymentMethod.CASH,
          serviceOrderIds: ['ord-1'],
        },
        'cashier-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('includes unpaid COMPLETED and IN_PROGRESS CLS orders in getPendingCharges for combined billing', async () => {
    const patientA = {
      id: 'patient-a',
      patientCode: 'BN0001',
      fullName: 'Nguyễn Văn Tim',
      phone: '0901234567',
    };
    const findManyMock = jest.fn().mockResolvedValue([
      {
        id: 'ord-cls-done',
        orderCode: 'CLS261212-0001',
        status: ServiceOrderStatus.COMPLETED,
        isPaid: false,
        totalPrice: 120000,
        service: { id: 'svc-ecg', code: 'PKN-KT-002', name: 'Ghi điện tim thường', category: ServiceCategory.IMAGING },
        visit: {
          id: 'visit-1',
          visitCode: 'LK261212-0001',
          queueNumber: 1,
          status: VisitStatus.COMPLETED,
          patient: patientA,
          room: { id: 'room-1', code: 'PK-NOI-01', name: 'Phòng Khám Nội Tổng Quát 01' },
        },
      },
    ]);

    const { service } = buildService({
      serviceOrder: { findMany: findManyMock },
    });

    const result = await service.getPendingCharges('2026-12-12');

    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isPaid: false,
          status: { not: ServiceOrderStatus.CANCELLED },
        }),
      }),
    );
    expect(result.clsOrders).toHaveLength(1);
    expect(result.pendingByPatient[0].totals.cls).toBe(120000);
    expect(result.pendingByPatient[0].totals.grandTotal).toBe(120000);
  });

  it('keeps visit in WAITING_PAYMENT_EXAM when only part of multiple examination orders is paid', async () => {
    const patientA = {
      id: 'patient-a',
      patientCode: 'BN0001',
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
    };
    const createdInvoiceItems = [
      {
        id: 'ii-exam-1',
        itemType: InvoiceItemType.EXAMINATION,
        serviceOrderId: 'ord-exam-1',
        serviceOrder: { visitId: 'visit-multi' },
        quantity: 1,
        unitPrice: 250000,
        totalPrice: 250000,
      },
    ];
    const visitUpdateMock = jest.fn();

    const { service } = buildService({
      patient: { findUnique: jest.fn().mockResolvedValue(patientA) },
      visit: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'visit-multi',
          status: VisitStatus.WAITING_PAYMENT_EXAM,
          patientId: patientA.id,
        }),
        update: visitUpdateMock,
      },
      serviceOrder: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'ord-exam-1',
            visitId: 'visit-multi',
            quantity: 1,
            unitPrice: 250000,
            totalPrice: 250000,
            isPaid: false,
            status: 'ORDERED',
            service: { name: 'Khám nội tổng quát', category: ServiceCategory.EXAMINATION },
          },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        count: jest.fn().mockResolvedValue(1), // 1 unpaid examination order still remains
      },
      invoice: {
        count: jest.fn().mockResolvedValue(1),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'inv-partial-1',
          ...data,
          items: createdInvoiceItems,
        })),
      },
      invoiceItem: {
        findMany: jest.fn().mockResolvedValue(createdInvoiceItems),
      },
    });

    await service.createInvoice(
      {
        visitId: 'visit-multi',
        patientId: 'patient-a',
        invoiceType: InvoiceType.EXAMINATION,
        paymentMethod: PaymentMethod.CASH,
        serviceOrderIds: ['ord-exam-1'],
      },
      'cashier-1',
    );

    expect(visitUpdateMock).not.toHaveBeenCalled();
  });
});
