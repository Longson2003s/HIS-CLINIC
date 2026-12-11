'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  CloudUpload,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { invalidateCache } from '@/lib/client-cache';
import { NationalSyncOverviewResponse, NationalSyncStatus } from '@/types/his.types';

interface Props {
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

const SYNC_BADGE: Record<NationalSyncStatus, string> = {
  SUCCESS: 'bg-emerald-100 text-emerald-800',
  PENDING: 'bg-amber-100 text-amber-800',
  FAILED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-200 text-slate-600',
};

const RX_TYPE_LABEL: Record<string, string> = {
  c: 'c (Cơ bản)',
  h: 'h (Hướng thần)',
  n: 'n (Gây nghiện)',
};

export function NationalRxSyncTab({ onNotify }: Props) {
  const [data, setData] = useState<NationalSyncOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [standardizing, setStandardizing] = useState(false);
  const [togglingMode, setTogglingMode] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [batchResult, setBatchResult] = useState<{
    totalChecked: number;
    queuedCount: number;
    syncedCount: number;
    nonCompliantCount: number;
    errorCount: number;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<NationalSyncOverviewResponse>(
        '/prescriptions/national-sync/overview',
        {
          params: {
            syncStatus: statusFilter || undefined,
            search: search.trim() || undefined,
            limit: 100,
          },
        },
      );
      setData(res.data);
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      onNotify('err', msg || 'Không thể tải danh sách liên thông đơn thuốc quốc gia');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleSyncAll() {
    setSyncingAll(true);
    try {
      const { data: res } = await apiClient.post('/prescriptions/national-sync/sync-all');
      setBatchResult(res);
      onNotify(
        'ok',
        `Đã xử lý ${res.totalChecked} đơn: đẩy hàng đợi ${res.queuedCount}, đồng bộ trực tiếp ${res.syncedCount}, không đạt chuẩn BYT ${res.nonCompliantCount}`,
      );
      setTimeout(() => void loadOverview(), 1000);
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      onNotify('err', msg || 'Liên thông hàng loạt thất bại');
    } finally {
      setSyncingAll(false);
    }
  }

  async function handleStandardizeCodes() {
    setStandardizing(true);
    try {
      const { data: res } = await apiClient.post<{
        targetMaCskcb: string;
        updatedCount: number;
      }>('/prescriptions/national-sync/standardize-codes');
      onNotify(
        'ok',
        `Đã chuẩn hóa ${res.updatedCount} mã đơn thuốc theo Mã CSKCB ${res.targetMaCskcb} và đồng bộ lại cổng BYT`,
      );
      setTimeout(() => void loadOverview(), 1000);
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      onNotify('err', msg || 'Chuẩn hóa mã đơn thất bại');
    } finally {
      setStandardizing(false);
    }
  }

  async function handleToggleSyncMode() {
    if (!data || togglingMode) return;
    const nextEnabled = !data.gateway.enabled;
    setTogglingMode(true);
    try {
      const { data: res } = await apiClient.patch<{ enableNationalPrescriptionSync: boolean }>(
        '/catalogs/clinic-config/national-sync-mode',
        { enableNationalPrescriptionSync: nextEnabled },
      );
      invalidateCache('catalog:');
      setData((prev) =>
        prev
          ? {
              ...prev,
              gateway: {
                ...prev.gateway,
                enabled: res.enableNationalPrescriptionSync,
              },
            }
          : prev,
      );
      onNotify(
        'ok',
        res.enableNationalPrescriptionSync
          ? 'Đã BẬT chế độ đẩy đơn thuốc quốc gia tự động (donthuocquocgia.vn)'
          : 'Đã TẮT chế độ đẩy đơn thuốc quốc gia — đơn thuốc mới sẽ chỉ lưu nội bộ',
      );
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      onNotify('err', msg || 'Không thể cập nhật chế độ đẩy đơn thuốc quốc gia');
    } finally {
      setTogglingMode(false);
    }
  }

  async function handleRetrySingle(prescriptionId: string, code: string) {
    try {
      await apiClient.post(`/prescriptions/${prescriptionId}/retry-sync`);
      onNotify('ok', `Đã đẩy lại đơn thuốc ${code} lên Cổng đơn thuốc quốc gia`);
      setTimeout(() => void loadOverview(), 800);
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      onNotify('err', msg || `Không thể đẩy lại đơn ${code}`);
    }
  }

  const summary = data?.summary;
  const gateway = data?.gateway;
  const syncEnabled = gateway?.enabled ?? true;

  return (
    <div className="space-y-5">
      {/* Gateway Status + Mode Toggle + Action Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${
          syncEnabled
            ? 'border-teal-200 bg-teal-50/50'
            : 'border-amber-200 bg-amber-50/60'
        }`}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {syncEnabled ? (
              <ShieldCheck className="h-5 w-5 text-teal-700" />
            ) : (
              <CloudOff className="h-5 w-5 text-amber-700" />
            )}
            <h2 className="text-sm font-bold text-slate-900">
              Cổng Liên thông Đơn thuốc Quốc gia (donthuocquocgia.vn — TT 27/2021/TT-BYT)
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                syncEnabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {syncEnabled ? 'ĐANG BẬT ĐẨY ĐƠN QG' : 'ĐANG TẮT (CHỈ LƯU NỘI BỘ)'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                gateway?.mockMode
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {gateway?.mockMode ? 'MOCK MODE (Dev/QA)' : 'LIVE GATEWAY'}
            </span>
          </div>
          <div className="text-xs text-slate-600">
            Mã CSKCB:{' '}
            <span className="font-mono font-bold text-teal-800">{gateway?.maCskcb || 'Chưa cấu hình'}</span>
            {' · '}Endpoint: <span className="font-mono">{gateway?.apiEndpoint}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Interactive ON/OFF Switch for National Prescription Push Mode */}
          <button
            type="button"
            role="switch"
            aria-checked={syncEnabled}
            disabled={togglingMode || !data}
            onClick={() => void handleToggleSyncMode()}
            className={`inline-flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
              syncEnabled
                ? 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                : 'border-amber-300 bg-white text-amber-800 hover:bg-amber-50'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            <span>{togglingMode ? 'Đang cập nhật...' : syncEnabled ? 'Đẩy đơn QG: BẬT' : 'Đẩy đơn QG: TẮT'}</span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                syncEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  syncEnabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          {(summary?.nonCompliantCount ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => void handleStandardizeCodes()}
              disabled={standardizing}
              className="flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 disabled:opacity-60"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {standardizing
                ? 'Đang chuẩn hóa...'
                : `Chuẩn hóa ${summary?.nonCompliantCount} mã đơn theo CSKCB ${gateway?.maCskcb || ''}`}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSyncAll()}
            disabled={syncingAll || !syncEnabled}
            title={
              !syncEnabled
                ? 'Chế độ đẩy đơn thuốc quốc gia đang TẮT — hãy bật lại trước khi liên thông hàng loạt'
                : undefined
            }
            className="flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CloudUpload className="h-4 w-4" />
            {syncingAll
              ? 'Đang liên thông tất cả...'
              : 'Liên thông tất cả đơn thuốc quốc gia chuẩn BYT'}
          </button>
        </div>
      </div>

      {!syncEnabled && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <strong>Chế độ đẩy đơn thuốc quốc gia đang TẮT.</strong> Khi bác sĩ kê đơn hoặc hủy/kê lại đơn,
            hệ thống chỉ lưu đơn thuốc nội bộ tại phòng khám và không gửi dữ liệu lên{' '}
            <span className="font-mono">donthuocquocgia.vn</span>. Khi bật lại chế độ này, bạn có thể bấm{' '}
            <strong>Liên thông tất cả đơn thuốc quốc gia chuẩn BYT</strong> để đẩy bổ sung các đơn đang chờ.
          </div>
        </div>
      )}

      {/* KPI Cards */}
      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Tổng đơn thuốc</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{summary.totalPrescriptions}</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-white p-4">
            <div className="text-xs font-medium text-emerald-700">Đạt chuẩn mã BYT</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">{summary.compliantCount}</div>
          </div>
          <div className="rounded-xl border border-teal-200 bg-white p-4">
            <div className="text-xs font-medium text-teal-700">Đã liên thông (SUCCESS)</div>
            <div className="mt-1 text-2xl font-bold text-teal-700">{summary.SUCCESS}</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-white p-4">
            <div className="text-xs font-medium text-amber-700">Chờ đẩy (PENDING)</div>
            <div className="mt-1 text-2xl font-bold text-amber-700">{summary.PENDING}</div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-white p-4">
            <div className="text-xs font-medium text-rose-700">Lỗi đồng bộ (FAILED)</div>
            <div className="mt-1 text-2xl font-bold text-rose-700">{summary.FAILED}</div>
          </div>
        </div>
      )}

      {batchResult && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <strong>Kết quả liên thông hàng loạt:</strong> Kiểm tra {batchResult.totalChecked} đơn · Đẩy
          hàng đợi BullMQ: <strong>{batchResult.queuedCount}</strong> · Đồng bộ trực tiếp:{' '}
          <strong>{batchResult.syncedCount}</strong> · Chưa đạt chuẩn mã BYT:{' '}
          <strong>{batchResult.nonCompliantCount}</strong> · Lỗi:{' '}
          <strong>{batchResult.errorCount}</strong>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            placeholder="Tìm theo mã đơn 14 ký tự BYT, tên hoặc SĐT bệnh nhân..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Tất cả trạng thái liên thông</option>
          <option value="SUCCESS">SUCCESS (Đã liên thông)</option>
          <option value="PENDING">PENDING (Đang chờ đẩy)</option>
          <option value="FAILED">FAILED (Lỗi cần retry)</option>
          <option value="CANCELLED">CANCELLED (Đã hủy)</option>
        </select>
      </div>

      {/* Prescriptions Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Mã đơn QG (14 ký tự)</th>
              <th className="px-4 py-3">Bệnh nhân & Bác sĩ</th>
              <th className="px-4 py-3">Thuốc & Mã Dược QG</th>
              <th className="px-4 py-3">Chuẩn BYT</th>
              <th className="px-4 py-3">Trạng thái cổng BYT</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(!data || data.items.length === 0) && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                  Chưa có đơn thuốc nào. Khi bác sĩ kê đơn, hệ thống tự động sinh mã 14 ký tự chuẩn
                  TT 27/2021/TT-BYT và đẩy lên donthuocquocgia.vn.
                </td>
              </tr>
            )}
            {data?.items.map((rx) => (
              <tr key={rx.id} className="align-top">
                <td className="px-4 py-3">
                  <div className="font-mono text-xs font-bold text-teal-700">
                    {rx.nationalPrescriptionCode}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Loại: {RX_TYPE_LABEL[rx.prescriptionType] || rx.prescriptionType}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {new Date(rx.createdAt).toLocaleString('vi-VN')}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <div className="font-semibold text-slate-900">{rx.patient.fullName}</div>
                  <div className="text-slate-500">{rx.patient.patientCode} · {rx.patient.phone}</div>
                  <div className="mt-1 text-slate-600">
                    BS: {rx.doctor.fullName} ({rx.doctor.maLienThongBacSi})
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <div className="space-y-1">
                    {rx.items.slice(0, 4).map((it) => (
                      <div key={it.id} className="flex items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-teal-800">
                          {it.nationalDrugCode}
                        </span>
                        <span className="truncate max-w-52 font-medium text-slate-800">
                          {it.medicineName}
                        </span>
                        <span className="text-slate-500">
                          ×{Number(it.quantity)} {it.unit}
                        </span>
                      </div>
                    ))}
                    {rx.items.length > 4 && (
                      <div className="text-[11px] text-slate-400">
                        +{rx.items.length - 4} thuốc khác
                      </div>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  {rx.mohCompliance.isCompliant ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Đạt chuẩn BYT
                    </span>
                  ) : (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5" /> Cần kiểm tra
                      </span>
                      {rx.mohCompliance.prescriptionCodeReason && (
                        <div className="text-[11px] text-rose-600">
                          {rx.mohCompliance.prescriptionCodeReason}
                        </div>
                      )}
                      {rx.mohCompliance.invalidDrugCodes.length > 0 && (
                        <div className="text-[11px] text-rose-600">
                          {rx.mohCompliance.invalidDrugCodes.length} thuốc sai mã dược QG
                        </div>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${SYNC_BADGE[rx.syncStatus]}`}
                  >
                    {rx.syncStatus}
                  </span>
                  {rx.latestSyncLog?.errorMessage && (
                    <div className="mt-1 max-w-48 text-[11px] text-rose-600">
                      {rx.latestSyncLog.errorMessage}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  {rx.status === 'ACTIVE' && rx.syncStatus !== 'SUCCESS' && (
                    <button
                      type="button"
                      disabled={!syncEnabled}
                      title={
                        !syncEnabled
                          ? 'Chế độ đẩy đơn thuốc quốc gia đang TẮT'
                          : undefined
                      }
                      onClick={() => void handleRetrySingle(rx.id, rx.nationalPrescriptionCode)}
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" /> Đẩy cổng BYT
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
