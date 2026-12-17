import { Injectable } from '@nestjs/common';
import {
  InvoiceStatus,
  NationalSyncStatus,
  PrescriptionStatus,
  Prisma,
  ServiceCategory,
  ServiceOrderStatus,
  VisitStatus,
} from '@prisma/client';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../prisma/prisma.service';
import { PrescriptionsService } from '../prescriptions';

interface DateRange {
  fromDate: Date;
  toDateExclusive: Date;
  fromStr: string;
  toStr: string;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prescriptionsService: PrescriptionsService,
  ) {}

  private resolveDateRange(from?: string, to?: string): DateRange {
    const pad = (n: number) => String(n).padStart(2, '0');
    const vnNow = new Date(Date.now() + 7 * 3600 * 1000);
    const todayStr = `${vnNow.getUTCFullYear()}-${pad(vnNow.getUTCMonth() + 1)}-${pad(
      vnNow.getUTCDate(),
    )}`;

    const toStr = to?.slice(0, 10) || todayStr;
    const toDateStart = new Date(`${toStr}T00:00:00+07:00`);

    let fromStr = from?.slice(0, 10);
    if (!fromStr) {
      const fromVn = new Date(toDateStart.getTime() - 6 * 86400_000 + 7 * 3600 * 1000);
      fromStr = `${fromVn.getUTCFullYear()}-${pad(fromVn.getUTCMonth() + 1)}-${pad(
        fromVn.getUTCDate(),
      )}`;
    }

    const fromDate = new Date(`${fromStr}T00:00:00+07:00`);
    const toDateExclusive = new Date(toDateStart.getTime() + 86400_000);

    return {
      fromDate,
      toDateExclusive,
      fromStr,
      toStr,
    };
  }

  private toVnDateStr(d: Date): string {
    const vn = new Date(d.getTime() + 7 * 3600 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${vn.getUTCFullYear()}-${pad(vn.getUTCMonth() + 1)}-${pad(vn.getUTCDate())}`;
  }

  private toVnDateTimeStr(d?: Date | null): string {
    if (!d) return '';
    return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  }

  // ===========================================================================
  // 1. DASHBOARD TỔNG QUAN (OVERVIEW KPIs)
  // ===========================================================================

  async getOverview(from?: string, to?: string) {
    const range = this.resolveDateRange(from, to);

    const [visitGroups, paidInvoices, voidStats, rxSyncGroups, serviceOrders, opticalRxList] =
      await Promise.all([
        this.prisma.visit.groupBy({
          by: ['status'],
          where: {
            queueDate: {
              gte: new Date(`${range.fromStr}T00:00:00.000Z`),
              lte: new Date(`${range.toStr}T23:59:59.999Z`),
            },
          },
          _count: { _all: true },
        }),
        this.prisma.invoice.findMany({
          where: {
            status: InvoiceStatus.PAID,
            paidAt: { gte: range.fromDate, lt: range.toDateExclusive },
          },
          select: {
            invoiceType: true,
            paymentMethod: true,
            isRetailPharmacy: true,
            isRetailOptical: true,
            subtotalAmount: true,
            totalAmount: true,
            discountAmount: true,
            items: {
              select: {
                itemType: true,
                totalPrice: true,
              },
            },
          },
        }),
        this.prisma.invoice.groupBy({
          by: ['status'],
          where: {
            status: { in: [InvoiceStatus.VOID_PENDING_APPROVAL, InvoiceStatus.VOIDED] },
            createdAt: { gte: range.fromDate, lt: range.toDateExclusive },
          },
          _count: { _all: true },
        }),
        this.prisma.prescription.groupBy({
          by: ['syncStatus'],
          where: { createdAt: { gte: range.fromDate, lt: range.toDateExclusive } },
          _count: { _all: true },
        }),
        this.prisma.serviceOrder.findMany({
          where: { createdAt: { gte: range.fromDate, lt: range.toDateExclusive } },
          select: {
            status: true,
            isPaid: true,
            totalPrice: true,
          },
        }),
        this.prisma.opticalPrescription.findMany({
          where: { createdAt: { gte: range.fromDate, lt: range.toDateExclusive } },
          select: {
            status: true,
            isPaid: true,
            totalAmount: true,
          },
        }),
      ]);

    const visitsByStatus: Record<string, number> = {};
    let totalVisits = 0;
    for (const row of visitGroups) {
      visitsByStatus[row.status] = row._count._all;
      totalVisits += row._count._all;
    }

    let totalRevenue = 0;
    let totalDiscount = 0;
    let clinicRevenue = 0;
    let pharmacyRetailRevenue = 0;
    const revenueByMethod: Record<string, number> = {
      CASH: 0,
      VIETQR: 0,
      CARD: 0,
      BANK_TRANSFER: 0,
    };
    const revenueByType: Record<string, number> = {
      EXAMINATION: 0,
      CLS: 0,
      MEDICINE: 0,
      OPTICAL: 0,
      COMBINED: 0,
    };

    let opticalRetailRevenue = 0;
    let opticalTotalRevenue = 0;
    for (const inv of paidInvoices) {
      const amount = Number(inv.totalAmount);
      totalRevenue += amount;
      totalDiscount += Number(inv.discountAmount);
      revenueByMethod[inv.paymentMethod] = (revenueByMethod[inv.paymentMethod] || 0) + amount;
      revenueByType[inv.invoiceType] = (revenueByType[inv.invoiceType] || 0) + amount;
      if (inv.isRetailPharmacy) pharmacyRetailRevenue += amount;
      else if (inv.isRetailOptical) opticalRetailRevenue += amount;
      else clinicRevenue += amount;

      if (inv.invoiceType === 'OPTICAL') {
        opticalTotalRevenue += amount;
      } else if (inv.invoiceType === 'COMBINED' && inv.items?.length) {
        const opticalItemsSum = inv.items
          .filter((it) => it.itemType === 'OPTICAL_PRODUCT')
          .reduce((s, it) => s + Number(it.totalPrice), 0);
        if (opticalItemsSum > 0) {
          const subtotal = Number(inv.subtotalAmount);
          const ratio = subtotal > 0 ? amount / subtotal : 1;
          opticalTotalRevenue += Math.round(opticalItemsSum * ratio);
        }
      }
    }

    const syncCounts: Record<NationalSyncStatus, number> = {
      PENDING: 0,
      SUCCESS: 0,
      FAILED: 0,
      CANCELLED: 0,
    };
    let totalPrescriptions = 0;
    for (const row of rxSyncGroups) {
      syncCounts[row.syncStatus] = row._count._all;
      totalPrescriptions += row._count._all;
    }

    const activeSyncDenominator = syncCounts.SUCCESS + syncCounts.PENDING + syncCounts.FAILED;
    const syncSuccessRate =
      activeSyncDenominator > 0
        ? Number(((syncCounts.SUCCESS / activeSyncDenominator) * 100).toFixed(1))
        : 100;

    let ordersTotalAmount = 0;
    let ordersPaidCount = 0;
    let ordersCompletedCount = 0;
    let ordersCancelledCount = 0;
    for (const o of serviceOrders) {
      if (o.status !== ServiceOrderStatus.CANCELLED) {
        ordersTotalAmount += Number(o.totalPrice);
      } else {
        ordersCancelledCount++;
      }
      if (o.isPaid) ordersPaidCount++;
      if (o.status === ServiceOrderStatus.COMPLETED) ordersCompletedCount++;
    }

    return {
      period: { from: range.fromStr, to: range.toStr },
      visits: {
        total: totalVisits,
        completed: visitsByStatus[VisitStatus.COMPLETED] || 0,
        cancelled: visitsByStatus[VisitStatus.CANCELLED] || 0,
        inProgress:
          (visitsByStatus[VisitStatus.WAITING_PAYMENT_EXAM] || 0) +
          (visitsByStatus[VisitStatus.WAITING_FOR_DOCTOR] || 0) +
          (visitsByStatus[VisitStatus.IN_CONSULTATION] || 0) +
          (visitsByStatus[VisitStatus.WAITING_FOR_CLS] || 0),
        byStatus: visitsByStatus,
      },
      revenue: {
        totalRevenue,
        totalDiscount,
        clinicRevenue,
        pharmacyRetailRevenue,
        opticalRetailRevenue,
        opticalTotalRevenue,
        paidInvoiceCount: paidInvoices.length,
        voidPendingCount:
          voidStats.find((s) => s.status === InvoiceStatus.VOID_PENDING_APPROVAL)?._count._all || 0,
        voidedCount:
          voidStats.find((s) => s.status === InvoiceStatus.VOIDED)?._count._all || 0,
        byPaymentMethod: revenueByMethod,
        byInvoiceType: revenueByType,
      },
      optical: {
        totalPrescriptions: opticalRxList.length,
        paidCount: opticalRxList.filter((o) => o.isPaid).length,
        deliveredCount: opticalRxList.filter((o) => o.status === 'DELIVERED').length,
        totalOrderedAmount: opticalRxList.reduce((s, o) => s + Number(o.totalAmount), 0),
        totalOpticalRevenue: opticalTotalRevenue,
      },
      serviceOrders: {
        total: serviceOrders.length,
        paidCount: ordersPaidCount,
        completedCount: ordersCompletedCount,
        cancelledCount: ordersCancelledCount,
        totalAmount: ordersTotalAmount,
      },
      nationalSync: {
        totalPrescriptions,
        ...syncCounts,
        syncSuccessRate,
      },
    };
  }

  // ===========================================================================
  // 2. BÁO CÁO DOANH THU CHI TIẾT (XEM & XUẤT EXCEL)
  // ===========================================================================

  async getRevenueReport(from?: string, to?: string) {
    const range = this.resolveDateRange(from, to);

    const paidInvoices = await this.prisma.invoice.findMany({
      where: {
        status: InvoiceStatus.PAID,
        paidAt: { gte: range.fromDate, lt: range.toDateExclusive },
      },
      include: {
        patient: { select: { patientCode: true, fullName: true, phone: true } },
        visit: { select: { visitCode: true } },
        cashier: { select: { id: true, username: true, fullName: true } },
        items: {
          include: {
            serviceOrder: {
              include: {
                service: { select: { code: true, name: true, category: true } },
              },
            },
          },
        },
      },
      orderBy: { paidAt: 'desc' },
    });

    const cashierMap = new Map<
      string,
      {
        cashierId: string;
        username: string;
        fullName: string;
        invoiceCount: number;
        cashAmount: number;
        vietqrAmount: number;
        otherAmount: number;
        totalAmount: number;
      }
    >();

    const serviceMap = new Map<
      string,
      {
        key: string;
        category: string;
        name: string;
        quantity: number;
        totalAmount: number;
      }
    >();

    const dailyMap = new Map<
      string,
      {
        date: string;
        totalAmount: number;
        clinicAmount: number;
        retailAmount: number;
        invoiceCount: number;
      }
    >();

    let totalRevenue = 0;
    let totalDiscount = 0;
    let clinicRevenue = 0;
    let pharmacyRetailRevenue = 0;

    for (const inv of paidInvoices) {
      const amount = Number(inv.totalAmount);
      totalRevenue += amount;
      totalDiscount += Number(inv.discountAmount);
      if (inv.isRetailPharmacy) pharmacyRetailRevenue += amount;
      else clinicRevenue += amount;

      const cEntry = cashierMap.get(inv.cashierId) ?? {
        cashierId: inv.cashierId,
        username: inv.cashier.username,
        fullName: inv.cashier.fullName,
        invoiceCount: 0,
        cashAmount: 0,
        vietqrAmount: 0,
        otherAmount: 0,
        totalAmount: 0,
      };
      cEntry.invoiceCount += 1;
      cEntry.totalAmount += amount;
      if (inv.paymentMethod === 'CASH') cEntry.cashAmount += amount;
      else if (inv.paymentMethod === 'VIETQR') cEntry.vietqrAmount += amount;
      else cEntry.otherAmount += amount;
      cashierMap.set(inv.cashierId, cEntry);

      const dayKey = this.toVnDateStr(inv.paidAt || inv.createdAt);
      const dEntry = dailyMap.get(dayKey) ?? {
        date: dayKey,
        totalAmount: 0,
        clinicAmount: 0,
        retailAmount: 0,
        invoiceCount: 0,
      };
      dEntry.totalAmount += amount;
      if (inv.isRetailPharmacy) dEntry.retailAmount += amount;
      else dEntry.clinicAmount += amount;
      dEntry.invoiceCount += 1;
      dailyMap.set(dayKey, dEntry);

      for (const item of inv.items) {
        const svc = item.serviceOrder?.service;
        const key = svc
          ? svc.code
          : inv.isRetailPharmacy
            ? 'RETAIL-PHARMACY'
            : `ITEM-${item.itemType}`;
        const name = svc
          ? svc.name
          : inv.isRetailPharmacy
            ? 'Doanh thu Bán lẻ Nhà thuốc'
            : item.itemType === 'MEDICINE'
              ? 'Doanh thu Thuốc theo đơn Bác sĩ'
              : item.itemType === 'OPTICAL_PRODUCT'
                ? 'Doanh thu Kính thuốc (Tròng/Gọng/Lắp ráp)'
                : item.description;
        const category = svc ? svc.category : inv.isRetailPharmacy ? 'RETAIL_PHARMACY' : item.itemType;

        const sEntry = serviceMap.get(key) ?? {
          key,
          category,
          name,
          quantity: 0,
          totalAmount: 0,
        };
        sEntry.quantity += Number(item.quantity);
        sEntry.totalAmount += Number(item.totalPrice);
        serviceMap.set(key, sEntry);
      }
    }

    return {
      period: { from: range.fromStr, to: range.toStr },
      summary: {
        totalRevenue,
        totalDiscount,
        clinicRevenue,
        pharmacyRetailRevenue,
        invoiceCount: paidInvoices.length,
      },
      byCashier: Array.from(cashierMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
      byService: Array.from(serviceMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
      dailyTrend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      invoices: paidInvoices.map((inv) => ({
        id: inv.id,
        invoiceCode: inv.invoiceCode,
        paidAt: inv.paidAt || inv.createdAt,
        source: inv.isRetailPharmacy ? 'Bán lẻ Nhà thuốc' : 'Viện phí phòng khám',
        invoiceType: inv.invoiceType,
        paymentMethod: inv.paymentMethod,
        customerName: inv.patient?.fullName || inv.customerName || 'Khách lẻ',
        customerPhone: inv.patient?.phone || inv.customerPhone || '',
        visitCode: inv.visit?.visitCode || '',
        cashierName: inv.cashier.fullName,
        subtotalAmount: Number(inv.subtotalAmount),
        discountAmount: Number(inv.discountAmount),
        totalAmount: Number(inv.totalAmount),
        itemCount: inv.items.length,
      })),
    };
  }

  async exportRevenueReportXlsx(from?: string, to?: string): Promise<{ buffer: Buffer; filename: string }> {
    const report = await this.getRevenueReport(from, to);
    const wb = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      { 'Chỉ tiêu': 'Kỳ báo cáo', 'Giá trị': `${report.period.from} đến ${report.period.to}` },
      { 'Chỉ tiêu': 'Tổng doanh thu thực thu (VNĐ)', 'Giá trị': report.summary.totalRevenue },
      { 'Chỉ tiêu': 'Doanh thu Viện phí phòng khám (VNĐ)', 'Giá trị': report.summary.clinicRevenue },
      { 'Chỉ tiêu': 'Doanh thu Bán lẻ Nhà thuốc (VNĐ)', 'Giá trị': report.summary.pharmacyRetailRevenue },
      { 'Chỉ tiêu': 'Tổng giảm giá / miễn giảm (VNĐ)', 'Giá trị': report.summary.totalDiscount },
      { 'Chỉ tiêu': 'Tổng số phiếu thu đã thanh toán', 'Giá trị': report.summary.invoiceCount },
    ]);
    summarySheet['!cols'] = [{ wch: 38 }, { wch: 28 }];
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Tong_Hop_Doanh_Thu');

    const dailySheet = XLSX.utils.json_to_sheet(
      report.dailyTrend.map((d) => ({
        'Ngày': d.date,
        'Số phiếu thu': d.invoiceCount,
        'Viện phí (VNĐ)': d.clinicAmount,
        'Bán lẻ Nhà thuốc (VNĐ)': d.retailAmount,
        'Tổng doanh thu (VNĐ)': d.totalAmount,
      })),
    );
    dailySheet['!cols'] = [{ wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 22 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, dailySheet, 'Theo_Ngay');

    const cashierSheet = XLSX.utils.json_to_sheet(
      report.byCashier.map((c) => ({
        'Nhân viên Thu ngân': c.fullName,
        'Tài khoản': c.username,
        'Số phiếu': c.invoiceCount,
        'Tiền mặt (VNĐ)': c.cashAmount,
        'VietQR (VNĐ)': c.vietqrAmount,
        'Khác (VNĐ)': c.otherAmount,
        'Tổng thu (VNĐ)': c.totalAmount,
      })),
    );
    cashierSheet['!cols'] = [
      { wch: 28 },
      { wch: 16 },
      { wch: 12 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, cashierSheet, 'Theo_Thu_Ngan');

    const serviceSheet = XLSX.utils.json_to_sheet(
      report.byService.map((s) => ({
        'Mã': s.key,
        'Nhóm': s.category,
        'Dịch vụ / Nguồn thu': s.name,
        'Số lượng': s.quantity,
        'Doanh thu (VNĐ)': s.totalAmount,
      })),
    );
    serviceSheet['!cols'] = [{ wch: 18 }, { wch: 18 }, { wch: 42 }, { wch: 12 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, serviceSheet, 'Theo_Dich_Vu');

    const detailSheet = XLSX.utils.json_to_sheet(
      report.invoices.map((inv, idx) => ({
        STT: idx + 1,
        'Mã phiếu': inv.invoiceCode,
        'Thời gian thanh toán': this.toVnDateTimeStr(new Date(inv.paidAt)),
        'Nguồn thu': inv.source,
        'Loại phiếu': inv.invoiceType,
        'Phương thức': inv.paymentMethod,
        'Bệnh nhân / Khách hàng': inv.customerName,
        'SĐT': inv.customerPhone,
        'Mã lượt khám': inv.visitCode,
        'Thu ngân': inv.cashierName,
        'Tạm tính (VNĐ)': inv.subtotalAmount,
        'Giảm giá (VNĐ)': inv.discountAmount,
        'Thực thu (VNĐ)': inv.totalAmount,
      })),
    );
    detailSheet['!cols'] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 20 },
      { wch: 22 },
      { wch: 14 },
      { wch: 14 },
      { wch: 26 },
      { wch: 14 },
      { wch: 18 },
      { wch: 24 },
      { wch: 15 },
      { wch: 15 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, detailSheet, 'Chi_Tiet_Phieu_Thu');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return {
      buffer,
      filename: `Bao_Cao_Doanh_Thu_${report.period.from}_${report.period.to}.xlsx`,
    };
  }

  // ===========================================================================
  // 3. BÁO CÁO CHỈ ĐỊNH DỊCH VỤ (XEM & XUẤT EXCEL)
  // ===========================================================================

  async getServiceOrdersReport(params: {
    from?: string;
    to?: string;
    category?: ServiceCategory;
    status?: ServiceOrderStatus;
  }) {
    const range = this.resolveDateRange(params.from, params.to);

    const orders = await this.prisma.serviceOrder.findMany({
      where: {
        createdAt: { gte: range.fromDate, lt: range.toDateExclusive },
        ...(params.status ? { status: params.status } : {}),
        ...(params.category ? { service: { category: params.category } } : {}),
      },
      include: {
        service: {
          select: {
            id: true,
            code: true,
            nationalServiceCode: true,
            standardTechnicalCode: true,
            name: true,
            category: true,
            unit: true,
          },
        },
        visit: {
          select: {
            visitCode: true,
            patient: { select: { patientCode: true, fullName: true, phone: true } },
          },
        },
        orderedBy: { select: { id: true, fullName: true, username: true } },
        assignedRoom: { select: { code: true, name: true } },
        result: { select: { performedAt: true, isAbnormal: true, resultSummary: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const summary = {
      totalOrders: orders.length,
      totalQuantity: 0,
      paidCount: 0,
      unpaidCount: 0,
      completedCount: 0,
      inProgressCount: 0,
      orderedCount: 0,
      cancelledCount: 0,
      totalAmount: 0,
      paidAmount: 0,
    };

    const byServiceMap = new Map<
      string,
      {
        serviceCode: string;
        nationalServiceCode: string;
        name: string;
        category: ServiceCategory;
        orderCount: number;
        totalQuantity: number;
        paidCount: number;
        completedCount: number;
        totalAmount: number;
      }
    >();

    const byDoctorMap = new Map<
      string,
      {
        userId: string;
        fullName: string;
        username: string;
        orderCount: number;
        paidCount: number;
        completedCount: number;
        totalAmount: number;
      }
    >();

    const byCategory: Record<string, { count: number; totalAmount: number }> = {
      EXAMINATION: { count: 0, totalAmount: 0 },
      LAB: { count: 0, totalAmount: 0 },
      IMAGING: { count: 0, totalAmount: 0 },
      PROCEDURE: { count: 0, totalAmount: 0 },
      OTHER: { count: 0, totalAmount: 0 },
    };

    for (const o of orders) {
      const amount = Number(o.totalPrice);
      summary.totalQuantity += o.quantity;
      if (o.isPaid) {
        summary.paidCount++;
        summary.paidAmount += amount;
      } else {
        summary.unpaidCount++;
      }

      if (o.status === ServiceOrderStatus.COMPLETED) summary.completedCount++;
      else if (o.status === ServiceOrderStatus.IN_PROGRESS) summary.inProgressCount++;
      else if (o.status === ServiceOrderStatus.ORDERED) summary.orderedCount++;
      else if (o.status === ServiceOrderStatus.CANCELLED) summary.cancelledCount++;

      if (o.status !== ServiceOrderStatus.CANCELLED) {
        summary.totalAmount += amount;
      }

      const catEntry = byCategory[o.service.category] || { count: 0, totalAmount: 0 };
      catEntry.count += 1;
      if (o.status !== ServiceOrderStatus.CANCELLED) catEntry.totalAmount += amount;
      byCategory[o.service.category] = catEntry;

      const sEntry = byServiceMap.get(o.service.code) ?? {
        serviceCode: o.service.code,
        nationalServiceCode:
          o.service.standardTechnicalCode || o.service.nationalServiceCode || '',
        name: o.service.name,
        category: o.service.category,
        orderCount: 0,
        totalQuantity: 0,
        paidCount: 0,
        completedCount: 0,
        totalAmount: 0,
      };
      sEntry.orderCount += 1;
      sEntry.totalQuantity += o.quantity;
      if (o.isPaid) sEntry.paidCount += 1;
      if (o.status === ServiceOrderStatus.COMPLETED) sEntry.completedCount += 1;
      if (o.status !== ServiceOrderStatus.CANCELLED) sEntry.totalAmount += amount;
      byServiceMap.set(o.service.code, sEntry);

      const dEntry = byDoctorMap.get(o.orderedBy.id) ?? {
        userId: o.orderedBy.id,
        fullName: o.orderedBy.fullName,
        username: o.orderedBy.username,
        orderCount: 0,
        paidCount: 0,
        completedCount: 0,
        totalAmount: 0,
      };
      dEntry.orderCount += 1;
      if (o.isPaid) dEntry.paidCount += 1;
      if (o.status === ServiceOrderStatus.COMPLETED) dEntry.completedCount += 1;
      if (o.status !== ServiceOrderStatus.CANCELLED) dEntry.totalAmount += amount;
      byDoctorMap.set(o.orderedBy.id, dEntry);
    }

    return {
      period: { from: range.fromStr, to: range.toStr },
      summary,
      byCategory,
      byService: Array.from(byServiceMap.values()).sort((a, b) => b.orderCount - a.orderCount),
      byDoctor: Array.from(byDoctorMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
      items: orders.map((o) => ({
        id: o.id,
        orderCode: o.orderCode,
        createdAt: o.createdAt,
        visitCode: o.visit.visitCode,
        patientCode: o.visit.patient.patientCode,
        patientName: o.visit.patient.fullName,
        patientPhone: o.visit.patient.phone,
        serviceCode: o.service.code,
        nationalServiceCode:
          o.service.standardTechnicalCode || o.service.nationalServiceCode || '',
        serviceName: o.service.name,
        category: o.service.category,
        roomName: o.assignedRoom?.name || '',
        orderedByName: o.orderedBy.fullName,
        quantity: o.quantity,
        unitPrice: Number(o.unitPrice),
        totalPrice: Number(o.totalPrice),
        isPaid: o.isPaid,
        status: o.status,
        performedAt: o.result?.performedAt || null,
        isAbnormal: o.result?.isAbnormal ?? false,
      })),
    };
  }

  async exportServiceOrdersReportXlsx(params: {
    from?: string;
    to?: string;
    category?: ServiceCategory;
    status?: ServiceOrderStatus;
  }): Promise<{ buffer: Buffer; filename: string }> {
    const report = await this.getServiceOrdersReport(params);
    const wb = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      { 'Chỉ tiêu': 'Kỳ báo cáo', 'Giá trị': `${report.period.from} đến ${report.period.to}` },
      { 'Chỉ tiêu': 'Tổng lượt chỉ định dịch vụ', 'Giá trị': report.summary.totalOrders },
      { 'Chỉ tiêu': 'Tổng số lượng thực hiện', 'Giá trị': report.summary.totalQuantity },
      { 'Chỉ tiêu': 'Số chỉ định đã thanh toán', 'Giá trị': report.summary.paidCount },
      { 'Chỉ tiêu': 'Số chỉ định chưa thanh toán', 'Giá trị': report.summary.unpaidCount },
      { 'Chỉ tiêu': 'Đã trả kết quả (COMPLETED)', 'Giá trị': report.summary.completedCount },
      { 'Chỉ tiêu': 'Đã hủy (CANCELLED)', 'Giá trị': report.summary.cancelledCount },
      { 'Chỉ tiêu': 'Tổng giá trị chỉ định (VNĐ)', 'Giá trị': report.summary.totalAmount },
      { 'Chỉ tiêu': 'Giá trị đã thu tiền (VNĐ)', 'Giá trị': report.summary.paidAmount },
    ]);
    summarySheet['!cols'] = [{ wch: 36 }, { wch: 28 }];
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Tong_Hop_Chi_Dinh');

    const bySvcSheet = XLSX.utils.json_to_sheet(
      report.byService.map((s, idx) => ({
        STT: idx + 1,
        'Mã DV': s.serviceCode,
        'Mã KT chuẩn BYT': s.nationalServiceCode,
        'Tên dịch vụ kỹ thuật': s.name,
        'Nhóm': s.category,
        'Số lượt CĐ': s.orderCount,
        'Tổng SL': s.totalQuantity,
        'Đã thanh toán': s.paidCount,
        'Đã trả KQ': s.completedCount,
        'Tổng tiền (VNĐ)': s.totalAmount,
      })),
    );
    bySvcSheet['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 16 },
      { wch: 40 },
      { wch: 14 },
      { wch: 12 },
      { wch: 10 },
      { wch: 14 },
      { wch: 12 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, bySvcSheet, 'Theo_Dich_Vu_Ky_Thuat');

    const byDocSheet = XLSX.utils.json_to_sheet(
      report.byDoctor.map((d, idx) => ({
        STT: idx + 1,
        'Người chỉ định': d.fullName,
        'Tài khoản': d.username,
        'Số lượt chỉ định': d.orderCount,
        'Đã thanh toán': d.paidCount,
        'Đã trả kết quả': d.completedCount,
        'Tổng giá trị (VNĐ)': d.totalAmount,
      })),
    );
    byDocSheet['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, byDocSheet, 'Theo_Bac_Si_Chi_Dinh');

    const detailSheet = XLSX.utils.json_to_sheet(
      report.items.map((o, idx) => ({
        STT: idx + 1,
        'Mã chỉ định': o.orderCode,
        'Thời gian chỉ định': this.toVnDateTimeStr(new Date(o.createdAt)),
        'Mã lượt khám': o.visitCode,
        'Bệnh nhân': o.patientName,
        'SĐT': o.patientPhone,
        'Mã DV': o.serviceCode,
        'Mã KT BYT': o.nationalServiceCode,
        'Tên dịch vụ': o.serviceName,
        'Nhóm': o.category,
        'Phòng thực hiện': o.roomName,
        'Người chỉ định': o.orderedByName,
        'SL': o.quantity,
        'Đơn giá (VNĐ)': o.unitPrice,
        'Thành tiền (VNĐ)': o.totalPrice,
        'Thanh toán': o.isPaid ? 'Đã thu' : 'Chưa thu',
        'Trạng thái': o.status,
      })),
    );
    detailSheet['!cols'] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 20 },
      { wch: 18 },
      { wch: 24 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 36 },
      { wch: 14 },
      { wch: 24 },
      { wch: 22 },
      { wch: 6 },
      { wch: 14 },
      { wch: 15 },
      { wch: 12 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, detailSheet, 'Chi_Tiet_Chi_Dinh');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return {
      buffer,
      filename: `Bao_Cao_Chi_Dinh_Dich_Vu_${report.period.from}_${report.period.to}.xlsx`,
    };
  }

  // ===========================================================================
  // 4. BÁO CÁO LƯỢT ĐƠN THUỐC ĐÃ ĐẨY LÊN CỔNG QUỐC GIA (XEM & XUẤT EXCEL)
  // ===========================================================================

  async getNationalPrescriptionsReport(params: {
    from?: string;
    to?: string;
    syncStatus?: NationalSyncStatus;
  }) {
    const range = this.resolveDateRange(params.from, params.to);

    const prescriptions = await this.prisma.prescription.findMany({
      where: {
        createdAt: { gte: range.fromDate, lt: range.toDateExclusive },
        ...(params.syncStatus ? { syncStatus: params.syncStatus } : {}),
      },
      include: {
        patient: { select: { patientCode: true, fullName: true, phone: true } },
        doctor: { select: { id: true, fullName: true, maLienThongBacSi: true } },
        visit: { select: { visitCode: true } },
        items: { select: { id: true, medicineName: true, nationalDrugCode: true, quantity: true, totalPrice: true } },
        syncLogs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            action: true,
            syncStatus: true,
            httpStatus: true,
            retryCount: true,
            errorMessage: true,
            lastSyncedAt: true,
            requestPayload: true,
            responsePayload: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const summary = {
      totalPrescriptions: prescriptions.length,
      activeCount: 0,
      cancelledStatusCount: 0,
      replacedCount: 0,
      SUCCESS: 0,
      PENDING: 0,
      FAILED: 0,
      CANCELLED: 0,
      syncSuccessRate: 100,
      byType: { c: 0, h: 0, n: 0 } as Record<string, number>,
      totalMedicineValue: 0,
    };

    const byDoctorMap = new Map<
      string,
      {
        doctorId: string;
        fullName: string;
        maLienThongBacSi: string;
        total: number;
        success: number;
        pending: number;
        failed: number;
        cancelled: number;
        successRate: number;
      }
    >();

    const dailyMap = new Map<
      string,
      { date: string; total: number; success: number; pending: number; failed: number; cancelled: number }
    >();

    for (const rx of prescriptions) {
      if (rx.status === PrescriptionStatus.ACTIVE) summary.activeCount++;
      else if (rx.status === PrescriptionStatus.CANCELLED) summary.cancelledStatusCount++;
      else if (rx.status === PrescriptionStatus.REPLACED) summary.replacedCount++;

      summary[rx.syncStatus] += 1;
      summary.byType[rx.prescriptionType] = (summary.byType[rx.prescriptionType] || 0) + 1;
      const rxValue = rx.items.reduce((s, it) => s + Number(it.totalPrice), 0);
      summary.totalMedicineValue += rxValue;

      const dEntry = byDoctorMap.get(rx.doctor.id) ?? {
        doctorId: rx.doctor.id,
        fullName: rx.doctor.fullName,
        maLienThongBacSi: rx.doctor.maLienThongBacSi,
        total: 0,
        success: 0,
        pending: 0,
        failed: 0,
        cancelled: 0,
        successRate: 100,
      };
      dEntry.total += 1;
      if (rx.syncStatus === 'SUCCESS') dEntry.success += 1;
      else if (rx.syncStatus === 'PENDING') dEntry.pending += 1;
      else if (rx.syncStatus === 'FAILED') dEntry.failed += 1;
      else if (rx.syncStatus === 'CANCELLED') dEntry.cancelled += 1;
      byDoctorMap.set(rx.doctor.id, dEntry);

      const dayKey = this.toVnDateStr(rx.createdAt);
      const dayRow = dailyMap.get(dayKey) ?? {
        date: dayKey,
        total: 0,
        success: 0,
        pending: 0,
        failed: 0,
        cancelled: 0,
      };
      dayRow.total += 1;
      if (rx.syncStatus === 'SUCCESS') dayRow.success += 1;
      else if (rx.syncStatus === 'PENDING') dayRow.pending += 1;
      else if (rx.syncStatus === 'FAILED') dayRow.failed += 1;
      else if (rx.syncStatus === 'CANCELLED') dayRow.cancelled += 1;
      dailyMap.set(dayKey, dayRow);
    }

    const activeDenom = summary.SUCCESS + summary.PENDING + summary.FAILED;
    summary.syncSuccessRate =
      activeDenom > 0 ? Number(((summary.SUCCESS / activeDenom) * 100).toFixed(1)) : 100;

    const byDoctor = Array.from(byDoctorMap.values())
      .map((d) => {
        const denom = d.success + d.pending + d.failed;
        return {
          ...d,
          successRate: denom > 0 ? Number(((d.success / denom) * 100).toFixed(1)) : 100,
        };
      })
      .sort((a, b) => b.total - a.total);

    return {
      period: { from: range.fromStr, to: range.toStr },
      summary,
      byDoctor,
      dailyTrend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      items: prescriptions.map((rx) => {
        const latestLog = rx.syncLogs[0] || null;
        return {
          id: rx.id,
          nationalPrescriptionCode: rx.nationalPrescriptionCode,
          prescriptionType: rx.prescriptionType,
          status: rx.status,
          syncStatus: rx.syncStatus,
          createdAt: rx.createdAt,
          visitCode: rx.visit.visitCode,
          patientCode: rx.patient.patientCode,
          patientName: rx.patient.fullName,
          patientPhone: rx.patient.phone,
          doctorName: rx.doctor.fullName,
          maLienThongBacSi: rx.doctor.maLienThongBacSi,
          medicineCount: rx.items.length,
          totalMedicineValue: rx.items.reduce((s, it) => s + Number(it.totalPrice), 0),
          isPaid: rx.isPaid,
          isDispensed: rx.isDispensed,
          lastAction: latestLog?.action || 'SUBMIT',
          httpStatus: latestLog?.httpStatus ?? null,
          retryCount: latestLog?.retryCount ?? 0,
          lastSyncedAt: latestLog?.lastSyncedAt || null,
          errorMessage: latestLog?.errorMessage || null,
          requestPayload: latestLog?.requestPayload || null,
          responsePayload: latestLog?.responsePayload || null,
        };
      }),
    };
  }

  async exportNationalPrescriptionsReportXlsx(params: {
    from?: string;
    to?: string;
    syncStatus?: NationalSyncStatus;
  }): Promise<{ buffer: Buffer; filename: string }> {
    const report = await this.getNationalPrescriptionsReport(params);
    const wb = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      { 'Chỉ tiêu': 'Kỳ báo cáo', 'Giá trị': `${report.period.from} đến ${report.period.to}` },
      { 'Chỉ tiêu': 'Tổng lượt đơn thuốc điện tử', 'Giá trị': report.summary.totalPrescriptions },
      { 'Chỉ tiêu': 'Đẩy cổng thành công (SUCCESS)', 'Giá trị': report.summary.SUCCESS },
      { 'Chỉ tiêu': 'Đang chờ đẩy (PENDING)', 'Giá trị': report.summary.PENDING },
      { 'Chỉ tiêu': 'Lỗi đồng bộ (FAILED)', 'Giá trị': report.summary.FAILED },
      { 'Chỉ tiêu': 'Đã hủy trên cổng (CANCELLED)', 'Giá trị': report.summary.CANCELLED },
      { 'Chỉ tiêu': 'Tỷ lệ liên thông thành công (%)', 'Giá trị': `${report.summary.syncSuccessRate}%` },
      { 'Chỉ tiêu': 'Đơn cơ bản (c)', 'Giá trị': report.summary.byType.c || 0 },
      { 'Chỉ tiêu': 'Đơn hướng thần (h)', 'Giá trị': report.summary.byType.h || 0 },
      { 'Chỉ tiêu': 'Đơn gây nghiện (n)', 'Giá trị': report.summary.byType.n || 0 },
    ]);
    summarySheet['!cols'] = [{ wch: 36 }, { wch: 28 }];
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Tong_Hop_Lien_Thong_BYT');

    const byDoctorSheet = XLSX.utils.json_to_sheet(
      report.byDoctor.map((d, idx) => ({
        STT: idx + 1,
        'Bác sĩ kê đơn': d.fullName,
        'Mã liên thông BYT': d.maLienThongBacSi,
        'Tổng đơn': d.total,
        'Thành công (SUCCESS)': d.success,
        'Chờ đẩy (PENDING)': d.pending,
        'Lỗi (FAILED)': d.failed,
        'Đã hủy (CANCELLED)': d.cancelled,
        'Tỷ lệ thành công (%)': `${d.successRate}%`,
      })),
    );
    byDoctorSheet['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 18 },
      { wch: 12 },
      { wch: 18 },
      { wch: 16 },
      { wch: 14 },
      { wch: 16 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, byDoctorSheet, 'Theo_Bac_Si_Ke_Don');

    const dailySheet = XLSX.utils.json_to_sheet(
      report.dailyTrend.map((d) => ({
        'Ngày': d.date,
        'Tổng lượt đơn': d.total,
        'Thành công (SUCCESS)': d.success,
        'Chờ đẩy (PENDING)': d.pending,
        'Lỗi (FAILED)': d.failed,
        'Đã hủy (CANCELLED)': d.cancelled,
      })),
    );
    dailySheet['!cols'] = [
      { wch: 14 },
      { wch: 14 },
      { wch: 18 },
      { wch: 16 },
      { wch: 14 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, dailySheet, 'Theo_Ngay');

    const detailSheet = XLSX.utils.json_to_sheet(
      report.items.map((rx, idx) => ({
        STT: idx + 1,
        'Mã đơn thuốc QG (14 ký tự)': rx.nationalPrescriptionCode,
        'Loại đơn': rx.prescriptionType,
        'Thời gian kê đơn': this.toVnDateTimeStr(new Date(rx.createdAt)),
        'Mã lượt khám': rx.visitCode,
        'Bệnh nhân': rx.patientName,
        'SĐT': rx.patientPhone,
        'Bác sĩ kê đơn': rx.doctorName,
        'Mã LT Bác sĩ': rx.maLienThongBacSi,
        'Số khoản thuốc': rx.medicineCount,
        'Tổng tiền thuốc (VNĐ)': rx.totalMedicineValue,
        'Trạng thái đơn': rx.status,
        'Trạng thái cổng BYT': rx.syncStatus,
        'HTTP Status': rx.httpStatus ?? '',
        'Số lần Retry': rx.retryCount,
        'Thời gian đẩy cổng': this.toVnDateTimeStr(rx.lastSyncedAt ? new Date(rx.lastSyncedAt) : null),
        'Thông báo lỗi': rx.errorMessage || '',
      })),
    );
    detailSheet['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 10 },
      { wch: 20 },
      { wch: 18 },
      { wch: 24 },
      { wch: 14 },
      { wch: 24 },
      { wch: 16 },
      { wch: 14 },
      { wch: 18 },
      { wch: 14 },
      { wch: 18 },
      { wch: 12 },
      { wch: 12 },
      { wch: 20 },
      { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(wb, detailSheet, 'Chi_Tiet_Don_Thuoc_QG');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return {
      buffer,
      filename: `Bao_Cao_Don_Thuoc_Quoc_Gia_${report.period.from}_${report.period.to}.xlsx`,
    };
  }

  // ===========================================================================
  // 5. THỐNG KÊ MẶT BỆNH ICD-10 (TRUY VẤN TRỰC TIẾP JSONB POSTGRESQL)
  // ===========================================================================

  async getIcd10Morbidity(from?: string, to?: string, limit = 15) {
    const range = this.resolveDateRange(from, to);
    const safeLimit = Math.min(Math.max(limit, 1), 50);

    const rows = await this.prisma.$queryRaw<
      {
        code: string;
        name: string;
        total_cases: bigint;
        primary_cases: bigint;
        secondary_cases: bigint;
        od_cases: bigint;
        os_cases: bigint;
        ou_cases: bigint;
      }[]
    >(Prisma.sql`
      WITH icd_entries AS (
        SELECT
          UPPER(elem->>'code') AS code,
          COALESCE(elem->>'name', elem->>'code') AS name,
          COALESCE((elem->>'is_primary')::boolean, false) AS is_primary,
          UPPER(COALESCE(elem->>'eye_side', '')) AS eye_side
        FROM visits v,
             jsonb_array_elements(v.final_icd10_codes) AS elem
        WHERE v.status = 'COMPLETED'
          AND v.queue_date >= ${range.fromStr}::date
          AND v.queue_date <= ${range.toStr}::date
          AND v.final_icd10_codes IS NOT NULL
          AND jsonb_typeof(v.final_icd10_codes) = 'array'
      )
      SELECT
        code,
        MAX(name) AS name,
        COUNT(*) AS total_cases,
        COUNT(*) FILTER (WHERE is_primary = true) AS primary_cases,
        COUNT(*) FILTER (WHERE is_primary = false) AS secondary_cases,
        COUNT(*) FILTER (WHERE eye_side = 'OD') AS od_cases,
        COUNT(*) FILTER (WHERE eye_side = 'OS') AS os_cases,
        COUNT(*) FILTER (WHERE eye_side = 'OU') AS ou_cases
      FROM icd_entries
      WHERE code IS NOT NULL AND length(trim(code)) > 0
      GROUP BY code
      ORDER BY total_cases DESC, code ASC
      LIMIT ${safeLimit}
    `);

    const totalMentions = rows.reduce((sum, r) => sum + Number(r.total_cases), 0);

    return {
      period: { from: range.fromStr, to: range.toStr },
      totalDiagnosisMentions: totalMentions,
      items: rows.map((r) => {
        const total = Number(r.total_cases);
        return {
          code: r.code,
          name: r.name,
          totalCases: total,
          primaryCases: Number(r.primary_cases),
          secondaryCases: Number(r.secondary_cases),
          odCases: Number(r.od_cases),
          osCases: Number(r.os_cases),
          ouCases: Number(r.ou_cases),
          percentage:
            totalMentions > 0 ? Number(((total / totalMentions) * 100).toFixed(1)) : 0,
        };
      }),
    };
  }

  // ===========================================================================
  // 6. GIÁM SÁT TRẠNG THÁI ĐẨY ĐƠN THUỐC QUỐC GIA & RETRY HÀNG LOẠT
  // ===========================================================================

  async getNationalSyncMonitor(params: { syncStatus?: NationalSyncStatus; limit?: number }) {
    const [statusGroups, logs] = await Promise.all([
      this.prisma.prescription.groupBy({
        by: ['syncStatus'],
        _count: { _all: true },
      }),
      this.prisma.nationalSyncLog.findMany({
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
              createdAt: true,
              patient: { select: { patientCode: true, fullName: true, phone: true } },
              doctor: { select: { fullName: true, maLienThongBacSi: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: params.limit ? Math.min(params.limit, 200) : 60,
      }),
    ]);

    const summary: Record<NationalSyncStatus, number> = {
      PENDING: 0,
      SUCCESS: 0,
      FAILED: 0,
      CANCELLED: 0,
    };
    for (const g of statusGroups) {
      summary[g.syncStatus] = g._count._all;
    }

    return {
      summary,
      logs,
    };
  }

  async retryAllFailedPrescriptions(adminId: string) {
    const failedPrescriptions = await this.prisma.prescription.findMany({
      where: {
        status: PrescriptionStatus.ACTIVE,
        syncStatus: NationalSyncStatus.FAILED,
      },
      select: { id: true, nationalPrescriptionCode: true },
      take: 100,
    });

    const results: { code: string; status: string }[] = [];
    for (const rx of failedPrescriptions) {
      try {
        await this.prescriptionsService.retrySync(rx.id, adminId);
        results.push({ code: rx.nationalPrescriptionCode, status: 'REQUEUED' });
      } catch (err) {
        results.push({
          code: rx.nationalPrescriptionCode,
          status: `ERROR: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    return {
      totalFound: failedPrescriptions.length,
      requeuedCount: results.filter((r) => r.status === 'REQUEUED').length,
      details: results,
    };
  }

  // ===========================================================================
  // 7. AUDIT LOGS (DÀNH CHO ADMIN)
  // ===========================================================================

  async getAuditLogs(params: { entityType?: string; action?: string; limit?: number }) {
    return this.prisma.auditLog.findMany({
      where: {
        ...(params.entityType ? { entityType: params.entityType } : {}),
        ...(params.action ? { action: { contains: params.action, mode: 'insensitive' } } : {}),
      },
      include: {
        user: { select: { id: true, username: true, fullName: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: params.limit ? Math.min(params.limit, 200) : 60,
    });
  }
}
