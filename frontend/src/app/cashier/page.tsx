'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Banknote,
  CheckCircle2,
  QrCode,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { PrescriptionPrintModal } from '@/components/doctor/PrescriptionPrintModal';
import { apiClient } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import { InvoiceStatus, InvoiceType, PaymentMethod } from '@/types/his.types';

interface PendingOrder {
  id: string;
  orderCode: string;
  totalPrice: number | string;
  service: { code: string; name: string; category: string };
  visit: {
    id: string;
    visitCode: string;
    queueNumber: number;
    status: string;
    patient: { patientCode: string; fullName: string; phone: string };
    room: { name: string };
  };
}

interface PendingPrescription {
  id: string;
  nationalPrescriptionCode: string;
  totalMedicineAmount: number;
  patient: { patientCode: string; fullName: string; phone: string };
  visit: { id: string; visitCode: string };
  items: { id: string; medicineName: string; quantity: number | string; totalPrice: number | string }[];
}

interface InvoiceRow {
  id: string;
  invoiceCode: string;
  invoiceType: InvoiceType;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  totalAmount: number | string;
  vietqrTransactionRef?: string | null;
  vietqrPayload?: { qrImageUrl?: string } | null;
  voidReason?: string | null;
  patient: { patientCode: string; fullName: string; phone: string };
  visit: { visitCode: string };
  cashier?: { fullName: string };
  createdAt: string;
}

interface PendingResponse {
  date: string;
  examinationOrders: PendingOrder[];
  clsOrders: PendingOrder[];
  unpaidPrescriptions: PendingPrescription[];
  pendingVietQrInvoices: InvoiceRow[];
}

type CashierTab = 'exam' | 'cls' | 'medicine' | 'vietqr' | 'invoices';

