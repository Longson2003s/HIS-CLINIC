'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Banknote,
  CheckCircle2,
  Glasses,
  Minus,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  Wrench,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { ClinicalNotice } from '@/components/ui';
import type { OphthalmologyPrintData } from '@/components/doctor/OphthalmologyPrintModal';
import { apiClient } from '@/lib/api';
import { getCached, isCacheFresh, setCached } from '@/lib/client-cache';

const InvoicePrintModal = dynamic(
  () => import('@/components/billing/InvoicePrintModal').then((m) => m.InvoicePrintModal),
  { ssr: false },
);
const OphthalmologyPrintModal = dynamic(
  () =>
    import('@/components/doctor/OphthalmologyPrintModal').then((m) => m.OphthalmologyPrintModal),
  { ssr: false },
);
import {
  OpticalOrderStatus,
  OpticalPrescriptionItem,
  OpticalProduct,
  PaymentMethod,
} from '@/types/his.types';

const fmtVnd = (v: number | string | undefined | null) =>
  `${Number(v || 0).toLocaleString('vi-VN')} đ`;

const STATUS_META: Record<OpticalOrderStatus, { label: string; cls: string }> = {
  PRESCRIBED: { label: 'Mới kê đơn kính', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  ORDERED: { label: 'Chờ Thu ngân', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  PAID: { label: 'Đã thu tiền — Chờ cắt', cls: 'bg-cyan-50 text-cyan-800 border-cyan-200' },
  IN_LAB: { label: 'Đang mài lắp', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  READY: { label: 'Sẵn sàng giao', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  DELIVERED: { label: 'Đã giao kính', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

interface OpticalCartItem {
  product: OpticalProduct;
  quantity: number;
}

export default function OpticalShopPage() {
  const [tab, setTab] = useState<'orders' | 'retail'>('orders');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Orders state
  const [orders, setOrders] = useState<OpticalPrescriptionItem[]>(
    () => getCached<OpticalPrescriptionItem[]>('optical:orders::') ?? [],
  );
  const [statusFilter, setStatusFilter] = useState<'' | OpticalOrderStatus>('');
  const [orderSearch, setOrderSearch] = useState('');
  const [printEyeData, setPrintEyeData] = useState<OphthalmologyPrintData | null>(null);

  // Retail POS state
  const [products, setProducts] = useState<OpticalProduct[]>(
    () => getCached<OpticalProduct[]>('catalog:optical-products') ?? [],
  );
  const [prodSearch, setProdSearch] = useState('');
  const [cart, setCart] = useState<OpticalCartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [assemblyFee, setAssemblyFee] = useState('0');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [submittingSale, setSubmittingSale] = useState(false);
  const [printInvoiceId, setPrintInvoiceId] = useState<string | null>(null);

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
      const { data } = await apiClient.get<OpticalPrescriptionItem[]>('/optical/prescriptions', {
        params: {
          status: statusFilter || undefined,
          search: orderSearch.trim() || undefined,
        },
      });
      if (!statusFilter && !orderSearch.trim()) {
        setCached('optical:orders::', data);
      }
      setOrders(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, [statusFilter, orderSearch]);

  const loadProducts = useCallback(async (force = true) => {
    if (!force && isCacheFresh('catalog:optical-products', 3 * 60 * 1000)) {
      return;
    }
    try {
      const { data } = await apiClient.get<OpticalProduct[]>('/optical/products', {
        params: { isActive: true },
      });
      setCached('catalog:optical-products', data);
      setProducts(data);
    } catch (err) {
      notify('err', extractErr(err));
    }
  }, []);

  const loadData = useCallback(async () => {
    await Promise.all([loadOrders(), loadProducts(true)]);
  }, [loadOrders, loadProducts]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadOrders();
    }, orderSearch.trim() ? 200 : 0);
    return () => clearTimeout(timer);
  }, [loadOrders, orderSearch]);

  useEffect(() => {
    void loadProducts(false);
  }, [loadProducts]);

  async function handleOpenPrintOrder(id: string) {
    try {
      const { data } = await apiClient.get<OpticalPrescriptionItem>(
        `/optical/prescriptions/${id}`,
      );
      if (!data.patient) return;
      setPrintEyeData({
        mode: 'prescription',
        formCode: data.code,
        clinic: data.clinic,
        patient: {
          patientCode: data.patient.patientCode,
          fullName: data.patient.fullName,
          dob: data.patient.dob || new Date().toISOString(),
          gender: data.patient.gender || 'OTHER',
          ethnicity: data.patient.ethnicity,
          occupation: data.patient.occupation,
          healthInsuranceNo: data.patient.healthInsuranceNo,
          address: data.patient.address,
          weightKg: data.patient.weightKg,
        },
        icd10Codes: data.visit?.finalIcd10Codes || null,
        doctorName: data.doctor?.fullName,
        createdAt: data.createdAt,
        eyeExam: data.visit?.eyeExam || null,
        opticalPrescription: data,
      });
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  async function handleChangeOrderStatus(id: string, status: OpticalOrderStatus) {
    try {
      await apiClient.patch(`/optical/prescriptions/${id}/status`, { status });
      notify('ok', `Đã cập nhật trạng thái đơn kính sang "${STATUS_META[status].label}"`);
      void loadData();
    } catch (err) {
      notify('err', extractErr(err));
    }
  }

  // Retail cart helpers
  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.brand?.name || '').toLowerCase().includes(q)
      );
    });
  }, [products, prodSearch]);

  function addToCart(product: OpticalProduct) {
    if (product.stockQuantity <= 0) {
      notify('err', `Sản phẩm ${product.name} hiện đã hết hàng trong kho`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        return prev.map((i, k) =>
          k === idx
            ? { ...i, quantity: Math.min(product.stockQuantity, i.quantity + 1) }
            : i,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  const cartSubtotal =
    cart.reduce((s, i) => s + Number(i.product.sellPrice) * i.quantity, 0) +
    Math.max(0, Number(assemblyFee) || 0);
  const cartTotal = Math.max(0, cartSubtotal - Math.max(0, Number(discountAmount) || 0));

  async function handleCheckoutRetail() {
    if (cart.length === 0) {
      notify('err', 'Vui lòng chọn ít nhất 1 sản phẩm kính thuốc vào giỏ hàng');
      return;
    }
    setSubmittingSale(true);
    try {
      const { data } = await apiClient.post<{ id: string; invoiceCode: string }>(
        '/billing/optical/retail-sale',
        {
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          paymentMethod,
          assemblyFee: Math.max(0, Number(assemblyFee) || 0),
          discountAmount: Math.max(0, Number(discountAmount) || 0),
          notes: notes.trim() || undefined,
          items: cart.map((i) => ({
            opticalProductId: i.product.id,
            quantity: i.quantity,
          })),
        },
      );
      notify('ok', `Đã tạo hóa đơn Quầy Kính ${data.invoiceCode} & tự động trừ tồn kho!`);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setAssemblyFee('0');
      setDiscountAmount('0');
      setNotes('');
      setPrintInvoiceId(data.id);
      void loadData();
    } catch (err) {
      notify('err', extractErr(err));
    } finally {
      setSubmittingSale(false);
    }
  }

  return (
    <AppShell
      title="Quầy Kính Thuốc (Đơn Kính Bác Sĩ • Mài Lắp • Bán Lẻ Tròng & Gọng)"
      allowedRoles={['CASHIER', 'DOCTOR', 'ADMIN']}
    >
      <ClinicalNotice notice={notice} />

      {/* Top KPI + Mode Switch */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === 'orders'
                ? 'bg-[#0E7490] text-white shadow-xs'
                : 'border border-[#DCEBF0] bg-[#F8FCFD] text-slate-600 hover:bg-[#ECFEFF]'
            }`}
          >
            <Glasses className="h-4 w-4" /> Đơn Kính từ Bác sĩ ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('retail')}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === 'retail'
                ? 'bg-[#0E7490] text-white shadow-xs'
                : 'border border-[#DCEBF0] bg-[#F8FCFD] text-slate-600 hover:bg-[#ECFEFF]'
            }`}
          >
            <ShoppingCart className="h-4 w-4" /> Bán lẻ Kính thuốc &amp; Phụ kiện
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="flex items-center gap-1.5 rounded-xl border border-[#CBE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Làm mới
        </button>
      </div>

      {/* TAB 1: DOCTOR OPTICAL ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#DCEBF0] bg-white p-3.5 shadow-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Tìm mã đơn kính, tên BN, SĐT..."
                className="w-64 rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-1.5 pr-3 pl-8 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | OpticalOrderStatus)}
              className="rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-1.5 text-xs"
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#DCEBF0] bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCEBF0] bg-[#F4FAFC] text-[11px] font-bold text-[#164E63] uppercase">
                <tr>
                  <th className="px-4 py-3">Mã đơn / Bệnh nhân</th>
                  <th className="px-4 py-3">Thông số độ kính (MP / MT / KCĐT)</th>
                  <th className="px-4 py-3">Tròng &amp; Gọng chọn</th>
                  <th className="px-4 py-3 text-right">Tổng tiền</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F1F6]">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      Chưa có đơn kính nào phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => (
                    <tr key={o.id} className="hover:bg-[#F7FBFD]">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-[#0E7490]">{o.code}</div>
                        <div className="font-semibold text-slate-900">
                          {o.patient?.fullName || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {o.patient?.patientCode} • {o.patient?.phone}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        <div>
                          <strong>MP:</strong> {o.odSph || '—'} {o.odCyl || ''} × {o.odAxis ?? '—'}{' '}
                          {o.odAdd ? `ADD ${o.odAdd}` : ''}
                        </div>
                        <div>
                          <strong>MT:</strong> {o.osSph || '—'} {o.osCyl || ''} × {o.osAxis ?? '—'}{' '}
                          {o.osAdd ? `ADD ${o.osAdd}` : ''}
                        </div>
                        <div className="text-slate-500">
                          KCĐT: {o.pdFar || '—'}/{o.pdNear || '—'} mm
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px]">
                        {o.lensProductName && <div>• Tròng: {o.lensProductName}</div>}
                        {o.frameProductName && <div>• Gọng: {o.frameProductName}</div>}
                        {!o.lensProductName && !o.frameProductName && (
                          <span className="text-slate-400">Chỉ kê đơn kính (BN tự cắt)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#0E7490]">
                        {fmtVnd(o.totalAmount)}
                        <div className="text-[10px] font-normal">
                          {o.isPaid ? (
                            <span className="text-emerald-700">Đã thu tiền</span>
                          ) : (
                            <span className="text-amber-700">Chưa thu</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${STATUS_META[o.status].cls}`}
                        >
                          {STATUS_META[o.status].label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOpenPrintOrder(o.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
                          >
                            <Printer className="h-3 w-3" /> In OP002
                          </button>
                          {o.status === 'PAID' && (
                            <button
                              type="button"
                              onClick={() => void handleChangeOrderStatus(o.id, 'IN_LAB')}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                            >
                              <Wrench className="h-3 w-3" /> Bắt đầu mài lắp
                            </button>
                          )}
                          {o.status === 'IN_LAB' && (
                            <button
                              type="button"
                              onClick={() => void handleChangeOrderStatus(o.id, 'READY')}
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                            >
                              <Package className="h-3 w-3" /> Xong — Chờ giao
                            </button>
                          )}
                          {o.status === 'READY' && (
                            <button
                              type="button"
                              onClick={() => void handleChangeOrderStatus(o.id, 'DELIVERED')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Đã giao kính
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

      {/* TAB 2: RETAIL OPTICAL POS */}
      {tab === 'retail' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Product Picker */}
          <div className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs lg:col-span-7">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
                placeholder="Tìm nhanh Tròng kính, Gọng kính, Phụ kiện theo SKU / Tên / Hãng..."
                className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-2 pr-3 pl-9 text-xs"
              />
            </div>

            <div className="max-h-[560px] divide-y divide-[#E8F1F6] overflow-y-auto rounded-xl border border-[#DCEBF0]">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#F7FBFD]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#0E7490]">{p.sku}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {p.brand?.name}
                      </span>
                      {p.refractiveIndex && (
                        <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800">
                          {p.refractiveIndex}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500">
                      Tồn kho: <strong>{p.stockQuantity}</strong> {p.unit}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right font-mono text-xs font-bold text-[#0E7490]">
                      {fmtVnd(p.sellPrice)}
                    </div>
                    <button
                      type="button"
                      disabled={p.stockQuantity <= 0}
                      onClick={() => addToCart(p)}
                      className="rounded-lg bg-[#0E7490] p-1.5 text-white hover:bg-[#155E75] disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Checkout Cart */}
          <div className="space-y-4 rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-5">
            <h3 className="flex items-center gap-2 border-b border-[#E8F1F6] pb-2.5 text-sm font-bold text-[#164E63]">
              <ShoppingCart className="h-4 w-4 text-[#0E7490]" /> Giỏ hàng Quầy Kính ({cart.length})
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Họ tên khách hàng"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Số điện thoại"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500">
                Chọn sản phẩm Tròng / Gọng / Phụ kiện bên trái để thêm vào đơn.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {cart.map((item) => (
                  <div key={item.product.id} className="flex items-center justify-between gap-2 p-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-slate-900">{item.product.name}</div>
                      <div className="font-mono text-[11px] text-[#0E7490]">
                        {fmtVnd(item.product.sellPrice)} × {item.quantity}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((c) =>
                              c.product.id === item.product.id
                                ? { ...c, quantity: Math.max(1, c.quantity - 1) }
                                : c,
                            ),
                          )
                        }
                        className="rounded border border-slate-300 p-1"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => addToCart(item.product)}
                        className="rounded border border-slate-300 p-1"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) => prev.filter((c) => c.product.id !== item.product.id))
                        }
                        className="ml-1 text-rose-600 hover:text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Công mài lắp (đ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={assemblyFee}
                  onChange={(e) => setAssemblyFee(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Giảm giá (đ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Phương thức thanh toán
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
              >
                <option value="CASH">Tiền mặt</option>
                <option value="VIETQR">Chuyển khoản VietQR</option>
                <option value="CARD">Quẹt thẻ POS</option>
                <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
              </select>
            </div>

            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú đơn kính bán lẻ..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            <div className="flex items-center justify-between rounded-xl bg-[#ECFEFF] px-4 py-3">
              <span className="text-xs font-bold text-[#164E63]">Tổng thanh toán:</span>
              <span className="font-mono text-lg font-extrabold text-[#0E7490]">
                {fmtVnd(cartTotal)}
              </span>
            </div>

            <button
              type="button"
              disabled={submittingSale || cart.length === 0}
              onClick={() => void handleCheckoutRetail()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Banknote className="h-4 w-4" />
              {submittingSale ? 'Đang lập hóa đơn...' : 'Thanh toán & In phiếu Quầy Kính'}
            </button>
          </div>
        </div>
      )}

      {printEyeData && (
        <OphthalmologyPrintModal data={printEyeData} onClose={() => setPrintEyeData(null)} />
      )}
      {printInvoiceId && (
        <InvoicePrintModal invoiceId={printInvoiceId} onClose={() => setPrintInvoiceId(null)} />
      )}
    </AppShell>
  );
}
