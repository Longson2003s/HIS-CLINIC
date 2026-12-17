'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Banknote,
  BarChart3,
  CheckCircle2,
  CloudUpload,
  Code2,
  Download,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { apiClient } from '@/lib/api';
import { toast } from '@/store/toast.store';
import { useT } from '@/lib/i18n';
import { hasRole, useAuthStore } from '@/store/auth.store';
import { NationalSyncStatus, ServiceCategory, ServiceOrderStatus } from '@/types/his.types';

type ReportTab =
  | 'overview'
  | 'revenue'
  | 'service-orders'
  | 'national-rx'
  | 'icd10'
  | 'audit';

interface OverviewData {
  period: { from: string; to: string };
  visits: {
    total: number;
    completed: number;
    cancelled: number;
    inProgress: number;
  };
  revenue: {
    totalRevenue: number;
    totalDiscount: number;
    clinicRevenue: number;
    pharmacyRetailRevenue: number;
    opticalRetailRevenue?: number;
    opticalTotalRevenue?: number;
    paidInvoiceCount: number;
    voidPendingCount: number;
    voidedCount: number;
    byPaymentMethod: Record<string, number>;
    byInvoiceType: Record<string, number>;
  };
  optical?: {
    totalPrescriptions: number;
    paidCount: number;
    deliveredCount: number;
    totalOrderedAmount: number;
    totalOpticalRevenue: number;
  };
  serviceOrders: {
    total: number;
    paidCount: number;
    completedCount: number;
    cancelledCount: number;
    totalAmount: number;
  };
  nationalSync: {
    totalPrescriptions: number;
    PENDING: number;
    SUCCESS: number;
    FAILED: number;
    CANCELLED: number;
    syncSuccessRate: number;
  };
}

interface RevenueReportData {
  period: { from: string; to: string };
  summary: {
    totalRevenue: number;
    totalDiscount: number;
    clinicRevenue: number;
    pharmacyRetailRevenue: number;
    invoiceCount: number;
  };
  byCashier: {
    cashierId: string;
    username: string;
    fullName: string;
    invoiceCount: number;
    cashAmount: number;
    vietqrAmount: number;
    otherAmount: number;
    totalAmount: number;
  }[];
  byService: {
    key: string;
    category: string;
    name: string;
    quantity: number;
    totalAmount: number;
  }[];
  dailyTrend: {
    date: string;
    totalAmount: number;
    clinicAmount: number;
    retailAmount: number;
    invoiceCount: number;
  }[];
  invoices: {
    id: string;
    invoiceCode: string;
    paidAt: string;
    source: string;
    invoiceType: string;
    paymentMethod: string;
    customerName: string;
    customerPhone: string;
    visitCode: string;
    cashierName: string;
    subtotalAmount: number;
    discountAmount: number;
    totalAmount: number;
    itemCount: number;
  }[];
}

interface ServiceOrdersReportData {
  period: { from: string; to: string };
  summary: {
    totalOrders: number;
    totalQuantity: number;
    paidCount: number;
    unpaidCount: number;
    completedCount: number;
    inProgressCount: number;
    orderedCount: number;
    cancelledCount: number;
    totalAmount: number;
    paidAmount: number;
  };
  byCategory: Record<string, { count: number; totalAmount: number }>;
  byService: {
    serviceCode: string;
    nationalServiceCode: string;
    name: string;
    category: ServiceCategory;
    orderCount: number;
    totalQuantity: number;
    paidCount: number;
    completedCount: number;
    totalAmount: number;
  }[];
  byDoctor: {
    userId: string;
    fullName: string;
    username: string;
    orderCount: number;
    paidCount: number;
    completedCount: number;
    totalAmount: number;
  }[];
  items: {
    id: string;
    orderCode: string;
    createdAt: string;
    visitCode: string;
    patientCode: string;
    patientName: string;
    patientPhone: string;
    serviceCode: string;
    nationalServiceCode: string;
    serviceName: string;
    category: ServiceCategory;
    roomName: string;
    orderedByName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    isPaid: boolean;
    status: ServiceOrderStatus;
    performedAt?: string | null;
    isAbnormal: boolean;
  }[];
}

interface NationalPrescriptionsReportData {
  period: { from: string; to: string };
  summary: {
    totalPrescriptions: number;
    activeCount: number;
    cancelledStatusCount: number;
    replacedCount: number;
    SUCCESS: number;
    PENDING: number;
    FAILED: number;
    CANCELLED: number;
    syncSuccessRate: number;
    byType: Record<string, number>;
    totalMedicineValue: number;
  };
  byDoctor: {
    doctorId: string;
    fullName: string;
    maLienThongBacSi: string;
    total: number;
    success: number;
    pending: number;
    failed: number;
    cancelled: number;
    successRate: number;
  }[];
  dailyTrend: {
    date: string;
    total: number;
    success: number;
    pending: number;
    failed: number;
    cancelled: number;
  }[];
  items: {
    id: string;
    nationalPrescriptionCode: string;
    prescriptionType: string;
    status: string;
    syncStatus: NationalSyncStatus;
    createdAt: string;
    visitCode: string;
    patientCode: string;
    patientName: string;
    patientPhone: string;
    doctorName: string;
    maLienThongBacSi: string;
    medicineCount: number;
    totalMedicineValue: number;
    isPaid: boolean;
    isDispensed: boolean;
    httpStatus?: number | null;
    retryCount: number;
    lastSyncedAt?: string | null;
    errorMessage?: string | null;
    requestPayload?: Record<string, unknown> | null;
    responsePayload?: Record<string, unknown> | null;
  }[];
}

