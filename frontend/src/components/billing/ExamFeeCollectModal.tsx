'use client';

import { useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Printer,
  QrCode,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { PaymentMethod } from '@/types/his.types';

export interface ExamFeeModalInvoice {
  id: string;
  invoiceCode: string;
  totalAmount: number | string;
  vietqrTransactionRef?: string | null;
  vietqrPayload?: {
    bankBin?: string;
    accountNo?: string;
    accountName?: string;
    transactionRef?: string;
    amount?: number;
    qrImageUrl?: string;
  } | null;
}

export interface ExamFeeCollectTarget {
  visitId: string;
  visitCode: string;
  queueNumber: number;
  patientName: string;
  patientCode: string;
  roomName: string;
  serviceOrderId?: string;
  serviceName: string;
  subtotal: number;
  pendingVietQrInvoice?: ExamFeeModalInvoice | null;
}

interface ExamFeeCollectModalProps {
  target: ExamFeeCollectTarget | null;
  onClose: () => void;
  onPaid: (info: { invoiceId: string; invoiceCode: string; totalAmount: number }) => void;
  onPrintInvoice: (invoiceId: string) => void;
}

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'CASH', label: 'Tiền mặt', icon: Banknote },
  { value: 'VIETQR', label: 'VietQR', icon: QrCode },
  { value: 'CARD', label: 'Thẻ POS', icon: CreditCard },
  { value: 'BANK_TRANSFER', label: 'Chuyển khoản', icon: Building2 },
];

