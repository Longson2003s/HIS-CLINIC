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
  OpticalOrderStatus,
  PaymentMethod,
  Prisma,
  ServiceCategory,
  ServiceOrderStatus,
  VisitStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { formatDateCompact, getLocalDateOnly } from '../../common/utils/date.util';
import {
  ApproveVoidInvoiceDto,
  CreateInvoiceDto,
  CreateRetailOpticalSaleDto,
  CreateRetailSaleDto,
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

    const [unpaidOrders, unpaidPrescriptions, unpaidOpticalPrescriptions, pendingVietQrInvoices] =
      await Promise.all([
        this.prisma.serviceOrder.findMany({
          where: {
            isPaid: false,
            status: { not: ServiceOrderStatus.CANCELLED },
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
        this.prisma.opticalPrescription.findMany({
          where: {
            isPaid: false,
            status: OpticalOrderStatus.ORDERED,
            totalAmount: { gt: 0 },
          },
          include: {
            patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
            visit: { select: { id: true, visitCode: true, status: true } },
            doctor: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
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
    const mappedPrescriptions = unpaidPrescriptions.map((rx) => ({
      ...rx,
      totalMedicineAmount: rx.items.reduce((sum, item) => sum + Number(item.totalPrice), 0),
    }));

    type PatientSummaryEntry = {
      patient: { id: string; patientCode: string; fullName: string; phone: string };
      visitsMap: Map<
        string,
        { id: string; visitCode: string; queueNumber?: number; roomName?: string }
      >;
      examinationOrders: typeof examinationOrders;
      clsOrders: typeof clsOrders;
      prescriptions: typeof mappedPrescriptions;
      opticalPrescriptions: typeof unpaidOpticalPrescriptions;
      totals: {
        examination: number;
        cls: number;
        medicine: number;
        optical: number;
        grandTotal: number;
        itemCount: number;
      };
    };

    const patientMap = new Map<string, PatientSummaryEntry>();

    const ensurePatient = (patient: {
      id: string;
      patientCode: string;
      fullName: string;
      phone: string;
    }) => {
      let entry = patientMap.get(patient.id);
      if (!entry) {
        entry = {
          patient,
          visitsMap: new Map(),
          examinationOrders: [],
          clsOrders: [],
          prescriptions: [],
          opticalPrescriptions: [],
          totals: {
            examination: 0,
            cls: 0,
            medicine: 0,
            optical: 0,
            grandTotal: 0,
            itemCount: 0,
          },
        };
        patientMap.set(patient.id, entry);
      }
      return entry;
    };

    const registerVisit = (
      entry: PatientSummaryEntry,
      visit: { id: string; visitCode: string; queueNumber?: number; roomName?: string },
    ) => {
      const existing = entry.visitsMap.get(visit.id);
      if (!existing) {
        entry.visitsMap.set(visit.id, { ...visit });
      } else {
        if (existing.queueNumber === undefined && visit.queueNumber !== undefined) {
          existing.queueNumber = visit.queueNumber;
        }
        if (!existing.roomName && visit.roomName) {
          existing.roomName = visit.roomName;
        }
      }
    };

    for (const order of examinationOrders) {
      const entry = ensurePatient(order.visit.patient);
      registerVisit(entry, {
        id: order.visit.id,
        visitCode: order.visit.visitCode,
        queueNumber: order.visit.queueNumber,
        roomName: order.visit.room?.name,
      });
      entry.examinationOrders.push(order);
      const amt = Number(order.totalPrice);
      entry.totals.examination += amt;
      entry.totals.grandTotal += amt;
      entry.totals.itemCount += 1;
    }

    for (const order of clsOrders) {
      const entry = ensurePatient(order.visit.patient);
      registerVisit(entry, {
        id: order.visit.id,
        visitCode: order.visit.visitCode,
        queueNumber: order.visit.queueNumber,
        roomName: order.visit.room?.name,
      });
      entry.clsOrders.push(order);
      const amt = Number(order.totalPrice);
      entry.totals.cls += amt;
      entry.totals.grandTotal += amt;
      entry.totals.itemCount += 1;
    }

    for (const rx of mappedPrescriptions) {
      const entry = ensurePatient(rx.patient);
      registerVisit(entry, {
        id: rx.visit.id,
        visitCode: rx.visit.visitCode,
      });
      entry.prescriptions.push(rx);
      const amt = Number(rx.totalMedicineAmount);
      entry.totals.medicine += amt;
      entry.totals.grandTotal += amt;
      entry.totals.itemCount += 1;
    }

    for (const opt of unpaidOpticalPrescriptions) {
      const entry = ensurePatient(opt.patient);
      registerVisit(entry, {
        id: opt.visit.id,
        visitCode: opt.visit.visitCode,
      });
      entry.opticalPrescriptions.push(opt);
      const amt = Number(opt.totalAmount);
      entry.totals.optical += amt;
      entry.totals.grandTotal += amt;
      entry.totals.itemCount += 1;
    }

    const pendingByPatient = Array.from(patientMap.values()).map((entry) => ({
      patient: entry.patient,
      visits: Array.from(entry.visitsMap.values()),
      examinationOrders: entry.examinationOrders,
      clsOrders: entry.clsOrders,
      prescriptions: entry.prescriptions,
      opticalPrescriptions: entry.opticalPrescriptions,
      totals: entry.totals,
    }));

    return {
      date: targetDate.toISOString().slice(0, 10),
      examinationOrders,
      clsOrders,
      unpaidPrescriptions: mappedPrescriptions,
      unpaidOpticalPrescriptions,
      pendingByPatient,
      pendingVietQrInvoices,
    };
  }

  /**
   * Tạo phiếu thu (tách biệt theo đợt Công khám / CLS / Thuốc / Kính hoặc thu gộp tổng tiền theo Bệnh nhân).
   * - Nếu CASH/CARD/BANK_TRANSFER: thanh toán ngay, cập nhật is_paid = true & chuyển trạng thái lượt khám.
   * - Nếu VIETQR: sinh mã QR + trạng thái PENDING chờ webhook hoặc xác nhận đối soát.
   */
  async createInvoice(dto: CreateInvoiceDto, cashierId: string, ipAddress?: string) {
    if (!dto.visitId && !dto.patientId) {
      throw new BadRequestException('Phải cung cấp lượt khám (visitId) hoặc bệnh nhân (patientId)');
    }

    const visit = dto.visitId
      ? await this.prisma.visit.findUnique({
          where: { id: dto.visitId },
          include: { patient: true },
        })
      : null;

    if (dto.visitId && !visit) {
      throw new NotFoundException('Không tìm thấy lượt khám');
    }

    if (visit && dto.patientId && visit.patientId !== dto.patientId) {
      throw new BadRequestException('Lượt khám không thuộc bệnh nhân đã chọn');
    }

    const patient =
      visit?.patient ??
      (dto.patientId
        ? await this.prisma.patient.findUnique({ where: { id: dto.patientId } })
        : null);

    if (!patient) {
      throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');
    }

    const orderIds = [...new Set(dto.serviceOrderIds ?? [])];
    const rxIds = [...new Set(dto.prescriptionIds ?? [])];
    const opticalRxIds = [...new Set(dto.opticalPrescriptionIds ?? [])];
    if (orderIds.length === 0 && rxIds.length === 0 && opticalRxIds.length === 0) {
      throw new BadRequestException(
        'Phải chọn ít nhất 1 dịch vụ, đơn thuốc hoặc đơn kính để lập phiếu thu',
      );
    }

    const allowCrossVisitForPatient =
      Boolean(dto.patientId) || dto.invoiceType === InvoiceType.COMBINED;

    const [orders, prescriptions, opticalPrescriptions, clinicConfig] = await Promise.all([
      orderIds.length > 0
        ? this.prisma.serviceOrder.findMany({
            where: allowCrossVisitForPatient
              ? {
                  id: { in: orderIds },
                  visit: { patientId: patient.id, status: { not: VisitStatus.CANCELLED } },
                }
              : { id: { in: orderIds }, visitId: visit!.id },
            include: { service: true },
          })
        : Promise.resolve([]),
      rxIds.length > 0
        ? this.prisma.prescription.findMany({
            where: allowCrossVisitForPatient
              ? { id: { in: rxIds }, patientId: patient.id, status: 'ACTIVE' }
              : { id: { in: rxIds }, visitId: visit!.id, status: 'ACTIVE' },
            include: { items: true },
          })
        : Promise.resolve([]),
      opticalRxIds.length > 0
        ? this.prisma.opticalPrescription.findMany({
            where: allowCrossVisitForPatient
              ? {
                  id: { in: opticalRxIds },
                  patientId: patient.id,
                  status: { not: OpticalOrderStatus.CANCELLED },
                }
              : {
                  id: { in: opticalRxIds },
                  visitId: visit!.id,
                  status: { not: OpticalOrderStatus.CANCELLED },
                },
          })
        : Promise.resolve([]),
      this.prisma.clinicConfig.findFirst({ where: { isActive: true } }),
    ]);

    if (orders.length !== orderIds.length) {
      throw new BadRequestException(
        allowCrossVisitForPatient
          ? 'Một số chỉ định dịch vụ không tồn tại hoặc không thuộc bệnh nhân này'
          : 'Một số chỉ định dịch vụ không tồn tại hoặc không thuộc lượt khám này',
      );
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
    if (opticalPrescriptions.length !== opticalRxIds.length) {
      throw new BadRequestException('Đơn kính không tồn tại hoặc đã bị hủy');
    }
    if (opticalPrescriptions.some((o) => o.isPaid)) {
      throw new BadRequestException('Đơn kính đã được thanh toán trước đó');
    }

    const uniqueVisitIds = new Set<string>([
      ...orders.map((o) => o.visitId),
      ...prescriptions.map((p) => p.visitId),
      ...opticalPrescriptions.map((o) => o.visitId),
    ]);
    const resolvedVisitId =
      uniqueVisitIds.size === 1
        ? [...uniqueVisitIds][0]
        : visit && uniqueVisitIds.has(visit.id)
          ? visit.id
          : null;

    const invoiceItemsData: {
      itemType: InvoiceItemType;
      serviceOrderId?: string;
      prescriptionId?: string;
      opticalPrescriptionId?: string;
      opticalProductId?: string;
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

    for (const opt of opticalPrescriptions) {
      if (opt.lensProductId && Number(opt.lensUnitPrice) > 0) {
        const qty = Math.max(1, opt.lensQuantity || 1);
        const unitPrice = Number(opt.lensUnitPrice);
        invoiceItemsData.push({
          itemType: InvoiceItemType.OPTICAL_PRODUCT,
          opticalPrescriptionId: opt.id,
          opticalProductId: opt.lensProductId,
          description: `Tròng kính (${opt.code}): ${opt.lensProductName || 'Tròng kính'}`,
          quantity: qty,
          unitPrice,
          totalPrice: unitPrice * qty,
        });
      }
      if (opt.frameProductId && Number(opt.frameUnitPrice) > 0) {
        const unitPrice = Number(opt.frameUnitPrice);
        invoiceItemsData.push({
          itemType: InvoiceItemType.OPTICAL_PRODUCT,
          opticalPrescriptionId: opt.id,
          opticalProductId: opt.frameProductId,
          description: `Gọng kính (${opt.code}): ${opt.frameProductName || 'Gọng kính'}`,
          quantity: 1,
          unitPrice,
          totalPrice: unitPrice,
        });
      }
      if (Number(opt.assemblyFee) > 0) {
        const fee = Number(opt.assemblyFee);
        invoiceItemsData.push({
          itemType: InvoiceItemType.OPTICAL_PRODUCT,
          opticalPrescriptionId: opt.id,
          description: `Công mài lắp kính (${opt.code})`,
          quantity: 1,
          unitPrice: fee,
          totalPrice: fee,
        });
      }
      if (
        !opt.lensProductId &&
        !opt.frameProductId &&
        Number(opt.assemblyFee) === 0 &&
        Number(opt.totalAmount) > 0
      ) {
        const total = Number(opt.totalAmount);
        invoiceItemsData.push({
          itemType: InvoiceItemType.OPTICAL_PRODUCT,
          opticalPrescriptionId: opt.id,
          description: `Đơn kính mắt ${opt.code}`,
          quantity: 1,
          unitPrice: total,
          totalPrice: total,
        });
      }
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
          visitId: resolvedVisitId,
          patientId: patient.id,
          customerName: patient.fullName,
          customerPhone: patient.phone,
          isRetailPharmacy: false,
          notes: dto.notes?.trim() || null,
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
          cashier: { select: { id: true, fullName: true, username: true } },
        },
      });

      if (isInstantPaid) {
        await this.applyPaidEffectsTx(tx, created.id, resolvedVisitId, false);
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
   * 3. Nếu là đơn bán lẻ nhà thuốc (isRetailPharmacy): tự động trừ tồn kho thuốc
   */
  private async applyPaidEffectsTx(
    tx: Prisma.TransactionClient,
    invoiceId: string,
    visitId: string | null,
    isRetailPharmacy: boolean,
  ) {
    const now = new Date();
    const items = await tx.invoiceItem.findMany({
      where: { invoiceId },
      include: {
        serviceOrder: { select: { visitId: true } },
      },
    });

    const serviceOrderIds = items
      .map((i) => i.serviceOrderId)
      .filter((id): id is string => Boolean(id));
    const prescriptionIds = items
      .map((i) => i.prescriptionId)
      .filter((id): id is string => Boolean(id));
    const opticalRxIds = [
      ...new Set(
        items
          .map((i) => i.opticalPrescriptionId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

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

    if (opticalRxIds.length > 0) {
      await tx.opticalPrescription.updateMany({
        where: { id: { in: opticalRxIds } },
        data: { isPaid: true, status: OpticalOrderStatus.PAID },
      });
    }

    // Tự động trừ tồn kho Tròng kính / Gọng kính (cho cả Đơn kính bác sĩ & Bán lẻ kính)
    for (const item of items) {
      if (item.opticalProductId) {
        const qty = Math.ceil(Number(item.quantity));
        const prod = await tx.opticalProduct.findUnique({
          where: { id: item.opticalProductId },
          select: { stockQuantity: true },
        });
        if (prod && prod.stockQuantity >= qty) {
          await tx.opticalProduct.update({
            where: { id: item.opticalProductId },
            data: { stockQuantity: { decrement: qty } },
          });
        }
      }
    }

    if (isRetailPharmacy) {
      for (const item of items) {
        if (item.medicineId) {
          const qty = Math.ceil(Number(item.quantity));
          await tx.medicine.update({
            where: { id: item.medicineId },
            data: { stockQuantity: { decrement: qty } },
          });
        }
      }
    }

    const examVisitIds = new Set<string>();
    for (const item of items) {
      if (item.itemType === InvoiceItemType.EXAMINATION) {
        const targetVisitId = item.serviceOrder?.visitId || visitId;
        if (targetVisitId) examVisitIds.add(targetVisitId);
      }
    }
    for (const targetVisitId of examVisitIds) {
      const visit = await tx.visit.findUnique({ where: { id: targetVisitId } });
      if (visit) {
        const remainingUnpaidExamCount = await tx.serviceOrder.count({
          where: {
            visitId: targetVisitId,
            isPaid: false,
            status: { not: ServiceOrderStatus.CANCELLED },
            service: { category: ServiceCategory.EXAMINATION },
          },
        });
        if (remainingUnpaidExamCount === 0) {
          await tx.visit.update({
            where: { id: targetVisitId },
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

      await this.applyPaidEffectsTx(tx, inv.id, inv.visitId, inv.isRetailPharmacy);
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

      const opticalRxIds = [
        ...new Set(
          invoice.items
            .map((i) => i.opticalPrescriptionId)
            .filter((id): id is string => Boolean(id)),
        ),
      ];
      if (opticalRxIds.length > 0) {
        await tx.opticalPrescription.updateMany({
          where: {
            id: { in: opticalRxIds },
            status: { in: [OpticalOrderStatus.PAID, OpticalOrderStatus.ORDERED] },
          },
          data: { isPaid: false, status: OpticalOrderStatus.ORDERED },
        });
      }

      // Hoàn tồn kho Tròng / Gọng kính nếu hủy phiếu thu kính
      for (const item of invoice.items) {
        if (item.opticalProductId) {
          await tx.opticalProduct.update({
            where: { id: item.opticalProductId },
            data: { stockQuantity: { increment: Math.ceil(Number(item.quantity)) } },
          });
        }
      }

      // Hoàn tồn kho nếu hủy hóa đơn bán lẻ nhà thuốc
      if (invoice.isRetailPharmacy) {
        for (const item of invoice.items) {
          if (item.medicineId) {
            await tx.medicine.update({
              where: { id: item.medicineId },
              data: { stockQuantity: { increment: Math.ceil(Number(item.quantity)) } },
            });
          }
        }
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

  /**
   * Tổng hợp doanh thu Thu ngân theo Ngày, Tháng, Năm (múi giờ Việt Nam UTC+7)
   */
  async getCashierSummary(dateStr?: string) {
    const now = new Date();
    const vnOffsetMs = 7 * 3600 * 1000;
    const refVn = dateStr
      ? new Date(`${dateStr.slice(0, 10)}T00:00:00+07:00`)
      : new Date(now.getTime() + vnOffsetMs);

    const year = dateStr ? Number(dateStr.slice(0, 4)) : refVn.getUTCFullYear();
    const month = dateStr ? Number(dateStr.slice(5, 7)) : refVn.getUTCMonth() + 1;
    const day = dateStr ? Number(dateStr.slice(8, 10)) : refVn.getUTCDate();

    const pad = (n: number) => String(n).padStart(2, '0');
    const dayStart = new Date(`${year}-${pad(month)}-${pad(day)}T00:00:00+07:00`);
    const dayEnd = new Date(dayStart.getTime() + 86400 * 1000);

    const monthStart = new Date(`${year}-${pad(month)}-01T00:00:00+07:00`);
    const nextMonthYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const monthEnd = new Date(`${nextMonthYear}-${pad(nextMonth)}-01T00:00:00+07:00`);

    const yearStart = new Date(`${year}-01-01T00:00:00+07:00`);
    const yearEnd = new Date(`${year + 1}-01-01T00:00:00+07:00`);

    const [yearPaidInvoices, pendingVietQrCount, voidPendingCount] = await Promise.all([
      this.prisma.invoice.findMany({
        where: {
          status: InvoiceStatus.PAID,
          paidAt: { gte: yearStart, lt: yearEnd },
        },
        select: {
          totalAmount: true,
          paymentMethod: true,
          isRetailPharmacy: true,
          invoiceType: true,
          paidAt: true,
          createdAt: true,
        },
      }),
      this.prisma.invoice.count({
        where: { status: InvoiceStatus.PENDING, paymentMethod: PaymentMethod.VIETQR },
      }),
      this.prisma.invoice.count({
        where: { status: InvoiceStatus.VOID_PENDING_APPROVAL },
      }),
    ]);

    const emptyBucket = () => ({
      totalAmount: 0,
      invoiceCount: 0,
      cashAmount: 0,
      vietqrAmount: 0,
      otherAmount: 0,
      clinicAmount: 0,
      pharmacyRetailAmount: 0,
    });

    const todayBucket = emptyBucket();
    const monthBucket = emptyBucket();
    const yearBucket = emptyBucket();

    const addToBucket = (
      bucket: ReturnType<typeof emptyBucket>,
      inv: (typeof yearPaidInvoices)[number],
    ) => {
      const amount = Number(inv.totalAmount);
      bucket.totalAmount += amount;
      bucket.invoiceCount += 1;
      if (inv.paymentMethod === PaymentMethod.CASH) bucket.cashAmount += amount;
      else if (inv.paymentMethod === PaymentMethod.VIETQR) bucket.vietqrAmount += amount;
      else bucket.otherAmount += amount;

      if (inv.isRetailPharmacy) bucket.pharmacyRetailAmount += amount;
      else bucket.clinicAmount += amount;
    };

    for (const inv of yearPaidInvoices) {
      const ts = (inv.paidAt ?? inv.createdAt).getTime();
      addToBucket(yearBucket, inv);
      if (ts >= monthStart.getTime() && ts < monthEnd.getTime()) {
        addToBucket(monthBucket, inv);
      }
      if (ts >= dayStart.getTime() && ts < dayEnd.getTime()) {
        addToBucket(todayBucket, inv);
      }
    }

    return {
      referenceDate: `${year}-${pad(month)}-${pad(day)}`,
      referenceMonth: `${pad(month)}/${year}`,
      referenceYear: String(year),
      day: todayBucket,
      month: monthBucket,
      year: yearBucket,
      pendingVietQrCount,
      voidPendingCount,
    };
  }

  /**
   * Chi tiết phiếu thu để in (Phiếu thu viện phí / Hóa đơn bán lẻ nhà thuốc)
   */
  async getInvoiceDetail(invoiceId: string) {
    const [invoice, clinic] = await Promise.all([
      this.prisma.invoice.findUnique({
        where: { id: invoiceId },
        include: {
          patient: {
            select: {
              id: true,
              patientCode: true,
              fullName: true,
              phone: true,
              address: true,
              dob: true,
              gender: true,
            },
          },
          visit: {
            select: {
              id: true,
              visitCode: true,
              queueNumber: true,
              queueDate: true,
              room: { select: { name: true } },
            },
          },
          cashier: { select: { id: true, fullName: true, username: true } },
          voidRequestedBy: { select: { id: true, fullName: true } },
          voidApprovedBy: { select: { id: true, fullName: true } },
          items: {
            include: {
              medicine: {
                select: {
                  id: true,
                  internalCode: true,
                  nationalDrugCode: true,
                  unit: true,
                  concentration: true,
                },
              },
              serviceOrder: {
                select: {
                  orderCode: true,
                  service: { select: { code: true, unit: true } },
                },
              },
            },
            orderBy: { createdAt: 'asc' },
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
          taxCode: true,
          printFormTemplates: true,
        },
      }),
    ]);

    if (!invoice) throw new NotFoundException('Không tìm thấy phiếu thu');

    return {
      ...invoice,
      clinic,
    };
  }

  /**
   * Lịch sử thu tiền (hỗ trợ lọc theo Ngày / Tháng / Năm / Tất cả, nguồn, phương thức, từ khóa)
   */
  async listInvoices(params: {
    period?: 'day' | 'month' | 'year' | 'all';
    date?: string;
    from?: string;
    to?: string;
    status?: InvoiceStatus;
    invoiceType?: InvoiceType;
    paymentMethod?: PaymentMethod;
    isRetailPharmacy?: boolean;
    search?: string;
    limit?: number;
  }) {
    const now = new Date();
    const vnNow = new Date(now.getTime() + 7 * 3600 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const refStr =
      params.date?.slice(0, 10) ||
      `${vnNow.getUTCFullYear()}-${pad(vnNow.getUTCMonth() + 1)}-${pad(vnNow.getUTCDate())}`;

    const year = Number(refStr.slice(0, 4));
    const month = Number(refStr.slice(5, 7));
    const day = Number(refStr.slice(8, 10));

    let gteDate: Date | undefined;
    let ltDate: Date | undefined;

    if (params.from || params.to) {
      if (params.from) gteDate = new Date(`${params.from.slice(0, 10)}T00:00:00+07:00`);
      if (params.to) {
        const toStart = new Date(`${params.to.slice(0, 10)}T00:00:00+07:00`);
        ltDate = new Date(toStart.getTime() + 86400 * 1000);
      }
    } else if (params.period === 'day' || (params.date && !params.period)) {
      gteDate = new Date(`${year}-${pad(month)}-${pad(day)}T00:00:00+07:00`);
      ltDate = new Date(gteDate.getTime() + 86400 * 1000);
    } else if (params.period === 'month') {
      gteDate = new Date(`${year}-${pad(month)}-01T00:00:00+07:00`);
      const nextY = month === 12 ? year + 1 : year;
      const nextM = month === 12 ? 1 : month + 1;
      ltDate = new Date(`${nextY}-${pad(nextM)}-01T00:00:00+07:00`);
    } else if (params.period === 'year') {
      gteDate = new Date(`${year}-01-01T00:00:00+07:00`);
      ltDate = new Date(`${year + 1}-01-01T00:00:00+07:00`);
    }

    const q = params.search?.trim();

    return this.prisma.invoice.findMany({
      where: {
        ...(params.status ? { status: params.status } : {}),
        ...(params.invoiceType ? { invoiceType: params.invoiceType } : {}),
        ...(params.paymentMethod ? { paymentMethod: params.paymentMethod } : {}),
        ...(typeof params.isRetailPharmacy === 'boolean'
          ? { isRetailPharmacy: params.isRetailPharmacy }
          : {}),
        ...(gteDate || ltDate
          ? {
              createdAt: {
                ...(gteDate ? { gte: gteDate } : {}),
                ...(ltDate ? { lt: ltDate } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { invoiceCode: { contains: q, mode: 'insensitive' } },
                { customerName: { contains: q, mode: 'insensitive' } },
                { customerPhone: { contains: q, mode: 'insensitive' } },
                { patient: { fullName: { contains: q, mode: 'insensitive' } } },
                { patient: { phone: { contains: q, mode: 'insensitive' } } },
                { visit: { visitCode: { contains: q, mode: 'insensitive' } } },
              ],
            }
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
      take: params.limit && params.limit > 0 ? Math.min(params.limit, 300) : 150,
    });
  }

  // ===========================================================================
  // NHÀ THUỐC TÁCH RIÊNG: KÊ ĐƠN BÁN LẺ THU TIỀN & PHÁT THUỐC THEO ĐƠN BÁC SĨ
  // ===========================================================================

  async getPharmacyDispenseQueue(date?: string) {
    const targetDate = getLocalDateOnly(date);

    const prescriptions = await this.prisma.prescription.findMany({
      where: {
        status: 'ACTIVE',
        visit: { queueDate: targetDate },
      },
      include: {
        items: true,
        patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
        visit: { select: { id: true, visitCode: true, status: true } },
        doctor: { select: { id: true, fullName: true, maLienThongBacSi: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const mapped = prescriptions.map((rx) => ({
      ...rx,
      totalMedicineAmount: rx.items.reduce((sum, item) => sum + Number(item.totalPrice), 0),
    }));

    return {
      date: targetDate.toISOString().slice(0, 10),
      unpaidPrescriptions: mapped.filter((r) => !r.isPaid),
      readyToDispense: mapped.filter((r) => r.isPaid && !r.isDispensed),
      dispensedToday: mapped.filter((r) => r.isDispensed),
    };
  }

  async createRetailPharmacySale(
    dto: CreateRetailSaleDto,
    cashierId: string,
    ipAddress?: string,
  ) {
    const medicineIds = [...new Set(dto.items.map((i) => i.medicineId))];
    const [medicines, clinicConfig, patient] = await Promise.all([
      this.prisma.medicine.findMany({
        where: { id: { in: medicineIds }, isActive: true },
      }),
      this.prisma.clinicConfig.findFirst({ where: { isActive: true } }),
      dto.patientId
        ? this.prisma.patient.findUnique({ where: { id: dto.patientId } })
        : Promise.resolve(null),
    ]);

    const medMap = new Map(medicines.map((m) => [m.id, m]));
    const invoiceItemsData: {
      itemType: InvoiceItemType;
      medicineId: string;
      usageInstruction: string | null;
      description: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
    }[] = [];

    // Aggregate quantities per medicine to verify stock accurately
    const requestedQtyByMed = new Map<string, number>();
    for (const row of dto.items) {
      const med = medMap.get(row.medicineId);
      if (!med) {
        throw new BadRequestException(`Thuốc (${row.medicineId}) không tồn tại hoặc đã ngưng kinh doanh`);
      }
      const nextQty = (requestedQtyByMed.get(med.id) || 0) + row.quantity;
      if (nextQty > med.stockQuantity) {
        throw new BadRequestException(
          `Thuốc "${med.name}" không đủ tồn kho (còn ${med.stockQuantity} ${med.unit}, yêu cầu ${nextQty})`,
        );
      }
      requestedQtyByMed.set(med.id, nextQty);

      const unitPrice = Number(med.unitPrice);
      const totalPrice = Number((unitPrice * row.quantity).toFixed(2));
      invoiceItemsData.push({
        itemType: InvoiceItemType.MEDICINE,
        medicineId: med.id,
        usageInstruction: row.usageInstruction?.trim() || null,
        description: `${med.name} (${med.unit})`,
        quantity: row.quantity,
        unitPrice,
        totalPrice,
      });
    }

    const subtotalAmount = invoiceItemsData.reduce((sum, i) => sum + i.totalPrice, 0);
    const discountAmount = dto.discountAmount ?? 0;
    if (discountAmount > subtotalAmount) {
      throw new BadRequestException('Số tiền giảm giá không được vượt quá tổng tiền đơn thuốc');
    }
    const totalAmount = Math.max(0, subtotalAmount - discountAmount);

    const today = getLocalDateOnly();
    const compactDate = formatDateCompact(today);
    const randomCode = crypto.randomBytes(2).toString('hex').toUpperCase();
    const invoiceCount = await this.prisma.invoice.count();
    const invoiceCode = `NT${compactDate}-${String(invoiceCount + 1).padStart(4, '0')}`;

    const isInstantPaid = dto.paymentMethod !== PaymentMethod.VIETQR;
    const vietqrTransactionRef =
      dto.paymentMethod === PaymentMethod.VIETQR
        ? `NTQR${compactDate}${String(invoiceCount + 1).padStart(4, '0')}${randomCode}`
        : null;

    let vietqrPayload: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;
    if (dto.paymentMethod === PaymentMethod.VIETQR && vietqrTransactionRef) {
      const bankBin = clinicConfig?.vietqrBankBin || '970436';
      const accountNo = clinicConfig?.vietqrAccountNo || '0071001234567';
      const accountName = clinicConfig?.vietqrAccountName || 'NHA THUOC PHONG KHAM';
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

    const resolvedCustomerName =
      dto.customerName?.trim() || patient?.fullName || 'Khách mua lẻ nhà thuốc';
    const resolvedCustomerPhone = dto.customerPhone?.trim() || patient?.phone || null;

    const invoice = await this.prisma.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          invoiceCode,
          visitId: null,
          patientId: patient?.id || null,
          customerName: resolvedCustomerName,
          customerPhone: resolvedCustomerPhone,
          isRetailPharmacy: true,
          notes: dto.notes?.trim() || null,
          cashierId,
          invoiceType: InvoiceType.MEDICINE,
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
          items: {
            include: {
              medicine: {
                select: {
                  id: true,
                  internalCode: true,
                  nationalDrugCode: true,
                  unit: true,
                },
              },
            },
          },
          patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
          cashier: { select: { id: true, fullName: true, username: true } },
        },
      });

      if (isInstantPaid) {
        await this.applyPaidEffectsTx(tx, created.id, null, true);
      }

      return created;
    });

    await this.auditLog.record({
      userId: cashierId,
      action: isInstantPaid ? 'PHARMACY_RETAIL_SALE_PAID' : 'PHARMACY_RETAIL_SALE_VIETQR',
      entityType: 'Invoice',
      entityId: invoice.id,
      newValues: {
        invoiceCode: invoice.invoiceCode,
        customerName: resolvedCustomerName,
        itemCount: invoiceItemsData.length,
        totalAmount,
        paymentMethod: dto.paymentMethod,
      },
      ipAddress,
    });

    return invoice;
  }

  // ===========================================================================
  // QUẦY KÍNH THUỐC: BÁN LẺ TRÒNG / GỌNG / PHỤ KIỆN & TRỪ TỒN KHO TỰ ĐỘNG
  // ===========================================================================

  async createRetailOpticalSale(
    dto: CreateRetailOpticalSaleDto,
    cashierId: string,
    ipAddress?: string,
  ) {
    const productIds = [...new Set(dto.items.map((i) => i.opticalProductId))];
    const [products, clinicConfig, patient] = await Promise.all([
      this.prisma.opticalProduct.findMany({
        where: { id: { in: productIds }, isActive: true },
        include: { brand: { select: { name: true } } },
      }),
      this.prisma.clinicConfig.findFirst({ where: { isActive: true } }),
      dto.patientId
        ? this.prisma.patient.findUnique({ where: { id: dto.patientId } })
        : Promise.resolve(null),
    ]);

    const prodMap = new Map(products.map((p) => [p.id, p]));
    const invoiceItemsData: {
      itemType: InvoiceItemType;
      opticalProductId?: string;
      usageInstruction?: string | null;
      description: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
    }[] = [];

    const requestedQty = new Map<string, number>();
    for (const row of dto.items) {
      const prod = prodMap.get(row.opticalProductId);
      if (!prod) {
        throw new BadRequestException(
          `Sản phẩm kính (${row.opticalProductId}) không tồn tại hoặc đã ngừng kinh doanh`,
        );
      }
      const nextQty = (requestedQty.get(prod.id) || 0) + row.quantity;
      if (nextQty > prod.stockQuantity) {
        throw new BadRequestException(
          `Sản phẩm "${prod.name}" không đủ tồn kho (còn ${prod.stockQuantity} ${prod.unit}, yêu cầu ${nextQty})`,
        );
      }
      requestedQty.set(prod.id, nextQty);

      const unitPrice = Number(prod.sellPrice);
      const totalPrice = Number((unitPrice * row.quantity).toFixed(2));
      invoiceItemsData.push({
        itemType: InvoiceItemType.OPTICAL_PRODUCT,
        opticalProductId: prod.id,
        usageInstruction: row.note?.trim() || null,
        description: `[${prod.brand.name}] ${prod.name} (${prod.unit})`,
        quantity: row.quantity,
        unitPrice,
        totalPrice,
      });
    }

    if (dto.assemblyFee && dto.assemblyFee > 0) {
      invoiceItemsData.push({
        itemType: InvoiceItemType.OPTICAL_PRODUCT,
        description: 'Công mài lắp gia công kính',
        quantity: 1,
        unitPrice: dto.assemblyFee,
        totalPrice: dto.assemblyFee,
      });
    }

    const subtotalAmount = invoiceItemsData.reduce((sum, i) => sum + i.totalPrice, 0);
    const discountAmount = dto.discountAmount ?? 0;
    if (discountAmount > subtotalAmount) {
      throw new BadRequestException('Số tiền giảm giá không được vượt quá tổng tiền đơn kính');
    }
    const totalAmount = Math.max(0, subtotalAmount - discountAmount);

    const today = getLocalDateOnly();
    const compactDate = formatDateCompact(today);
    const randomCode = crypto.randomBytes(2).toString('hex').toUpperCase();
    const invoiceCount = await this.prisma.invoice.count();
    const invoiceCode = `KT${compactDate}-${String(invoiceCount + 1).padStart(4, '0')}`;

    const isInstantPaid = dto.paymentMethod !== PaymentMethod.VIETQR;
    const vietqrTransactionRef =
      dto.paymentMethod === PaymentMethod.VIETQR
        ? `KTQR${compactDate}${String(invoiceCount + 1).padStart(4, '0')}${randomCode}`
        : null;

    let vietqrPayload: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;
    if (dto.paymentMethod === PaymentMethod.VIETQR && vietqrTransactionRef) {
      const bankBin = clinicConfig?.vietqrBankBin || '970436';
      const accountNo = clinicConfig?.vietqrAccountNo || '0071001234567';
      const accountName = clinicConfig?.vietqrAccountName || 'PHONG KHAM MAT BAC SI THOAI';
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

    const resolvedCustomerName =
      dto.customerName?.trim() || patient?.fullName || 'Khách mua lẻ Quầy Kính';
    const resolvedCustomerPhone = dto.customerPhone?.trim() || patient?.phone || null;

    const invoice = await this.prisma.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          invoiceCode,
          visitId: null,
          patientId: patient?.id || null,
          customerName: resolvedCustomerName,
          customerPhone: resolvedCustomerPhone,
          isRetailPharmacy: false,
          isRetailOptical: true,
          notes: dto.notes?.trim() || null,
          cashierId,
          invoiceType: InvoiceType.OPTICAL,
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
          cashier: { select: { id: true, fullName: true, username: true } },
        },
      });

      if (isInstantPaid) {
        await this.applyPaidEffectsTx(tx, created.id, null, false);
      }

      return created;
    });

    await this.auditLog.record({
      userId: cashierId,
      action: isInstantPaid ? 'OPTICAL_RETAIL_SALE_PAID' : 'OPTICAL_RETAIL_SALE_VIETQR',
      entityType: 'Invoice',
      entityId: invoice.id,
      newValues: {
        invoiceCode: invoice.invoiceCode,
        customerName: resolvedCustomerName,
        itemCount: invoiceItemsData.length,
        totalAmount,
        paymentMethod: dto.paymentMethod,
      },
      ipAddress,
    });

    return invoice;
  }
}
