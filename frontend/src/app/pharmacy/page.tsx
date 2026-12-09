'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  History,
  Minus,
  Package,
  Pill,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { ClinicalNotice } from '@/components/ui';
import { apiClient } from '@/lib/api';
import { getCached, isCacheFresh, setCached } from '@/lib/client-cache';

const InvoicePrintModal = dynamic(
  () => import('@/components/billing/InvoicePrintModal').then((m) => m.InvoicePrintModal),
  { ssr: false },
);
const PrescriptionPrintModal = dynamic(
  () => import('@/components/doctor/PrescriptionPrintModal').then((m) => m.PrescriptionPrintModal),
  { ssr: false },
);
import { useT } from '@/lib/i18n';
import {
  DrugType,
  InvoiceStatus,
  MedicineItem,
  PaymentMethod,
} from '@/types/his.types';

interface CartItem {
  medicine: MedicineItem;
  quantity: number;
  usageInstruction: string;
}

interface RetailInvoiceRow {
  id: string;
  invoiceCode: string;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  customerName?: string | null;
  customerPhone?: string | null;
  subtotalAmount: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  vietqrTransactionRef?: string | null;
  vietqrPayload?: { qrImageUrl?: string } | null;
  cashier?: { fullName: string } | null;
  items?: {
    id: string;
    description: string;
    quantity: number | string;
    totalPrice: number | string;
  }[];
  paidAt?: string | null;
  createdAt: string;
}

interface DoctorPrescriptionRow {
  id: string;
  nationalPrescriptionCode: string;
  isPaid: boolean;
  isDispensed: boolean;
  totalMedicineAmount: number;
  patient: { patientCode: string; fullName: string; phone: string };
  visit: { id: string; visitCode: string };
  doctor: { fullName: string; maLienThongBacSi: string };
  items: {
    id: string;
    medicineName: string;
    nationalDrugCode: string;
    quantity: number | string;
    unit: string;
    usageInstruction: string;
    totalPrice: number | string;
  }[];
  createdAt: string;
}

interface DispenseQueueResponse {
  date: string;
  unpaidPrescriptions: DoctorPrescriptionRow[];
  readyToDispense: DoctorPrescriptionRow[];
  dispensedToday: DoctorPrescriptionRow[];
}

type PharmacyTab = 'pos' | 'dispense' | 'catalog' | 'history';
type HistoryPeriod = 'day' | 'month' | 'year' | 'all';

const DRUG_TYPE_BADGE: Record<DrugType, string> = {
  NORMAL: 'bg-slate-100 text-slate-700 border border-slate-200',
  ANTIBIOTIC: 'bg-amber-50 text-amber-800 border border-amber-200',
  PSYCHOTROPIC: 'bg-orange-50 text-orange-800 border border-orange-200',
  NARCOTIC: 'bg-rose-50 text-rose-800 border border-rose-200',
};

const DRUG_TYPE_LABEL: Record<DrugType, string> = {
  NORMAL: 'Thông thường',
  ANTIBIOTIC: 'Kháng sinh',
  PSYCHOTROPIC: 'Hướng thần',
  NARCOTIC: 'Gây nghiện',
};

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Tiền mặt',
  VIETQR: 'VietQR',
  CARD: 'Thẻ POS',
  BANK_TRANSFER: 'Chuyển khoản',
};

