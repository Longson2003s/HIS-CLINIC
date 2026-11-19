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
import { apiClient } from '@/lib/api';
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
  const [orders, setOrders] = useState<ClsOrderRow[]>([]);
  const [onlyPaid, setOnlyPaid] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<ClsOrderRow | null>(null);
  const [resultSummary, setResultSummary] = useState('');
  const [metricsText, setMetricsText] = useState('WBC: 8.2 G/L\nHGB: 140 g/L\nPLT: 250 G/L');
  const [isAbnormal, setIsAbnormal] = useState(false);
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

  const loadOrders = useCallback(async () => {
    try {
      const { data } = await apiClient.get<ClsOrderRow[]>('/consultation/cls/orders', {
        params: { onlyPaid: onlyPaid ? 'true' : undefined },
      });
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
      title="Phòng Cận Lâm Sàng (Xét nghiệm / CĐHA) — Kiểm soát is_paid"
      allowedRoles={['DOCTOR', 'ADMIN']}
    >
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

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Lock className="h-4 w-4 text-rose-600" />
          <span>
            <strong>Quy tắc chặt chẽ:</strong> Chỉ định CLS có{' '}
            <code className="font-mono text-rose-700">is_paid = false</code> bị khóa cả trên UI,
            Backend lẫn Database Constraint cho đến khi Thu ngân thu tiền.
          </span>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={onlyPaid}
              onChange={(e) => setOnlyPaid(e.target.checked)}
              className="accent-teal-600"
            />
            Chỉ hiện đơn đã đóng tiền
          </label>
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Làm mới
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Orders List */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Chỉ định / Bệnh nhân</th>
                <th className="px-4 py-3">Thanh toán</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                    Chưa có chỉ định CLS nào hôm nay.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className={!o.isPaid ? 'bg-rose-50/30' : ''}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{o.service.name}</div>
                      <div className="text-xs text-slate-500">
                        {o.visit.patient.fullName} ({o.visit.visitCode}) •{' '}
                        <span className="font-mono">{o.orderCode}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {o.isPaid ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" /> Đã thu tiền
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                          <Lock className="h-3 w-3" /> Chưa thanh toán
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">{o.status}</td>
                    <td className="px-4 py-3 text-right">
                      {!o.isPaid ? (
                        <span className="text-[11px] font-medium text-rose-600">
                          Khóa thực hiện
                        </span>
                      ) : o.status === 'ORDERED' ? (
                        <button
                          type="button"
                          onClick={() => void handleStart(o)}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <Play className="h-3 w-3" /> Thực hiện
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(o);
                            setResultSummary(o.result?.resultSummary || '');
                            setIsAbnormal(o.result?.isAbnormal || false);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                        >
                          <FlaskConical className="h-3 w-3" />{' '}
                          {o.status === 'COMPLETED' ? 'Xem/Sửa KQ' : 'Nhập KQ'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Result Entry Form */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-bold text-slate-900">Trả kết quả Cận lâm sàng</h2>
          {!selectedOrder ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              Chọn một chỉ định CLS <strong>đã thanh toán</strong> bên trái để nhập và trả kết quả
              về màn hình Bác sĩ.
            </div>
          ) : (
            <form onSubmit={handleSubmitResult} className="mt-4 space-y-4">
              <div className="rounded-lg bg-teal-50 p-3 text-xs">
                <div className="font-bold text-teal-950">{selectedOrder.service.name}</div>
                <div className="text-teal-800">
                  BN: {selectedOrder.visit.patient.fullName} • {selectedOrder.orderCode}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kết luận CLS *
                </label>
                <textarea
                  required
                  rows={3}
                  value={resultSummary}
                  onChange={(e) => setResultSummary(e.target.value)}
                  placeholder="Nhập nhận định kết quả xét nghiệm / siêu âm / X-quang..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Các chỉ số chi tiết (JSONB — mỗi dòng dạng <code className="font-mono">Tên: Giá trị</code>)
                </label>
                <textarea
                  rows={4}
                  value={metricsText}
                  onChange={(e) => setMetricsText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-rose-700">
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
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
              >
                <Send className="h-4 w-4" /> Trả kết quả về Bác sĩ
              </button>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}