export function ExamFeeCollectModal({
  target,
  onClose,
  onPaid,
  onPrintInvoice,
}: ExamFeeCollectModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [discount, setDiscount] = useState('0');
  const [cashGiven, setCashGiven] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [pendingQr, setPendingQr] = useState<ExamFeeModalInvoice | null>(null);
  const [paidInvoice, setPaidInvoice] = useState<{ id: string; invoiceCode: string } | null>(null);

  useEffect(() => {
    if (!target) return;
    setMethod('CASH');
    setDiscount('0');
    setCashGiven('');
    setNotes('');
    setError('');
    setPendingQr(target.pendingVietQrInvoice ?? null);
    setPaidInvoice(null);
  }, [target]);

  if (!target) return null;

  const discountNum = Math.max(0, Math.min(target.subtotal, Number(discount) || 0));
  const netTotal = Math.max(0, target.subtotal - discountNum);
  const cashGivenNum = Number(cashGiven) || 0;
  const changeAmount = cashGiven ? cashGivenNum - netTotal : 0;

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Không thể thu phí khám';
  };

  async function handleSubmitCollect() {
    if (!target?.serviceOrderId) {
      setError('Không tìm thấy chỉ định Công khám chưa thanh toán cho lượt khám này');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const { data } = await apiClient.post<
        ExamFeeModalInvoice & { status: 'PENDING' | 'PAID' }
      >('/billing/invoices', {
        visitId: target.visitId,
        invoiceType: 'EXAMINATION',
        paymentMethod: method,
        serviceOrderIds: [target.serviceOrderId],
        discountAmount: discountNum,
        notes: notes.trim() || 'Thu phí khám ban đầu tại Quầy tiếp nhận',
      });

      if (data.status === 'PENDING' && method === 'VIETQR') {
        setPendingQr(data);
        return;
      }

      setPaidInvoice({ id: data.id, invoiceCode: data.invoiceCode });
      onPaid({
        invoiceId: data.id,
        invoiceCode: data.invoiceCode,
        totalAmount: Number(data.totalAmount),
      });
    } catch (err) {
      setError(extractErr(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmVietQr() {
    if (!pendingQr) return;
    setSubmitting(true);
    setError('');
    try {
      const { data } = await apiClient.post<ExamFeeModalInvoice>(
        `/billing/invoices/${pendingQr.id}/confirm-vietqr`,
      );
      setPendingQr(null);
      setPaidInvoice({ id: data.id, invoiceCode: data.invoiceCode });
      onPaid({
        invoiceId: data.id,
        invoiceCode: data.invoiceCode,
        totalAmount: Number(data.totalAmount),
      });
    } catch (err) {
      setError(extractErr(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-fee-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#CBE4EC] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DCEBF0] bg-[#F3FAFC] px-5 py-3.5">
          <div>
            <h3 id="exam-fee-modal-title" className="text-base font-bold text-[#164E63]">
              Thu phí Công khám ban đầu
            </h3>
            <p className="text-xs text-slate-600 tabular-nums">
              {target.patientName} ({target.patientCode}) • {target.visitCode} • STT #
              {String(target.queueNumber).padStart(2, '0')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại thu phí"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-[#E8F1F6] hover:text-[#164E63]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
            >
              {error}
            </div>
          ) : null}

          {/* PAID SUCCESS STATE */}
          {paidInvoice ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-bold text-[#164E63]">
                  Đã thu phí khám thành công!
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Phiếu thu <strong className="font-mono">{paidInvoice.invoiceCode}</strong> • Bệnh
                  nhân đã tự động chuyển sang hàng đợi <strong>{target.roomName}</strong>.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const id = paidInvoice.id;
                    onClose();
                    onPrintInvoice(id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#155E75]"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  In phiếu thu
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#CBE4EC] bg-white px-4 py-2.5 text-xs font-semibold text-[#164E63] transition hover:bg-[#F3FAFC]"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : pendingQr ? (
            /* PENDING VIETQR STATE */
            <div className="space-y-4 text-center">
              <div className="rounded-xl border border-[#CBE4EC] bg-[#ECFEFF]/70 px-4 py-2.5 text-xs text-[#164E63]">
                Phiếu thu <strong className="font-mono">{pendingQr.invoiceCode}</strong> • Số tiền:{' '}
                <strong className="text-sm text-[#0E7490] tabular-nums">
                  {Number(pendingQr.totalAmount).toLocaleString('vi-VN')}đ
                </strong>
              </div>

              {pendingQr.vietqrPayload?.qrImageUrl ? (
                <div className="mx-auto inline-block rounded-2xl border border-[#CBE4EC] bg-white p-3 shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pendingQr.vietqrPayload.qrImageUrl}
                    alt="Mã chuyển khoản VietQR công khám"
                    className="mx-auto h-64 w-64 object-contain"
                  />
                </div>
              ) : null}

              <div className="rounded-xl border border-[#DCEBF0] bg-[#F8FCFD] p-3 text-left text-xs text-slate-600">
                <div>
                  Nội dung CK:{' '}
                  <strong className="font-mono text-[#164E63]">
                    {pendingQr.vietqrTransactionRef || pendingQr.vietqrPayload?.transactionRef}
                  </strong>
                </div>
                {pendingQr.vietqrPayload?.accountNo ? (
                  <div className="mt-1">
                    STK: <strong className="font-mono">{pendingQr.vietqrPayload.accountNo}</strong>{' '}
                    ({pendingQr.vietqrPayload.accountName})
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#DCEBF0] px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Để sau (chờ đối soát)
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmVietQr()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#047857] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {submitting ? 'Đang xác nhận...' : 'Xác nhận đã nhận tiền'}
                </button>
              </div>
            </div>
          ) : (
            /* COLLECT EXAM FEE FORM */
            <>
              <div className="flex items-center justify-between rounded-xl border border-[#CBE4EC] bg-[#ECFEFF]/70 px-4 py-3 text-sm">
                <div>
                  <div className="font-bold text-[#164E63]">{target.serviceName}</div>
                  <div className="text-xs text-slate-600">Phòng: {target.roomName}</div>
                </div>
                <div className="text-lg font-extrabold text-[#0E7490] tabular-nums">
                  {target.subtotal.toLocaleString('vi-VN')}đ
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#164E63]">
                  Phương thức thanh toán
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PAYMENT_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = method === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setMethod(opt.value)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-bold transition ${
                          active
                            ? 'border-[#0891B2] bg-[#ECFEFF] text-[#0E7490] ring-1 ring-[#0891B2]/30'
                            : 'border-[#DCEBF0] bg-white text-slate-600 hover:bg-[#F3FAFC]'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Giảm giá (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={target.subtotal}
                    step={1000}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                {method === 'CASH' ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tiền khách đưa (VNĐ)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      placeholder={String(netTotal)}
                      value={cashGiven}
                      onChange={(e) => setCashGiven(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Ghi chú phiếu thu
                    </label>
                    <input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="VD: Thu tại quầy tiếp nhận"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>

              {method === 'CASH' && cashGiven ? (
                <div
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-bold tabular-nums ${
                    changeAmount >= 0
                      ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                      : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                  }`}
                >
                  <span>{changeAmount >= 0 ? 'Tiền thối lại cho bệnh nhân:' : 'Còn thiếu:'}</span>
                  <span className="text-sm">
                    {Math.abs(changeAmount).toLocaleString('vi-VN')}đ
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between rounded-xl border border-[#DCEBF0] bg-[#F8FCFD] px-4 py-2.5">
                <span className="text-xs font-bold text-slate-600 uppercase">Thực thu</span>
                <span className="text-xl font-extrabold text-[#164E63] tabular-nums">
                  {netTotal.toLocaleString('vi-VN')}đ
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#DCEBF0] px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitCollect()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#155E75] disabled:opacity-60"
                >
                  {method === 'VIETQR' ? (
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Banknote className="h-4 w-4" aria-hidden="true" />
                  )}
                  {submitting
                    ? 'Đang xử lý...'
                    : method === 'VIETQR'
                      ? 'Tạo mã VietQR'
                      : `Xác nhận thu ${netTotal.toLocaleString('vi-VN')}đ`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
