import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InvoiceStatus,
  InvoiceType,
  PaymentMethod,
  ServiceCategory,
  UserRole,
  VisitStatus,
} from '@prisma/client';
import { ROLES_KEY } from '../../common/decorators';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';

describe('BillingController RBAC for Receptionist initial exam fee', () => {
  const reflector = new Reflector();

  it('allows RECEPTIONIST on createInvoice, confirmVietQr, and getInvoiceDetail only', () => {
    expect(
      reflector.get<UserRole[]>(ROLES_KEY, BillingController.prototype.createInvoice),
    ).toEqual(expect.arrayContaining([UserRole.CASHIER, UserRole.RECEPTIONIST, UserRole.ADMIN]));

    expect(
      reflector.get<UserRole[]>(ROLES_KEY, BillingController.prototype.confirmVietQr),
    ).toEqual(expect.arrayContaining([UserRole.CASHIER, UserRole.RECEPTIONIST, UserRole.ADMIN]));

    expect(
      reflector.get<UserRole[]>(ROLES_KEY, BillingController.prototype.getInvoiceDetail),
    ).toEqual(expect.arrayContaining([UserRole.CASHIER, UserRole.RECEPTIONIST, UserRole.ADMIN]));

    // Sensitive cashier/admin endpoints must NOT grant RECEPTIONIST
    expect(
      reflector.get<UserRole[]>(ROLES_KEY, BillingController.prototype.approveVoid),
    ).not.toContain(UserRole.RECEPTIONIST);
    expect(
      reflector.get<UserRole[]>(ROLES_KEY, BillingController.prototype.requestVoid),
    ).not.toContain(UserRole.RECEPTIONIST);
    expect(
      reflector.get<UserRole[]>(ROLES_KEY, BillingController.prototype.createRetailSale),
    ).not.toContain(UserRole.RECEPTIONIST);
    expect(
      reflector.get<UserRole[]>(ROLES_KEY, BillingController.prototype.getCashierSummary),
    ).not.toContain(UserRole.RECEPTIONIST);
  });
});

describe('BillingService Receptionist scope enforcement', () => {
  function buildService(overrides: Record<string, unknown> = {}) {
    const visit = {
      id: 'visit-1',
      patientId: 'pat-1',
      status: VisitStatus.WAITING_PAYMENT_EXAM,
      patient: { id: 'pat-1', fullName: 'Nguyễn Văn A', phone: '0901234567' },
    };

    const examOrder = {
      id: 'ord-exam-1',
      visitId: 'visit-1',
      isPaid: false,
      quantity: 1,
      unitPrice: 150000,
      totalPrice: 150000,
      service: { name: 'Khám mắt chuyên khoa', category: ServiceCategory.EXAMINATION },
    };

    const clsOrder = {
      id: 'ord-cls-1',
      visitId: 'visit-1',
      isPaid: false,
      quantity: 1,
      unitPrice: 300000,
      totalPrice: 300000,
      service: { name: 'Chụp OCT hoàng điểm', category: ServiceCategory.IMAGING },
    };

    const prisma = {
      visit: {
        findUnique: jest.fn().mockResolvedValue(visit),
        update: jest.fn().mockResolvedValue({ ...visit, isExamPaid: true }),
      },
      clinicConfig: {
        findFirst: jest.fn().mockResolvedValue({
          vietqrBankBin: '970436',
          vietqrAccountNo: '0071001234567',
          vietqrAccountName: 'CLINICEYES',
        }),
      },
      serviceOrder: {
        findMany: jest.fn().mockResolvedValue([examOrder]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      prescription: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      opticalPrescription: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      invoice: {
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn().mockResolvedValue(null),
        findUniqueOrThrow: jest.fn(),
        create: jest.fn().mockResolvedValue({
          id: 'inv-1',
          invoiceCode: 'PT20261210-0001',
          visitId: 'visit-1',
          invoiceType: InvoiceType.EXAMINATION,
          paymentMethod: PaymentMethod.CASH,
          status: InvoiceStatus.PAID,
          totalAmount: 150000,
          items: [],
        }),
        update: jest.fn(),
      },
      invoiceItem: {
        findMany: jest.fn().mockResolvedValue([
          { serviceOrderId: 'ord-exam-1', prescriptionId: null, opticalPrescriptionId: null },
        ]),
      },
      $transaction: jest.fn().mockImplementation(async (cb: (tx: unknown) => unknown) => cb(prisma)),
      ...overrides,
    };

    const auditLog = { record: jest.fn().mockResolvedValue(undefined) };
    const queueEvents = { notifyChange: jest.fn() };
    const service = new BillingService(prisma as never, auditLog as never, queueEvents as never);

    return { service, prisma, examOrder, clsOrder, queueEvents };
  }

  it('allows RECEPTIONIST to collect EXAMINATION fee and triggers queueEvents.notifyChange()', async () => {
    const { service, queueEvents } = buildService();

    const invoice = await service.createInvoice(
      {
        visitId: 'visit-1',
        invoiceType: InvoiceType.EXAMINATION,
        paymentMethod: PaymentMethod.CASH,
        serviceOrderIds: ['ord-exam-1'],
      },
      'reception-user-1',
      '127.0.0.1',
      [UserRole.RECEPTIONIST],
    );

    expect(invoice.invoiceType).toBe(InvoiceType.EXAMINATION);
    expect(queueEvents.notifyChange).toHaveBeenCalledTimes(1);
  });

  it('blocks RECEPTIONIST from creating CLS, MEDICINE, OPTICAL, or COMBINED invoices', async () => {
    const { service } = buildService();

    for (const forbiddenType of [
      InvoiceType.CLS,
      InvoiceType.MEDICINE,
      InvoiceType.OPTICAL,
      InvoiceType.COMBINED,
    ]) {
      await expect(
        service.createInvoice(
          {
            visitId: 'visit-1',
            invoiceType: forbiddenType,
            paymentMethod: PaymentMethod.CASH,
            serviceOrderIds: ['ord-exam-1'],
          },
          'reception-user-1',
          '127.0.0.1',
          [UserRole.RECEPTIONIST],
        ),
      ).rejects.toThrow(ForbiddenException);
    }
  });

  it('blocks RECEPTIONIST from attaching non-EXAMINATION service orders even with invoiceType=EXAMINATION', async () => {
    const { service, prisma, clsOrder } = buildService();
    (prisma.serviceOrder.findMany as jest.Mock).mockResolvedValueOnce([clsOrder]);

    await expect(
      service.createInvoice(
        {
          visitId: 'visit-1',
          invoiceType: InvoiceType.EXAMINATION,
          paymentMethod: PaymentMethod.CASH,
          serviceOrderIds: ['ord-cls-1'],
        },
        'reception-user-1',
        '127.0.0.1',
        [UserRole.RECEPTIONIST],
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks RECEPTIONIST from confirming VietQR on non-EXAMINATION invoices', async () => {
    const { service, prisma } = buildService();
    (prisma.invoice.findUnique as jest.Mock).mockResolvedValueOnce({
      id: 'inv-cls-1',
      invoiceType: InvoiceType.CLS,
      status: InvoiceStatus.PENDING,
      totalAmount: 300000,
    });

    await expect(
      service.confirmVietQrManual('inv-cls-1', 'reception-user-1', '127.0.0.1', [
        UserRole.RECEPTIONIST,
      ]),
    ).rejects.toThrow(ForbiddenException);
  });
});
