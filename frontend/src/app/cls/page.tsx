'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Lock,
  Play,
  RefreshCw,
  Send,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import {
  ClinicalEmptyState,
  ClinicalNotice,
  ServiceOrderStatusBadge,
} from '@/components/ui';
import { apiClient } from '@/lib/api';
import { getCached, setCached } from '@/lib/client-cache';
import { useT } from '@/lib/i18n';
import { ServiceOrderStatus } from '@/types/his.types';

interface ClsOrderRow {
  id: string;
  orderCode: string;
  isPaid: boolean;
  status: ServiceOrderStatus;
  clinicalIndication?: string | null;
  service: { id: string; code: string; name: string; category: string };
  assignedRoom?: { id: string; code: string; name: string } | null;
  visit: {
    id: string;
    visitCode: string;
    queueNumber: number;
    patient: { patientCode: string; fullName: string; phone: string };
    doctor?: { fullName: string } | null;
  };
  result?: {
    resultSummary: string;
    resultData?: Record<string, unknown> | null;
    isAbnormal: boolean;
  } | null;
}

export default function ClsRoomPage() {
  const { t } = useT();
  const [orders, setOrders] = useState<ClsOrderRow[]>(
    () => getCached<ClsOrderRow[]>('cls:orders:all') ?? [],
  );
  const [onlyPaid, setOnlyPaid] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<ClsOrderRow | null>(null);
  const [resultSummary, setResultSummary] = useState('');
  const [metricsText, setMetricsText] = useState('');
  const [isAbnormal, setIsAbnormal] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const EYE_CLS_TEMPLATES = [
    {
      label: 'OCT Võng mạc',
      summary: 'Cấu trúc các lớp võng mạc hoàng điểm bình thường, hố trung tâm lõm rõ, không phù hoàng điểm. Lớp sợi thần kinh RNFL trong giới hạn bình thường.',
      metrics: 'CMT MP: 248 µm\nCMT MT: 251 µm\nRNFL MP: 98 µm\nRNFL MT: 96 µm',
    },
    {
      label: 'Chụp đáy mắt',
      summary: 'Gai thị hồng, bờ rõ, tỷ lệ C/D 0.3 hai mắt. Mạch máu võng mạc không xuất huyết, không xuất tiết. Hoàng điểm có ánh trung tâm.',
      metrics: 'C/D Ratio MP: 0.3\nC/D Ratio MT: 0.3\nHoàng điểm: Bình thường',
    },
    {
      label: 'Siêu âm A/B & IOL',
      summary: 'Dịch kính trong, võng mạc áp đều hai mắt, không khối choán chỗ nội nhãn.',
      metrics: 'Trục nhãn cầu (AL) MP: 23.45 mm\nTrục nhãn cầu (AL) MT: 23.52 mm\nCông suất IOL gợi ý MP: +21.0 D\nCông suất IOL gợi ý MT: +20.5 D',
    },
    {
      label: 'Thị trường (VF)',
      summary: 'Thị trường 24-2 trong giới hạn bình thường, không ám điểm bệnh lý Glôcôm.',
      metrics: 'MD MP: -0.85 dB\nMD MT: -0.92 dB\nPSD MP: 1.45 dB\nPSD MT: 1.52 dB',
    },
  ];

  const notify = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const loadOrders = useCallback(async () => {
    const cacheKey = `cls:orders:${onlyPaid ? 'paid' : 'all'}`;
    const cached = getCached<ClsOrderRow[]>(cacheKey);
    if (cached) setOrders(cached);
    try {
      const { data } = await apiClient.get<ClsOrderRow[]>('/consultation/cls/orders', {
        params: { onlyPaid: onlyPaid ? 'true' : undefined },
      });
      setCached(cacheKey, data);
      setOrders(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [onlyPaid]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function handleStart(order: ClsOrderRow) {
    try {
      await apiClient.patch(`/consultation/cls/orders/${order.id}/start`);
      notify('ok', `Đã tiếp nhận thực hiện ${order.orderCode} - ${order.service.name}`);
      setSelectedOrder({ ...order, status: 'IN_PROGRESS' });
      setResultSummary(order.result?.resultSummary || '');
      setIsAbnormal(order.result?.isAbnormal || false);
      void loadOrders();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleSubmitResult(e: FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;

    const resultData: Record<string, string> = {};
    metricsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => {
        const idx = line.indexOf(':');
        if (idx > 0) {
          resultData[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
        }
      });

    try {
      await apiClient.post(`/consultation/cls/orders/${selectedOrder.id}/result`, {
        resultSummary,
        resultData,
        isAbnormal,
      });
      notify('ok', `Đã trả kết quả ${selectedOrder.orderCode} về màn hình Bác sĩ`);
      setSelectedOrder(null);
      setResultSummary('');
      void loadOrders();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  return (
    <AppShell
      title={t.cls.pageTitle}
      allowedRoles={['DOCTOR', 'ADMIN']}
    >
      <ClinicalNotice notice={notice} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2.5 text-xs text-slate-600">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-200/80">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <span>
            <strong className="text-[#164E63]">{t.cls.ruleTitle}</strong> {t.cls.ruleBody}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 rounded-lg border border-[#DCEBF0] bg-[#F7FBFD] px-3 py-1.5 text-xs font-semibold text-[#164E63]">
            <input
              type="checkbox"
              checked={onlyPaid}
              onChange={(e) => setOnlyPaid(e.target.checked)}
              className="accent-[#0E7490]"
            />
            {t.cls.onlyPaidLabel}
          </label>
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="flex items-center gap-1.5 rounded-lg border border-[#CBE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {t.common.refresh}
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Orders List */}
        <div className="overflow-x-auto rounded-2xl border border-[#DCEBF0] bg-white shadow-xs lg:col-span-7">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#DCEBF0] bg-[#F4FAFC] text-[11px] font-bold tracking-wider text-[#164E63] uppercase">
              <tr>
                <th className="px-4 py-3">{t.cls.colOrder}</th>
                <th className="px-4 py-3">{t.cls.colPayment}</th>
                <th className="px-4 py-3">{t.cls.colStatus}</th>
                <th className="px-4 py-3 text-right">{t.cls.colAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F1F6]">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6">
                    <ClinicalEmptyState
                      icon={FlaskConical}
                      title="Chưa có chỉ định cận lâm sàng hôm nay"
                      description="Các chỉ định xét nghiệm, siêu âm hoặc X-quang từ phòng khám bác sĩ sẽ hiển thị tự động tại đây."
                    />
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const isSelected = selectedOrder?.id === o.id;
                  return (
                    <tr
                      key={o.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-[#ECFEFF]/75'
                          : !o.isPaid
                            ? 'bg-rose-50/35 hover:bg-rose-50/60'
                            : 'hover:bg-[#F7FBFD]'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0F172A]">{o.service.name}</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">
                            {o.visit.patient.fullName}
                          </span>{' '}
                          ({o.visit.visitCode}) •{' '}
                          <span className="font-mono text-[#0E7490]">{o.orderCode}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {o.isPaid ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />{' '}
                            {t.common.paid}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800 whitespace-nowrap">
                            <Lock className="h-3 w-3 text-rose-600" aria-hidden="true" />{' '}
                            {t.common.unpaid}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <ServiceOrderStatusBadge status={o.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!o.isPaid ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                            <Lock className="h-3 w-3" aria-hidden="true" /> {t.cls.lockedAction}
                          </span>
                        ) : o.status === 'ORDERED' ? (
                          <button
                            type="button"
                            onClick={() => void handleStart(o)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#155E75]"
                          >
                            <Play className="h-3 w-3" aria-hidden="true" /> {t.cls.startBtn}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrder(o);
                              setResultSummary(o.result?.resultSummary || '');
                              setIsAbnormal(o.result?.isAbnormal || false);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0E7490] bg-white px-3 py-1.5 text-xs font-semibold text-[#0E7490] transition hover:bg-[#ECFEFF]"
                          >
                            <FlaskConical className="h-3 w-3" aria-hidden="true" />{' '}
                            {o.status === 'COMPLETED' ? t.cls.editResultBtn : t.cls.enterResultBtn}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Result Entry Form */}
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-[#E8F1F6] pb-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFEFF] text-[#0E7490]">
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#164E63]">{t.cls.resultTitle}</h2>
              <p className="text-[11px] text-slate-500">{t.cls.resultSubtitle}</p>
            </div>
          </div>
          {!selectedOrder ? (
            <div className="mt-5">
              <ClinicalEmptyState
                icon={FlaskConical}
                title={t.cls.noSelectionTitle}
                description={
                  <>
                    Chọn một chỉ định CLS <strong>đã thu phí</strong> ở bảng bên trái để nhập nhận
                    định và trả kết quả về bàn khám bác sĩ.
                  </>
                }
              />
            </div>
          ) : (
            <form onSubmit={handleSubmitResult} className="mt-4 space-y-4">
              <div className="rounded-xl border border-[#CBE4EC] bg-[#ECFEFF]/70 p-3.5 text-xs">
                <div className="font-bold text-[#164E63]">{selectedOrder.service.name}</div>
                <div className="mt-0.5 text-slate-700">
                  Bệnh nhân: <strong>{selectedOrder.visit.patient.fullName}</strong> • Mã CĐ:{' '}
                  <span className="font-mono font-semibold text-[#0E7490]">
                    {selectedOrder.orderCode}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EYE_CLS_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      setResultSummary(tpl.summary);
                      setMetricsText(tpl.metrics);
                    }}
                    className="rounded-full border border-[#CBE4EC] bg-[#F4FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
                  >
                    Mẫu: {tpl.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#164E63]">
                  Kết luận cận lâm sàng *
                </label>
                <textarea
                  required
                  rows={3}
                  value={resultSummary}
                  onChange={(e) => setResultSummary(e.target.value)}
                  placeholder="Nhập nhận định kết quả xét nghiệm / siêu âm / X-quang..."
                  className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#164E63]">
                  Các chỉ số chi tiết (mỗi dòng dạng <code className="font-mono">Tên: Giá trị</code>)
                </label>
                <textarea
                  rows={4}
                  value={metricsText}
                  onChange={(e) => setMetricsText(e.target.value)}
                  className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 font-mono text-xs tabular-nums"
                />
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                <input
                  type="checkbox"
                  checked={isAbnormal}
                  onChange={(e) => setIsAbnormal(e.target.checked)}
                  className="accent-rose-600"
                />
                Đánh dấu kết quả BẤT THƯỜNG (cảnh báo nổi bật trên màn hình bác sĩ)
              </label>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0E7490] py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
              >
                <Send className="h-4 w-4" aria-hidden="true" /> {t.cls.submitResultBtn}
              </button>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}
