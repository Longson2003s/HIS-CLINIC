import { Injectable } from '@nestjs/common';
import {
  InvoiceStatus,
  NationalSyncStatus,
  PrescriptionStatus,
  Prisma,
  VisitStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { getLocalDateOnly } from '../../common/utils/date.util';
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
    const today = getLocalDateOnly();
    const toDate = to ? getLocalDateOnly(to) : today;
    const fromDate = from
      ? getLocalDateOnly(from)
      : new Date(toDate.getTime() - 6 * 86400_000); // Default last 7 days
    const toDateExclusive = new Date(toDate.getTime() + 86400_000);

    return {
      fromDate,
      toDateExclusive,
      fromStr: fromDate.toISOString().slice(0, 10),
      toStr: toDate.toISOString().slice(0, 10),
    };
  }

  // ===========================================================================
  // 1. TỔNG QUAN (OVERVIEW KPIs)
  // ===========================================================================

  async getOverview(from?: string, to?: string) {
    const range = this.resolveDateRange(from, to);

    const [visitGroups, paidInvoices, voidStats, rxSyncGroups] = await Promise.all([
      this.prisma.visit.groupBy({
        by: ['status'],
        where: { queueDate: { gte: range.fromDate, lt: range.toDateExclusive } },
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
          totalAmount: true,
          discountAmount: true,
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
    ]);

    const visitsByStatus: Record<string, number> = {};
    let totalVisits = 0;
    for (const row of visitGroups) {
      visitsByStatus[row.status] = row._count._all;
      totalVisits += row._count._all;
    }

    let totalRevenue = 0;
    let totalDiscount = 0;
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
      COMBINED: 0,
    };

    for (const inv of paidInvoices) {
      const amount = Number(inv.totalAmount);
      totalRevenue += amount;
      totalDiscount += Number(inv.discountAmount);
      revenueByMethod[inv.paymentMethod] = (revenueByMethod[inv.paymentMethod] || 0) + amount;
      revenueByType[inv.invoiceType] = (revenueByType[inv.invoiceType] || 0) + amount;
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

    const activeSyncDenominator =
      syncCounts.SUCCESS + syncCounts.PENDING + syncCounts.FAILED;
    const syncSuccessRate =
      activeSyncDenominator > 0
        ? Number(((syncCounts.SUCCESS / activeSyncDenominator) * 100).toFixed(1))
        : 100;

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
        paidInvoiceCount: paidInvoices.length,
        voidPendingCount:
          voidStats.find((s) => s.status === InvoiceStatus.VOID_PENDING_APPROVAL)?._count._all || 0,
        voidedCount:
          voidStats.find((s) => s.status === InvoiceStatus.VOIDED)?._count._all || 0,
        byPaymentMethod: revenueByMethod,
        byInvoiceType: revenueByType,
      },
      nationalSync: {
        totalPrescriptions,
        ...syncCounts,
        syncSuccessRate,
      },
    };
  }

  // ===========================================================================
  // 2. BÁO CÁO DOANH THU CHI TIẾT THEO CA THU NGÂN, DỊCH VỤ & NGÀY
  // ===========================================================================

  async getRevenueReport(from?: string, to?: string) {
    const range = this.resolveDateRange(from, to);

    const paidInvoices = await this.prisma.invoice.findMany({
      where: {
        status: InvoiceStatus.PAID,
        paidAt: { gte: range.fromDate, lt: range.toDateExclusive },
      },
      include: {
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
      orderBy: { paidAt: 'asc' },
    });

    // Aggregate by Cashier (Doanh thu theo ca / nhân viên thu ngân)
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

    // Aggregate by Service / Item description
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

    // Aggregate daily trend
    const dailyMap = new Map<string, { date: string; totalAmount: number; invoiceCount: number }>();

    for (const inv of paidInvoices) {
      const amount = Number(inv.totalAmount);

      // By Cashier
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

      // Daily trend
      const dayKey = (inv.paidAt || inv.createdAt).toISOString().slice(0, 10);
      const dEntry = dailyMap.get(dayKey) ?? { date: dayKey, totalAmount: 0, invoiceCount: 0 };
      dEntry.totalAmount += amount;
      dEntry.invoiceCount += 1;
      dailyMap.set(dayKey, dEntry);

      // By Service / Item
      for (const item of inv.items) {
        const svc = item.serviceOrder?.service;
        const key = svc ? svc.code : `ITEM-${item.itemType}`;
        const name = svc
          ? svc.name
          : item.itemType === 'MEDICINE'
            ? 'Doanh thu Thuốc (Nhà thuốc phòng khám)'
            : item.description;
        const category = svc ? svc.category : item.itemType;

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
      byCashier: Array.from(cashierMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
      byService: Array.from(serviceMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
      dailyTrend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  // ===========================================================================
  // 3. THỐNG KÊ MẶT BỆNH ICD-10 (TRUY VẤN TRỰC TIẾP JSONB POSTGRESQL)
  // ===========================================================================

  async getIcd10Morbidity(from?: string, to?: string, limit = 15) {
    const range = this.resolveDateRange(from, to);
    const safeLimit = Math.min(Math.max(limit, 1), 50);

    // Native PostgreSQL JSONB expansion across active prescriptions & completed visits
    const rows = await this.prisma.$queryRaw<
      {
        code: string;
        name: string;
        total_cases: bigint;
        primary_cases: bigint;
        secondary_cases: bigint;
      }[]
    >(Prisma.sql`
      WITH icd_entries AS (
        SELECT
          UPPER(elem->>'code') AS code,
          COALESCE(elem->>'name', elem->>'code') AS name,
          COALESCE((elem->>'is_primary')::boolean, false) AS is_primary
        FROM visits v,
             jsonb_array_elements(v.final_icd10_codes) AS elem
        WHERE v.status = 'COMPLETED'
          AND v.queue_date >= ${range.fromDate}::date
          AND v.queue_date < ${range.toDateExclusive}::date
          AND v.final_icd10_codes IS NOT NULL
          AND jsonb_typeof(v.final_icd10_codes) = 'array'
      )
      SELECT
        code,
        MAX(name) AS name,
        COUNT(*) AS total_cases,
        COUNT(*) FILTER (WHERE is_primary = true) AS primary_cases,
        COUNT(*) FILTER (WHERE is_primary = false) AS secondary_cases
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
          percentage:
            totalMentions > 0 ? Number(((total / totalMentions) * 100).toFixed(1)) : 0,
        };
      }),
    };
  }

  // ===========================================================================
  // 4. GIÁM SÁT TRẠNG THÁI ĐẨY ĐƠN THUỐC QUỐC GIA & RETRY HÀNG LOẠT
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
  // 5. AUDIT LOGS (DÀNH CHO ADMIN)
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