export default function CashierPage() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<CashierTab>('exam');
  const [pending, setPending] = useState<PendingResponse | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [activeQrInvoice, setActiveQrInvoice] = useState<InvoiceRow | null>(null);
  const [printRxId, setPrintRxId] = useState<string | null>(null);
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

  const loadAll = useCallback(async () => {
    try {
      const [pendRes, invRes] = await Promise.all([
        apiClient.get<PendingResponse>('/billing/pending'),
        apiClient.get<InvoiceRow[]>('/billing/invoices'),
      ]);
      setPending(pendRes.data);
      setInvoices(invRes.data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function collectOrder(
    order: PendingOrder,
    invoiceType: InvoiceType,
    paymentMethod: PaymentMethod,
  ) {
    try {
      const { data } = await apiClient.post<InvoiceRow>('/billing/invoices', {
        visitId: order.visit.id,
        invoiceType,
        paymentMethod,
        serviceOrderIds: [order.id],
      });

      if (paymentMethod === 'VIETQR') {
        setActiveQrInvoice(data);
        notify('ok', `Đã tạo mã VietQR ${data.vietqrTransactionRef} — chờ đối soát thanh toán`);
      } else {
        notify(
          'ok',
          `Thu tiền thành công ${data.invoiceCode} (${Number(data.totalAmount).toLocaleString('vi-VN')}đ)`,
        );
      }
      void loadAll();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function collectPrescription(rx: PendingPrescription, paymentMethod: PaymentMethod) {
    try {
      const { data } = await apiClient.post<InvoiceRow>('/billing/invoices', {
        visitId: rx.visit.id,
        invoiceType: 'MEDICINE',
        paymentMethod,
        prescriptionIds: [rx.id],
      });
      if (paymentMethod === 'VIETQR') {
        setActiveQrInvoice(data);
        notify('ok', `Đã tạo mã VietQR ${data.vietqrTransactionRef} cho đơn thuốc`);
      } else {
        notify('ok', `Đã thu tiền thuốc ${data.invoiceCode}`);
      }
      void loadAll();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleConfirmVietQr(invoiceId: string) {
    try {
      await apiClient.post(`/billing/invoices/${invoiceId}/confirm-vietqr`);
      notify('ok', 'Đã đối soát VietQR thành công — kích hoạt is_paid = true!');
      setActiveQrInvoice(null);
      void loadAll();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleRequestVoid(inv: InvoiceRow) {
    const reason = window.prompt(`Nhập lý do yêu cầu hủy phiếu thu ${inv.invoiceCode}:`);
    if (!reason?.trim()) return;
    try {
      await apiClient.post(`/billing/invoices/${inv.id}/request-void`, { reason: reason.trim() });
      notify('ok', `Đã gửi yêu cầu hủy phiếu ${inv.invoiceCode} lên ADMIN duyệt`);
      void loadAll();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleApproveVoid(inv: InvoiceRow, approve: boolean) {
    try {
      await apiClient.post(`/billing/invoices/${inv.id}/approve-void`, { approve });
      notify(
        'ok',
        approve
          ? `ADMIN đã DUYỆT HỦY phiếu thu ${inv.invoiceCode}`
          : `ADMIN đã TỪ CHỐI hủy phiếu thu ${inv.invoiceCode}`,
      );
      void loadAll();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  const voidPendingCount = invoices.filter((i) => i.status === 'VOID_PENDING_APPROVAL').length;

  return (
    <AppShell title="Thu ngân / Viện phí (Công khám • CLS • Thuốc • VietQR)" allowedRoles={['CASHIER', 'ADMIN']}>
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

      {/* VietQR Modal Preview */}
      {activeQrInvoice && (
        <div className="mb-6 rounded-xl border border-teal-300 bg-teal-50/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-bold text-teal-900">
                <QrCode className="h-4 w-4" /> Thanh toán VietQR — {activeQrInvoice.invoiceCode}
              </div>
              <div className="text-xs text-teal-800">
                Mã đối soát: <strong className="font-mono">{activeQrInvoice.vietqrTransactionRef}</strong> •
                Số tiền:{' '}
                <strong>{Number(activeQrInvoice.totalAmount).toLocaleString('vi-VN')} đ</strong>
              </div>
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleConfirmVietQr(activeQrInvoice.id)}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Xác nhận đã nhận tiền (Giả lập Webhook)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveQrInvoice(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Đóng
                </button>
              </div>
            </div>
            {activeQrInvoice.vietqrPayload?.qrImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activeQrInvoice.vietqrPayload.qrImageUrl}
                alt="VietQR Payment"
                className="h-40 w-40 rounded-lg border border-slate-200 bg-white p-1"
              />
            )}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'exam' as CashierTab, label: `Công khám (${pending?.examinationOrders.length ?? 0})` },
            { id: 'cls' as CashierTab, label: `Cận lâm sàng (${pending?.clsOrders.length ?? 0})` },
            { id: 'medicine' as CashierTab, label: `Tiền thuốc (${pending?.unpaidPrescriptions.length ?? 0})` },
            { id: 'vietqr' as CashierTab, label: `VietQR chờ (${pending?.pendingVietQrInvoices.length ?? 0})` },
            {
              id: 'invoices' as CashierTab,
              label: `Lịch sử phiếu thu (${invoices.length})${voidPendingCount > 0 ? ` • ${voidPendingCount} chờ duyệt hủy` : ''}`,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-teal-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Làm mới
        </button>
      </div>

      {/* TAB: EXAM / CLS ORDERS */}
      {(tab === 'exam' || tab === 'cls') && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Bệnh nhân / Lượt khám</th>
                <th className="px-4 py-3">Dịch vụ</th>
                <th className="px-4 py-3 text-right">Số tiền</th>
                <th className="px-4 py-3 text-right">Thu tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(tab === 'exam' ? pending?.examinationOrders : pending?.clsOrders)?.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                    Không có khoản chờ thu nào.
                  </td>
                </tr>
              ) : (
                (tab === 'exam' ? pending?.examinationOrders || [] : pending?.clsOrders || []).map(
                  (order) => (
                    <tr key={order.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {order.visit.patient.fullName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {order.visit.visitCode} • SĐT: {order.visit.patient.phone}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{order.service.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">{order.orderCode}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-teal-700">
                        {Number(order.totalPrice).toLocaleString('vi-VN')} đ
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void collectOrder(
                                order,
                                tab === 'exam' ? 'EXAMINATION' : 'CLS',
                                'CASH',
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                          >
                            <Banknote className="h-3.5 w-3.5" /> Tiền mặt
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void collectOrder(
                                order,
                                tab === 'exam' ? 'EXAMINATION' : 'CLS',
                                'VIETQR',
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                          >
                            <QrCode className="h-3.5 w-3.5" /> VietQR
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: MEDICINE */}
      {tab === 'medicine' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Mã đơn QG / Bệnh nhân</th>
                <th className="px-4 py-3">Số khoản thuốc</th>
                <th className="px-4 py-3 text-right">Tổng tiền thuốc</th>
                <th className="px-4 py-3 text-right">Thu tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!pending?.unpaidPrescriptions.length ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                    Chưa có đơn thuốc chờ thanh toán.
                  </td>
                </tr>
              ) : (
                pending.unpaidPrescriptions.map((rx) => (
                  <tr key={rx.id}>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-bold text-teal-700">
                        {rx.nationalPrescriptionCode}
                      </div>
                      <div className="font-semibold text-slate-900">{rx.patient.fullName}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{rx.items.length} thuốc</td>
                    <td className="px-4 py-3 text-right font-bold text-teal-700">
                      {rx.totalMedicineAmount.toLocaleString('vi-VN')} đ
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPrintRxId(rx.id)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          In đơn QR
                        </button>
                        <button
                          type="button"
                          onClick={() => void collectPrescription(rx, 'CASH')}
                          className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Tiền mặt
                        </button>
                        <button
                          type="button"
                          onClick={() => void collectPrescription(rx, 'VIETQR')}
                          className="rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-700"
                        >
                          VietQR
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: VIETQR PENDING */}
      {tab === 'vietqr' && (
        <div className="space-y-3">
          {!pending?.pendingVietQrInvoices.length ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Không có giao dịch VietQR nào đang chờ đối soát.
            </div>
          ) : (
            pending.pendingVietQrInvoices.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-4"
              >
                <div>
                  <div className="font-mono text-xs font-bold text-teal-700">
                    {inv.invoiceCode} • Ref: {inv.vietqrTransactionRef}
                  </div>
                  <div className="text-sm font-semibold text-slate-900">
                    {inv.patient.fullName} —{' '}
                    {Number(inv.totalAmount).toLocaleString('vi-VN')} đ
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveQrInvoice(inv)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Hiện mã QR
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmVietQr(inv.id)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Xác nhận đã nhận tiền
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: INVOICES HISTORY & VOID APPROVAL */}
      {tab === 'invoices' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Mã phiếu / Đợt thu</th>
                <th className="px-4 py-3">Bệnh nhân</th>
                <th className="px-4 py-3">Phương thức / Trạng thái</th>
                <th className="px-4 py-3 text-right">Tổng tiền</th>
                <th className="px-4 py-3 text-right">Hủy / Duyệt hủy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs font-bold text-slate-900">
                      {inv.invoiceCode}
                    </div>
                    <div className="text-[11px] text-slate-500">{inv.invoiceType}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{inv.patient.fullName}</div>
                    <div className="text-xs text-slate-500">{inv.visit.visitCode}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-semibold">{inv.paymentMethod}</span> •{' '}
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        inv.status === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800'
                          : inv.status === 'VOID_PENDING_APPROVAL'
                            ? 'bg-amber-100 text-amber-800'
                            : inv.status === 'VOIDED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {inv.status}
                    </span>
                    {inv.voidReason && (
                      <div className="mt-1 text-[11px] text-rose-700">Lý do: {inv.voidReason}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900">
                    {Number(inv.totalAmount).toLocaleString('vi-VN')} đ
                  </td>
                  <td className="px-4 py-3 text-right">
                    {inv.status === 'PAID' && (
                      <button
                        type="button"
                        onClick={() => void handleRequestVoid(inv)}
                        className="inline-flex items-center gap-1 rounded border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Ban className="h-3 w-3" /> Xin hủy phiếu
                      </button>
                    )}
                    {inv.status === 'VOID_PENDING_APPROVAL' && isAdmin && (
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleApproveVoid(inv, true)}
                          className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Duyệt hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleApproveVoid(inv, false)}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700"
                        >
                          Từ chối
                        </button>
                      </div>
                    )}
                    {inv.status === 'VOID_PENDING_APPROVAL' && !isAdmin && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                        <ShieldAlert className="h-3.5 w-3.5" /> Chờ ADMIN duyệt
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {printRxId && (
        <PrescriptionPrintModal
          prescriptionId={printRxId}
          onClose={() => setPrintRxId(null)}
        />
      )}
    </AppShell>
  );
}
