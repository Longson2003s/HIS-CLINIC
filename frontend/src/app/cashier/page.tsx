'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Ban,
  Banknote,
  CheckCircle2,
  CreditCard,
  Glasses,
  History,
  Layers,
  Pill,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  Stethoscope,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { apiClient } from '@/lib/api';
import { toast } from '@/store/toast.store';
import { getCached, setCached } from '@/lib/client-cache';

const PrescriptionPrintModal = dynamic(
  () => import('@/components/doctor/PrescriptionPrintModal').then((m) => m.PrescriptionPrintModal),
  { ssr: false },
);
const InvoicePrintModal = dynamic(
  () => import('@/components/billing/InvoicePrintModal').then((m) => m.InvoicePrintModal),
  { ssr: false },
);
import { useT } from '@/lib/i18n';
import { hasRole, useAuthStore } from '@/store/auth.store';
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
    patient: { id?: string; patientCode: string; fullName: string; phone: string };
    room: { name: string };
  };
}

interface PendingPrescription {
  id: string;
  nationalPrescriptionCode: string;
  totalMedicineAmount: number;
  patient: { id?: string; patientCode: string; fullName: string; phone: string };
  visit: { id: string; visitCode: string };
  items: { id: string; medicineName: string; quantity: number | string; totalPrice: number | string }[];
}

interface InvoiceRow {
  id: string;
  invoiceCode: string;
  invoiceType: InvoiceType;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  isRetailPharmacy: boolean;
  customerName?: string | null;
  customerPhone?: string | null;
  subtotalAmount: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  vietqrTransactionRef?: string | null;
  vietqrPayload?: { qrImageUrl?: string } | null;
  voidReason?: string | null;
  patient?: { patientCode: string; fullName: string; phone: string } | null;
  visit?: { visitCode: string } | null;
  cashier?: { fullName: string } | null;
  items?: { id: string; description: string; quantity: number | string; totalPrice: number | string }[];
  paidAt?: string | null;
  createdAt: string;
}

interface PendingOpticalOrder {
  id: string;
  code: string;
  lensProductName?: string | null;
  lensQuantity: number;
  lensUnitPrice: number | string;
  frameProductName?: string | null;
  frameUnitPrice: number | string;
  assemblyFee: number | string;
  totalAmount: number | string;
  patient: { id?: string; patientCode: string; fullName: string; phone: string };
  visit: { id: string; visitCode: string };
}

interface PendingPatientSummary {
  patient: { id: string; patientCode: string; fullName: string; phone: string };
  visits: { id: string; visitCode: string; queueNumber?: number; roomName?: string }[];
  examinationOrders: PendingOrder[];
  clsOrders: PendingOrder[];
  prescriptions: PendingPrescription[];
  opticalPrescriptions: PendingOpticalOrder[];
  totals: {
    examination: number;
    cls: number;
    medicine: number;
    optical: number;
    grandTotal: number;
    itemCount: number;
  };
}

interface PendingResponse {
  date: string;
  examinationOrders: PendingOrder[];
  clsOrders: PendingOrder[];
  unpaidPrescriptions: PendingPrescription[];
  unpaidOpticalPrescriptions?: PendingOpticalOrder[];
  pendingByPatient?: PendingPatientSummary[];
  pendingVietQrInvoices: InvoiceRow[];
}

interface SummaryBucket {
  totalAmount: number;
  invoiceCount: number;
  cashAmount: number;
  vietqrAmount: number;
  otherAmount: number;
  clinicAmount: number;
  pharmacyRetailAmount: number;
}

interface CashierSummary {
  referenceDate: string;
  referenceMonth: string;
  referenceYear: string;
  day: SummaryBucket;
  month: SummaryBucket;
  year: SummaryBucket;
  pendingVietQrCount: number;
  voidPendingCount: number;
}

type ChargeCategory = 'EXAM' | 'CLS' | 'OPTICAL' | 'MEDICINE';

interface CollectModalTarget {
  title: string;
  subtitle: string;
  visitId?: string;
  patientId?: string;
  invoiceType: InvoiceType;
  serviceOrderIds?: string[];
  prescriptionIds?: string[];
  opticalPrescriptionIds?: string[];
  subtotal: number;
  itemsPreview: { label: string; amount: number; category?: ChargeCategory }[];
  categoryTotals?: {
    exam: number;
    cls: number;
    optical: number;
    medicine: number;
  };
}

type CashierTab = 'patient' | 'exam' | 'cls' | 'optical' | 'medicine' | 'vietqr' | 'invoices';

