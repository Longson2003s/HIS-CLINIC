'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Banknote,
  BarChart3,
  CheckCircle2,
  Code2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { apiClient } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import { NationalSyncStatus } from '@/types/his.types';

type ReportTab = 'revenue' | 'icd10' | 'sync' | 'audit';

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
    paidInvoiceCount: number;
    voidPendingCount: number;
    voidedCount: number;
    byPaymentMethod: Record<string, number>;
    byInvoiceType: Record<string, number>;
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
  dailyTrend: { date: string; totalAmount: number; invoiceCount: number }[];
}

interface Icd10ReportData {
  totalDiagnosisMentions: number;
  items: {
    code: string;
    name: string;
    totalCases: number;
    primaryCases: number;
    secondaryCases: number;
    percentage: number;
  }[];
}

interface SyncLogRow {
  id: string;
  action: string;
  syncStatus: NationalSyncStatus;
  retryCount: number;
  httpStatus?: number | null;
  errorMessage?: string | null;
  requestPayload: Record<string, unknown>;
  responsePayload?: Record<string, unknown> | null;
  lastSyncedAt?: string | null;
  nextRetryAt?: string | null;
  createdAt: string;
  prescription: {
    id: string;
    nationalPrescriptionCode: string;
    prescriptionType: string;
    status: string;
    syncStatus: NationalSyncStatus;
    patient: { patientCode: string; fullName: string; phone: string };
    doctor: { fullName: string; maLienThongBacSi: string };
  };
}

