'use client';

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Glasses,
  History,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { XlsxImportReportBanner } from './XlsxImportReportBanner';
import {
  OpticalBrand,
  OpticalBrandScope,
  OpticalPriceBatch,
  OpticalPricePreviewRow,
  OpticalProduct,
  OpticalProductCategory,
  XlsxImportReport,
} from '@/types/his.types';

type SubTab = 'brands' | 'lenses' | 'frames' | 'pricing';

const fmtVnd = (v: number | string | undefined | null) =>
  `${Number(v || 0).toLocaleString('vi-VN')} đ`;

const CATEGORY_LABEL: Record<OpticalProductCategory, string> = {
  LENS: 'Tròng kính',
  FRAME: 'Gọng kính',
  CONTACT_LENS: 'Kính áp tròng',
  ACCESSORY: 'Phụ kiện',
};

const SCOPE_LABEL: Record<OpticalBrandScope, string> = {
  LENS: 'Tròng kính',
  FRAME: 'Gọng kính',
  BOTH: 'Tròng & Gọng',
};

export function OpticalMasterDataTab({
  onNotify,
}: {
  onNotify: (type: 'ok' | 'err', text: string) => void;
}) {
  const [subTab, setSubTab] = useState<SubTab>('lenses');
  const [brands, setBrands] = useState<OpticalBrand[]>([]);
  const [products, setProducts] = useState<OpticalProduct[]>([]);
  const [batches, setBatches] = useState<OpticalPriceBatch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<OpticalPriceBatch | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [filterBrandId, setFilterBrandId] = useState('');
  const [filterIndex, setFilterIndex] = useState('');

  // Brand create/edit form
  const [editingBrand, setEditingBrand] = useState<OpticalBrand | null>(null);
  const [brandForm, setBrandForm] = useState({
    code: '',
    name: '',
    country: '',
    scope: 'BOTH' as OpticalBrandScope,
    defaultMarginPct: '35',
    contactNote: '',
  });

  // Product create/edit modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<OpticalProduct | null>(null);
  const [productForm, setProductForm] = useState({
    sku: '',
    brandId: '',
    category: 'LENS' as OpticalProductCategory,
    name: '',
    unit: 'Cặp',
    refractiveIndex: '1.60',
    lensDesign: 'SINGLE_VISION',
    coatingsText: 'ANTI_GLARE, UV400, BLUE_CUT',
    sphMin: '-10',
    sphMax: '6',
    cylMin: '-4',
    cylMax: '0',
    isRxOrder: false,
    frameMaterial: '',
    frameStyle: '',
    frameColor: '',
    frameSize: '',
    targetGender: 'Unisex',
    manufacturerPrice: '0',
    costPrice: '0',
    sellPrice: '0',
    stockQuantity: '10',
    minStockLevel: '2',
    notes: '',
    isActive: true,
  });

  // Bulk Brand Price Update state
  const [bulkForm, setBulkForm] = useState({
    brandId: '',
    category: '' as '' | OpticalProductCategory,
    refractiveIndex: '',
    targetField: 'MANUFACTURER' as 'MANUFACTURER' | 'COST' | 'SELL' | 'ALL',
    adjustmentType: 'PERCENT' as 'PERCENT' | 'FIXED',
    adjustmentValue: '5',
    syncSellFromManufacturer: true,
    sellDiscountPct: '8',
    roundingStep: 10000,
    reason: 'Cập nhật bảng giá niêm yết mới của hãng',
  });
  const [previewResult, setPreviewResult] = useState<{
    totalMatched: number;
    changedCount: number;
    ruleSummary: string;
    previewItems: OpticalPricePreviewRow[];
  } | null>(null);
  const [applyingBulk, setApplyingBulk] = useState(false);

  // Excel import state
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [importBrandId, setImportBrandId] = useState('');
  const [importReason, setImportReason] = useState('Import bảng giá hãng mới từ Excel');
  const [importingExcel, setImportingExcel] = useState(false);
  const [importReport, setImportReport] = useState<{
    title: string;
    report: XlsxImportReport;
  } | null>(null);

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const loadAll = useCallback(async () => {
    try {
      const [bRes, pRes, batchRes] = await Promise.all([
        apiClient.get<OpticalBrand[]>('/optical/brands'),
        apiClient.get<OpticalProduct[]>('/optical/products'),
        apiClient.get<OpticalPriceBatch[]>('/optical/prices/batches'),
      ]);
      setBrands(bRes.data);
      setProducts(pRes.data);
      setBatches(batchRes.data);
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // --- Brand Handlers ---
  async function handleSaveBrand(e: FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        code: brandForm.code.trim().toUpperCase(),
        name: brandForm.name.trim(),
        country: brandForm.country.trim() || undefined,
        scope: brandForm.scope,
        defaultMarginPct: brandForm.defaultMarginPct ? Number(brandForm.defaultMarginPct) : undefined,
        contactNote: brandForm.contactNote.trim() || undefined,
      };
      if (editingBrand) {
        await apiClient.patch(`/optical/brands/${editingBrand.id}`, payload);
        onNotify('ok', `Đã cập nhật hãng kính ${payload.name}`);
      } else {
        await apiClient.post('/optical/brands', payload);
        onNotify('ok', `Đã thêm hãng kính ${payload.name}`);
      }
      setEditingBrand(null);
      setBrandForm({
        code: '',
        name: '',
        country: '',
        scope: 'BOTH',
        defaultMarginPct: '35',
        contactNote: '',
      });
      void loadAll();
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  async function handleDeleteBrand(brand: OpticalBrand) {
    if (!window.confirm(`Xóa hãng kính "${brand.name}"?`)) return;
    try {
      await apiClient.delete(`/optical/brands/${brand.id}`);
      onNotify('ok', `Đã xóa hãng ${brand.name}`);
      void loadAll();
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  // --- Product Handlers ---
  function openCreateProduct(defaultCategory: OpticalProductCategory) {
    setEditingProduct(null);
    setProductForm({
      sku: '',
      brandId: brands[0]?.id || '',
      category: defaultCategory,
      name: '',
      unit: defaultCategory === 'LENS' ? 'Cặp' : defaultCategory === 'FRAME' ? 'Chiếc' : 'Bộ',
      refractiveIndex: defaultCategory === 'LENS' ? '1.60' : '',
      lensDesign: defaultCategory === 'LENS' ? 'SINGLE_VISION' : '',
      coatingsText: defaultCategory === 'LENS' ? 'ANTI_GLARE, UV400, BLUE_CUT' : '',
      sphMin: '-10',
      sphMax: '6',
      cylMin: '-4',
      cylMax: '0',
      isRxOrder: false,
      frameMaterial: defaultCategory === 'FRAME' ? 'Titanium' : '',
      frameStyle: defaultCategory === 'FRAME' ? 'Nguyên khung' : '',
      frameColor: '',
      frameSize: defaultCategory === 'FRAME' ? '52-18-145' : '',
      targetGender: 'Unisex',
      manufacturerPrice: '0',
      costPrice: '0',
      sellPrice: '0',
      stockQuantity: '10',
      minStockLevel: '2',
      notes: '',
      isActive: true,
    });
    setProductModalOpen(true);
  }

  function openEditProduct(p: OpticalProduct) {
    setEditingProduct(p);
    setProductForm({
      sku: p.sku,
      brandId: p.brandId,
      category: p.category,
      name: p.name,
      unit: p.unit,
      refractiveIndex: p.refractiveIndex || '',
      lensDesign: p.lensDesign || '',
      coatingsText: (p.coatings || []).join(', '),
      sphMin: p.sphMin != null ? String(p.sphMin) : '',
      sphMax: p.sphMax != null ? String(p.sphMax) : '',
      cylMin: p.cylMin != null ? String(p.cylMin) : '',
      cylMax: p.cylMax != null ? String(p.cylMax) : '',
      isRxOrder: Boolean(p.isRxOrder),
      frameMaterial: p.frameMaterial || '',
      frameStyle: p.frameStyle || '',
      frameColor: p.frameColor || '',
      frameSize: p.frameSize || '',
      targetGender: p.targetGender || 'Unisex',
      manufacturerPrice: String(Number(p.manufacturerPrice || 0)),
      costPrice: String(Number(p.costPrice || 0)),
      sellPrice: String(Number(p.sellPrice || 0)),
      stockQuantity: String(p.stockQuantity ?? 0),
      minStockLevel: String(p.minStockLevel ?? 2),
      notes: p.notes || '',
      isActive: p.isActive,
    });
    setProductModalOpen(true);
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    try {
      const coatings = productForm.coatingsText
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        sku: productForm.sku.trim().toUpperCase(),
        brandId: productForm.brandId,
        category: productForm.category,
        name: productForm.name.trim(),
        unit: productForm.unit.trim() || 'Cặp',
        refractiveIndex: productForm.refractiveIndex.trim() || undefined,
        lensDesign: productForm.lensDesign.trim() || undefined,
        coatings,
        sphMin: productForm.sphMin !== '' ? Number(productForm.sphMin) : undefined,
        sphMax: productForm.sphMax !== '' ? Number(productForm.sphMax) : undefined,
        cylMin: productForm.cylMin !== '' ? Number(productForm.cylMin) : undefined,
        cylMax: productForm.cylMax !== '' ? Number(productForm.cylMax) : undefined,
        isRxOrder: productForm.isRxOrder,
        frameMaterial: productForm.frameMaterial.trim() || undefined,
        frameStyle: productForm.frameStyle.trim() || undefined,
        frameColor: productForm.frameColor.trim() || undefined,
        frameSize: productForm.frameSize.trim() || undefined,
        targetGender: productForm.targetGender.trim() || undefined,
        manufacturerPrice: Number(productForm.manufacturerPrice || 0),
        costPrice: Number(productForm.costPrice || 0),
        sellPrice: Number(productForm.sellPrice || 0),
        stockQuantity: Number(productForm.stockQuantity || 0),
        minStockLevel: Number(productForm.minStockLevel || 2),
        notes: productForm.notes.trim() || undefined,
        isActive: productForm.isActive,
      };

      if (editingProduct) {
        await apiClient.patch(`/optical/products/${editingProduct.id}`, payload);
        onNotify('ok', `Đã cập nhật sản phẩm ${payload.sku} (lưu lịch sử nếu có đổi giá)`);
      } else {
        await apiClient.post('/optical/products', payload);
        onNotify('ok', `Đã thêm sản phẩm mới ${payload.sku}`);
      }
      setProductModalOpen(false);
      void loadAll();
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  async function handleDeleteProduct(p: OpticalProduct) {
    if (!window.confirm(`Xóa sản phẩm "${p.sku} - ${p.name}"?`)) return;
    try {
      await apiClient.delete(`/optical/products/${p.id}`);
      onNotify('ok', `Đã xóa ${p.sku}`);
      void loadAll();
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  // --- Bulk Brand Price Update ---
  async function handleRunBulkPrice(dryRun: boolean) {
    setApplyingBulk(true);
    try {
      const { data } = await apiClient.post('/optical/prices/bulk-adjust', {
        brandId: bulkForm.brandId || undefined,
        category: bulkForm.category || undefined,
        refractiveIndex: bulkForm.refractiveIndex.trim() || undefined,
        targetField: bulkForm.targetField,
        adjustmentType: bulkForm.adjustmentType,
        adjustmentValue: Number(bulkForm.adjustmentValue),
        syncSellFromManufacturer: bulkForm.syncSellFromManufacturer,
        sellDiscountPct: Number(bulkForm.sellDiscountPct || 0),
        roundingStep: Number(bulkForm.roundingStep),
        dryRun,
        reason: bulkForm.reason.trim() || 'Cập nhật giá hãng',
      });
      if (dryRun) {
        setPreviewResult(data);
        onNotify(
          'ok',
          `Xem trước: ${data.changedCount}/${data.totalMatched} sản phẩm sẽ thay đổi giá.`,
        );
      } else {
        setPreviewResult(null);
        onNotify(
          'ok',
          `Đã áp dụng cập nhật giá hãng thành công! Mã đợt: ${data.batchCode} (${data.changedCount} sản phẩm).`,
        );
        void loadAll();
      }
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setApplyingBulk(false);
    }
  }

  // --- Excel Template & Import ---
  async function handleDownloadTemplate() {
    try {
      const res = await apiClient.get('/optical/prices/import-template', {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Mau_Bang_Gia_Hang_Kinh.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  async function handleImportExcel(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingExcel(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await apiClient.post<XlsxImportReport & { batchCode?: string }>(
        '/optical/prices/import-xlsx',
        formData,
        {
          params: {
            brandId: importBrandId || undefined,
            reason: importReason.trim() || undefined,
          },
          headers: { 'Content-Type': 'multipart/form-data' },
        },
      );
      setImportReport({
        title: `Import Bảng giá Hãng kính (${file.name})${data.batchCode ? ` — Mã đợt: ${data.batchCode}` : ''}`,
        report: data,
      });
      onNotify(
        'ok',
        `Đã import bảng giá hãng: ${data.createdCount} mới, ${data.updatedCount} cập nhật.`,
      );
      void loadAll();
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setImportingExcel(false);
    }
  }

  async function handleViewBatchDetail(id: string) {
    try {
      const { data } = await apiClient.get<OpticalPriceBatch>(`/optical/prices/batches/${id}`);
      setSelectedBatch(data);
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  // Filtered product lists
  const filteredProducts = products.filter((p) => {
    if (subTab === 'lenses' && p.category !== 'LENS' && p.category !== 'CONTACT_LENS') return false;
    if (subTab === 'frames' && p.category !== 'FRAME' && p.category !== 'ACCESSORY') return false;
    if (filterBrandId && p.brandId !== filterBrandId) return false;
    if (filterIndex && p.refractiveIndex !== filterIndex) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.brand?.name || '').toLowerCase().includes(q) ||
        (p.frameColor || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const lensCount = products.filter((p) => p.category === 'LENS' || p.category === 'CONTACT_LENS').length;
  const frameCount = products.filter((p) => p.category === 'FRAME' || p.category === 'ACCESSORY').length;

  return (
    <div className="space-y-5">
      {importReport && (
        <XlsxImportReportBanner
          title={importReport.title}
          report={importReport.report}
          onClose={() => setImportReport(null)}
        />
      )}

      <input
        ref={excelInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(e) => void handleImportExcel(e)}
        className="hidden"
      />

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Hãng kính thuốc</div>
          <div className="mt-1 text-2xl font-bold text-[#164E63]">{brands.length}</div>
          <div className="text-[11px] text-slate-500">Essilor, Zeiss, Hoya, Chemi, Ray-Ban...</div>
        </div>
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Danh mục Tròng kính</div>
          <div className="mt-1 text-2xl font-bold text-[#0E7490]">{lensCount}</div>
          <div className="text-[11px] text-slate-500">Đơn tròng, Đa tròng, Kiểm soát cận thị</div>
        </div>
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Danh mục Gọng &amp; Phụ kiện</div>
          <div className="mt-1 text-2xl font-bold text-indigo-700">{frameCount}</div>
          <div className="text-[11px] text-slate-500">Titanium, Acetate, TR90, Phụ kiện</div>
        </div>
        <div className="rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Đợt cập nhật Giá Hãng</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{batches.length}</div>
          <div className="text-[11px] text-slate-500">Lưu vết lịch sử giá niêm yết &amp; giá bán</div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEBF0] bg-white p-3 shadow-xs">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'lenses', label: `Tròng kính (${lensCount})`, icon: Layers },
              { id: 'frames', label: `Gọng kính & Phụ kiện (${frameCount})`, icon: Glasses },
              { id: 'brands', label: `Hãng kính (${brands.length})`, icon: Building2 },
              { id: 'pricing', label: 'Cập nhật Giá Hãng (Bulk / Excel)', icon: TrendingUp },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0E7490] text-white shadow-xs'
                    : 'border border-[#DCEBF0] bg-[#F8FCFD] text-slate-600 hover:bg-[#ECFEFF] hover:text-[#164E63]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="flex items-center gap-1.5 rounded-xl border border-[#CBE4EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Làm mới
        </button>
      </div>

      {/* SUB-TAB: LENSES OR FRAMES */}
      {(subTab === 'lenses' || subTab === 'frames') && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm SKU, tên sản phẩm, hãng..."
                  className="w-64 rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-2 pr-3 pl-8 text-xs"
                />
              </div>
              <select
                value={filterBrandId}
                onChange={(e) => setFilterBrandId(e.target.value)}
                className="rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-xs"
              >
                <option value="">Tất cả hãng</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
              {subTab === 'lenses' && (
                <select
                  value={filterIndex}
                  onChange={(e) => setFilterIndex(e.target.value)}
                  className="rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-xs"
                >
                  <option value="">Tất cả chiết suất</option>
                  {['1.50', '1.56', '1.59', '1.60', '1.67', '1.74'].map((idx) => (
                    <option key={idx} value={idx}>
                      Chiết suất {idx}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={() => openCreateProduct(subTab === 'lenses' ? 'LENS' : 'FRAME')}
              className="flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white hover:bg-[#155E75]"
            >
              <Plus className="h-3.5 w-3.5" />
              {subTab === 'lenses' ? 'Thêm Tròng kính' : 'Thêm Gọng kính / Phụ kiện'}
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#DCEBF0] bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCEBF0] bg-[#F4FAFC] text-[11px] font-bold tracking-wider text-[#164E63] uppercase">
                <tr>
                  <th className="px-4 py-3">SKU / Hãng</th>
                  <th className="px-4 py-3">Tên sản phẩm &amp; Thông số</th>
                  <th className="px-4 py-3 text-right">Giá niêm yết hãng</th>
                  <th className="px-4 py-3 text-right">Giá nhập</th>
                  <th className="px-4 py-3 text-right">Giá bán PK</th>
                  <th className="px-4 py-3 text-center">Tồn kho</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F1F6]">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Không có sản phẩm phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F7FBFD]">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-[#0E7490]">{p.sku}</div>
                        <div className="mt-0.5 text-[11px] font-semibold text-slate-600">
                          {p.brand?.name || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                            {CATEGORY_LABEL[p.category]}
                          </span>
                          {p.refractiveIndex && (
                            <span className="rounded bg-cyan-50 px-1.5 py-0.5 font-semibold text-cyan-800">
                              Chiết suất {p.refractiveIndex}
                            </span>
                          )}
                          {p.sphMin != null && p.sphMax != null && (
                            <span className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-teal-800">
                              SPH {Number(p.sphMin)}..+{Number(p.sphMax)}
                            </span>
                          )}
                          {p.frameMaterial && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-800">
                              {p.frameMaterial}
                            </span>
                          )}
                          {p.frameSize && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600">
                              Size {p.frameSize}
                            </span>
                          )}
                          {p.isRxOrder && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800">
                              Tròng đặt đánh Rx
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600">
                        {fmtVnd(p.manufacturerPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-500">
                        {fmtVnd(p.costPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#0E7490]">
                        {fmtVnd(p.sellPrice)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 font-bold ${
                            p.stockQuantity <= p.minStockLevel
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {p.stockQuantity} {p.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            className="rounded-lg border border-[#CBE4EC] p-1.5 text-[#0E7490] hover:bg-[#ECFEFF]"
                            title="Sửa thông số & giá"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(p)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Xóa sản phẩm"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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

      {/* SUB-TAB: BRANDS */}
      {subTab === 'brands' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleSaveBrand}
            className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-4"
          >
            <div className="flex items-center justify-between border-b border-[#E8F1F6] pb-2">
              <h3 className="text-sm font-bold text-[#164E63]">
                {editingBrand ? `Cập nhật Hãng: ${editingBrand.name}` : 'Thêm Hãng Kính mới'}
              </h3>
              {editingBrand && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBrand(null);
                    setBrandForm({
                      code: '',
                      name: '',
                      country: '',
                      scope: 'BOTH',
                      defaultMarginPct: '35',
                      contactNote: '',
                    });
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Hủy sửa
                </button>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Mã hãng *</label>
              <input
                required
                value={brandForm.code}
                onChange={(e) => setBrandForm({ ...brandForm, code: e.target.value })}
                placeholder="VD: ESSILOR, ZEISS, HOYA..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tên hãng *</label>
              <input
                required
                value={brandForm.name}
                onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                placeholder="VD: Essilor"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Xuất xứ</label>
                <input
                  value={brandForm.country}
                  onChange={(e) => setBrandForm({ ...brandForm, country: e.target.value })}
                  placeholder="Pháp / Đức / Nhật..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Phạm vi</label>
                <select
                  value={brandForm.scope}
                  onChange={(e) =>
                    setBrandForm({ ...brandForm, scope: e.target.value as OpticalBrandScope })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="LENS">Tròng kính</option>
                  <option value="FRAME">Gọng kính</option>
                  <option value="BOTH">Tròng &amp; Gọng</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Biên lợi nhuận mặc định (%)
              </label>
              <input
                type="number"
                value={brandForm.defaultMarginPct}
                onChange={(e) => setBrandForm({ ...brandForm, defaultMarginPct: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ghi chú nhà phân phối
              </label>
              <textarea
                rows={2}
                value={brandForm.contactNote}
                onChange={(e) => setBrandForm({ ...brandForm, contactNote: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#155E75]"
            >
              <Plus className="h-3.5 w-3.5" />
              {editingBrand ? 'Lưu cập nhật Hãng' : 'Thêm Hãng Kính'}
            </button>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-[#DCEBF0] bg-white shadow-xs lg:col-span-8">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCEBF0] bg-[#F4FAFC] text-[11px] font-bold text-[#164E63] uppercase">
                <tr>
                  <th className="px-4 py-3">Mã / Tên Hãng</th>
                  <th className="px-4 py-3">Xuất xứ</th>
                  <th className="px-4 py-3">Phạm vi</th>
                  <th className="px-4 py-3 text-center">Số sản phẩm</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F1F6]">
                {brands.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F7FBFD]">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{b.name}</div>
                      <div className="font-mono text-[11px] text-[#0E7490]">{b.code}</div>
                      {b.contactNote && (
                        <div className="mt-0.5 text-[11px] text-slate-500">{b.contactNote}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{b.country || '—'}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-800">
                        {SCOPE_LABEL[b.scope]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-bold text-slate-800">
                      {b._count?.products ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBrand(b);
                            setBrandForm({
                              code: b.code,
                              name: b.name,
                              country: b.country || '',
                              scope: b.scope,
                              defaultMarginPct: b.defaultMarginPct ? String(b.defaultMarginPct) : '',
                              contactNote: b.contactNote || '',
                            });
                          }}
                          className="rounded-lg border border-[#CBE4EC] p-1.5 text-[#0E7490] hover:bg-[#ECFEFF]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBrand(b)}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB: BRAND PRICE UPDATE (BULK RULE + EXCEL + HISTORY) */}
      {subTab === 'pricing' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Panel 1: Bulk Rule Update */}
            <div className="space-y-4 rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-7">
              <div className="flex items-center gap-2 border-b border-[#E8F1F6] pb-3">
                <TrendingUp className="h-4 w-4 text-[#0E7490]" />
                <div>
                  <h3 className="text-sm font-bold text-[#164E63]">
                    1. Cập nhật Giá Hãng hàng loạt theo Quy tắc (có Xem trước)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Tăng/giảm theo % hoặc VNĐ cho cả hãng hoặc nhóm chiết suất, tự đồng bộ Giá bán &amp; lưu lịch sử.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Chọn Hãng</label>
                  <select
                    value={bulkForm.brandId}
                    onChange={(e) => setBulkForm({ ...bulkForm, brandId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Tất cả các hãng</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Nhóm SP</label>
                  <select
                    value={bulkForm.category}
                    onChange={(e) =>
                      setBulkForm({
                        ...bulkForm,
                        category: e.target.value as '' | OpticalProductCategory,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Tất cả nhóm</option>
                    <option value="LENS">Tròng kính</option>
                    <option value="FRAME">Gọng kính</option>
                    <option value="CONTACT_LENS">Kính áp tròng</option>
                    <option value="ACCESSORY">Phụ kiện</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Chiết suất (tùy chọn)
                  </label>
                  <select
                    value={bulkForm.refractiveIndex}
                    onChange={(e) => setBulkForm({ ...bulkForm, refractiveIndex: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Tất cả chiết suất</option>
                    {['1.50', '1.56', '1.59', '1.60', '1.67', '1.74'].map((i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Cột giá điều chỉnh
                  </label>
                  <select
                    value={bulkForm.targetField}
                    onChange={(e) =>
                      setBulkForm({
                        ...bulkForm,
                        targetField: e.target.value as 'MANUFACTURER' | 'COST' | 'SELL' | 'ALL',
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="MANUFACTURER">Giá niêm yết hãng</option>
                    <option value="COST">Giá nhập</option>
                    <option value="SELL">Giá bán phòng khám</option>
                    <option value="ALL">Cả 3 mức giá</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Kiểu điều chỉnh
                  </label>
                  <select
                    value={bulkForm.adjustmentType}
                    onChange={(e) =>
                      setBulkForm({
                        ...bulkForm,
                        adjustmentType: e.target.value as 'PERCENT' | 'FIXED',
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="PERCENT">Theo phần trăm (%)</option>
                    <option value="FIXED">Theo số tiền cố định (VNĐ)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Mức tăng/giảm ({bulkForm.adjustmentType === 'PERCENT' ? '%' : 'VNĐ'})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={bulkForm.adjustmentValue}
                    onChange={(e) => setBulkForm({ ...bulkForm, adjustmentValue: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid gap-3 rounded-xl border border-[#E2EEF2] bg-[#F7FBFD] p-3 sm:grid-cols-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#164E63] sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={bulkForm.syncSellFromManufacturer}
                    onChange={(e) =>
                      setBulkForm({ ...bulkForm, syncSellFromManufacturer: e.target.checked })
                    }
                    className="accent-[#0E7490]"
                  />
                  Tự tính lại Giá bán = Giá niêm yết hãng mới × (1 − chiết khấu %)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">CK %:</span>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    disabled={!bulkForm.syncSellFromManufacturer}
                    value={bulkForm.sellDiscountPct}
                    onChange={(e) => setBulkForm({ ...bulkForm, sellDiscountPct: e.target.value })}
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Làm tròn VNĐ
                  </label>
                  <select
                    value={bulkForm.roundingStep}
                    onChange={(e) =>
                      setBulkForm({ ...bulkForm, roundingStep: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value={1000}>1.000 đ</option>
                    <option value={5000}>5.000 đ</option>
                    <option value={10000}>10.000 đ</option>
                    <option value={50000}>50.000 đ</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Lý do / Đợt áp dụng bảng giá *
                  </label>
                  <input
                    value={bulkForm.reason}
                    onChange={(e) => setBulkForm({ ...bulkForm, reason: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={applyingBulk}
                  onClick={() => void handleRunBulkPrice(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#0E7490] bg-[#ECFEFF] px-4 py-2 text-xs font-semibold text-[#164E63] hover:bg-cyan-100"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Xem trước thay đổi (Preview)
                </button>
                <button
                  type="button"
                  disabled={applyingBulk || !previewResult || previewResult.changedCount === 0}
                  onClick={() => void handleRunBulkPrice(false)}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Xác nhận áp dụng Giá Hãng mới
                </button>
              </div>
            </div>

            {/* Panel 2: Excel Brand Price Import */}
            <div className="space-y-4 rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs lg:col-span-5">
              <div className="flex items-center gap-2 border-b border-[#E8F1F6] pb-3">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-bold text-[#164E63]">
                    2. Import Bảng giá Hãng từ Excel (.xlsx)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Tự động đối chiếu theo Ma_SKU để cập nhật giá hãng / giá nhập / giá bán hoặc thêm mới sản phẩm.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Hãng mặc định (nếu file không ghi cột Ma_Hang)
                  </label>
                  <select
                    value={importBrandId}
                    onChange={(e) => setImportBrandId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Đọc theo cột Ma_Hang / Ten_Hang trong file</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Ghi chú đợt import bảng giá
                  </label>
                  <input
                    value={importReason}
                    onChange={(e) => setImportReason(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleDownloadTemplate()}
                    className="flex items-center gap-1.5 rounded-xl border border-[#CBE4EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
                  >
                    <Download className="h-3.5 w-3.5" /> Tải file mẫu Excel
                  </button>
                  <button
                    type="button"
                    disabled={importingExcel}
                    onClick={() => excelInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white hover:bg-[#155E75] disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {importingExcel ? 'Đang xử lý Excel...' : 'Upload Bảng giá Hãng (.xlsx)'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Preview Table */}
          {previewResult && (
            <div className="rounded-2xl border-2 border-cyan-300 bg-white p-5 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-[#164E63]">
                    Bảng Xem trước thay đổi Giá Hãng ({previewResult.changedCount}/
                    {previewResult.totalMatched} sản phẩm)
                  </h4>
                  <div className="text-xs text-slate-600">{previewResult.ruleSummary}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewResult(null)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
                >
                  Đóng xem trước
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto rounded-xl border border-[#DCEBF0]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#F4FAFC] text-[11px] font-bold text-[#164E63] uppercase">
                    <tr>
                      <th className="px-3 py-2">SKU / Tên sản phẩm</th>
                      <th className="px-3 py-2 text-right">Giá hãng cũ → mới</th>
                      <th className="px-3 py-2 text-right">Giá bán cũ → mới</th>
                      <th className="px-3 py-2 text-right">Chênh lệch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8F1F6]">
                    {previewResult.previewItems.map((item) => (
                      <tr key={item.productId}>
                        <td className="px-3 py-2">
                          <span className="font-mono font-bold text-[#0E7490]">{item.sku}</span> —{' '}
                          {item.name}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          <span className="text-slate-400 line-through">
                            {fmtVnd(item.oldManufacturerPrice)}
                          </span>{' '}
                          → <strong>{fmtVnd(item.newManufacturerPrice)}</strong>
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          <span className="text-slate-400 line-through">
                            {fmtVnd(item.oldSellPrice)}
                          </span>{' '}
                          → <strong className="text-[#0E7490]">{fmtVnd(item.newSellPrice)}</strong>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold">
                          <span
                            className={
                              item.sellDiffAmount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }
                          >
                            {item.sellDiffAmount >= 0 ? '+' : ''}
                            {fmtVnd(item.sellDiffAmount)} ({item.sellDiffPercent}%)
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Price Update History */}
          <div className="rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#164E63]">
              <History className="h-4 w-4 text-[#0E7490]" />
              Lịch sử các đợt Cập nhật Giá Hãng ({batches.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCEBF0] bg-[#F4FAFC] text-[11px] font-bold text-[#164E63] uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Mã đợt</th>
                    <th className="px-3 py-2.5">Thời gian</th>
                    <th className="px-3 py-2.5">Nguồn / Quy tắc</th>
                    <th className="px-3 py-2.5">Lý do</th>
                    <th className="px-3 py-2.5 text-center">Số SP</th>
                    <th className="px-3 py-2.5">Người thực hiện</th>
                    <th className="px-3 py-2.5 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8F1F6]">
                  {batches.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                        Chưa có đợt cập nhật giá hãng nào được ghi nhận.
                      </td>
                    </tr>
                  ) : (
                    batches.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F7FBFD]">
                        <td className="px-3 py-2.5 font-mono font-bold text-[#0E7490]">
                          {b.batchCode}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {new Date(b.effectiveAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-bold text-cyan-800">
                            {b.source}
                          </span>
                          <div className="mt-0.5 text-[11px] text-slate-600">{b.ruleSummary}</div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{b.reason || '—'}</td>
                        <td className="px-3 py-2.5 text-center font-bold">{b.affectedCount}</td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {b.appliedBy?.fullName || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => void handleViewBatchDetail(b.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CBE4EC] px-2.5 py-1 text-[11px] font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
                          >
                            <Eye className="h-3 w-3" /> Xem
                          </button>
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

      {/* Modal: Create/Edit Optical Product */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveProduct}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#164E63]">
                {editingProduct
                  ? `Cập nhật Sản phẩm: ${editingProduct.sku}`
                  : 'Thêm mới Tròng kính / Gọng kính'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Mã SKU *</label>
                <input
                  required
                  value={productForm.sku}
                  onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Hãng *</label>
                <select
                  required
                  value={productForm.brandId}
                  onChange={(e) => setProductForm({ ...productForm, brandId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">-- Chọn hãng --</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Nhóm SP *</label>
                <select
                  value={productForm.category}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      category: e.target.value as OpticalProductCategory,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="LENS">Tròng kính</option>
                  <option value="FRAME">Gọng kính</option>
                  <option value="CONTACT_LENS">Kính áp tròng</option>
                  <option value="ACCESSORY">Phụ kiện</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Đơn vị tính</label>
                <input
                  value={productForm.unit}
                  onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên sản phẩm *
                </label>
                <input
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                />
              </div>

              {(productForm.category === 'LENS' || productForm.category === 'CONTACT_LENS') && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Chiết suất (Index)
                    </label>
                    <input
                      value={productForm.refractiveIndex}
                      onChange={(e) =>
                        setProductForm({ ...productForm, refractiveIndex: e.target.value })
                      }
                      placeholder="1.56 / 1.60 / 1.67 / 1.74"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Thiết kế tròng
                    </label>
                    <select
                      value={productForm.lensDesign}
                      onChange={(e) =>
                        setProductForm({ ...productForm, lensDesign: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="SINGLE_VISION">Đơn tròng (Single Vision)</option>
                      <option value="PROGRESSIVE">Đa tròng (Progressive)</option>
                      <option value="BIFOCAL">Hai tròng (Bifocal)</option>
                      <option value="MYOPIA_CONTROL">Kiểm soát cận thị</option>
                      <option value="OFFICE">Văn phòng / Trung gian</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Lớp phủ (phân cách bởi dấu phẩy)
                    </label>
                    <input
                      value={productForm.coatingsText}
                      onChange={(e) =>
                        setProductForm({ ...productForm, coatingsText: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        SPH Min
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        value={productForm.sphMin}
                        onChange={(e) => setProductForm({ ...productForm, sphMin: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        SPH Max
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        value={productForm.sphMax}
                        onChange={(e) => setProductForm({ ...productForm, sphMax: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        CYL Min
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        value={productForm.cylMin}
                        onChange={(e) => setProductForm({ ...productForm, cylMin: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        CYL Max
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        value={productForm.cylMax}
                        onChange={(e) => setProductForm({ ...productForm, cylMax: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </>
              )}

              {productForm.category === 'FRAME' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Chất liệu gọng
                    </label>
                    <input
                      value={productForm.frameMaterial}
                      onChange={(e) =>
                        setProductForm({ ...productForm, frameMaterial: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Kiểu dáng
                    </label>
                    <input
                      value={productForm.frameStyle}
                      onChange={(e) =>
                        setProductForm({ ...productForm, frameStyle: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Màu sắc
                    </label>
                    <input
                      value={productForm.frameColor}
                      onChange={(e) =>
                        setProductForm({ ...productForm, frameColor: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Kích thước (Size)
                    </label>
                    <input
                      value={productForm.frameSize}
                      onChange={(e) =>
                        setProductForm({ ...productForm, frameSize: e.target.value })
                      }
                      placeholder="52-18-145"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </>
              )}

              {/* Pricing */}
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E2EEF2] bg-[#F7FBFD] p-3 sm:col-span-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Giá niêm yết hãng *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={productForm.manufacturerPrice}
                    onChange={(e) =>
                      setProductForm({ ...productForm, manufacturerPrice: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Giá nhập
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={productForm.costPrice}
                    onChange={(e) => setProductForm({ ...productForm, costPrice: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#0E7490]">
                    Giá bán PK *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={productForm.sellPrice}
                    onChange={(e) => setProductForm({ ...productForm, sellPrice: e.target.value })}
                    className="w-full rounded-lg border border-cyan-400 bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tồn kho</label>
                <input
                  type="number"
                  min={0}
                  value={productForm.stockQuantity}
                  onChange={(e) =>
                    setProductForm({ ...productForm, stockQuantity: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cảnh báo tồn tối thiểu
                </label>
                <input
                  type="number"
                  min={0}
                  value={productForm.minStockLevel}
                  onChange={(e) =>
                    setProductForm({ ...productForm, minStockLevel: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0E7490] px-5 py-2 text-xs font-semibold text-white hover:bg-[#155E75]"
              >
                {editingProduct ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Price Batch History Detail */}
      {selectedBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#164E63]">
                  Chi tiết Đợt cập nhật Giá Hãng: {selectedBatch.batchCode}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedBatch.ruleSummary} — {selectedBatch.reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBatch(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCEBF0] bg-[#F4FAFC] text-[11px] font-bold text-[#164E63] uppercase">
                <tr>
                  <th className="px-3 py-2">SKU / Sản phẩm</th>
                  <th className="px-3 py-2 text-right">Giá hãng cũ → mới</th>
                  <th className="px-3 py-2 text-right">Giá nhập cũ → mới</th>
                  <th className="px-3 py-2 text-right">Giá bán cũ → mới</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(selectedBatch.items || []).map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2">
                      <span className="font-mono font-bold text-[#0E7490]">{it.product.sku}</span>{' '}
                      — {it.product.name}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {fmtVnd(it.oldManufacturerPrice)} →{' '}
                      <strong>{fmtVnd(it.newManufacturerPrice)}</strong>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {fmtVnd(it.oldCostPrice)} → <strong>{fmtVnd(it.newCostPrice)}</strong>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {fmtVnd(it.oldSellPrice)} →{' '}
                      <strong className="text-[#0E7490]">{fmtVnd(it.newSellPrice)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
