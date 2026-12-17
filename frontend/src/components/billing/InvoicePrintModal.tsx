'use client';

import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { PrintModalPortal } from '@/components/ui/PrintModalPortal';
import { apiClient } from '@/lib/api';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';
import {
  PrintFormTemplates,
  resolvePrintFormTemplates,
} from '@/lib/print-form-templates';
import { InvoiceStatus, InvoiceType, PaymentMethod } from '@/types/his.types';

interface InvoiceDetailResponse {
  id: string;
  invoiceCode: string;
  invoiceType: InvoiceType;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  isRetailPharmacy: boolean;
  customerName?: string | null;
  customerPhone?: string | null;
  notes?: string | null;
  subtotalAmount: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  paidAmount: number | string;
  paidAt?: string | null;
  createdAt: string;
  patient?: {
    patientCode: string;
    fullName: string;
    phone: string;
    address?: string | null;
  } | null;
  visit?: {
    visitCode: string;
    queueNumber: number;
    room?: { name: string } | null;
  } | null;
  cashier?: { fullName: string; username: string } | null;
  clinic?: {
    maCskcb: string;
    clinicName: string;
    address: string;
    phone?: string | null;
    secondaryPhone?: string | null;
    website?: string | null;
    workingHours?: string | null;
    taxCode?: string | null;
    printFormTemplates?: PrintFormTemplates | null;
  } | null;
  items: {
    id: string;
    itemType?: 'EXAMINATION' | 'CLS_SERVICE' | 'MEDICINE' | 'OPTICAL_PRODUCT';
    description: string;
    usageInstruction?: string | null;
    quantity: number | string;
    unitPrice: number | string;
    totalPrice: number | string;
    medicine?: {
      nationalDrugCode: string;
      unit: string;
    } | null;
  }[];
}

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Tiền mặt',
  VIETQR: 'Chuyển khoản VietQR',
  CARD: 'Quẹt thẻ POS',
  BANK_TRANSFER: 'Chuyển khoản ngân hàng',
};

const INVOICE_TYPE_LABEL: Record<InvoiceType, string> = {
  EXAMINATION: 'Thu phí Khám bệnh',
  CLS: 'Thu phí Cận lâm sàng',
  MEDICINE: 'Thu tiền Thuốc',
  OPTICAL: 'Thu tiền Kính thuốc',
  COMBINED: 'Thu gộp tổng Viện phí (Khám / CLS / Kính / Thuốc)',
};

const ITEM_TYPE_LABEL: Record<
  'EXAMINATION' | 'CLS_SERVICE' | 'MEDICINE' | 'OPTICAL_PRODUCT',
  string
> = {
  EXAMINATION: 'Tiền khám',
  CLS_SERVICE: 'Cận lâm sàng',
  MEDICINE: 'Tiền thuốc',
  OPTICAL_PRODUCT: 'Đơn kính',
};