interface SyncMonitorData {
  summary: Record<NationalSyncStatus, number>;
  logs: SyncLogRow[];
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

function getDefaultDates() {
  const to = new Date();
  const from = new Date(to.getTime() - 6 * 86400_000);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

const SYNC_BADGE: Record<NationalSyncStatus, string> = {
  SUCCESS: 'bg-emerald-100 text-emerald-800',
  PENDING: 'bg-amber-100 text-amber-800',
  FAILED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-200 text-slate-600',
};

export default function ReportsDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'ADMIN';

  const defaults = getDefaultDates();
  const [fromDate, setFromDate] = useState(defaults.from);
  const [toDate, setToDate] = useState(defaults.to);
  const [activeTab, setActiveTab] = useState<ReportTab>('revenue');

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [revenue, setRevenue] = useState<RevenueReportData | null>(null);
  const [icd10, setIcd10] = useState<Icd10ReportData | null>(null);
  const [syncMonitor, setSyncMonitor] = useState<SyncMonitorData | null>(null);
  const [syncStatusFilter, setSyncStatusFilter] = useState<NationalSyncStatus | ''>('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const loadOverviewAndTab = useCallback(async () => {
    try {
      const params = { from: fromDate, to: toDate };
      const overviewRes = await apiClient.get<OverviewData>('/reports/overview', { params });
      setOverview(overviewRes.data);

      if (activeTab === 'revenue') {
        const res = await apiClient.get<RevenueReportData>('/reports/revenue', { params });
        setRevenue(res.data);
      } else if (activeTab === 'icd10') {
        const res = await apiClient.get<Icd10ReportData>('/reports/icd10-morbidity', { params });
        setIcd10(res.data);
      } else if (activeTab === 'sync' && isAdmin) {
        const res = await apiClient.get<SyncMonitorData>('/reports/national-sync-monitor', {
          params: { syncStatus: syncStatusFilter || undefined },
        });
        setSyncMonitor(res.data);
      } else if (activeTab === 'audit' && isAdmin) {
        const res = await apiClient.get<AuditLogRow[]>('/reports/audit-logs', {
          params: { limit: 60 },
        });
        setAuditLogs(res.data);
      }
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [fromDate, toDate, activeTab, isAdmin, syncStatusFilter]);

  useEffect(() => {
    void loadOverviewAndTab();
  }, [loadOverviewAndTab]);

  async function handleRetryAllFailed() {
    try {
      const { data } = await apiClient.post<{ totalFound: number; requeuedCount: number }>(
        '/reports/national-sync-monitor/retry-all-failed',
      );
      notify(
        'ok',
        `Đã đẩy lại ${data.requeuedCount}/${data.totalFound} đơn thuốc FAILED vào hàng đợi BullMQ`,
      );
      void loadOverviewAndTab();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleRetrySingle(prescriptionId: string) {
    try {
      await apiClient.post(`/prescriptions/${prescriptionId}/retry-sync`);
      notify('ok', 'Đã xếp đơn thuốc vào BullMQ để đồng bộ lại với donthuocquocgia.vn');
      void loadOverviewAndTab();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  const maxDailyRevenue = Math.max(
    1,
    ...(revenue?.dailyTrend.map((d) => d.totalAmount) || [1]),
  );

  return (
    <AppShell
      title="Dashboard Báo cáo Quản trị & Giám sát Liên thông BYT"
      allowedRoles={['ADMIN', 'CASHIER']}
    >
      {/* Date Filter Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold text-slate-700">Kỳ báo cáo:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5"
          />
        </div>
        <button
          type="button"
          onClick={() => void loadOverviewAndTab()}
          className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Cập nhật số liệu
        </button>
      </div>

      {notice && (
        <div
          className={`mb-4 rounded-lg border px-4 py-3 text-sm font-medium ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Executive KPI Cards */}
      <div className="mb-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>DOANH THU THỰC THU</span>
            <Banknote className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-teal-700">
            {(overview?.revenue.totalRevenue ?? 0).toLocaleString('vi-VN')} đ
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {overview?.revenue.paidInvoiceCount ?? 0} phiếu • Tiền mặt:{' '}
            {(overview?.revenue.byPaymentMethod.CASH ?? 0).toLocaleString('vi-VN')}đ • VietQR:{' '}
            {(overview?.revenue.byPaymentMethod.VIETQR ?? 0).toLocaleString('vi-VN')}đ
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>LƯỢT KHÁM NGOẠI TRÚ</span>
            <Users className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {overview?.visits.total ?? 0} lượt
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Hoàn tất: <strong>{overview?.visits.completed ?? 0}</strong> • Đang xử lý:{' '}
            <strong>{overview?.visits.inProgress ?? 0}</strong> • Hủy:{' '}
            <strong>{overview?.visits.cancelled ?? 0}</strong>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>LIÊN THÔNG DONTHUOCQUOCGIA.VN</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">
            {overview?.nationalSync.syncSuccessRate ?? 100}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            SUCCESS: <strong>{overview?.nationalSync.SUCCESS ?? 0}</strong> • PENDING:{' '}
            <strong>{overview?.nationalSync.PENDING ?? 0}</strong> • FAILED:{' '}
            <strong className="text-rose-600">{overview?.nationalSync.FAILED ?? 0}</strong>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>KIỂM SOÁT HỦY PHIẾU THU</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700">
            {overview?.revenue.voidPendingCount ?? 0} chờ duyệt
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Đã duyệt hủy (VOIDED): <strong>{overview?.revenue.voidedCount ?? 0}</strong> • Giảm
            giá: {(overview?.revenue.totalDiscount ?? 0).toLocaleString('vi-VN')}đ
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'revenue' as ReportTab, label: 'Doanh thu theo Ca & Dịch vụ', icon: BarChart3, show: true },
          { id: 'icd10' as ReportTab, label: 'Thống kê Mặt bệnh ICD-10', icon: Activity, show: true },
          { id: 'sync' as ReportTab, label: 'Giám sát Đẩy đơn BYT', icon: RefreshCw, show: isAdmin },
          { id: 'audit' as ReportTab, label: 'Nhật ký Audit Log', icon: ShieldCheck, show: isAdmin },
        ]
          .filter((t) => t.show)
          .map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  activeTab === t.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
      </div>

      {/* TAB 1: REVENUE */}
      {activeTab === 'revenue' && (
        <div className="space-y-6">
          {/* Daily Trend Bar Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-sm font-bold text-slate-900">Biểu đồ Doanh thu theo Ngày</h2>
            {!revenue?.dailyTrend.length ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Chưa có dữ liệu thanh toán trong khoảng thời gian đã chọn.
              </div>
            ) : (
              <div className="flex h-48 items-end gap-3 overflow-x-auto pb-2">
                {revenue.dailyTrend.map((day) => {
                  const pct = Math.max(8, Math.round((day.totalAmount / maxDailyRevenue) * 100));
                  return (
                    <div key={day.date} className="flex min-w-20 flex-1 flex-col items-center gap-1">
                      <div className="text-[11px] font-bold text-teal-800">
                        {(day.totalAmount / 1000).toLocaleString('vi-VN')}k
                      </div>
                      <div className="flex h-32 w-full items-end justify-center">
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-10 rounded-t-lg bg-teal-600 transition-all"
                          title={`${day.date}: ${day.totalAmount.toLocaleString('vi-VN')}đ (${day.invoiceCount} phiếu)`}
                        />
                      </div>
                      <div className="font-mono text-[11px] text-slate-600">
                        {day.date.slice(5)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* By Cashier */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">
                Doanh thu theo Ca / Thu ngân
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Thu ngân</th>
                    <th className="px-3 py-2.5 text-right">Phiếu</th>
                    <th className="px-3 py-2.5 text-right">Tiền mặt</th>
                    <th className="px-3 py-2.5 text-right">VietQR</th>
                    <th className="px-4 py-2.5 text-right">Tổng thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!revenue?.byCashier.length ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        Chưa có dữ liệu.
                      </td>
                    </tr>
                  ) : (
                    revenue.byCashier.map((c) => (
                      <tr key={c.cashierId}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{c.fullName}</td>
                        <td className="px-3 py-2.5 text-right">{c.invoiceCount}</td>
                        <td className="px-3 py-2.5 text-right">
                          {c.cashAmount.toLocaleString('vi-VN')}đ
                        </td>
                        <td className="px-3 py-2.5 text-right">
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
              <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">
                Doanh thu theo Dịch vụ & Nhà thuốc
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Dịch vụ / Nhóm</th>
                    <th className="px-3 py-2.5 text-right">SL</th>
                    <th className="px-4 py-2.5 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!revenue?.byService.length ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                        Chưa có dữ liệu.
                      </td>
                    </tr>
                  ) : (
                    revenue.byService.map((s) => (
                      <tr key={s.key}>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{s.name}</div>
                          <div className="text-[10px] text-slate-500">{s.category}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right">{s.quantity}</td>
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
        </div>
      )}

      {/* TAB 2: ICD-10 MORBIDITY */}
      {activeTab === 'icd10' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              Top Mặt bệnh ICD-10 (Phân tích JSONB từ lượt khám hoàn tất)
            </h2>
            <span className="text-xs text-slate-500">
              Tổng lượt chẩn đoán: <strong>{icd10?.totalDiagnosisMentions ?? 0}</strong>
            </span>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="w-28 px-4 py-3">Mã ICD-10</th>
                <th className="px-4 py-3">Tên mặt bệnh</th>
                <th className="w-28 px-4 py-3 text-right">Bệnh chính</th>
                <th className="w-28 px-4 py-3 text-right">Bệnh kèm</th>
                <th className="w-48 px-4 py-3">Tỷ trọng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!icd10?.items.length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                    Chưa có lượt khám hoàn tất gắn mã ICD-10 trong khoảng thời gian này.
                  </td>
                </tr>
              ) : (
                icd10.items.map((item) => (
                  <tr key={item.code}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-teal-700">
                      {item.code}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                    <td className="px-4 py-3 text-right text-xs font-bold">{item.primaryCases}</td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600">
                      {item.secondaryCases}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${item.percentage}%` }}
                            className="h-full rounded-full bg-teal-600"
                          />
                        </div>
                        <span className="w-12 text-right font-mono text-xs font-semibold">
                          {item.percentage}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: NATIONAL SYNC MONITOR */}
      {activeTab === 'sync' && isAdmin && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600">Lọc trạng thái:</span>
              <select
                value={syncStatusFilter}
                onChange={(e) => setSyncStatusFilter(e.target.value as NationalSyncStatus | '')}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              >
                <option value="">Tất cả ({Object.values(syncMonitor?.summary || {}).reduce((a, b) => a + b, 0)})</option>
                <option value="SUCCESS">SUCCESS ({syncMonitor?.summary.SUCCESS ?? 0})</option>
                <option value="PENDING">PENDING ({syncMonitor?.summary.PENDING ?? 0})</option>
                <option value="FAILED">FAILED ({syncMonitor?.summary.FAILED ?? 0})</option>
                <option value="CANCELLED">CANCELLED ({syncMonitor?.summary.CANCELLED ?? 0})</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => void handleRetryAllFailed()}
              className="flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry tất cả đơn FAILED
            </button>
          </div>

          <div className="space-y-2.5">
            {!syncMonitor?.logs.length ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                Chưa có bản ghi log liên thông cổng đơn thuốc quốc gia.
              </div>
            ) : (
              syncMonitor.logs.map((log) => {
                const expanded = expandedLogId === log.id;
                return (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-teal-800">
                          {log.prescription.nationalPrescriptionCode}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          {log.action}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-bold ${SYNC_BADGE[log.syncStatus]}`}
                        >
                          {log.syncStatus}
                        </span>
                        <span className="text-slate-500">
                          Retry: <strong>{log.retryCount}</strong>
                          {log.httpStatus ? ` • HTTP ${log.httpStatus}` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedLogId(expanded ? null : log.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Code2 className="h-3.5 w-3.5" /> {expanded ? 'Ẩn JSONB' : 'Xem Payload'}
                        </button>
                        {log.prescription.status === 'ACTIVE' &&
                          log.prescription.syncStatus === 'FAILED' && (
                            <button
                              type="button"
                              onClick={() => void handleRetrySingle(log.prescription.id)}
                              className="rounded bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
                            >
                              Retry ngay
                            </button>
                          )}
                      </div>
                    </div>

                    <div className="mt-1.5 text-slate-600">
                      BN: <strong>{log.prescription.patient.fullName}</strong> • BS:{' '}
                      {log.prescription.doctor.fullName} ({log.prescription.doctor.maLienThongBacSi})
                      {log.lastSyncedAt && (
                        <> • Đồng bộ cuối: {new Date(log.lastSyncedAt).toLocaleString('vi-VN')}</>
                      )}
                    </div>

                    {log.errorMessage && (
                      <div className="mt-1.5 rounded bg-rose-50 px-2.5 py-1.5 font-medium text-rose-700">
                        Lỗi: {log.errorMessage}
                      </div>
                    )}

                    {expanded && (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <div>
                          <div className="mb-1 font-bold text-slate-700">Request Payload (JSONB)</div>
                          <pre className="max-h-60 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] text-emerald-300">
                            {JSON.stringify(log.requestPayload, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <div className="mb-1 font-bold text-slate-700">Response Payload (JSONB)</div>
                          <pre className="max-h-60 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] text-sky-300">
                            {JSON.stringify(log.responsePayload || {}, null, 2)}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT LOGS */}
      {activeTab === 'audit' && isAdmin && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-4 py-3">Người thực hiện</th>
                <th className="px-4 py-3">Hành động</th>
                <th className="px-4 py-3">Đối tượng</th>
                <th className="px-4 py-3">Chi tiết (JSONB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                    {new Date(a.createdAt).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">
                    {a.user ? `${a.user.fullName} (${a.user.role})` : 'SYSTEM / WEBHOOK'}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-teal-700">{a.action}</td>
                  <td className="px-4 py-2.5">
                    {a.entityType} <span className="font-mono text-slate-400">#{a.entityId.slice(0, 8)}</span>
                  </td>
                  <td className="max-w-xs truncate px-4 py-2.5 font-mono text-[11px] text-slate-600">
                    {a.newValues ? JSON.stringify(a.newValues) : '—'}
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