interface Icd10ReportData {
  totalDiagnosisMentions: number;
  items: {
    code: string;
    name: string;
    totalCases: number;
    primaryCases: number;
    secondaryCases: number;
    odCases?: number;
    osCases?: number;
    ouCases?: number;
    percentage: number;
  }[];
}

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  newValues?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
  user?: { username: string; fullName: string; role: string } | null;
}

function toLocalDateStr(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const SYNC_BADGE: Record<NationalSyncStatus, string> = {
  SUCCESS: 'bg-emerald-100 text-emerald-800',
  PENDING: 'bg-amber-100 text-amber-800',
  FAILED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-200 text-slate-600',
};

const ORDER_STATUS_BADGE: Record<ServiceOrderStatus, string> = {
  ORDERED: 'bg-amber-100 text-amber-800',
  IN_PROGRESS: 'bg-sky-100 text-sky-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-rose-100 text-rose-800',
};

export default function ReportsDashboardPage() {
  const { t } = useT();
  const user = useAuthStore((s) => s.user);
  const isAdmin = hasRole(user, 'ADMIN');
  const canViewRevenue = isAdmin;

  const today = new Date();
  const [fromDate, setFromDate] = useState(
    toLocalDateStr(new Date(today.getFullYear(), today.getMonth(), 1)),
  );
  const [toDate, setToDate] = useState(toLocalDateStr(today));
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [revenue, setRevenue] = useState<RevenueReportData | null>(null);
  const [serviceOrders, setServiceOrders] = useState<ServiceOrdersReportData | null>(null);
  const [nationalRx, setNationalRx] = useState<NationalPrescriptionsReportData | null>(null);
  const [icd10, setIcd10] = useState<Icd10ReportData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);

  // Sub-filters
  const [svcCategoryFilter, setSvcCategoryFilter] = useState<string>('');
  const [svcStatusFilter, setSvcStatusFilter] = useState<string>('');
  const [rxSyncStatusFilter, setRxSyncStatusFilter] = useState<string>('');
  const [expandedRxId, setExpandedRxId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    toast.notify(type, text);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  function applyPreset(preset: 'today' | '7d' | 'month' | 'year') {
    const now = new Date();
    const to = toLocalDateStr(now);
    if (preset === 'today') {
      setFromDate(to);
      setToDate(to);
    } else if (preset === '7d') {
      setFromDate(toLocalDateStr(new Date(now.getTime() - 6 * 86400_000)));
      setToDate(to);
    } else if (preset === 'month') {
      setFromDate(toLocalDateStr(new Date(now.getFullYear(), now.getMonth(), 1)));
      setToDate(to);
    } else if (preset === 'year') {
      setFromDate(`${now.getFullYear()}-01-01`);
      setToDate(to);
    }
  }

  const loadDashboardData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const params = { from: fromDate, to: toDate };
      const overviewRes = await apiClient.get<OverviewData>('/reports/overview', { params });
      setOverview(overviewRes.data);

      if (activeTab === 'overview') {
        const reqs: Promise<unknown>[] = [
          apiClient
            .get<ServiceOrdersReportData>('/reports/service-orders', { params })
            .then((r) => setServiceOrders(r.data)),
          apiClient
            .get<NationalPrescriptionsReportData>('/reports/national-prescriptions', { params })
            .then((r) => setNationalRx(r.data)),
          apiClient
            .get<Icd10ReportData>('/reports/icd10-morbidity', { params: { ...params, limit: 8 } })
            .then((r) => setIcd10(r.data)),
        ];
        if (canViewRevenue) {
          reqs.push(
            apiClient
              .get<RevenueReportData>('/reports/revenue', { params })
              .then((r) => setRevenue(r.data)),
          );
        }
        await Promise.all(reqs);
      } else if (activeTab === 'revenue' && canViewRevenue) {
        const res = await apiClient.get<RevenueReportData>('/reports/revenue', { params });
        setRevenue(res.data);
      } else if (activeTab === 'service-orders') {
        const res = await apiClient.get<ServiceOrdersReportData>('/reports/service-orders', {
          params: {
            ...params,
            category: svcCategoryFilter || undefined,
            status: svcStatusFilter || undefined,
          },
        });
        setServiceOrders(res.data);
      } else if (activeTab === 'national-rx') {
        const res = await apiClient.get<NationalPrescriptionsReportData>(
          '/reports/national-prescriptions',
          {
            params: {
              ...params,
              syncStatus: rxSyncStatusFilter || undefined,
            },
          },
        );
        setNationalRx(res.data);
      } else if (activeTab === 'icd10') {
        const res = await apiClient.get<Icd10ReportData>('/reports/icd10-morbidity', { params });
        setIcd10(res.data);
      } else if (activeTab === 'audit' && isAdmin) {
        const res = await apiClient.get<AuditLogRow[]>('/reports/audit-logs', {
          params: { limit: 80 },
        });
        setAuditLogs(res.data);
      }
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setLoading(false);
    }
  }, [
    fromDate,
    toDate,
    activeTab,
    isAdmin,
    canViewRevenue,
    svcCategoryFilter,
    svcStatusFilter,
    rxSyncStatusFilter,
  ]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  async function handleExportExcel(kind: 'revenue' | 'service-orders' | 'national-prescriptions') {
    setExportingKey(kind);
    try {
      const endpoint = `/reports/export/${kind}`;
      const params: Record<string, string | undefined> = { from: fromDate, to: toDate };
      if (kind === 'service-orders') {
        if (svcCategoryFilter) params.category = svcCategoryFilter;
        if (svcStatusFilter) params.status = svcStatusFilter;
      } else if (kind === 'national-prescriptions') {
        if (rxSyncStatusFilter) params.syncStatus = rxSyncStatusFilter;
      }

      const res = await apiClient.get(endpoint, { params, responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const filename =
        kind === 'revenue'
          ? `Bao_Cao_Doanh_Thu_${fromDate}_${toDate}.xlsx`
          : kind === 'service-orders'
            ? `Bao_Cao_Chi_Dinh_Dich_Vu_${fromDate}_${toDate}.xlsx`
            : `Bao_Cao_Don_Thuoc_Quoc_Gia_${fromDate}_${toDate}.xlsx`;

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      notify('ok', `Đã xuất file Excel: ${filename}`);
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setExportingKey(null);
    }
  }

  async function handleRetryAllFailed() {
    try {
      const { data } = await apiClient.post<{ totalFound: number; requeuedCount: number }>(
        '/reports/national-sync-monitor/retry-all-failed',
      );
      notify(
        'ok',
        `Đã đẩy lại ${data.requeuedCount}/${data.totalFound} đơn thuốc FAILED vào hàng đợi BullMQ`,
      );
      void loadDashboardData();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleRetrySingle(prescriptionId: string) {
    try {
      await apiClient.post(`/prescriptions/${prescriptionId}/retry-sync`);
      notify('ok', 'Đã xếp đơn thuốc vào BullMQ để đồng bộ lại với donthuocquocgia.vn');
      void loadDashboardData();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  const maxDailyRevenue = Math.max(1, ...(revenue?.dailyTrend.map((d) => d.totalAmount) || [1]));
  const totalRev = Math.max(1, overview?.revenue.totalRevenue ?? 0);

  return (
    <AppShell
      title={t.reports.pageTitle}
      allowedRoles={['ADMIN']}
    >
      {/* Top Date Range & Presets Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[#164E63]">{t.reports.periodLabel}</span>
          {[
            { id: 'today', label: t.common.today },
            { id: '7d', label: t.common.days7 },
            { id: 'month', label: t.common.thisMonth },
            { id: 'year', label: t.common.thisYear },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id as 'today' | '7d' | 'month' | 'year')}
              className="rounded-lg border border-[#DCEBF0] bg-[#F7FBFD] px-2.5 py-1.5 font-semibold text-[#164E63] transition hover:border-[#0891B2] hover:bg-[#ECFEFF]"
            >
              {p.label}
            </button>
          ))}
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-[#CBE4EC] bg-[#FBFDFE] px-2.5 py-1.5 tabular-nums"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-[#CBE4EC] bg-[#FBFDFE] px-2.5 py-1.5 tabular-nums"
          />
        </div>

        <button
          type="button"
          onClick={() => void loadDashboardData()}
          className="flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />{' '}
          {t.common.updateMetrics}
        </button>
      </div>

      {/* Executive KPI Cards */}
      <div className="mb-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#CBE4EC] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#164E63]">
            <span>{t.reports.kpiRevenue}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFEFF] text-[#0E7490]">
              <Banknote className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#0E7490] tabular-nums">
            {(overview?.revenue.totalRevenue ?? 0).toLocaleString('vi-VN')} đ
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            {overview?.revenue.paidInvoiceCount ?? 0} phiếu • Viện phí:{' '}
            {(overview?.revenue.clinicRevenue ?? 0).toLocaleString('vi-VN')}đ • Kính thuốc:{' '}
            {(overview?.revenue.opticalTotalRevenue ?? 0).toLocaleString('vi-VN')}đ (
            {overview?.optical?.totalPrescriptions ?? 0} đơn) • Nhà thuốc:{' '}
            {(overview?.revenue.pharmacyRetailRevenue ?? 0).toLocaleString('vi-VN')}đ
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-sky-900">
            <span>{t.reports.kpiVisits}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#0F172A] tabular-nums">
            {overview?.visits.total ?? 0} {t.reception.visitsUnit}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            Hoàn tất: <strong>{overview?.visits.completed ?? 0}</strong> • Đang khám:{' '}
            <strong>{overview?.visits.inProgress ?? 0}</strong> • Hủy:{' '}
            <strong>{overview?.visits.cancelled ?? 0}</strong>
          </div>
        </div>

        <div className="rounded-2xl border border-teal-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-teal-900">
            <span>{t.reports.kpiOrders}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-teal-800 tabular-nums">
            {overview?.serviceOrders.total ?? 0}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            Đã thu: <strong>{overview?.serviceOrders.paidCount ?? 0}</strong> • Đã trả KQ:{' '}
            <strong>{overview?.serviceOrders.completedCount ?? 0}</strong> •{' '}
            {(overview?.serviceOrders.totalAmount ?? 0).toLocaleString('vi-VN')}đ
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>{t.reports.kpiNationalRx}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums">
            {overview?.nationalSync.SUCCESS ?? 0}/{overview?.nationalSync.totalPrescriptions ?? 0}{' '}
            <span className="text-sm font-bold">
              ({overview?.nationalSync.syncSuccessRate ?? 100}%)
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            Đang chờ: <strong>{overview?.nationalSync.PENDING ?? 0}</strong> • Lỗi:{' '}
            <strong className="text-rose-600">{overview?.nationalSync.FAILED ?? 0}</strong> • Hủy:{' '}
            <strong>{overview?.nationalSync.CANCELLED ?? 0}</strong>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-[#DCEBF0] pb-3">
        {[
          {
            id: 'overview' as ReportTab,
            label: t.reports.tabOverview,
            icon: LayoutDashboard,
            show: true,
          },
          {
            id: 'revenue' as ReportTab,
            label: t.reports.tabRevenue,
            icon: BarChart3,
            show: canViewRevenue,
          },
          {
            id: 'service-orders' as ReportTab,
            label: t.reports.tabOrders,
            icon: FlaskConical,
            show: true,
          },
          {
            id: 'national-rx' as ReportTab,
            label: t.reports.tabNationalRx,
            icon: CloudUpload,
            show: true,
          },
          {
            id: 'icd10' as ReportTab,
            label: t.reports.tabIcd10,
            icon: Activity,
            show: true,
          },
          {
            id: 'audit' as ReportTab,
            label: t.reports.tabAudit,
            icon: ShieldCheck,
            show: isAdmin,
          },
        ]
          .filter((t) => t.show)
          .map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  activeTab === t.id
                    ? 'bg-[#0E7490] text-white shadow-xs'
                    : 'border border-[#DCEBF0] bg-white text-slate-600 hover:border-[#0891B2]/60 hover:bg-[#ECFEFF] hover:text-[#164E63]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: DASHBOARD TỔNG QUAN                                        */}
      {/* ================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Export Center */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-teal-700" />
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Trung tâm Xuất Báo cáo Excel (.xlsx) nhanh
                  </div>
                  <div className="text-xs text-slate-600">
                    Kỳ dữ liệu: <strong>{fromDate}</strong> → <strong>{toDate}</strong> (đầy đủ
                    sheet tổng hợp & bảng chi tiết)
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {canViewRevenue && (
                  <button
                    type="button"
                    disabled={exportingKey === 'revenue'}
                    onClick={() => void handleExportExcel('revenue')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {exportingKey === 'revenue' ? 'Đang xuất...' : 'Xuất BC Doanh thu'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={exportingKey === 'service-orders'}
                  onClick={() => void handleExportExcel('service-orders')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#155E75] disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingKey === 'service-orders' ? 'Đang xuất...' : 'Xuất BC Chỉ định DV'}
                </button>
                <button
                  type="button"
                  disabled={exportingKey === 'national-prescriptions'}
                  onClick={() => void handleExportExcel('national-prescriptions')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingKey === 'national-prescriptions'
                    ? 'Đang xuất...'
                    : 'Xuất BC Đơn đẩy Cổng QG'}
                </button>
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Daily Revenue Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Biểu đồ Doanh thu theo ngày ({fromDate} → {toDate})
                </h3>
                {canViewRevenue && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('revenue')}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Xem chi tiết →
                  </button>
                )}
              </div>
              {!revenue?.dailyTrend.length ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Chưa có dữ liệu doanh thu trong kỳ báo cáo này.
                </div>
              ) : (
                <div className="flex h-48 items-end gap-2 border-b border-slate-200 pb-2">
                  {revenue.dailyTrend.map((d) => {
                    const pct = Math.max(8, Math.round((d.totalAmount / maxDailyRevenue) * 100));
                    return (
                      <div key={d.date} className="group flex flex-1 flex-col items-center gap-1">
                        <div className="text-[10px] font-bold text-[#0E7490] tabular-nums">
                          {d.totalAmount >= 1_000_000
                            ? `${(d.totalAmount / 1_000_000).toFixed(1)}tr`
                            : `${Math.round(d.totalAmount / 1000)}k`}
                        </div>
                        <div
                          className="w-full max-w-12 rounded-t-md bg-[#0891B2] transition group-hover:bg-[#0E7490]"
                          style={{ height: `${pct}%` }}
                          title={`${d.date}: ${d.totalAmount.toLocaleString('vi-VN')} đ (${d.invoiceCount} phiếu)`}
                        />
                        <div className="text-[10px] text-slate-500">{d.date.slice(5)}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Revenue Mix */}
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">Cơ cấu Doanh thu & Thanh toán</h3>
              <div className="space-y-3 text-xs">
                {[
                  {
                    label: 'Viện phí Phòng khám (Khám/CLS/Đơn BS)',
                    value: overview?.revenue.clinicRevenue ?? 0,
                    color: 'bg-[#0E7490]',
                  },
                  {
                    label: 'Nhà thuốc Bán lẻ',
                    value: overview?.revenue.pharmacyRetailRevenue ?? 0,
                    color: 'bg-emerald-600',
                  },
                ].map((row) => {
                  const pct = Math.round((row.value / totalRev) * 100);
                  return (
                    <div key={row.label}>
                      <div className="mb-1 flex justify-between">
                        <span className="font-medium text-slate-700">{row.label}</span>
                        <span className="font-mono font-bold text-slate-900">
                          {row.value.toLocaleString('vi-VN')} đ ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 pt-3 text-xs">
                <div className="mb-2 font-semibold text-slate-600">Theo phương thức thanh toán</div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Tiền mặt', val: overview?.revenue.byPaymentMethod.CASH ?? 0 },
                    { label: 'VietQR', val: overview?.revenue.byPaymentMethod.VIETQR ?? 0 },
                    { label: 'Thẻ POS', val: overview?.revenue.byPaymentMethod.CARD ?? 0 },
                    { label: 'Chuyển khoản', val: overview?.revenue.byPaymentMethod.BANK_TRANSFER ?? 0 },
                  ].map((pm) => (
                    <div key={pm.label} className="rounded-lg bg-slate-50 p-2">
                      <div className="text-[11px] text-slate-500">{pm.label}</div>
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {pm.val.toLocaleString('vi-VN')} đ
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Executive Summary Tables: Top Services + Top ICD-10 + Gateway Doctors */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Top Ordered Services */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Top Dịch vụ Kỹ thuật được chỉ định
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('service-orders')}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Xem báo cáo chỉ định →
                </button>
              </div>
              {!serviceOrders?.byService.length ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Chưa có chỉ định dịch vụ trong kỳ.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {serviceOrders.byService.slice(0, 6).map((s) => (
                    <div key={s.serviceCode} className="flex items-center justify-between py-2">
                      <div>
                        <div className="font-semibold text-slate-900">{s.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.serviceCode}
                          {s.nationalServiceCode ? ` · BYT: ${s.nationalServiceCode}` : ''} ·{' '}
                          {s.completedCount}/{s.orderCount} đã trả KQ
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-[#0E7490] tabular-nums">{s.orderCount} lượt</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {s.totalAmount.toLocaleString('vi-VN')} đ
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* National Rx Gateway by Doctor + Top ICD-10 */}
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Đẩy đơn lên donthuocquocgia.vn theo Bác sĩ
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('national-rx')}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Xem báo cáo đơn QG →
                  </button>
                </div>
                {!nationalRx?.byDoctor.length ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    Chưa có đơn thuốc phát sinh trong kỳ.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {nationalRx.byDoctor.map((d) => (
                      <div key={d.doctorId} className="flex items-center justify-between py-2">
                        <div>
                          <div className="font-semibold text-slate-900">{d.fullName}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {d.maLienThongBacSi}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-emerald-700">
                            {d.success}/{d.total} đơn ({d.successRate}%)
                          </span>
                          {d.failed > 0 && (
                            <div className="text-[11px] font-semibold text-rose-600">
                              {d.failed} lỗi
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 text-sm font-bold text-slate-900">Top Mặt bệnh ICD-10</h3>
                {!icd10?.items.length ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    Chưa có lượt khám hoàn tất có mã ICD-10 trong kỳ.
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    {icd10.items.slice(0, 5).map((item) => (
                      <div key={item.code} className="flex items-center justify-between gap-2">
                        <div className="truncate">
                          <span className="mr-2 font-mono font-bold text-teal-700">
                            {item.code}
                          </span>
                          <span className="text-slate-700">{item.name}</span>
                        </div>
                        <span className="shrink-0 font-bold text-slate-900">
                          {item.totalCases} ca ({item.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: BÁO CÁO DOANH THU (XEM & XUẤT EXCEL)                       */}
      {/* ================================================================= */}
      {activeTab === 'revenue' && canViewRevenue && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-sm font-bold text-slate-900">
              Báo cáo Doanh thu chi tiết ({fromDate} → {toDate}) —{' '}
              <span className="text-teal-700">
                {(revenue?.summary.totalRevenue ?? 0).toLocaleString('vi-VN')} đ
              </span>{' '}
              ({revenue?.summary.invoiceCount ?? 0} phiếu thu)
            </div>
            <button
              type="button"
              disabled={exportingKey === 'revenue'}
              onClick={() => void handleExportExcel('revenue')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {exportingKey === 'revenue' ? 'Đang xuất Excel...' : 'Xuất Excel Báo cáo Doanh thu (.xlsx)'}
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* By Cashier */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
                Doanh thu theo Nhân viên Thu ngân
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Thu ngân</th>
                    <th className="px-4 py-2.5 text-right">Số phiếu</th>
                    <th className="px-4 py-2.5 text-right">Tiền mặt</th>
                    <th className="px-4 py-2.5 text-right">VietQR</th>
                    <th className="px-4 py-2.5 text-right">Tổng thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!revenue?.byCashier.length ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        Chưa có dữ liệu.
                      </td>
                    </tr>
                  ) : (
                    revenue.byCashier.map((c) => (
                      <tr key={c.cashierId}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{c.fullName}</td>
                        <td className="px-4 py-2.5 text-right">{c.invoiceCount}</td>
                        <td className="px-4 py-2.5 text-right">
                          {c.cashAmount.toLocaleString('vi-VN')}đ
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {c.vietqrAmount.toLocaleString('vi-VN')}đ
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-teal-700">
                          {c.totalAmount.toLocaleString('vi-VN')}đ
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* By Service */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
                Doanh thu theo Dịch vụ / Nhà thuốc bán lẻ
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Dịch vụ / Nguồn thu</th>
                    <th className="px-4 py-2.5 text-right">SL</th>
                    <th className="px-4 py-2.5 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!revenue?.byService.length ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-slate-400">
                        Chưa có dữ liệu.
                      </td>
                    </tr>
                  ) : (
                    revenue.byService.map((s) => (
                      <tr key={s.key}>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{s.name}</div>
                          <div className="text-[11px] text-slate-400">{s.category}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right">{s.quantity}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-teal-700">
                          {s.totalAmount.toLocaleString('vi-VN')}đ
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detailed Invoices Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
              Bảng kê chi tiết Phiếu thu đã thanh toán ({revenue?.invoices.length ?? 0})
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Mã phiếu / Thời gian</th>
                  <th className="px-4 py-2.5">Nguồn thu</th>
                  <th className="px-4 py-2.5">Bệnh nhân / Khách hàng</th>
                  <th className="px-4 py-2.5">Thu ngân</th>
                  <th className="px-4 py-2.5">Phương thức</th>
                  <th className="px-4 py-2.5 text-right">Thực thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!revenue?.invoices.length ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Không có phiếu thu nào trong kỳ báo cáo.
                    </td>
                  </tr>
                ) : (
                  revenue.invoices.slice(0, 100).map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-bold text-slate-900">{inv.invoiceCode}</div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(inv.paidAt).toLocaleString('vi-VN')}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">{inv.source}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{inv.customerName}</div>
                        <div className="text-[11px] text-slate-500">{inv.customerPhone || inv.visitCode}</div>
                      </td>
                      <td className="px-4 py-2.5">{inv.cashierName}</td>
                      <td className="px-4 py-2.5 font-semibold">{inv.paymentMethod}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-teal-700">
                        {inv.totalAmount.toLocaleString('vi-VN')} đ
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: BÁO CÁO CHỈ ĐỊNH DỊCH VỤ (XEM & XUẤT EXCEL)                */}
      {/* ================================================================= */}
      {activeTab === 'service-orders' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-sm font-bold text-slate-900">Báo cáo Chỉ định Dịch vụ</span>
              <select
                value={svcCategoryFilter}
                onChange={(e) => setSvcCategoryFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              >
                <option value="">Tất cả nhóm dịch vụ</option>
                <option value="EXAMINATION">Công khám (EXAMINATION)</option>
                <option value="LAB">Xét nghiệm (LAB)</option>
                <option value="IMAGING">CĐHA (IMAGING)</option>
                <option value="PROCEDURE">Thủ thuật (PROCEDURE)</option>
                <option value="OTHER">Khác</option>
              </select>
              <select
                value={svcStatusFilter}
                onChange={(e) => setSvcStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="ORDERED">Mới chỉ định (ORDERED)</option>
                <option value="IN_PROGRESS">Đang thực hiện (IN_PROGRESS)</option>
                <option value="COMPLETED">Đã trả kết quả (COMPLETED)</option>
                <option value="CANCELLED">Đã hủy (CANCELLED)</option>
              </select>
            </div>
            <button
              type="button"
              disabled={exportingKey === 'service-orders'}
              onClick={() => void handleExportExcel('service-orders')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#155E75] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {exportingKey === 'service-orders'
                ? 'Đang xuất Excel...'
                : 'Xuất Excel Báo cáo Chỉ định Dịch vụ (.xlsx)'}
            </button>
          </div>

          {/* Service Orders KPIs */}
          {serviceOrders && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <div className="text-slate-500">Tổng lượt chỉ định</div>
                <div className="mt-1 text-xl font-extrabold text-slate-900">
                  {serviceOrders.summary.totalOrders}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-xs">
                <div className="text-emerald-700">Đã thanh toán</div>
                <div className="mt-1 text-xl font-extrabold text-emerald-700">
                  {serviceOrders.summary.paidCount}
                </div>
              </div>
              <div className="rounded-xl border border-teal-200 bg-white p-3.5 text-xs">
                <div className="text-teal-700">Đã trả kết quả</div>
                <div className="mt-1 text-xl font-extrabold text-teal-700">
                  {serviceOrders.summary.completedCount}
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white p-3.5 text-xs">
                <div className="text-amber-700">Chưa thanh toán</div>
                <div className="mt-1 text-xl font-extrabold text-amber-700">
                  {serviceOrders.summary.unpaidCount}
                </div>
              </div>
              <div className="rounded-xl border border-[#CBE4EC] bg-white p-3.5 text-xs">
                <div className="text-[#164E63]">Tổng giá trị CĐ</div>
                <div className="mt-1 text-xl font-extrabold text-[#0E7490] tabular-nums">
                  {serviceOrders.summary.totalAmount.toLocaleString('vi-VN')} đ
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* By Service */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
                Tổng hợp theo Dịch vụ Kỹ thuật
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Dịch vụ / Mã BYT</th>
                    <th className="px-4 py-2.5 text-right">Lượt CĐ</th>
                    <th className="px-4 py-2.5 text-right">Đã thu / KQ</th>
                    <th className="px-4 py-2.5 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!serviceOrders?.byService.length ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                        Chưa có chỉ định nào.
                      </td>
                    </tr>
                  ) : (
                    serviceOrders.byService.map((s) => (
                      <tr key={s.serviceCode}>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{s.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {s.serviceCode}
                            {s.nationalServiceCode ? ` · BYT: ${s.nationalServiceCode}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold">{s.orderCount}</td>
                        <td className="px-4 py-2.5 text-right">
                          {s.paidCount} / {s.completedCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-[#0E7490] tabular-nums">
                          {s.totalAmount.toLocaleString('vi-VN')}đ
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* By Ordering Doctor */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
                Tổng hợp theo Bác sĩ / Người chỉ định
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Người chỉ định</th>
                    <th className="px-4 py-2.5 text-right">Lượt CĐ</th>
                    <th className="px-4 py-2.5 text-right">Đã trả KQ</th>
                    <th className="px-4 py-2.5 text-right">Tổng giá trị</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!serviceOrders?.byDoctor.length ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                        Chưa có dữ liệu.
                      </td>
                    </tr>
                  ) : (
                    serviceOrders.byDoctor.map((d) => (
                      <tr key={d.userId}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {d.fullName}
                          <div className="font-mono text-[11px] font-normal text-slate-400">
                            {d.username}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold">{d.orderCount}</td>
                        <td className="px-4 py-2.5 text-right">{d.completedCount}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-[#0E7490] tabular-nums">
                          {d.totalAmount.toLocaleString('vi-VN')}đ
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detail Orders Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
              Danh sách chi tiết Chỉ định Dịch vụ ({serviceOrders?.items.length ?? 0})
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Mã CĐ / Thời gian</th>
                  <th className="px-4 py-2.5">Bệnh nhân</th>
                  <th className="px-4 py-2.5">Dịch vụ / Phòng</th>
                  <th className="px-4 py-2.5">Người chỉ định</th>
                  <th className="px-4 py-2.5">Thanh toán & Trạng thái</th>
                  <th className="px-4 py-2.5 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!serviceOrders?.items.length ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Không có chỉ định dịch vụ nào trong kỳ báo cáo.
                    </td>
                  </tr>
                ) : (
                  serviceOrders.items.slice(0, 100).map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-bold text-slate-900">{o.orderCode}</div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(o.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{o.patientName}</div>
                        <div className="text-[11px] text-slate-500">
                          {o.visitCode} · {o.patientPhone}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{o.serviceName}</div>
                        <div className="text-[11px] text-slate-500">{o.roomName || o.category}</div>
                      </td>
                      <td className="px-4 py-2.5">{o.orderedByName}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              o.isPaid
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {o.isPaid ? 'Đã thu' : 'Chưa thu'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${ORDER_STATUS_BADGE[o.status]}`}
                          >
                            {o.status}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                        {o.totalPrice.toLocaleString('vi-VN')} đ
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: BÁO CÁO LƯỢT ĐƠN ĐÃ ĐẨY LÊN CỔNG QUỐC GIA (XEM & XUẤT)    */}
      {/* ================================================================= */}
      {activeTab === 'national-rx' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-sm font-bold text-slate-900">
                Báo cáo Lượt Đơn đã đẩy lên donthuocquocgia.vn
              </span>
              <select
                value={rxSyncStatusFilter}
                onChange={(e) => setRxSyncStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              >
                <option value="">Tất cả trạng thái cổng BYT</option>
                <option value="SUCCESS">SUCCESS (Đẩy thành công)</option>
                <option value="PENDING">PENDING (Đang chờ đẩy)</option>
                <option value="FAILED">FAILED (Lỗi cần xử lý)</option>
                <option value="CANCELLED">CANCELLED (Đã hủy)</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              {isAdmin && (nationalRx?.summary.FAILED ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => void handleRetryAllFailed()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Đẩy lại tất cả đơn FAILED
                </button>
              )}
              <button
                type="button"
                disabled={exportingKey === 'national-prescriptions'}
                onClick={() => void handleExportExcel('national-prescriptions')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {exportingKey === 'national-prescriptions'
                  ? 'Đang xuất Excel...'
                  : 'Xuất Excel Báo cáo Đơn đẩy Cổng QG (.xlsx)'}
              </button>
            </div>
          </div>

          {/* Summary Strip */}
          {nationalRx && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <div className="text-slate-500">Tổng lượt đơn trong kỳ</div>
                <div className="mt-1 text-xl font-extrabold text-slate-900">
                  {nationalRx.summary.totalPrescriptions}
                </div>
                <div className="text-[11px] text-slate-400">
                  c: {nationalRx.summary.byType.c || 0} · h: {nationalRx.summary.byType.h || 0} · n:{' '}
                  {nationalRx.summary.byType.n || 0}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-xs">
                <div className="text-emerald-700">Đẩy thành công (SUCCESS)</div>
                <div className="mt-1 text-xl font-extrabold text-emerald-700">
                  {nationalRx.summary.SUCCESS} ({nationalRx.summary.syncSuccessRate}%)
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white p-3.5 text-xs">
                <div className="text-amber-700">Đang chờ (PENDING)</div>
                <div className="mt-1 text-xl font-extrabold text-amber-700">
                  {nationalRx.summary.PENDING}
                </div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-white p-3.5 text-xs">
                <div className="text-rose-700">Lỗi đồng bộ (FAILED)</div>
                <div className="mt-1 text-xl font-extrabold text-rose-700">
                  {nationalRx.summary.FAILED}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <div className="text-slate-500">Đã hủy cổng (CANCELLED)</div>
                <div className="mt-1 text-xl font-extrabold text-slate-700">
                  {nationalRx.summary.CANCELLED}
                </div>
              </div>
            </div>
          )}

          {/* By Doctor */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
              Thống kê Lượt đẩy đơn theo Bác sĩ
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Bác sĩ kê đơn</th>
                  <th className="px-4 py-2.5">Mã liên thông BYT</th>
                  <th className="px-4 py-2.5 text-right">Tổng đơn</th>
                  <th className="px-4 py-2.5 text-right">SUCCESS</th>
                  <th className="px-4 py-2.5 text-right">PENDING / FAILED</th>
                  <th className="px-4 py-2.5 text-right">Tỷ lệ thành công</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!nationalRx?.byDoctor.length ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                      Chưa có đơn thuốc trong kỳ.
                    </td>
                  </tr>
                ) : (
                  nationalRx.byDoctor.map((d) => (
                    <tr key={d.doctorId}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{d.fullName}</td>
                      <td className="px-4 py-2.5 font-mono text-teal-700">{d.maLienThongBacSi}</td>
                      <td className="px-4 py-2.5 text-right font-bold">{d.total}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                        {d.success}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {d.pending} / <span className="text-rose-600">{d.failed}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-teal-700">
                        {d.successRate}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Detail Prescriptions Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
              Chi tiết Lượt đơn thuốc đẩy lên Cổng Quốc gia ({nationalRx?.items.length ?? 0})
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Mã đơn QG (14 ký tự)</th>
                  <th className="px-4 py-2.5">Bệnh nhân & Bác sĩ</th>
                  <th className="px-4 py-2.5">Trạng thái cổng BYT</th>
                  <th className="px-4 py-2.5">HTTP / Retry / Thời gian đẩy</th>
                  <th className="px-4 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!nationalRx?.items.length ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Không có đơn thuốc nào trong kỳ báo cáo.
                    </td>
                  </tr>
                ) : (
                  nationalRx.items.map((rx) => (
                    <tr key={rx.id} className="align-top">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-teal-700">
                          {rx.nationalPrescriptionCode}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Loại {rx.prescriptionType} · {rx.medicineCount} thuốc ·{' '}
                          {new Date(rx.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{rx.patientName}</div>
                        <div className="text-[11px] text-slate-500">
                          BS: {rx.doctorName} ({rx.maLienThongBacSi})
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${SYNC_BADGE[rx.syncStatus]}`}
                        >
                          {rx.syncStatus}
                        </span>
                        {rx.errorMessage && (
                          <div className="mt-1 max-w-xs text-[11px] text-rose-600">
                            {rx.errorMessage}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div>
                          HTTP: <strong>{rx.httpStatus ?? '—'}</strong> · Retry:{' '}
                          <strong>{rx.retryCount}</strong>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {rx.lastSyncedAt
                            ? new Date(rx.lastSyncedAt).toLocaleString('vi-VN')
                            : 'Chưa đồng bộ'}
                        </div>
                        {expandedRxId === rx.id && (
                          <pre className="mt-2 max-h-48 max-w-md overflow-auto rounded-lg bg-slate-900 p-2.5 text-[10px] text-emerald-300">
                            {JSON.stringify(
                              {
                                requestPayload: rx.requestPayload,
                                responsePayload: rx.responsePayload,
                              },
                              null,
                              2,
                            )}
                          </pre>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRxId(expandedRxId === rx.id ? null : rx.id)
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Code2 className="h-3 w-3" /> JSON
                          </button>
                          {rx.status === 'ACTIVE' && rx.syncStatus !== 'SUCCESS' && (
                            <button
                              type="button"
                              onClick={() => void handleRetrySingle(rx.id)}
                              className="inline-flex items-center gap-1 rounded bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                            >
                              <RotateCcw className="h-3 w-3" /> Retry
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: ICD-10 MORBIDITY                                           */}
      {/* ================================================================= */}
      {activeTab === 'icd10' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
            Thống kê Top Mặt bệnh ICD-10 (PostgreSQL JSONB Analytics) — Tổng{' '}
            {icd10?.totalDiagnosisMentions ?? 0} lượt chẩn đoán
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="w-28 px-4 py-3">Mã ICD-10</th>
                <th className="px-4 py-3">Tên mặt bệnh</th>
                <th className="px-4 py-3 text-right">Bệnh chính</th>
                <th className="px-4 py-3 text-right">Bệnh kèm</th>
                <th className="px-3 py-3 text-right text-sky-700">Mắt phải</th>
                <th className="px-3 py-3 text-right text-violet-700">Mắt trái</th>
                <th className="px-3 py-3 text-right text-emerald-700">2 mắt</th>
                <th className="px-4 py-3 text-right">Tổng ca</th>
                <th className="w-40 px-4 py-3">Tỷ trọng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {!icd10?.items.length ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    Chưa có lượt khám hoàn tất có mã chẩn đoán ICD-10 trong kỳ.
                  </td>
                </tr>
              ) : (
                icd10.items.map((row) => (
                  <tr key={row.code}>
                    <td className="px-4 py-3 font-mono font-bold text-teal-700">{row.code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{row.name}</td>
                    <td className="px-4 py-3 text-right">{row.primaryCases}</td>
                    <td className="px-4 py-3 text-right">{row.secondaryCases}</td>
                    <td className="px-3 py-3 text-right font-mono text-sky-700">
                      {row.odCases ?? 0}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-violet-700">
                      {row.osCases ?? 0}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-emerald-700">
                      {row.ouCases ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">{row.totalCases}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full bg-teal-600"
                            style={{ width: `${Math.min(100, row.percentage)}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono">{row.percentage}%</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: AUDIT LOGS (ADMIN ONLY)                                    */}
      {/* ================================================================= */}
      {activeTab === 'audit' && isAdmin && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 uppercase">
            Nhật ký Kiểm toán Hệ thống (Audit Logs — 80 thao tác gần nhất)
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Thời gian</th>
                <th className="px-4 py-2.5">Người thực hiện</th>
                <th className="px-4 py-2.5">Hành động</th>
                <th className="px-4 py-2.5">Đối tượng</th>
                <th className="px-4 py-2.5">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-500">
                    {new Date(log.createdAt).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">
                      {log.user?.fullName || 'SYSTEM'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {log.user?.username || '—'} ({log.user?.role || 'WEBHOOK'})
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-teal-800">{log.action}</td>
                  <td className="px-4 py-2.5">
                    {log.entityType}
                    <div className="font-mono text-[10px] text-slate-400">
                      {log.entityId.slice(0, 14)}
                    </div>
                  </td>
                  <td className="max-w-xs truncate px-4 py-2.5 font-mono text-[11px] text-slate-600">
                    {log.newValues ? JSON.stringify(log.newValues) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