const CHARGE_CATEGORY_META: Record<ChargeCategory, { label: string; badgeCls: string }> = {
  EXAM: { label: 'Tiền khám', badgeCls: 'bg-cyan-50 text-[#0E7490] border-cyan-200' },
  CLS: { label: 'Cận lâm sàng', badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  OPTICAL: { label: 'Đơn kính', badgeCls: 'bg-sky-50 text-sky-800 border-sky-200' },
  MEDICINE: { label: 'Tiền thuốc', badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Tiền mặt',
  VIETQR: 'VietQR',
  CARD: 'Thẻ POS',
  BANK_TRANSFER: 'Chuyển khoản',
};

const INVOICE_TYPE_LABEL: Record<InvoiceType, string> = {
  EXAMINATION: 'Công khám',
  CLS: 'Cận lâm sàng',
  MEDICINE: 'Tiền thuốc',
  OPTICAL: 'Kính thuốc',
  COMBINED: 'Thu gộp',
};

export default function CashierPage() {
  const { t } = useT();
  const user = useAuthStore((s) => s.user);
  const isAdmin = hasRole(user, 'ADMIN');

  const [tab, setTab] = useState<CashierTab>('patient');
  const [excludedChargeKeys, setExcludedChargeKeys] = useState<Record<string, true>>({});
  const [summary, setSummary] = useState<CashierSummary | null>(
    () => getCached<CashierSummary>('cashier:summary') ?? null,
  );
  const [pending, setPending] = useState<PendingResponse | null>(
    () => getCached<PendingResponse>('cashier:pending') ?? null,
  );
  const [invoices, setInvoices] = useState<InvoiceRow[]>(
    () => getCached<InvoiceRow[]>('cashier:invoices:default') ?? [],
  );
  const [pendingSearch, setPendingSearch] = useState('');

  // History filters (chỉ xem tổng doanh thu & lịch sử thu tiền trong ngày hôm nay)
  const [todayDate] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [historySource, setHistorySource] = useState<'all' | 'clinic' | 'retail'>('all');
  const [historyMethod, setHistoryMethod] = useState<string>('');
  const [historyStatus, setHistoryStatus] = useState<string>('');
  const [historySearch, setHistorySearch] = useState('');

  // Collection Modal state
  const [collectTarget, setCollectTarget] = useState<CollectModalTarget | null>(null);
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('CASH');
  const [collectDiscount, setCollectDiscount] = useState('0');
  const [collectCashGiven, setCollectCashGiven] = useState('');
  const [collectNotes, setCollectNotes] = useState('');
  const [collecting, setCollecting] = useState(false);

  // VietQR & Print modals
  const [activeQrInvoice, setActiveQrInvoice] = useState<InvoiceRow | null>(null);
  const [printInvoiceId, setPrintInvoiceId] = useState<string | null>(null);
  const [printRxId, setPrintRxId] = useState<string | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    toast.notify(type, text);
  };

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const loadSummaryAndPending = useCallback(async () => {
    try {
      const [sumRes, pendRes] = await Promise.all([
        apiClient.get<CashierSummary>('/billing/summary', { params: { date: todayDate } }),
        apiClient.get<PendingResponse>('/billing/pending'),
      ]);
      setCached('cashier:summary', sumRes.data);
      setCached('cashier:pending', pendRes.data);
      setSummary(sumRes.data);
      setPending(pendRes.data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [todayDate]);

  const loadHistory = useCallback(async () => {
    try {
      const { data } = await apiClient.get<InvoiceRow[]>('/billing/invoices', {
        params: {
          period: 'day',
          date: todayDate,
          isRetailPharmacy:
            historySource === 'all' ? undefined : historySource === 'retail',
          paymentMethod: historyMethod || undefined,
          status: historyStatus || undefined,
          search: historySearch.trim() || undefined,
          limit: 200,
        },
      });
      if (
        historySource === 'all' &&
        !historyMethod &&
        !historyStatus &&
        !historySearch.trim()
      ) {
        setCached('cashier:invoices:default', data);
      }
      setInvoices(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [todayDate, historySource, historyMethod, historyStatus, historySearch]);

  const loadAll = useCallback(async () => {
    await Promise.all([loadSummaryAndPending(), loadHistory()]);
  }, [loadSummaryAndPending, loadHistory]);

  useEffect(() => {
    void loadSummaryAndPending();
  }, [loadSummaryAndPending]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadHistory();
    }, historySearch.trim() ? 200 : 0);
    return () => clearTimeout(timer);
  }, [loadHistory, historySearch]);

  function toggleChargeKey(key: string) {
    setExcludedChargeKeys((prev) => {
      if (prev[key]) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: true };
    });
  }

  function getPatientChargeKeys(group: PendingPatientSummary): string[] {
    return [
      ...group.examinationOrders.map((o) => `exam:${o.id}`),
      ...group.clsOrders.map((o) => `cls:${o.id}`),
      ...group.opticalPrescriptions.map((o) => `opt:${o.id}`),
      ...group.prescriptions.map((r) => `rx:${r.id}`),
    ];
  }

  function setPatientAllSelected(group: PendingPatientSummary, selectAll: boolean) {
    const keys = getPatientChargeKeys(group);
    setExcludedChargeKeys((prev) => {
      const next = { ...prev };
      for (const k of keys) {
        if (selectAll) delete next[k];
        else next[k] = true;
      }
      return next;
    });
  }

  function openCollectPatientCombinedModal(group: PendingPatientSummary) {
    const selectedExam = group.examinationOrders.filter((o) => !excludedChargeKeys[`exam:${o.id}`]);
    const selectedCls = group.clsOrders.filter((o) => !excludedChargeKeys[`cls:${o.id}`]);
    const selectedOpt = group.opticalPrescriptions.filter((o) => !excludedChargeKeys[`opt:${o.id}`]);
    const selectedRx = group.prescriptions.filter((r) => !excludedChargeKeys[`rx:${r.id}`]);

    const serviceOrderIds = [...selectedExam, ...selectedCls].map((o) => o.id);
    const opticalPrescriptionIds = selectedOpt.map((o) => o.id);
    const prescriptionIds = selectedRx.map((r) => r.id);

    if (
      serviceOrderIds.length === 0 &&
      opticalPrescriptionIds.length === 0 &&
      prescriptionIds.length === 0
    ) {
      notify('err', 'Vui lòng chọn ít nhất 1 khoản cần thu của bệnh nhân');
      return;
    }

    const itemsPreview: { label: string; amount: number; category?: ChargeCategory }[] = [];
    let examTotal = 0;
    let clsTotal = 0;
    let opticalTotal = 0;
    let medicineTotal = 0;

    for (const o of selectedExam) {
      const amt = Number(o.totalPrice);
      examTotal += amt;
      itemsPreview.push({
        label: `${o.service.name} (${o.visit.visitCode})`,
        amount: amt,
        category: 'EXAM',
      });
    }
    for (const o of selectedCls) {
      const amt = Number(o.totalPrice);
      clsTotal += amt;
      itemsPreview.push({
        label: `${o.service.name} (${o.orderCode})`,
        amount: amt,
        category: 'CLS',
      });
    }
    for (const opt of selectedOpt) {
      const amt = Number(opt.totalAmount);
      opticalTotal += amt;
      const parts: string[] = [];
      if (opt.lensProductName) parts.push(`Tròng: ${opt.lensProductName}`);
      if (opt.frameProductName) parts.push(`Gọng: ${opt.frameProductName}`);
      if (Number(opt.assemblyFee) > 0) parts.push('Công mài lắp');
      itemsPreview.push({
        label: `Đơn kính ${opt.code}${parts.length ? ` — ${parts.join(' + ')}` : ''}`,
        amount: amt,
        category: 'OPTICAL',
      });
    }
    for (const rx of selectedRx) {
      const amt = Number(rx.totalMedicineAmount);
      medicineTotal += amt;
      itemsPreview.push({
        label: `Đơn thuốc ${rx.nationalPrescriptionCode} (${rx.items.length} thuốc)`,
        amount: amt,
        category: 'MEDICINE',
      });
    }

    const activeCategoryCount = [
      selectedExam.length > 0,
      selectedCls.length > 0,
      selectedOpt.length > 0,
      selectedRx.length > 0,
    ].filter(Boolean).length;

    const invoiceType: InvoiceType =
      activeCategoryCount > 1
        ? 'COMBINED'
        : selectedExam.length > 0
          ? 'EXAMINATION'
          : selectedCls.length > 0
            ? 'CLS'
            : selectedOpt.length > 0
              ? 'OPTICAL'
              : 'MEDICINE';

    const visitIdSet = new Set<string>([
      ...selectedExam.map((o) => o.visit.id),
      ...selectedCls.map((o) => o.visit.id),
      ...selectedOpt.map((o) => o.visit.id),
      ...selectedRx.map((r) => r.visit.id),
    ]);
    const singleVisitId = visitIdSet.size === 1 ? [...visitIdSet][0] : undefined;

    const subtotal = examTotal + clsTotal + opticalTotal + medicineTotal;
    const summaryParts: string[] = [];
    if (selectedExam.length) summaryParts.push(`${selectedExam.length} công khám`);
    if (selectedCls.length) summaryParts.push(`${selectedCls.length} CLS`);
    if (selectedOpt.length) summaryParts.push(`${selectedOpt.length} đơn kính`);
    if (selectedRx.length) summaryParts.push(`${selectedRx.length} đơn thuốc`);

    setCollectTarget({
      title: `${group.patient.fullName} (${group.patient.patientCode})`,
      subtitle: `Thu tổng: ${summaryParts.join(' + ')} · SĐT: ${group.patient.phone}`,
      visitId: singleVisitId,
      patientId: group.patient.id,
      invoiceType,
      serviceOrderIds: serviceOrderIds.length > 0 ? serviceOrderIds : undefined,
      prescriptionIds: prescriptionIds.length > 0 ? prescriptionIds : undefined,
      opticalPrescriptionIds: opticalPrescriptionIds.length > 0 ? opticalPrescriptionIds : undefined,
      subtotal,
      itemsPreview,
      categoryTotals: {
        exam: examTotal,
        cls: clsTotal,
        optical: opticalTotal,
        medicine: medicineTotal,
      },
    });
    setCollectMethod('CASH');
    setCollectDiscount('0');
    setCollectCashGiven(String(subtotal));
    setCollectNotes('');
  }

  function openCollectOrderModal(order: PendingOrder, invoiceType: InvoiceType) {
    const amount = Number(order.totalPrice);
    setCollectTarget({
      title: `${order.visit.patient.fullName} (${order.visit.visitCode})`,
      subtitle: `${order.service.name} · Mã CĐ: ${order.orderCode}`,
      visitId: order.visit.id,
      patientId: order.visit.patient.id,
      invoiceType,
      serviceOrderIds: [order.id],
      subtotal: amount,
      itemsPreview: [
        {
          label: order.service.name,
          amount,
          category: invoiceType === 'EXAMINATION' ? 'EXAM' : 'CLS',
        },
      ],
    });
    setCollectMethod('CASH');
    setCollectDiscount('0');
    setCollectCashGiven(String(amount));
    setCollectNotes('');
  }

  function openCollectExamGroupModal(orders: PendingOrder[]) {
    if (orders.length === 0) return;
    if (orders.length === 1) {
      openCollectOrderModal(orders[0], 'EXAMINATION');
      return;
    }
    const first = orders[0];
    const subtotal = orders.reduce((sum, o) => sum + Number(o.totalPrice), 0);
    setCollectTarget({
      title: `${first.visit.patient.fullName} (${first.visit.visitCode})`,
      subtitle: `${orders.length} dịch vụ Công khám · ${first.visit.room.name}`,
      visitId: first.visit.id,
      patientId: first.visit.patient.id,
      invoiceType: 'EXAMINATION',
      serviceOrderIds: orders.map((o) => o.id),
      subtotal,
      itemsPreview: orders.map((o) => ({
        label: `${o.service.name} (${o.orderCode})`,
        amount: Number(o.totalPrice),
        category: 'EXAM' as const,
      })),
    });
    setCollectMethod('CASH');
    setCollectDiscount('0');
    setCollectCashGiven(String(subtotal));
    setCollectNotes('');
  }

  function openCollectPrescriptionModal(rx: PendingPrescription) {
    setCollectTarget({
      title: `${rx.patient.fullName} (${rx.visit.visitCode})`,
      subtitle: `Đơn thuốc QG: ${rx.nationalPrescriptionCode} (${rx.items.length} thuốc)`,
      visitId: rx.visit.id,
      patientId: rx.patient.id,
      invoiceType: 'MEDICINE',
      prescriptionIds: [rx.id],
      subtotal: rx.totalMedicineAmount,
      itemsPreview: rx.items.map((it) => ({
        label: `${it.medicineName} × ${Number(it.quantity)}`,
        amount: Number(it.totalPrice),
        category: 'MEDICINE' as const,
      })),
    });
    setCollectMethod('CASH');
    setCollectDiscount('0');
    setCollectCashGiven(String(rx.totalMedicineAmount));
    setCollectNotes('');
  }

  function openCollectOpticalModal(opt: PendingOpticalOrder) {
    const subtotal = Number(opt.totalAmount);
    const itemsPreview: { label: string; amount: number; category?: ChargeCategory }[] = [];
    if (opt.lensProductName && Number(opt.lensUnitPrice) > 0) {
      itemsPreview.push({
        label: `Tròng: ${opt.lensProductName} × ${opt.lensQuantity || 1}`,
        amount: Number(opt.lensUnitPrice) * (opt.lensQuantity || 1),
        category: 'OPTICAL',
      });
    }
    if (opt.frameProductName && Number(opt.frameUnitPrice) > 0) {
      itemsPreview.push({
        label: `Gọng: ${opt.frameProductName}`,
        amount: Number(opt.frameUnitPrice),
        category: 'OPTICAL',
      });
    }
    if (Number(opt.assemblyFee) > 0) {
      itemsPreview.push({
        label: 'Công mài lắp gia công kính',
        amount: Number(opt.assemblyFee),
        category: 'OPTICAL',
      });
    }
    if (itemsPreview.length === 0) {
      itemsPreview.push({ label: `Đơn kính ${opt.code}`, amount: subtotal, category: 'OPTICAL' });
    }
    setCollectTarget({
      title: `${opt.patient.fullName} (${opt.visit.visitCode})`,
      subtitle: `Đơn kính mắt: ${opt.code}`,
      visitId: opt.visit.id,
      patientId: opt.patient.id,
      invoiceType: 'OPTICAL',
      opticalPrescriptionIds: [opt.id],
      subtotal,
      itemsPreview,
    });
    setCollectMethod('CASH');
    setCollectDiscount('0');
    setCollectCashGiven(String(subtotal));
    setCollectNotes('');
  }

  async function handleSubmitCollect() {
    if (!collectTarget) return;
    setCollecting(true);
    try {
      const discount = Math.max(0, Number(collectDiscount) || 0);
      const { data } = await apiClient.post<InvoiceRow>('/billing/invoices', {
        visitId: collectTarget.visitId,
        patientId: collectTarget.patientId,
        invoiceType: collectTarget.invoiceType,
        paymentMethod: collectMethod,
        serviceOrderIds: collectTarget.serviceOrderIds,
        prescriptionIds: collectTarget.prescriptionIds,
        opticalPrescriptionIds: collectTarget.opticalPrescriptionIds,
        discountAmount: discount,
        notes: collectNotes.trim() || undefined,
      });

      setCollectTarget(null);
      if (collectMethod === 'VIETQR') {
        setActiveQrInvoice(data);
        notify('ok', `Đã tạo mã VietQR ${data.vietqrTransactionRef} — chờ đối soát thanh toán`);
      } else {
        notify(
          'ok',
          `Thu tiền thành công ${data.invoiceCode} (${Number(data.totalAmount).toLocaleString('vi-VN')} đ)`,
        );
        setPrintInvoiceId(data.id);
      }
      void loadAll();
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setCollecting(false);
    }
  }

  async function handleConfirmVietQr(invoiceId: string) {
    try {
      await apiClient.post(`/billing/invoices/${invoiceId}/confirm-vietqr`);
      notify('ok', 'Đã đối soát VietQR thành công — kích hoạt is_paid = true!');
      setActiveQrInvoice(null);
      setPrintInvoiceId(invoiceId);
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

  const filterPendingOrder = (o: PendingOrder) => {
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      o.visit.patient.fullName.toLowerCase().includes(q) ||
      o.visit.patient.phone.toLowerCase().includes(q) ||
      o.visit.visitCode.toLowerCase().includes(q) ||
      o.service.name.toLowerCase().includes(q)
    );
  };

  const patientSummaries = useMemo<PendingPatientSummary[]>(() => {
    if (pending?.pendingByPatient) return pending.pendingByPatient;
    if (!pending) return [];
    const map = new Map<string, PendingPatientSummary>();
    const ensure = (p: { id?: string; patientCode: string; fullName: string; phone: string }) => {
      const key = p.id || p.patientCode;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          patient: {
            id: p.id || p.patientCode,
            patientCode: p.patientCode,
            fullName: p.fullName,
            phone: p.phone,
          },
          visits: [],
          examinationOrders: [],
          clsOrders: [],
          prescriptions: [],
          opticalPrescriptions: [],
          totals: { examination: 0, cls: 0, medicine: 0, optical: 0, grandTotal: 0, itemCount: 0 },
        };
        map.set(key, entry);
      }
      return entry;
    };
    const addVisit = (
      entry: PendingPatientSummary,
      visit: { id: string; visitCode: string; queueNumber?: number; roomName?: string },
    ) => {
      if (!entry.visits.some((v) => v.id === visit.id)) entry.visits.push(visit);
    };
    for (const o of pending.examinationOrders || []) {
      const e = ensure(o.visit.patient);
      addVisit(e, {
        id: o.visit.id,
        visitCode: o.visit.visitCode,
        queueNumber: o.visit.queueNumber,
        roomName: o.visit.room?.name,
      });
      e.examinationOrders.push(o);
      const amt = Number(o.totalPrice);
      e.totals.examination += amt;
      e.totals.grandTotal += amt;
      e.totals.itemCount += 1;
    }
    for (const o of pending.clsOrders || []) {
      const e = ensure(o.visit.patient);
      addVisit(e, {
        id: o.visit.id,
        visitCode: o.visit.visitCode,
        queueNumber: o.visit.queueNumber,
        roomName: o.visit.room?.name,
      });
      e.clsOrders.push(o);
      const amt = Number(o.totalPrice);
      e.totals.cls += amt;
      e.totals.grandTotal += amt;
      e.totals.itemCount += 1;
    }
    for (const rx of pending.unpaidPrescriptions || []) {
      const e = ensure(rx.patient);
      addVisit(e, { id: rx.visit.id, visitCode: rx.visit.visitCode });
      e.prescriptions.push(rx);
      const amt = Number(rx.totalMedicineAmount);
      e.totals.medicine += amt;
      e.totals.grandTotal += amt;
      e.totals.itemCount += 1;
    }
    for (const opt of pending.unpaidOpticalPrescriptions || []) {
      const e = ensure(opt.patient);
      addVisit(e, { id: opt.visit.id, visitCode: opt.visit.visitCode });
      e.opticalPrescriptions.push(opt);
      const amt = Number(opt.totalAmount);
      e.totals.optical += amt;
      e.totals.grandTotal += amt;
      e.totals.itemCount += 1;
    }
    return Array.from(map.values());
  }, [pending]);

  const filteredPatientSummaries = useMemo(() => {
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return patientSummaries;
    return patientSummaries.filter(
      (g) =>
        g.patient.fullName.toLowerCase().includes(q) ||
        g.patient.phone.toLowerCase().includes(q) ||
        g.patient.patientCode.toLowerCase().includes(q) ||
        g.visits.some((v) => v.visitCode.toLowerCase().includes(q)) ||
        g.examinationOrders.some((o) => o.service.name.toLowerCase().includes(q)) ||
        g.clsOrders.some((o) => o.service.name.toLowerCase().includes(q)) ||
        g.prescriptions.some((r) => r.nationalPrescriptionCode.toLowerCase().includes(q)) ||
        g.opticalPrescriptions.some(
          (o) =>
            o.code.toLowerCase().includes(q) ||
            (o.lensProductName || '').toLowerCase().includes(q) ||
            (o.frameProductName || '').toLowerCase().includes(q),
        ),
    );
  }, [patientSummaries, pendingSearch]);

  const filteredExamOrders = (pending?.examinationOrders || []).filter(filterPendingOrder);
  const groupedExamVisits = useMemo(() => {
    const map = new Map<string, { visit: PendingOrder['visit']; orders: PendingOrder[]; totalPrice: number }>();
    for (const order of filteredExamOrders) {
      const existing = map.get(order.visit.id);
      if (existing) {
        existing.orders.push(order);
        existing.totalPrice += Number(order.totalPrice);
      } else {
        map.set(order.visit.id, {
          visit: order.visit,
          orders: [order],
          totalPrice: Number(order.totalPrice),
        });
      }
    }
    return Array.from(map.values());
  }, [filteredExamOrders]);
  const filteredClsOrders = (pending?.clsOrders || []).filter(filterPendingOrder);
  const filteredPrescriptions = (pending?.unpaidPrescriptions || []).filter((rx) => {
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      rx.patient.fullName.toLowerCase().includes(q) ||
      rx.patient.phone.toLowerCase().includes(q) ||
      rx.nationalPrescriptionCode.toLowerCase().includes(q)
    );
  });
  const filteredOpticalOrders = (pending?.unpaidOpticalPrescriptions || []).filter((opt) => {
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      opt.patient.fullName.toLowerCase().includes(q) ||
      opt.patient.phone.toLowerCase().includes(q) ||
      opt.code.toLowerCase().includes(q) ||
      (opt.lensProductName || '').toLowerCase().includes(q) ||
      (opt.frameProductName || '').toLowerCase().includes(q)
    );
  });

  const filteredHistoryPaidTotal = useMemo(
    () =>
      invoices
        .filter((i) => i.status === 'PAID')
        .reduce((sum, i) => sum + Number(i.totalAmount), 0),
    [invoices],
  );

  const collectDiscountNum = Math.max(0, Number(collectDiscount) || 0);
  const collectFinalTotal = collectTarget
    ? Math.max(0, collectTarget.subtotal - collectDiscountNum)
    : 0;
  const collectCashGivenNum = Number(collectCashGiven) || 0;
  const collectChange = Math.max(0, collectCashGivenNum - collectFinalTotal);

  return (
    <AppShell
      title={t.cashier.pageTitle}
      allowedRoles={['CASHIER', 'ADMIN']}
    >
      {/* KPI SUMMARY: CHỈ HIỂN THỊ TỔNG DOANH THU TRONG NGÀY & KHOẢN CHỜ THU */}
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        {/* NGÀY */}
        <div className="rounded-2xl border border-[#CBE4EC] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#164E63]">
              {t.cashier.kpiDay} ({summary?.referenceDate || todayDate})
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFEFF] text-[#0E7490]">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#0E7490] tabular-nums">
            {(summary?.day.totalAmount ?? 0).toLocaleString('vi-VN')} đ
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
            <span>{summary?.day.invoiceCount ?? 0} phiếu đã thu</span>
            <span>TM: {(summary?.day.cashAmount ?? 0).toLocaleString('vi-VN')}đ</span>
            <span>QR: {(summary?.day.vietqrAmount ?? 0).toLocaleString('vi-VN')}đ</span>
          </div>
        </div>

        {/* CHỜ XỬ LÝ */}
        <div className="rounded-2xl border border-amber-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-900">{t.cashier.kpiPending}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[#0F172A] tabular-nums">
              {patientSummaries.length}
            </span>
            <span className="text-xs text-slate-500">
              bệnh nhân ({(pending?.examinationOrders.length ?? 0) +
                (pending?.clsOrders.length ?? 0) +
                (pending?.unpaidOpticalPrescriptions?.length ?? 0) +
                (pending?.unpaidPrescriptions.length ?? 0)}{' '}
              khoản chờ thu)
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-amber-800 tabular-nums">
            <span>VietQR chờ: <strong>{summary?.pendingVietQrCount ?? 0}</strong></span>
            <span>Chờ duyệt hủy: <strong>{summary?.voidPendingCount ?? 0}</strong></span>
          </div>
        </div>
      </div>

      {/* VietQR Modal Preview */}
      {activeQrInvoice && (
        <div className="mb-6 rounded-xl border border-teal-300 bg-teal-50/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-bold text-teal-900">
                <QrCode className="h-4 w-4" /> Thanh toán VietQR — {activeQrInvoice.invoiceCode}
              </div>
              <div className="text-xs text-teal-800">
                Mã đối soát:{' '}
                <strong className="font-mono">{activeQrInvoice.vietqrTransactionRef}</strong> • Số
                tiền:{' '}
                <strong>{Number(activeQrInvoice.totalAmount).toLocaleString('vi-VN')} đ</strong>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handleConfirmVietQr(activeQrInvoice.id)}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Xác nhận đã nhận tiền & In phiếu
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

      {/* Navigation Tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            {
              id: 'patient' as CashierTab,
              label: `Thu tổng theo BN (${patientSummaries.length})`,
              highlight: true,
            },
            { id: 'exam' as CashierTab, label: `Công khám (${pending?.examinationOrders.length ?? 0})` },
            { id: 'cls' as CashierTab, label: `Cận lâm sàng (${pending?.clsOrders.length ?? 0})` },
            {
              id: 'optical' as CashierTab,
              label: `Đơn Kính thuốc (${pending?.unpaidOpticalPrescriptions?.length ?? 0})`,
            },
            {
              id: 'medicine' as CashierTab,
              label: `Thu tiền đơn thuốc (${pending?.unpaidPrescriptions.length ?? 0})`,
            },
            {
              id: 'vietqr' as CashierTab,
              label: `VietQR chờ (${pending?.pendingVietQrInvoices.length ?? 0})`,
            },
            {
              id: 'invoices' as CashierTab,
              label: `Lịch sử thu tiền hôm nay (${invoices.length})${
                (summary?.voidPendingCount ?? 0) > 0
                  ? ` • ${summary?.voidPendingCount} chờ duyệt hủy`
                  : ''
              }`,
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? 'bg-teal-600 text-white shadow-xs'
                  : item.highlight
                    ? 'border border-teal-200 bg-teal-50/70 text-teal-800 hover:bg-teal-100'
                    : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.highlight && <Layers className="h-3.5 w-3.5" aria-hidden="true" />}
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Làm mới
        </button>
      </div>

      {/* Pending search bar for Patient Combined / Exam / CLS / Optical / Medicine */}
      {(tab === 'patient' ||
        tab === 'exam' ||
        tab === 'cls' ||
        tab === 'optical' ||
        tab === 'medicine') && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              placeholder="Tìm bệnh nhân, SĐT, mã BN, mã lượt khám, dịch vụ, đơn kính, đơn thuốc..."
              value={pendingSearch}
              onChange={(e) => setPendingSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm"
            />
          </div>
          {tab === 'patient' && filteredPatientSummaries.length > 0 && (
            <div className="rounded-lg border border-[#CBE4EC] bg-[#ECFEFF] px-3 py-1.5 text-xs font-semibold text-[#164E63] tabular-nums">
              Tổng chờ thu:{' '}
              <span className="font-mono text-sm font-extrabold text-[#0E7490]">
                {filteredPatientSummaries
                  .reduce((sum, g) => sum + g.totals.grandTotal, 0)
                  .toLocaleString('vi-VN')}{' '}
                đ
              </span>{' '}
              ({filteredPatientSummaries.length} bệnh nhân)
            </div>
          )}
        </div>
      )}

      {/* TAB: COMBINED COLLECTION BY PATIENT (THU TỔNG THEO BỆNH NHÂN) */}
      {tab === 'patient' && (
        <div className="space-y-4">
          {filteredPatientSummaries.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Không có bệnh nhân nào đang chờ thanh toán viện phí.
            </div>
          ) : (
            filteredPatientSummaries.map((group) => {
              const allKeys = getPatientChargeKeys(group);
              const selectedExam = group.examinationOrders.filter(
                (o) => !excludedChargeKeys[`exam:${o.id}`],
              );
              const selectedCls = group.clsOrders.filter((o) => !excludedChargeKeys[`cls:${o.id}`]);
              const selectedOpt = group.opticalPrescriptions.filter(
                (o) => !excludedChargeKeys[`opt:${o.id}`],
              );
              const selectedRx = group.prescriptions.filter(
                (r) => !excludedChargeKeys[`rx:${r.id}`],
              );

              const selExamAmt = selectedExam.reduce((s, o) => s + Number(o.totalPrice), 0);
              const selClsAmt = selectedCls.reduce((s, o) => s + Number(o.totalPrice), 0);
              const selOptAmt = selectedOpt.reduce((s, o) => s + Number(o.totalAmount), 0);
              const selRxAmt = selectedRx.reduce((s, r) => s + Number(r.totalMedicineAmount), 0);
              const selectedTotal = selExamAmt + selClsAmt + selOptAmt + selRxAmt;
              const selectedCount =
                selectedExam.length + selectedCls.length + selectedOpt.length + selectedRx.length;
              const allSelected = selectedCount === allKeys.length && allKeys.length > 0;

              return (
                <div
                  key={group.patient.id}
                  className="overflow-hidden rounded-2xl border border-[#CBE4EC] bg-white shadow-xs"
                >
                  {/* Patient Header & Grand Total CTA */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-[#F4FAFC] to-white px-5 py-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFEFF] text-[#0E7490] border border-[#CBE4EC]">
                        <UserRound className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {group.patient.fullName}
                          </h3>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {group.patient.patientCode}
                          </span>
                          {group.visits.map((v) => (
                            <span
                              key={v.id}
                              className="rounded-md border border-[#CBE4EC] bg-[#ECFEFF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0E7490]"
                            >
                              {v.visitCode}
                              {v.roomName ? ` · ${v.roomName}` : ''}
                            </span>
                          ))}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span>SĐT: {group.patient.phone}</span>
                          <span>•</span>
                          <span>
                            Đang chọn <strong className="text-slate-800">{selectedCount}/{allKeys.length}</strong> khoản phí
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <div className="text-right">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          {allSelected ? 'Tổng tiền cần thu' : `Tổng ${selectedCount} khoản đã chọn`}
                        </div>
                        <div className="text-xl font-extrabold text-[#0E7490] tabular-nums">
                          {selectedTotal.toLocaleString('vi-VN')} đ
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={selectedCount === 0}
                        onClick={() => openCollectPatientCombinedModal(group)}
                        className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Banknote className="h-4 w-4" />
                        {allSelected
                          ? 'Thu tổng tiền & In phiếu'
                          : `Thu ${selectedCount} khoản đã chọn`}
                      </button>
                    </div>
                  </div>

                  {/* Category Breakdown Pills */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {group.examinationOrders.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 font-semibold text-[#0E7490] tabular-nums">
                          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                          Tiền khám: {selExamAmt.toLocaleString('vi-VN')} đ
                          <span className="text-[10px] opacity-75">
                            ({selectedExam.length}/{group.examinationOrders.length})
                          </span>
                        </span>
                      )}
                      {group.clsOrders.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 tabular-nums">
                          <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                          Tiền CLS: {selClsAmt.toLocaleString('vi-VN')} đ
                          <span className="text-[10px] opacity-75">
                            ({selectedCls.length}/{group.clsOrders.length})
                          </span>
                        </span>
                      )}
                      {group.opticalPrescriptions.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-800 tabular-nums">
                          <Glasses className="h-3.5 w-3.5" aria-hidden="true" />
                          Tiền đơn kính: {selOptAmt.toLocaleString('vi-VN')} đ
                          <span className="text-[10px] opacity-75">
                            ({selectedOpt.length}/{group.opticalPrescriptions.length})
                          </span>
                        </span>
                      )}
                      {group.prescriptions.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 tabular-nums">
                          <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                          Tiền thuốc: {selRxAmt.toLocaleString('vi-VN')} đ
                          <span className="text-[10px] opacity-75">
                            ({selectedRx.length}/{group.prescriptions.length})
                          </span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPatientAllSelected(group, !allSelected)}
                      className="text-[11px] font-semibold text-[#0E7490] hover:underline"
                    >
                      {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả khoản'}
                    </button>
                  </div>

                  {/* Detailed Checkable Charges List */}
                  <div className="divide-y divide-slate-100">
                    {group.examinationOrders.map((order) => {
                      const key = `exam:${order.id}`;
                      const checked = !excludedChargeKeys[key];
                      return (
                        <label
                          key={key}
                          className={`flex cursor-pointer items-center justify-between gap-3 px-5 py-2.5 text-xs transition hover:bg-slate-50 ${
                            checked ? '' : 'opacity-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChargeKey(key)}
                              className="h-4 w-4 rounded accent-teal-600"
                            />
                            <span className="w-24 shrink-0 rounded border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-center text-[10px] font-bold text-[#0E7490]">
                              Tiền khám
                            </span>
                            <div>
                              <div className="font-semibold text-slate-900">
                                {order.service.name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Mã CĐ: <span className="font-mono">{order.orderCode}</span> ·{' '}
                                {order.visit.visitCode} · {order.visit.room.name}
                              </div>
                            </div>
                          </div>
                          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {Number(order.totalPrice).toLocaleString('vi-VN')} đ
                          </div>
                        </label>
                      );
                    })}

                    {group.clsOrders.map((order) => {
                      const key = `cls:${order.id}`;
                      const checked = !excludedChargeKeys[key];
                      return (
                        <label
                          key={key}
                          className={`flex cursor-pointer items-center justify-between gap-3 px-5 py-2.5 text-xs transition hover:bg-slate-50 ${
                            checked ? '' : 'opacity-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChargeKey(key)}
                              className="h-4 w-4 rounded accent-teal-600"
                            />
                            <span className="w-24 shrink-0 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-center text-[10px] font-bold text-indigo-700">
                              Cận lâm sàng
                            </span>
                            <div>
                              <div className="font-semibold text-slate-900">
                                {order.service.name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Mã CĐ: <span className="font-mono">{order.orderCode}</span> ·{' '}
                                {order.visit.visitCode}
                              </div>
                            </div>
                          </div>
                          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {Number(order.totalPrice).toLocaleString('vi-VN')} đ
                          </div>
                        </label>
                      );
                    })}

                    {group.opticalPrescriptions.map((opt) => {
                      const key = `opt:${opt.id}`;
                      const checked = !excludedChargeKeys[key];
                      return (
                        <label
                          key={key}
                          className={`flex cursor-pointer items-center justify-between gap-3 px-5 py-2.5 text-xs transition hover:bg-slate-50 ${
                            checked ? '' : 'opacity-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChargeKey(key)}
                              className="h-4 w-4 rounded accent-teal-600"
                            />
                            <span className="w-24 shrink-0 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-center text-[10px] font-bold text-sky-800">
                              Đơn kính
                            </span>
                            <div>
                              <div className="font-semibold text-slate-900">
                                Đơn kính mắt{' '}
                                <span className="font-mono text-[#0E7490]">{opt.code}</span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {[
                                  opt.lensProductName
                                    ? `Tròng: ${opt.lensProductName} (×${opt.lensQuantity || 1})`
                                    : null,
                                  opt.frameProductName ? `Gọng: ${opt.frameProductName}` : null,
                                  Number(opt.assemblyFee) > 0
                                    ? `Công lắp: ${Number(opt.assemblyFee).toLocaleString('vi-VN')}đ`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || `Lượt khám ${opt.visit.visitCode}`}
                              </div>
                            </div>
                          </div>
                          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {Number(opt.totalAmount).toLocaleString('vi-VN')} đ
                          </div>
                        </label>
                      );
                    })}

                    {group.prescriptions.map((rx) => {
                      const key = `rx:${rx.id}`;
                      const checked = !excludedChargeKeys[key];
                      return (
                        <div
                          key={key}
                          className={`flex items-center justify-between gap-3 px-5 py-2.5 text-xs transition hover:bg-slate-50 ${
                            checked ? '' : 'opacity-50'
                          }`}
                        >
                          <label className="flex flex-1 cursor-pointer items-center gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChargeKey(key)}
                              className="h-4 w-4 rounded accent-teal-600"
                            />
                            <span className="w-24 shrink-0 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-center text-[10px] font-bold text-emerald-800">
                              Tiền thuốc
                            </span>
                            <div>
                              <div className="font-semibold text-slate-900">
                                Đơn thuốc{' '}
                                <span className="font-mono text-teal-700">
                                  {rx.nationalPrescriptionCode}
                                </span>{' '}
                                ({rx.items.length} khoản thuốc)
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {rx.items
                                  .slice(0, 3)
                                  .map((it) => `${it.medicineName} ×${Number(it.quantity)}`)
                                  .join(', ')}
                                {rx.items.length > 3 ? ` và ${rx.items.length - 3} thuốc khác` : ''}
                              </div>
                            </div>
                          </label>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setPrintRxId(rx.id)}
                              className="rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-white"
                            >
                              In đơn QR
                            </button>
                            <div className="min-w-[90px] text-right font-mono text-sm font-bold text-slate-900 tabular-nums">
                              {rx.totalMedicineAmount.toLocaleString('vi-VN')} đ
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB: EXAM / CLS ORDERS */}
      {(tab === 'exam' || tab === 'cls') && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Bệnh nhân / Lượt khám</th>
                <th className="px-4 py-3">Dịch vụ</th>
                <th className="px-4 py-3 text-right">Số tiền</th>
                <th className="px-4 py-3 text-right">Thao tác thu tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tab === 'exam' ? (
                groupedExamVisits.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                      Không có khoản chờ thu nào.
                    </td>
                  </tr>
                ) : (
                  groupedExamVisits.map((group) => (
                    <tr key={group.visit.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {group.visit.patient.fullName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {group.visit.visitCode} • SĐT: {group.visit.patient.phone} •{' '}
                          {group.visit.room.name}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {group.orders.map((order) => (
                            <div key={order.id} className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-slate-800">{order.service.name}</span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {order.orderCode}
                              </span>
                              {group.orders.length > 1 && (
                                <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                                  ({Number(order.totalPrice).toLocaleString('vi-VN')} đ)
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-teal-700 tabular-nums">
                        {group.totalPrice.toLocaleString('vi-VN')} đ
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openCollectExamGroupModal(group.orders)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          {group.orders.length > 1
                            ? `Thu ${group.orders.length} DV & In phiếu`
                            : 'Thu tiền & In phiếu'}
                        </button>
                      </td>
                    </tr>
                  ))
                )
              ) : filteredClsOrders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                    Không có khoản chờ thu nào.
                  </td>
                </tr>
              ) : (
                filteredClsOrders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {order.visit.patient.fullName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {order.visit.visitCode} • SĐT: {order.visit.patient.phone} •{' '}
                        {order.visit.room.name}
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
                      <button
                        type="button"
                        onClick={() => openCollectOrderModal(order, 'CLS')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        <Banknote className="h-3.5 w-3.5" /> Thu tiền & In phiếu
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: MEDICINE PRESCRIPTIONS */}
      {tab === 'medicine' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Mã đơn QG / Bệnh nhân</th>
                <th className="px-4 py-3">Số khoản thuốc</th>
                <th className="px-4 py-3 text-right">Tổng tiền thuốc</th>
                <th className="px-4 py-3 text-right">Thu tiền & In</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPrescriptions.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                    Chưa có đơn thuốc chờ thanh toán.
                  </td>
                </tr>
              ) : (
                filteredPrescriptions.map((rx) => (
                  <tr key={rx.id}>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-bold text-teal-700">
                        {rx.nationalPrescriptionCode}
                      </div>
                      <div className="font-semibold text-slate-900">{rx.patient.fullName}</div>
                      <div className="text-xs text-slate-500">SĐT: {rx.patient.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{rx.items.length} khoản thuốc</td>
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
                          onClick={() => openCollectPrescriptionModal(rx)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <Banknote className="h-3.5 w-3.5" /> Thu tiền & In phiếu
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

      {/* TAB: OPTICAL PRESCRIPTIONS PENDING */}
      {tab === 'optical' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Mã đơn kính / Bệnh nhân</th>
                <th className="px-4 py-3">Tròng &amp; Gọng kính</th>
                <th className="px-4 py-3 text-right">Thành tiền</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOpticalOrders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                    Chưa có đơn kính nào chờ thanh toán.
                  </td>
                </tr>
              ) : (
                filteredOpticalOrders.map((opt) => (
                  <tr key={opt.id}>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-bold text-[#0E7490]">{opt.code}</div>
                      <div className="font-semibold text-slate-900">{opt.patient.fullName}</div>
                      <div className="text-xs text-slate-500">SĐT: {opt.patient.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {opt.lensProductName && <div>• Tròng: {opt.lensProductName}</div>}
                      {opt.frameProductName && <div>• Gọng: {opt.frameProductName}</div>}
                      {Number(opt.assemblyFee) > 0 && (
                        <div>• Công mài lắp: {Number(opt.assemblyFee).toLocaleString('vi-VN')} đ</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#0E7490]">
                      {Number(opt.totalAmount).toLocaleString('vi-VN')} đ
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openCollectOpticalModal(opt)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#155E75]"
                      >
                        <Banknote className="h-3.5 w-3.5" /> Thu tiền Đơn kính
                      </button>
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
                    {inv.patient?.fullName || inv.customerName || 'Khách lẻ'} —{' '}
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

      {/* TAB: INVOICES HISTORY & RECEIPT PRINTING */}
      {tab === 'invoices' && (
        <div className="space-y-4">
          {/* Filter Controls (Chỉ hiển thị lịch sử thu tiền trong ngày hôm nay) */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <History className="h-4 w-4 text-teal-600" />
                <span className="text-xs font-bold text-[#164E63]">
                  Lịch sử thu tiền trong ngày
                </span>
                <span className="rounded-lg border border-[#CBE4EC] bg-[#ECFEFF] px-2.5 py-1 font-mono text-xs font-semibold text-[#0E7490]">
                  {summary?.referenceDate || todayDate}
                </span>
              </div>

              <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                Tổng đã thu trong ngày:{' '}
                <span className="font-mono text-sm font-extrabold">
                  {filteredHistoryPaidTotal.toLocaleString('vi-VN')} đ
                </span>{' '}
                ({invoices.filter((i) => i.status === 'PAID').length} phiếu)
              </div>
            </div>

            <div className="mt-3 grid gap-2.5 md:grid-cols-4">
              <div className="relative md:col-span-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  placeholder="Tìm mã phiếu, tên, SĐT..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs"
                />
              </div>
              <select
                value={historySource}
                onChange={(e) => setHistorySource(e.target.value as 'all' | 'clinic' | 'retail')}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="all">Tất cả nguồn thu</option>
                <option value="clinic">Viện phí phòng khám (Khám/CLS/Đơn BS)</option>
                <option value="retail">Bán lẻ Nhà thuốc</option>
              </select>
              <select
                value={historyMethod}
                onChange={(e) => setHistoryMethod(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="">Tất cả phương thức</option>
                <option value="CASH">Tiền mặt</option>
                <option value="VIETQR">VietQR</option>
                <option value="CARD">Thẻ POS</option>
                <option value="BANK_TRANSFER">Chuyển khoản</option>
              </select>
              <select
                value={historyStatus}
                onChange={(e) => setHistoryStatus(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="PAID">Đã thanh toán (PAID)</option>
                <option value="PENDING">Chờ thanh toán (PENDING)</option>
                <option value="VOID_PENDING_APPROVAL">Chờ duyệt hủy</option>
                <option value="VOIDED">Đã hủy (VOIDED)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Mã phiếu / Thời gian</th>
                  <th className="px-4 py-3">Bệnh nhân / Khách hàng</th>
                  <th className="px-4 py-3">Phương thức / Trạng thái</th>
                  <th className="px-4 py-3 text-right">Tổng tiền</th>
                  <th className="px-4 py-3 text-right">In phiếu / Hủy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Chưa có phiếu thu nào trong ngày hôm nay.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {inv.invoiceCode}
                          </span>
                          {inv.isRetailPharmacy ? (
                            <span className="rounded-md border border-[#CBE4EC] bg-[#ECFEFF] px-1.5 py-0.5 text-[10px] font-semibold text-[#0E7490]">
                              Bán lẻ NT
                            </span>
                          ) : (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {INVOICE_TYPE_LABEL[inv.invoiceType]}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(inv.paidAt || inv.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {inv.patient?.fullName || inv.customerName || 'Khách lẻ'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {inv.visit?.visitCode || inv.customerPhone || inv.patient?.phone || '—'}
                          {inv.cashier?.fullName ? ` · TN: ${inv.cashier.fullName}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold">{PAYMENT_LABEL[inv.paymentMethod]}</span> •{' '}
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
                          <div className="mt-1 text-[11px] text-rose-700">
                            Lý do: {inv.voidReason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {Number(inv.totalAmount).toLocaleString('vi-VN')} đ
                        {Number(inv.discountAmount) > 0 && (
                          <div className="text-[10px] font-normal text-rose-600">
                            Giảm {Number(inv.discountAmount).toLocaleString('vi-VN')}đ
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPrintInvoiceId(inv.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                          >
                            <Printer className="h-3 w-3" /> In phiếu
                          </button>
                          {inv.status === 'PAID' && (
                            <button
                              type="button"
                              onClick={() => void handleRequestVoid(inv)}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <Ban className="h-3 w-3" /> Xin hủy
                            </button>
                          )}
                          {inv.status === 'VOID_PENDING_APPROVAL' && isAdmin && (
                            <>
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
                                className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
                              >
                                Từ chối
                              </button>
                            </>
                          )}
                          {inv.status === 'VOID_PENDING_APPROVAL' && !isAdmin && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <ShieldAlert className="h-3.5 w-3.5" /> Chờ ADMIN
                            </span>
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

      {/* GIAO DIỆN THU TIỀN (COLLECTION MODAL) */}
      {collectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Giao diện Thu tiền Viện phí</h3>
                <p className="text-xs font-semibold text-teal-700">{collectTarget.title}</p>
                <p className="text-xs text-slate-500">{collectTarget.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Category breakdown strip when collecting combined items */}
            {collectTarget.invoiceType === 'COMBINED' && collectTarget.categoryTotals && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {collectTarget.categoryTotals.exam > 0 && (
                  <span className="rounded-md border border-cyan-200 bg-cyan-50 px-2 py-0.5 font-semibold text-[#0E7490] tabular-nums">
                    Tiền khám: {collectTarget.categoryTotals.exam.toLocaleString('vi-VN')}đ
                  </span>
                )}
                {collectTarget.categoryTotals.cls > 0 && (
                  <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 tabular-nums">
                    CLS: {collectTarget.categoryTotals.cls.toLocaleString('vi-VN')}đ
                  </span>
                )}
                {collectTarget.categoryTotals.optical > 0 && (
                  <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-semibold text-sky-800 tabular-nums">
                    Đơn kính: {collectTarget.categoryTotals.optical.toLocaleString('vi-VN')}đ
                  </span>
                )}
                {collectTarget.categoryTotals.medicine > 0 && (
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 tabular-nums">
                    Tiền thuốc: {collectTarget.categoryTotals.medicine.toLocaleString('vi-VN')}đ
                  </span>
                )}
              </div>
            )}

            {/* Items Preview */}
            <div className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1 text-xs">
              {collectTarget.itemsPreview.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="flex min-w-0 items-center gap-2">
                    {it.category && (
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${CHARGE_CATEGORY_META[it.category].badgeCls}`}
                      >
                        {CHARGE_CATEGORY_META[it.category].label}
                      </span>
                    )}
                    <span className="truncate font-medium text-slate-800">{it.label}</span>
                  </div>
                  <span className="shrink-0 font-mono font-semibold text-slate-900">
                    {it.amount.toLocaleString('vi-VN')} đ
                  </span>
                </div>
              ))}
            </div>

            {/* Payment Method */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Phương thức thanh toán
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'CASH', label: 'Tiền mặt', icon: Banknote },
                    { id: 'VIETQR', label: 'VietQR', icon: QrCode },
                    { id: 'CARD', label: 'Thẻ POS', icon: CreditCard },
                    { id: 'BANK_TRANSFER', label: 'Chuyển khoản', icon: Receipt },
                  ] as const
                ).map((pm) => {
                  const Icon = pm.icon;
                  const active = collectMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setCollectMethod(pm.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-teal-600 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {pm.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Discount & Cash Received */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Giảm giá / Miễn giảm (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  max={collectTarget.subtotal}
                  step={1000}
                  value={collectDiscount}
                  onChange={(e) => setCollectDiscount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {collectMethod === 'CASH' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tiền khách đưa (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={collectCashGiven}
                    onChange={(e) => setCollectCashGiven(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                  />
                </div>
              )}
            </div>

            {collectMethod === 'CASH' && (
              <div className="flex flex-wrap gap-1.5">
                {[collectFinalTotal, 200000, 500000, 1000000].map((amt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCollectCashGiven(String(amt))}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                  >
                    {i === 0 ? 'Đủ tiền' : `${(amt / 1000).toLocaleString('vi-VN')}k`}
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ghi chú phiếu thu (tùy chọn)
              </label>
              <input
                placeholder="VD: Miễn giảm người cao tuổi, ghi chú thu ngân..."
                value={collectNotes}
                onChange={(e) => setCollectNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            {/* Summary Box */}
            <div className="space-y-1 rounded-xl bg-teal-50/70 p-3.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Tạm tính:</span>
                <span className="font-mono">{collectTarget.subtotal.toLocaleString('vi-VN')} đ</span>
              </div>
              {collectDiscountNum > 0 && (
                <div className="flex justify-between text-rose-700">
                  <span>Giảm giá:</span>
                  <span className="font-mono">- {collectDiscountNum.toLocaleString('vi-VN')} đ</span>
                </div>
              )}
              <div className="flex justify-between border-t border-teal-200 pt-1.5 text-base font-extrabold text-teal-900">
                <span>CẦN THU:</span>
                <span className="font-mono">{collectFinalTotal.toLocaleString('vi-VN')} đ</span>
              </div>
              {collectMethod === 'CASH' && (
                <div className="flex justify-between text-xs font-semibold text-emerald-700">
                  <span>Tiền thối lại khách:</span>
                  <span className="font-mono">{collectChange.toLocaleString('vi-VN')} đ</span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={collecting}
                onClick={() => void handleSubmitCollect()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                <Printer className="h-3.5 w-3.5" />
                {collecting
                  ? 'Đang xử lý...'
                  : collectMethod === 'VIETQR'
                    ? 'Tạo mã VietQR'
                    : 'Xác nhận Thu tiền & In phiếu'}
              </button>
            </div>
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