export default function PharmacyPage() {
  const { t } = useT();
  const [tab, setTab] = useState<PharmacyTab>('pos');
  const [medicines, setMedicines] = useState<MedicineItem[]>(
    () => getCached<MedicineItem[]>('catalog:medicines:active') ?? [],
  );
  const [dispenseQueue, setDispenseQueue] = useState<DispenseQueueResponse | null>(
    () => getCached<DispenseQueueResponse>('pharmacy:dispense-queue') ?? null,
  );
  const [retailInvoices, setRetailInvoices] = useState<RetailInvoiceRow[]>([]);
  const [loadingMeds, setLoadingMeds] = useState(false);

  // Catalog search/filter (shared by POS & full catalog view)
  const [medSearch, setMedSearch] = useState('');
  const [medDrugType, setMedDrugType] = useState<string>('');
  const [onlyInStock, setOnlyInStock] = useState(true);
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Retail POS Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [cashGiven, setCashGiven] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingSale, setSubmittingSale] = useState(false);

  // Retail History Filters
  const [historyPeriod, setHistoryPeriod] = useState<HistoryPeriod>('day');
  const [historyDate, setHistoryDate] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [historySearch, setHistorySearch] = useState('');

  // Modals & Notice
  const [activeQrInvoice, setActiveQrInvoice] = useState<RetailInvoiceRow | null>(null);
  const [printInvoiceId, setPrintInvoiceId] = useState<string | null>(null);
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

  const loadMedicines = useCallback(async (force = true) => {
    if (!force && isCacheFresh('catalog:medicines:active', 3 * 60 * 1000)) {
      return;
    }
    const hasCached = Boolean(getCached<MedicineItem[]>('catalog:medicines:active'));
    if (!hasCached) setLoadingMeds(true);
    try {
      const { data } = await apiClient.get<MedicineItem[]>('/catalogs/medicines', {
        params: { isActive: true, limit: 1000 },
      });
      setCached('catalog:medicines:active', data);
      setMedicines(data);
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setLoadingMeds(false);
    }
  }, []);

  const loadDispenseQueue = useCallback(async () => {
    try {
      const { data } = await apiClient.get<DispenseQueueResponse>('/billing/pharmacy/dispense-queue');
      setCached('pharmacy:dispense-queue', data);
      setDispenseQueue(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, []);

  const loadRetailHistory = useCallback(async () => {
    try {
      const { data } = await apiClient.get<RetailInvoiceRow[]>('/billing/invoices', {
        params: {
          period: historyPeriod,
          date: historyDate,
          isRetailPharmacy: true,
          search: historySearch.trim() || undefined,
          limit: 200,
        },
      });
      setRetailInvoices(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [historyPeriod, historyDate, historySearch]);

  useEffect(() => {
    void loadMedicines(false);
    void loadDispenseQueue();
  }, [loadMedicines, loadDispenseQueue]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRetailHistory();
    }, historySearch.trim() ? 200 : 0);
    return () => clearTimeout(timer);
  }, [loadRetailHistory, historySearch]);

  // Filtered medicines (instant client-side filtering across all 482+ medicines!)
  const filteredMedicines = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    return medicines.filter((m) => {
      if (medDrugType && m.drugType !== medDrugType) return false;
      if (onlyInStock && m.stockQuantity <= 0) return false;
      if (onlyLowStock && m.stockQuantity >= 20) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.activeIngredient.toLowerCase().includes(q) ||
        m.internalCode.toLowerCase().includes(q) ||
        m.nationalDrugCode.toLowerCase().includes(q)
      );
    });
  }, [medicines, medSearch, medDrugType, onlyInStock, onlyLowStock]);

  // Cart helpers
  function addToCart(med: MedicineItem) {
    if (med.stockQuantity <= 0) {
      notify('err', `Thuốc "${med.name}" hiện đã hết tồn kho`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.medicine.id === med.id);
      if (existing) {
        if (existing.quantity + 1 > med.stockQuantity) {
          notify('err', `Vượt quá tồn kho hiện tại (${med.stockQuantity} ${med.unit})`);
          return prev;
        }
        return prev.map((c) =>
          c.medicine.id === med.id ? { ...c, quantity: c.quantity + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          medicine: med,
          quantity: 1,
          usageInstruction: med.route ? `${med.route} theo hướng dẫn` : 'Uống sau ăn',
        },
      ];
    });
  }

  function updateCartQty(medicineId: string, nextQty: number) {
    setCart((prev) => {
      if (nextQty <= 0) return prev.filter((c) => c.medicine.id !== medicineId);
      return prev.map((c) => {
        if (c.medicine.id !== medicineId) return c;
        const clamped = Math.min(nextQty, c.medicine.stockQuantity);
        return { ...c, quantity: clamped };
      });
    });
  }

  function updateCartUsage(medicineId: string, usageInstruction: string) {
    setCart((prev) =>
      prev.map((c) => (c.medicine.id === medicineId ? { ...c, usageInstruction } : c)),
    );
  }

  function removeFromCart(medicineId: string) {
    setCart((prev) => prev.filter((c) => c.medicine.id !== medicineId));
  }

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + Number(item.medicine.unitPrice) * item.quantity, 0),
    [cart],
  );
  const discountNum = Math.max(0, Number(discountAmount) || 0);
  const cartTotal = Math.max(0, cartSubtotal - discountNum);
  const cashGivenNum = Number(cashGiven) || 0;
  const changeAmount = Math.max(0, cashGivenNum - cartTotal);

  async function handleCheckoutRetailSale() {
    if (cart.length === 0) {
      notify('err', 'Vui lòng chọn ít nhất 1 loại thuốc vào đơn bán lẻ');
      return;
    }
    setSubmittingSale(true);
    try {
      const { data } = await apiClient.post<RetailInvoiceRow>('/billing/pharmacy/retail-sale', {
        customerName: customerName.trim() || 'Khách mua lẻ nhà thuốc',
        customerPhone: customerPhone.trim() || undefined,
        paymentMethod,
        discountAmount: discountNum,
        notes: notes.trim() || undefined,
        items: cart.map((c) => ({
          medicineId: c.medicine.id,
          quantity: c.quantity,
          usageInstruction: c.usageInstruction.trim() || undefined,
        })),
      });

      // Clear cart
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountAmount('0');
      setCashGiven('');
      setNotes('');

      if (paymentMethod === 'VIETQR') {
        setActiveQrInvoice(data);
        notify('ok', `Đã tạo đơn bán lẻ VietQR ${data.invoiceCode} — chờ đối soát thanh toán`);
      } else {
        notify(
          'ok',
          `Bán lẻ thành công ${data.invoiceCode} (${Number(data.totalAmount).toLocaleString('vi-VN')} đ) — đã trừ tồn kho!`,
        );
        setPrintInvoiceId(data.id);
      }

      void loadMedicines();
      void loadRetailHistory();
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setSubmittingSale(false);
    }
  }

  async function handleConfirmRetailVietQr(invoiceId: string) {
    try {
      await apiClient.post(`/billing/invoices/${invoiceId}/confirm-vietqr`);
      notify('ok', 'Đã đối soát VietQR đơn bán lẻ & tự động trừ tồn kho!');
      setActiveQrInvoice(null);
      setPrintInvoiceId(invoiceId);
      void loadMedicines();
      void loadRetailHistory();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleCollectDoctorRx(rx: DoctorPrescriptionRow, method: PaymentMethod) {
    try {
      const { data } = await apiClient.post<RetailInvoiceRow>('/billing/invoices', {
        visitId: rx.visit.id,
        invoiceType: 'MEDICINE',
        paymentMethod: method,
        prescriptionIds: [rx.id],
      });
      if (method === 'VIETQR') {
        setActiveQrInvoice(data);
        notify('ok', `Đã tạo VietQR cho đơn thuốc ${rx.nationalPrescriptionCode}`);
      } else {
        notify('ok', `Đã thu tiền đơn thuốc ${rx.nationalPrescriptionCode} (${data.invoiceCode})`);
        setPrintInvoiceId(data.id);
      }
      void loadDispenseQueue();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleDispenseDoctorRx(rx: DoctorPrescriptionRow) {
    try {
      await apiClient.post(`/prescriptions/${rx.id}/dispense`);
      notify('ok', `Đã phát thuốc & trừ kho cho đơn ${rx.nationalPrescriptionCode}`);
      void loadDispenseQueue();
      void loadMedicines();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  const lowStockCount = useMemo(
    () => medicines.filter((m) => m.stockQuantity < 20).length,
    [medicines],
  );
  const totalStockUnits = useMemo(
    () => medicines.reduce((sum, m) => sum + m.stockQuantity, 0),
    [medicines],
  );
  const filteredRetailPaidTotal = useMemo(
    () =>
      retailInvoices
        .filter((i) => i.status === 'PAID')
        .reduce((sum, i) => sum + Number(i.totalAmount), 0),
    [retailInvoices],
  );

  const cartQtyMap = useMemo(
    () => new Map(cart.map((c) => [c.medicine.id, c.quantity])),
    [cart],
  );

  return (
    <AppShell
      title={t.pharmacy.pageTitle}
      allowedRoles={['CASHIER', 'DOCTOR', 'ADMIN']}
    >
      <ClinicalNotice notice={notice} />

      {/* VietQR Retail Preview */}
      {activeQrInvoice && (
        <div className="mb-5 rounded-xl border border-teal-300 bg-teal-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-bold text-teal-900">
                <QrCode className="h-4 w-4" /> Thanh toán VietQR Nhà thuốc —{' '}
                {activeQrInvoice.invoiceCode}
              </div>
              <div className="text-xs text-teal-800">
                Ref: <strong className="font-mono">{activeQrInvoice.vietqrTransactionRef}</strong> •
                Số tiền:{' '}
                <strong>{Number(activeQrInvoice.totalAmount).toLocaleString('vi-VN')} đ</strong>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handleConfirmRetailVietQr(activeQrInvoice.id)}
                  className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Xác nhận đã nhận tiền & Trừ kho
                </button>
                <button
                  type="button"
                  onClick={() => setActiveQrInvoice(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Đóng
                </button>
              </div>
            </div>
            {activeQrInvoice.vietqrPayload?.qrImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activeQrInvoice.vietqrPayload.qrImageUrl}
                alt="VietQR Retail"
                className="h-36 w-36 rounded-lg border border-slate-200 bg-white p-1"
              />
            )}
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#164E63]">
            <span>{t.pharmacy.kpiActiveMeds}</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ECFEFF] text-[#0E7490]">
              <Pill className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#0F172A] tabular-nums">
            {medicines.length}
          </div>
          <div className="text-[11px] font-medium text-emerald-700">
            100% chuẩn Mã dược Quốc gia BYT
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#164E63]">
            <span>{t.pharmacy.kpiTotalStock}</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <Package className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#0E7490] tabular-nums">
            {totalStockUnits.toLocaleString('vi-VN')}
          </div>
          <div className="text-[11px] text-amber-700">
            {lowStockCount > 0 ? `${lowStockCount} thuốc sắp hết (< 20)` : 'Tồn kho ổn định'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Đơn bác sĩ chờ phát hôm nay</span>
            <CheckCircle2 className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">
            {(dispenseQueue?.readyToDispense.length ?? 0) +
              (dispenseQueue?.unpaidPrescriptions.length ?? 0)}
          </div>
          <div className="text-[11px] text-slate-500">
            Đã trả tiền: {dispenseQueue?.readyToDispense.length ?? 0} · Chưa thu:{' '}
            {dispenseQueue?.unpaidPrescriptions.length ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-teal-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-teal-800">
            <span>Doanh thu bán lẻ ({historyPeriod === 'day' ? 'Ngày' : historyPeriod === 'month' ? 'Tháng' : historyPeriod === 'year' ? 'Năm' : 'Tất cả'})</span>
            <Banknote className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-1 text-2xl font-extrabold text-teal-700">
            {filteredRetailPaidTotal.toLocaleString('vi-VN')} đ
          </div>
          <div className="text-[11px] text-slate-500">
            {retailInvoices.filter((i) => i.status === 'PAID').length} hóa đơn bán lẻ
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'pos' as PharmacyTab, label: `Kê đơn bán lẻ & Thu tiền (${cart.length})`, icon: ShoppingCart },
            {
              id: 'dispense' as PharmacyTab,
              label: `Đơn Bác sĩ chờ phát (${
                (dispenseQueue?.readyToDispense.length ?? 0) +
                (dispenseQueue?.unpaidPrescriptions.length ?? 0)
              })`,
              icon: Pill,
            },
            {
              id: 'catalog' as PharmacyTab,
              label: `Toàn bộ Danh mục Thuốc (${medicines.length})`,
              icon: Package,
            },
            {
              id: 'history' as PharmacyTab,
              label: `Lịch sử Bán lẻ (${retailInvoices.length})`,
              icon: History,
            },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  tab === t.id
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => {
            void loadMedicines();
            void loadDispenseQueue();
            void loadRetailHistory();
          }}
          className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingMeds ? 'animate-spin' : ''}`} /> Làm mới
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: KÊ ĐƠN BÁN LẺ & THU TIỀN (POS NHÀ THUỐC)                   */}
      {/* ================================================================= */}
      {tab === 'pos' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* LEFT: FULL CLINIC MEDICINE CATALOG PICKER */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
              <div className="relative min-w-52 flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  placeholder="Tìm nhanh thuốc theo tên, hoạt chất, mã nội bộ, Số ĐKLH..."
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-sm"
                />
              </div>
              <select
                value={medDrugType}
                onChange={(e) => setMedDrugType(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="">Tất cả nhóm thuốc</option>
                <option value="NORMAL">Thông thường</option>
                <option value="ANTIBIOTIC">Kháng sinh</option>
                <option value="PSYCHOTROPIC">Hướng thần</option>
                <option value="NARCOTIC">Gây nghiện</option>
              </select>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyInStock}
                  onChange={(e) => setOnlyInStock(e.target.checked)}
                  className="h-3.5 w-3.5 accent-teal-600"
                />
                Còn hàng
              </label>
            </div>

            <div className="max-h-[680px] overflow-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Thuốc / Hoạt chất / SĐK</th>
                    <th className="px-3 py-2.5 text-right">Giá bán</th>
                    <th className="px-3 py-2.5 text-right">Tồn</th>
                    <th className="px-3 py-2.5 text-right">Chọn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMedicines.slice(0, 150).map((m) => {
                    const inCartQty = cartQtyMap.get(m.id) || 0;
                    return (
                      <tr
                        key={m.id}
                        className={`hover:bg-teal-50/40 ${inCartQty > 0 ? 'bg-teal-50/30' : ''}`}
                      >
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{m.name}</span>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${DRUG_TYPE_BADGE[m.drugType]}`}
                            >
                              {DRUG_TYPE_LABEL[m.drugType]}
                            </span>
                          </div>
                          <div className="max-w-md truncate text-[11px] text-slate-500">
                            {m.activeIngredient}
                            {m.concentration ? ` · ${m.concentration}` : ''}
                          </div>
                          <div className="font-mono text-[10px] text-teal-700">
                            {m.internalCode} · SĐK: {m.nationalDrugCode}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-teal-700">
                          {Number(m.unitPrice).toLocaleString('vi-VN')} đ
                          <div className="text-[10px] font-normal text-slate-400">/{m.unit}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          <span
                            className={
                              m.stockQuantity < 20
                                ? 'font-bold text-rose-600'
                                : 'font-semibold text-slate-700'
                            }
                          >
                            {m.stockQuantity}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={m.stockQuantity <= 0}
                            onClick={() => addToCart(m)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                              inCartQty > 0
                                ? 'bg-teal-700 text-white'
                                : 'bg-teal-600 text-white hover:bg-teal-700'
                            }`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {inCartQty > 0 ? `Thêm (${inCartQty})` : 'Thêm'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredMedicines.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                        Không tìm thấy thuốc phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {filteredMedicines.length > 150 && (
                <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-center text-[11px] text-slate-500">
                  Đang hiển thị 150/{filteredMedicines.length} thuốc — nhập tên/hoạt chất để lọc
                  nhanh hơn, hoặc xem toàn bộ ở tab &quot;Toàn bộ Danh mục Thuốc&quot;.
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: RETAIL PRESCRIPTION CART & CHECKOUT */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ShoppingCart className="h-4 w-4 text-teal-600" />
                  Đơn Thuốc Bán Lẻ ({cart.length} loại)
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Xóa giỏ
                  </button>
                )}
              </div>

              {/* Customer Info */}
              <div className="mb-3 grid grid-cols-2 gap-2">
                <input
                  placeholder="Tên khách hàng (mặc định: Khách lẻ)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <input
                  placeholder="Số điện thoại khách"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>

              {/* Cart Items */}
              <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {cart.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 py-10 text-center text-xs text-slate-400">
                    Bấm <strong>+ Thêm</strong> ở danh mục thuốc bên trái để kê đơn bán lẻ
                  </div>
                ) : (
                  cart.map((c) => (
                    <div
                      key={c.medicine.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900">{c.medicine.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {Number(c.medicine.unitPrice).toLocaleString('vi-VN')} đ/
                            {c.medicine.unit} · Tồn: {c.medicine.stockQuantity}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(c.medicine.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(c.medicine.id, c.quantity - 1)}
                            className="rounded border border-slate-300 bg-white p-1 hover:bg-slate-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={c.medicine.stockQuantity}
                            value={c.quantity}
                            onChange={(e) =>
                              updateCartQty(c.medicine.id, Math.max(1, Number(e.target.value) || 1))
                            }
                            className="w-14 rounded border border-slate-300 bg-white py-0.5 text-center font-mono font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => updateCartQty(c.medicine.id, c.quantity + 1)}
                            className="rounded border border-slate-300 bg-white p-1 hover:bg-slate-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <span className="ml-1 text-[11px] text-slate-500">{c.medicine.unit}</span>
                        </div>
                        <div className="font-mono font-bold text-teal-700">
                          {(Number(c.medicine.unitPrice) * c.quantity).toLocaleString('vi-VN')} đ
                        </div>
                      </div>

                      <input
                        placeholder="Cách dùng (VD: Uống sáng 1 viên, tối 1 viên sau ăn)"
                        value={c.usageInstruction}
                        onChange={(e) => updateCartUsage(c.medicine.id, e.target.value)}
                        className="mt-2 w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px]"
                      />
                    </div>
                  ))
                )}
              </div>

              {/* Payment Controls */}
              <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: 'CASH', label: 'Tiền mặt', icon: Banknote },
                      { id: 'VIETQR', label: 'VietQR', icon: QrCode },
                      { id: 'CARD', label: 'Thẻ', icon: CreditCard },
                      { id: 'BANK_TRANSFER', label: 'CK', icon: Receipt },
                    ] as const
                  ).map((pm) => {
                    const Icon = pm.icon;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-semibold ${
                          paymentMethod === pm.id
                            ? 'border-teal-600 bg-teal-50 text-teal-800'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" /> {pm.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Giảm giá (VNĐ)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={cartSubtotal}
                      step={1000}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  {paymentMethod === 'CASH' && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Tiền khách đưa (VNĐ)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        placeholder={String(cartTotal)}
                        value={cashGiven}
                        onChange={(e) => setCashGiven(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                      />
                    </div>
                  )}
                </div>

                <input
                  placeholder="Lời dặn dược sĩ / Ghi chú đơn bán lẻ..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />

                <div className="space-y-1 rounded-xl bg-teal-50/70 p-3 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Tạm tính:</span>
                    <span className="font-mono">{cartSubtotal.toLocaleString('vi-VN')} đ</span>
                  </div>
                  {discountNum > 0 && (
                    <div className="flex justify-between text-rose-700">
                      <span>Giảm giá:</span>
                      <span className="font-mono">- {discountNum.toLocaleString('vi-VN')} đ</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-teal-200 pt-1 text-base font-extrabold text-teal-900">
                    <span>THÀNH TIỀN:</span>
                    <span className="font-mono">{cartTotal.toLocaleString('vi-VN')} đ</span>
                  </div>
                  {paymentMethod === 'CASH' && cashGivenNum > 0 && (
                    <div className="flex justify-between font-semibold text-emerald-700">
                      <span>Tiền thối lại:</span>
                      <span className="font-mono">{changeAmount.toLocaleString('vi-VN')} đ</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={submittingSale || cart.length === 0}
                  onClick={() => void handleCheckoutRetailSale()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-teal-700 disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" />
                  {submittingSale
                    ? 'Đang xuất đơn...'
                    : paymentMethod === 'VIETQR'
                      ? 'Tạo VietQR Bán Lẻ'
                      : 'Thu tiền & In Hóa đơn Bán lẻ'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: PHÁT THUỐC THEO ĐƠN BÁC SĨ KÊ                              */}
      {/* ================================================================= */}
      {tab === 'dispense' && (
        <div className="space-y-5">
          {/* Ready to dispense (PAID, not dispensed) */}
          <div className="rounded-xl border border-emerald-200 bg-white">
            <div className="border-b border-emerald-100 bg-emerald-50/70 px-4 py-3 text-sm font-bold text-emerald-900">
              Đã thanh toán — Chờ Nhà thuốc phát thuốc ({dispenseQueue?.readyToDispense.length ?? 0})
            </div>
            <div className="divide-y divide-slate-100">
              {!dispenseQueue?.readyToDispense.length ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Không có đơn thuốc đã thanh toán nào đang chờ phát.
                </div>
              ) : (
                dispenseQueue.readyToDispense.map((rx) => (
                  <div key={rx.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-teal-700">
                          {rx.nationalPrescriptionCode}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          ĐÃ THU TIỀN
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {rx.patient.fullName} ({rx.patient.phone})
                      </div>
                      <div className="text-slate-500">
                        BS kê: {rx.doctor.fullName} · {rx.items.length} thuốc · Tổng:{' '}
                        <strong>{rx.totalMedicineAmount.toLocaleString('vi-VN')} đ</strong>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintRxId(rx.id)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        In đơn QR
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDispenseDoctorRx(rx)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Xác nhận Phát thuốc (Trừ kho)
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Unpaid doctor prescriptions */}
          <div className="rounded-xl border border-amber-200 bg-white">
            <div className="border-b border-amber-100 bg-amber-50/70 px-4 py-3 text-sm font-bold text-amber-900">
              Đơn Bác sĩ chưa thanh toán ({dispenseQueue?.unpaidPrescriptions.length ?? 0})
            </div>
            <div className="divide-y divide-slate-100">
              {!dispenseQueue?.unpaidPrescriptions.length ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Không có đơn bác sĩ nào chưa thu tiền hôm nay.
                </div>
              ) : (
                dispenseQueue.unpaidPrescriptions.map((rx) => (
                  <div key={rx.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="space-y-0.5 text-xs">
                      <div className="font-mono font-bold text-teal-700">
                        {rx.nationalPrescriptionCode}
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {rx.patient.fullName} ({rx.patient.phone})
                      </div>
                      <div className="text-slate-500">
                        {rx.items.length} thuốc · Tổng:{' '}
                        <strong className="text-teal-700">
                          {rx.totalMedicineAmount.toLocaleString('vi-VN')} đ
                        </strong>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCollectDoctorRx(rx, 'CASH')}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        Thu tiền mặt
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCollectDoctorRx(rx, 'VIETQR')}
                        className="rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                      >
                        VietQR
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: TOÀN BỘ DANH MỤC THUỐC PHÒNG KHÁM                          */}
      {/* ================================================================= */}
      {tab === 'catalog' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="relative min-w-64 flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                placeholder="Tìm trong toàn bộ danh mục thuốc (tên, hoạt chất, mã nội bộ, Số ĐKLH)..."
                value={medSearch}
                onChange={(e) => setMedSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
              />
            </div>
            <select
              value={medDrugType}
              onChange={(e) => setMedDrugType(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Tất cả phân loại thuốc</option>
              <option value="NORMAL">Thông thường (NORMAL)</option>
              <option value="ANTIBIOTIC">Kháng sinh (ANTIBIOTIC)</option>
              <option value="PSYCHOTROPIC">Hướng thần (PSYCHOTROPIC)</option>
              <option value="NARCOTIC">Gây nghiện (NARCOTIC)</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs font-medium text-amber-800">
              <input
                type="checkbox"
                checked={onlyLowStock}
                onChange={(e) => setOnlyLowStock(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-600"
              />
              Sắp hết hàng (&lt; 20)
            </label>
            <span className="text-xs font-semibold text-slate-500">
              Hiển thị {filteredMedicines.length}/{medicines.length} thuốc
            </span>
          </div>

          <div className="max-h-[680px] overflow-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Mã nội bộ</th>
                  <th className="px-4 py-3">Tên thuốc / Hoạt chất</th>
                  <th className="px-4 py-3">Hàm lượng / Đường dùng</th>
                  <th className="px-4 py-3">Mã Dược QG (BYT)</th>
                  <th className="px-4 py-3">Phân loại</th>
                  <th className="px-4 py-3 text-right">Giá bán</th>
                  <th className="px-4 py-3 text-right">Tồn kho</th>
                  <th className="px-4 py-3 text-right">Bán lẻ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMedicines.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-600">
                      {m.internalCode}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{m.name}</div>
                      <div className="max-w-xs truncate text-[11px] text-slate-500">
                        {m.activeIngredient}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      <div>{m.concentration || '—'}</div>
                      <div className="text-[11px] text-slate-400">
                        {[m.dosageForm, m.route].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono font-semibold text-teal-700">
                        {m.nationalDrugCode}
                      </div>
                      {m.mohCodeCompliance?.valid !== false ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Chuẩn BYT
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700">
                          <AlertTriangle className="h-3 w-3" /> Cần kiểm tra
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${DRUG_TYPE_BADGE[m.drugType]}`}
                      >
                        {DRUG_TYPE_LABEL[m.drugType]}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-teal-700">
                      {Number(m.unitPrice).toLocaleString('vi-VN')} đ/{m.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">
                      <span className={m.stockQuantity < 20 ? 'text-rose-600' : 'text-slate-800'}>
                        {m.stockQuantity}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={m.stockQuantity <= 0}
                        onClick={() => {
                          addToCart(m);
                          setTab('pos');
                        }}
                        className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-40"
                      >
                        + Kê bán
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: LỊCH SỬ BÁN LẺ NHÀ THUỐC                                   */}
      {/* ================================================================= */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'day' as HistoryPeriod, label: 'Hôm nay' },
                { id: 'month' as HistoryPeriod, label: 'Tháng này' },
                { id: 'year' as HistoryPeriod, label: 'Năm nay' },
                { id: 'all' as HistoryPeriod, label: 'Tất cả' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setHistoryPeriod(p.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    historyPeriod === p.id
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <input
                type="date"
                value={historyDate}
                onChange={(e) => setHistoryDate(e.target.value)}
                className="ml-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <div className="relative ml-1">
                <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  placeholder="Tìm mã NT..., khách, SĐT..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs"
                />
              </div>
            </div>
            <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              Tổng bán lẻ:{' '}
              <strong className="font-mono text-sm">
                {filteredRetailPaidTotal.toLocaleString('vi-VN')} đ
              </strong>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Mã hóa đơn / Thời gian</th>
                  <th className="px-4 py-3">Khách hàng</th>
                  <th className="px-4 py-3">Số khoản thuốc</th>
                  <th className="px-4 py-3">Thanh toán</th>
                  <th className="px-4 py-3 text-right">Tổng tiền</th>
                  <th className="px-4 py-3 text-right">In hóa đơn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {retailInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                      Chưa có hóa đơn bán lẻ nào trong kỳ đã chọn.
                    </td>
                  </tr>
                ) : (
                  retailInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-bold text-teal-800">
                          {inv.invoiceCode}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(inv.paidAt || inv.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-slate-900">
                          {inv.customerName || 'Khách mua lẻ'}
                        </div>
                        <div className="text-slate-500">{inv.customerPhone || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {inv.items?.length || 0} loại thuốc
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold">{PAYMENT_LABEL[inv.paymentMethod]}</span> •{' '}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            inv.status === 'PAID'
                              ? 'bg-emerald-100 text-emerald-800'
                              : inv.status === 'VOIDED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {Number(inv.totalAmount).toLocaleString('vi-VN')} đ
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setPrintInvoiceId(inv.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          <Printer className="h-3 w-3" /> In phiếu
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {printInvoiceId && (
        <InvoicePrintModal
          invoiceId={printInvoiceId}
          onClose={() => setPrintInvoiceId(null)}
        />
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