function readNumberVi(amount: number): string {
  const num = Math.round(amount);
  if (num <= 0) return 'Không đồng';
  const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  const units = ['', ' nghìn', ' triệu', ' tỷ'];

  const readTriple = (n: number, full: boolean) => {
    const h = Math.floor(n / 100);
    const t = Math.floor((n % 100) / 10);
    const u = n % 10;
    const parts: string[] = [];
    if (h > 0 || full) {
      parts.push(`${digits[h]} trăm`);
      if (t === 0 && u > 0) parts.push('lẻ');
    }
    if (t > 1) {
      parts.push(`${digits[t]} mươi`);
      if (u === 1) parts.push('mốt');
      else if (u === 5) parts.push('lăm');
      else if (u > 0) parts.push(digits[u]);
    } else if (t === 1) {
      parts.push('mười');
      if (u === 5) parts.push('lăm');
      else if (u > 0) parts.push(digits[u]);
    } else if (u > 0) {
      parts.push(digits[u]);
    }
    return parts.join(' ');
  };

  const groups: number[] = [];
  let remain = num;
  while (remain > 0) {
    groups.push(remain % 1000);
    remain = Math.floor(remain / 1000);
  }

  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g > 0) {
      const text = readTriple(g, i < groups.length - 1);
      words.push(`${text}${units[i] || ''}`);
    }
  }
  const joined = words.join(' ').trim();
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)} đồng chẵn`;
}

interface Props {
  invoiceId: string;
  onClose: () => void;
}

export function InvoicePrintModal({ invoiceId, onClose }: Props) {
  const [data, setData] = useState<InvoiceDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiClient
      .get<InvoiceDetailResponse>(`/billing/invoices/${invoiceId}`)
      .then((res) => {
        if (active) setData(res.data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [invoiceId]);

  const customerName = data?.patient?.fullName || data?.customerName || 'Khách lẻ';
  const customerPhone = data?.patient?.phone || data?.customerPhone || '—';
  const tpl = resolvePrintFormTemplates(data?.clinic?.printFormTemplates);
  const hdr = tpl.header;
  const inv = tpl.invoice;
  const clinicTitle =
    hdr.clinicNameOverride.trim() || data?.clinic?.clinicName || CLINIC_DEFAULTS.name;
  const clinicAddress =
    hdr.addressOverride.trim() || data?.clinic?.address || CLINIC_DEFAULTS.address;

  return (
    <PrintModalPortal className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
      <div className="his-print-paper max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white text-slate-900 shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:p-0 print:shadow-none">
        {/* Toolbar (hidden on print) */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 print:hidden">
          <div className="text-sm font-bold text-slate-900">
            Xem trước & In Phiếu thu / Hóa đơn
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!data}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" /> In phiếu ngay
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Đang tải chi tiết phiếu thu...</div>
        ) : !data ? (
          <div className="p-10 text-center text-sm text-rose-600">Không tải được dữ liệu phiếu thu</div>
        ) : (
          <div className="his-print-doc p-6 text-[13.5px] leading-snug text-black print:p-0">
            {/* Clinic Header */}
            <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3">
              <div className="flex items-start gap-3">
                {hdr.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={hdr.logoUrl}
                    alt={clinicTitle}
                    className="h-14 w-auto max-w-[74px] shrink-0 object-contain"
                  />
                )}
                <div>
                  <div className="text-base font-bold uppercase text-slate-900">{clinicTitle}</div>
                  <div className="text-xs text-slate-600">{clinicAddress}</div>
                  <div className="text-xs text-slate-600">
                    {[
                      (data.clinic?.secondaryPhone || CLINIC_DEFAULTS.secondaryPhone)
                        ? `${hdr.hotlineLabel}: ${data.clinic?.secondaryPhone || CLINIC_DEFAULTS.secondaryPhone}`
                        : '',
                      data.clinic?.taxCode ? `MST: ${data.clinic.taxCode}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  {hdr.showWorkingHours &&
                    (data.clinic?.workingHours || CLINIC_DEFAULTS.workingHours) && (
                      <div className="text-[11px] italic text-slate-600">
                        {hdr.workingHoursPrefix}{' '}
                        {data.clinic?.workingHours || CLINIC_DEFAULTS.workingHours}
                      </div>
                    )}
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="font-bold text-slate-900">
                  {inv.numberLabel} <span className="font-mono">{data.invoiceCode}</span>
                </div>
                <div className="text-slate-600">
                  {new Date(data.paidAt || data.createdAt).toLocaleString('vi-VN')}
                </div>
                <div className="mt-1">
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      data.status === 'PAID'
                        ? 'bg-emerald-100 text-emerald-800'
                        : data.status === 'VOIDED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {data.status === 'PAID'
                      ? 'ĐÃ THANH TOÁN'
                      : data.status === 'VOIDED'
                        ? 'ĐÃ HỦY'
                        : data.status}
                  </span>
                </div>
              </div>
            </div>

            {/* Title */}
            <div className="my-4 text-center">
              <h2 className="text-lg font-extrabold uppercase tracking-wide text-slate-900">
                {data.isRetailPharmacy ? inv.retailInvoiceTitle : inv.clinicInvoiceTitle}
              </h2>
              <div className="text-xs text-slate-600">
                {data.isRetailPharmacy ? inv.retailSubtitle : INVOICE_TYPE_LABEL[data.invoiceType]}
              </div>
            </div>

            {/* Customer / Patient Info */}
            <div className="his-print-avoid-break mb-4 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
              <div>
                <span className="text-slate-500">
                  {data.isRetailPharmacy ? inv.retailCustomerLabel : inv.patientLabel}
                </span>{' '}
                <strong className="text-slate-900">{customerName}</strong>
              </div>
              <div>
                <span className="text-slate-500">{inv.phoneLabel}</span>{' '}
                <strong className="font-mono text-slate-900">{customerPhone}</strong>
              </div>
              {data.patient?.patientCode && (
                <div>
                  <span className="text-slate-500">Mã bệnh nhân:</span>{' '}
                  <strong className="font-mono">{data.patient.patientCode}</strong>
                </div>
              )}
              {data.visit?.visitCode && (
                <div>
                  <span className="text-slate-500">Mã lượt khám:</span>{' '}
                  <strong className="font-mono">{data.visit.visitCode}</strong>
                </div>
              )}
              <div>
                <span className="text-slate-500">{inv.paymentMethodLabel}</span>{' '}
                <strong>{PAYMENT_LABEL[data.paymentMethod]}</strong>
              </div>
              <div>
                <span className="text-slate-500">
                  {data.isRetailPharmacy ? `${inv.retailCashierSignatureTitle}:` : inv.cashierLabel}
                </span>{' '}
                <strong>{data.cashier?.fullName || '—'}</strong>
              </div>
            </div>

            {/* Items Table */}
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-800 bg-slate-100 text-left uppercase">
                  <th className="w-10 px-2 py-2 text-center">STT</th>
                  <th className="px-2 py-2">Nội dung / Tên thuốc</th>
                  <th className="w-16 px-2 py-2 text-right">SL</th>
                  <th className="w-24 px-2 py-2 text-right">Đơn giá</th>
                  <th className="w-28 px-2 py-2 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="px-2 py-2 text-center text-slate-500">{idx + 1}</td>
                    <td className="px-2 py-2">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                        {data.invoiceType === 'COMBINED' && item.itemType && (
                          <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            {ITEM_TYPE_LABEL[item.itemType]}
                          </span>
                        )}
                        <span>{item.description}</span>
                      </div>
                      {item.medicine?.nationalDrugCode && (
                        <div className="text-[10px] text-slate-500">
                          SĐK: <span className="font-mono">{item.medicine.nationalDrugCode}</span>
                        </div>
                      )}
                      {item.usageInstruction && (
                        <div className="mt-0.5 italic text-teal-800">
                          Cách dùng: {item.usageInstruction}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right font-mono">{Number(item.quantity)}</td>
                    <td className="px-2 py-2 text-right font-mono">
                      {Number(item.unitPrice).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-semibold">
                      {Number(item.totalPrice).toLocaleString('vi-VN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Combined Breakdown (if COMBINED invoice) */}
            {data.invoiceType === 'COMBINED' && (
              <div className="his-print-avoid-break mt-3 flex flex-wrap gap-x-4 gap-y-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                {(
                  ['EXAMINATION', 'CLS_SERVICE', 'OPTICAL_PRODUCT', 'MEDICINE'] as const
                ).map((type) => {
                  const sum = data.items
                    .filter((it) => it.itemType === type)
                    .reduce((acc, it) => acc + Number(it.totalPrice), 0);
                  if (sum <= 0) return null;
                  return (
                    <span key={type}>
                      {ITEM_TYPE_LABEL[type]}:{' '}
                      <strong className="font-mono text-slate-900">
                        {sum.toLocaleString('vi-VN')} đ
                      </strong>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Totals */}
            <div className="his-print-avoid-break mt-4 space-y-1.5 border-t border-slate-800 pt-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Tạm tính:</span>
                <span className="tabular-nums font-semibold">
                  {Number(data.subtotalAmount).toLocaleString('vi-VN')} đ
                </span>
              </div>
              {Number(data.discountAmount) > 0 && (
                <div className="flex justify-between text-rose-700">
                  <span>Giảm giá / Miễn giảm:</span>
                  <span className="tabular-nums font-semibold">
                    - {Number(data.discountAmount).toLocaleString('vi-VN')} đ
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-slate-900">
                <span>{inv.totalLabel}</span>
                <span className="tabular-nums text-teal-800">
                  {Number(data.totalAmount).toLocaleString('vi-VN')} đ
                </span>
              </div>
              <div className="pt-1 italic text-slate-700">
                {inv.amountInWordsLabel} <strong>{readNumberVi(Number(data.totalAmount))}</strong>
              </div>
              {data.notes && (
                <div className="pt-1 text-slate-600">Ghi chú: {data.notes}</div>
              )}
            </div>

            {/* Signatures */}
            <div className="his-print-avoid-break mt-8 grid grid-cols-2 gap-6 text-center text-xs">
              <div>
                <div className="font-bold uppercase">{inv.payerSignatureTitle}</div>
                <div className="text-[11px] italic text-slate-500">{inv.signatureHint}</div>
                <div className="mt-12 font-semibold">{customerName}</div>
              </div>
              <div>
                <div className="font-bold uppercase">
                  {data.isRetailPharmacy
                    ? inv.retailCashierSignatureTitle
                    : inv.cashierSignatureTitle}
                </div>
                <div className="text-[11px] italic text-slate-500">{inv.signatureHint}</div>
                <div className="mt-12 font-semibold">{data.cashier?.fullName || ''}</div>
              </div>
            </div>

            {inv.footerNote && (
              <div className="his-print-avoid-break mt-5 border-t border-slate-300 pt-2 text-center text-[11px] italic text-slate-600">
                {inv.footerNote}
              </div>
            )}
          </div>
        )}
      </div>
    </PrintModalPortal>
  );
}
