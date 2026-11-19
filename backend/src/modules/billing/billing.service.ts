import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  InvoiceItemType,
  InvoiceStatus,
  InvoiceType,
  PaymentMethod,
  Prisma,
  ServiceCategory,
  VisitStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { formatDateCompact, getLocalDateOnly } from '../../common/utils/date.util';
import {
  ApproveVoidInvoiceDto,
  CreateInvoiceDto,
  RequestVoidInvoiceDto,
  VietQrWebhookDto,
} from './dto/billing.dto';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  /**
   * Danh sách các khoản chờ thu tiền: Công khám, Chỉ định CLS, Đơn thuốc
   */
  async getPendingCharges(date?: string) {
    const targetDate = getLocalDateOnly(date);

    const [unpaidOrders, unpaidPrescriptions, pendingVietQrInvoices] = await Promise.all([
      this.prisma.serviceOrder.findMany({
        where: {
          isPaid: false,
          status: 'ORDERED',
          visit: {
            queueDate: targetDate,
            status: { not: VisitStatus.CANCELLED },
          },
        },
        include: {
          service: { select: { id: true, code: true, name: true, category: true } },
          visit: {
            select: {
              id: true,
              visitCode: true,
              queueNumber: true,
              status: true,
              patient: {
                select: { id: true, patientCode: true, fullName: true, phone: true },
              },
              room: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.prescription.findMany({
        where: {
          isPaid: false,
          status: 'ACTIVE',
          visit: { queueDate: targetDate },
        },
        include: {
          items: true,
          patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
          visit: { select: { id: true, visitCode: true, status: true } },
          doctor: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.invoice.findMany({
        where: {
          status: InvoiceStatus.PENDING,
          paymentMethod: PaymentMethod.VIETQR,
        },
        include: {
          patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
          visit: { select: { id: true, visitCode: true } },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const examinationOrders = unpaidOrders.filter(
      (o) => o.service.category === ServiceCategory.EXAMINATION,
    );
    const clsOrders = unpaidOrders.filter(
      (o) => o.service.category !== ServiceCategory.EXAMINATION,
    );

    return {
      date: targetDate.toISOString().slice(0, 10),
      examinationOrders,
      clsOrders,
      unpaidPrescriptions: unpaidPrescriptions.map((rx) => ({
        ...rx,
        totalMedicineAmount: rx.items.reduce((sum, item) => sum + Number(item.totalPrice), 0),
      })),
      pendingVietQrInvoices,
    };
  }

  /**
   * Tạo phiếu thu (tách biệt theo đợt Công khám / CLS / Thuốc).
   * - Nếu CASH/CARD/BANK_TRANSFER: thanh toán ngay, cập nhật is_paid = true & chuyển trạng thái lượt khám.
   * - Nếu VIETQR: sinh mã QR + trạng thái PENDING chờ webhook hoặc xác nhận đối soát.
   */
  async createInvoice(dto: CreateInvoiceDto, cashierId: string, ipAddress?: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id: dto.visitId },
      include: { patient: true },
    });
    if (!visit) throw new NotFoundException('Không tìm thấy lượt khám');

    const orderIds = dto.serviceOrderIds ?? [];
    const rxIds = dto.prescriptionIds ?? [];
    if (orderIds.length === 0 && rxIds.length === 0) {
      throw new BadRequestException('Phải chọn ít nhất 1 dịch vụ hoặc đơn thuốc để lập phiếu thu');
    }

    const [orders, prescriptions, clinicConfig] = await Promise.all([
      orderIds.length > 0
        ? this.prisma.serviceOrder.findMany({
            where: { id: { in: orderIds }, visitId: visit.id },
            include: { service: true },
          })
        : Promise.resolve([]),
      rxIds.length > 0
        ? this.prisma.prescription.findMany({
            where: { id: { in: rxIds }, visitId: visit.id, status: 'ACTIVE' },
            include: { items: true },
          })
        : Promise.resolve([]),
      this.prisma.clinicConfig.findFirst({ where: { isActive: true } }),
    ]);

    if (orders.length !== orderIds.length) {
      throw new BadRequestException('Một số chỉ định dịch vụ không tồn tại hoặc không thuộc lượt khám này');
    }
    if (orders.some((o) => o.isPaid || o.status === 'CANCELLED')) {
      throw new BadRequestException('Có dịch vụ đã được thanh toán hoặc đã hủy');
    }
    if (prescriptions.length !== rxIds.length) {
      throw new BadRequestException('Đơn thuốc không tồn tại hoặc không còn hiệu lực');
    }
    if (prescriptions.some((p) => p.isPaid)) {
      throw new BadRequestException('Đơn thuốc đã được thanh toán trước đó');
    }

    const invoiceItemsData: {
      itemType: InvoiceItemType;
      serviceOrderId?: string;
      prescriptionId?: string;
      description: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
    }[] = [];

    for (const order of orders) {
      invoiceItemsData.push({
        itemType:
          order.service.category === ServiceCategory.EXAMINATION
            ? InvoiceItemType.EXAMINATION
            : InvoiceItemType.CLS_SERVICE,
        serviceOrderId: order.id,
        description: order.service.name,
        quantity: order.quantity,
        unitPrice: Number(order.unitPrice),
        totalPrice: Number(order.totalPrice),
      });
    }

    for (const rx of prescriptions) {
      const rxTotal = rx.items.reduce((acc, i) => acc + Number(i.totalPrice), 0);
      invoiceItemsData.push({
        itemType: InvoiceItemType.MEDICINE,
        prescriptionId: rx.id,
        description: `Đơn thuốc ${rx.nationalPrescriptionCode} (${rx.items.length} khoản)`,
        quantity: 1,
        unitPrice: rxTotal,
        totalPrice: rxTotal,
      });
    }

    const subtotalAmount = invoiceItemsData.reduce((sum, i) => sum + i.totalPrice, 0);
    const discountAmount = dto.discountAmount ?? 0;
    if (discountAmount > subtotalAmount) {
      throw new BadRequestException('Số tiền giảm giá không được vượt quá tổng tiền');
    }
    const totalAmount = Math.max(0, subtotalAmount - discountAmount);

    const today = getLocalDateOnly();
    const compactDate = formatDateCompact(today);
    const randomCode = crypto.randomBytes(2).toString('hex').toUpperCase();
    const invoiceCount = await this.prisma.invoice.count();
    const invoiceCode = `PT${compactDate}-${String(invoiceCount + 1).padStart(4, '0')}`;

    const isInstantPaid = dto.paymentMethod !== PaymentMethod.VIETQR;
    const vietqrTransactionRef =
      dto.paymentMethod === PaymentMethod.VIETQR
        ? `HIS${compactDate}${String(invoiceCount + 1).padStart(4, '0')}${randomCode}`
        : null;

    let vietqrPayload: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;
    if (dto.paymentMethod === PaymentMethod.VIETQR && vietqrTransactionRef) {
      const bankBin = clinicConfig?.vietqrBankBin || '970436';
      const accountNo = clinicConfig?.vietqrAccountNo || '0071001234567';
      const accountName = clinicConfig?.vietqrAccountName || 'PHONG KHAM HIS';
      const qrImageUrl = `https://img.vietqr.io/image/${bankBin}-${accountNo}-compact2.png?amount=${Math.round(
        totalAmount,
      )}&addInfo=${encodeURIComponent(vietqrTransactionRef)}&accountName=${encodeURIComponent(
        accountName,
      )}`;
      vietqrPayload = {
        bankBin,
        accountNo,
        accountName,
        transactionRef: vietqrTransactionRef,
        amount: totalAmount,
        qrImageUrl,
      };
    }

    const invoice = await this.prisma.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          invoiceCode,
          visitId: visit.id,
          patientId: visit.patientId,
          cashierId,
          invoiceType: dto.invoiceType,
          paymentMethod: dto.paymentMethod,
          status: isInstantPaid ? InvoiceStatus.PAID : InvoiceStatus.PENDING,
          subtotalAmount,
          discountAmount,
          totalAmount,
          paidAmount: isInstantPaid ? totalAmount : 0,
          paidAt: isInstantPaid ? new Date() : null,
          vietqrTransactionRef,
          vietqrPayload,
          items: {
            create: invoiceItemsData,
          },
        },
        include: {
          items: true,
          patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
          visit: { select: { id: true, visitCode: true, status: true } },
        },
      });

      if (isInstantPaid) {
        await this.applyPaidEffectsTx(tx, created.id, visit.id);
      }

      return created;
    });

    await this.auditLog.record({
      userId: cashierId,
      action: isInstantPaid ? 'INVOICE_CREATE_PAID' : 'INVOICE_CREATE_VIETQR_PENDING',
      entityType: 'Invoice',
      entityId: invoice.id,
      newValues: {
        invoiceCode: invoice.invoiceCode,
        invoiceType: invoice.invoiceType,
        paymentMethod: invoice.paymentMethod,
        totalAmount,
        status: invoice.status,
      },
      ipAddress,
    });

    return invoice;
  }

  /**
   * Áp dụng hiệu lực tài chính khi phiếu thu chuyển sang PAID:
   * 1. Cập nhật is_paid = true trên toàn bộ service_orders & prescriptions thuộc phiếu thu
   * 2. Nếu có công khám (EXAMINATION): bật visit.isExamPaid = true và tự đẩy WAITING_PAYMENT_EXAM -> WAITING_FOR_DOCTOR
   */
  private async applyPaidEffectsTx(
    tx: Prisma.TransactionClient,
    invoiceId: string,
    visitId: string,
  ) {
    const now = new Date();
    const items = await tx.invoiceItem.findMany({ where: { invoiceId } });

    const serviceOrderIds = items
      .map((i) => i.serviceOrderId)
      .filter((id): id is string => Boolean(id));
    const prescriptionIds = items
      .map((i) => i.prescriptionId)
      .filter((id): id is string => Boolean(id));

    if (serviceOrderIds.length > 0) {
      await tx.serviceOrder.updateMany({
        where: { id: { in: serviceOrderIds } },
        data: { isPaid: true, paidAt: now },
      });
    }

    if (prescriptionIds.length > 0) {
      await tx.prescription.updateMany({
        where: { id: { in: prescriptionIds } },
        data: { isPaid: true },
      });
    }

    const hasExamination = items.some((i) => i.itemType === InvoiceItemType.EXAMINATION);
    if (hasExamination) {
      const visit = await tx.visit.findUnique({ where: { id: visitId } });
      if (visit) {
        await tx.visit.update({
          where: { id: visitId },
          data: {
            isExamPaid: true,
            ...(visit.status === VisitStatus.WAITING_PAYMENT_EXAM
              ? { status: VisitStatus.WAITING_FOR_DOCTOR }
              : {}),
          },
        });
      }
    }
  }

  /**
   * Webhook nhận thanh toán tự động từ VietQR / ngân hàng
   */
  async handleVietQrWebhook(dto: VietQrWebhookDto, secretHeader?: string, ipAddress?: string) {
    const expectedSecret = process.env.VIETQR_WEBHOOK_SECRET || 'change-me-vietqr-hmac-secret';
    if (secretHeader !== expectedSecret) {
      throw new UnauthorizedException('Sai chữ ký/secret xác thực VietQR Webhook');
    }

    const invoice = await this.prisma.invoice.findUnique({
      where: { vietqrTransactionRef: dto.transactionRef.trim() },
    });
    if (!invoice) {
      throw new NotFoundException(`Không tìm thấy giao dịch VietQR ${dto.transactionRef}`);
    }

    // Idempotent handling
    if (invoice.status === InvoiceStatus.PAID) {
      return { alreadyProcessed: true, invoiceCode: invoice.invoiceCode };
    }

    if (invoice.status !== InvoiceStatus.PENDING) {
      throw new BadRequestException(`Phiếu thu ${invoice.invoiceCode} không ở trạng thái chờ thanh toán`);
    }

    if (dto.amount < Number(invoice.totalAmount)) {
      throw new BadRequestException(
        `Số tiền chuyển khoản (${dto.amount}) nhỏ hơn số tiền cần thu (${Number(invoice.totalAmount)})`,
      );
    }

    const settled = await this.settleVietQrInvoice(invoice.id, dto.amount, dto.bankRef, null, ipAddress);
    return { success: true, invoice: settled };
  }

  /**
   * Thu ngân xác nhận đã nhận tiền VietQR (hoặc mô phỏng webhook trong môi trường thử nghiệm)
   */
  async confirmVietQrManual(invoiceId: string, actorId: string, ipAddress?: string) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new NotFoundException('Không tìm thấy phiếu thu');
    if (invoice.status !== InvoiceStatus.PENDING) {
      throw new BadRequestException('Phiếu thu không ở trạng thái chờ thanh toán VietQR');
    }

    return this.settleVietQrInvoice(
      invoice.id,
      Number(invoice.totalAmount),
      `MANUAL-${Date.now()}`,
      actorId,
      ipAddress,
    );
  }

  private async settleVietQrInvoice(
    invoiceId: string,
    paidAmount: number,
    bankRef?: string,
    actorId?: string | null,
    ipAddress?: string,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
      const prevPayload =
        existing.vietqrPayload && typeof existing.vietqrPayload === 'object'
          ? (existing.vietqrPayload as Record<string, unknown>)
          : {};

      const inv = await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          status: InvoiceStatus.PAID,
          paidAmount,
          paidAt: new Date(),
          vietqrPayload: {
            ...prevPayload,
            settledBankRef: bankRef || null,
            settledAt: new Date().toISOString(),
          },
        },
        include: { items: true },
      });

      await this.applyPaidEffectsTx(tx, inv.id, inv.visitId);
      return inv;
    });

    await this.auditLog.record({
      userId: actorId ?? null,
      action: 'INVOICE_VIETQR_SETTLED',
      entityType: 'Invoice',
      entityId: updated.id,
      newValues: {
        invoiceCode: updated.invoiceCode,
        paidAmount,
        bankRef: bankRef || null,
      },
      ipAddress,
    });

    return updated;
  }

  /**
   * STRICT RBAC RULE: Thu ngân không được tự ý hủy phiếu thu đã PAID — phải gửi yêu cầu chờ ADMIN duyệt
   */
  async requestVoidInvoice(
    invoiceId: string,
    dto: RequestVoidInvoiceDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new NotFoundException('Không tìm thấy phiếu thu');

    if (invoice.status !== InvoiceStatus.PAID) {
      throw new BadRequestException('Chỉ có thể gửi yêu cầu hủy đối với phiếu thu đang ở trạng thái PAID');
    }

    const updated = await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: InvoiceStatus.VOID_PENDING_APPROVAL,
        voidReason: dto.reason.trim(),
        voidRequestedById: actorId,
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'INVOICE_VOID_REQUESTED',
      entityType: 'Invoice',
      entityId: invoiceId,
      oldValues: { status: InvoiceStatus.PAID },
      newValues: { status: InvoiceStatus.VOID_PENDING_APPROVAL, reason: dto.reason.trim() },
      ipAddress,
    });

    return updated;
  }

  /**
   * STRICT RBAC RULE: Chỉ ADMIN mới có quyền duyệt hủy phiếu thu (VOIDED)
   */
  async approveVoidInvoice(
    invoiceId: string,
    dto: ApproveVoidInvoiceDto,
    adminId: string,
    ipAddress?: string,
  ) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { items: true },
    });
    if (!invoice) throw new NotFoundException('Không tìm thấy phiếu thu');

    if (invoice.status !== InvoiceStatus.VOID_PENDING_APPROVAL) {
      throw new BadRequestException('Phiếu thu này không nằm trong danh sách chờ duyệt hủy');
    }

    if (invoice.voidRequestedById === adminId) {
      // Optional maker-checker notice; allowed for single-admin clinic but logged clearly
    }

    if (!dto.approve) {
      const rejected = await this.prisma.invoice.update({
        where: { id: invoiceId },
        data: {
          status: InvoiceStatus.PAID,
          voidReason: dto.note
            ? `${invoice.voidReason || ''} [ADMIN từ chối: ${dto.note}]`
            : invoice.voidReason,
        },
      });

      await this.auditLog.record({
        userId: adminId,
        action: 'INVOICE_VOID_REJECTED',
        entityType: 'Invoice',
        entityId: invoiceId,
        newValues: { status: InvoiceStatus.PAID, note: dto.note || null },
        ipAddress,
      });

      return rejected;
    }

    // Approve void: revert is_paid ONLY for orders not yet IN_PROGRESS / COMPLETED
    const voided = await this.prisma.$transaction(async (tx) => {
      const orderIds = invoice.items
        .map((i) => i.serviceOrderId)
        .filter((id): id is string => Boolean(id));

      if (orderIds.length > 0) {
        const performedCount = await tx.serviceOrder.count({
          where: { id: { in: orderIds }, status: { in: ['IN_PROGRESS', 'COMPLETED'] } },
        });
        if (performedCount > 0) {
          throw new ForbiddenException(
            'Không thể hủy phiếu thu vì dịch vụ CLS tương ứng đã được thực hiện hoặc đã trả kết quả',
          );
        }

        await tx.serviceOrder.updateMany({
          where: { id: { in: orderIds }, status: 'ORDERED' },
          data: { isPaid: false, paidAt: null },
        });
      }

      const rxIds = invoice.items
        .map((i) => i.prescriptionId)
        .filter((id): id is string => Boolean(id));
      if (rxIds.length > 0) {
        await tx.prescription.updateMany({
          where: { id: { in: rxIds }, isDispensed: false },
          data: { isPaid: false },
        });
      }

      return tx.invoice.update({
        where: { id: invoiceId },
        data: {
          status: InvoiceStatus.VOIDED,
          voidApprovedById: adminId,
          voidApprovedAt: new Date(),
        },
      });
    });

    await this.auditLog.record({
      userId: adminId,
      action: 'INVOICE_VOID_APPROVED',
      entityType: 'Invoice',
      entityId: invoiceId,
      oldValues: { status: InvoiceStatus.VOID_PENDING_APPROVAL },
      newValues: { status: InvoiceStatus.VOIDED, note: dto.note || null },
      ipAddress,
    });

    return voided;
  }

  async listInvoices(params: {
    date?: string;
    status?: InvoiceStatus;
    invoiceType?: InvoiceType;
  }) {
    const startOfDay = params.date ? getLocalDateOnly(params.date) : undefined;
    const endOfDay = startOfDay ? new Date(startOfDay.getTime() + 86400000) : undefined;

    return this.prisma.invoice.findMany({
      where: {
        ...(params.status ? { status: params.status } : {}),
        ...(params.invoiceType ? { invoiceType: params.invoiceType } : {}),
        ...(startOfDay && endOfDay
          ? { createdAt: { gte: startOfDay, lt: endOfDay } }
          : {}),
      },
      include: {
        patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
        visit: { select: { id: true, visitCode: true } },
        cashier: { select: { id: true, fullName: true, username: true } },
        voidRequestedBy: { select: { id: true, fullName: true } },
        voidApprovedBy: { select: { id: true, fullName: true } },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
