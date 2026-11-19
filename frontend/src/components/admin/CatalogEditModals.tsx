'use client';

import { FormEvent, useState } from 'react';
import { Save, Search, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  DavDrugLookupItem,
  DrugType,
  MedicineItem,
  Room,
  ServiceCategory,
  ServiceItem,
  StandardTechnicalItem,
} from '@/types/his.types';

function extractErr(err: unknown) {
  const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
    ?.message;
  return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
}

// =============================================================================
// 1. MODAL SỬA DỊCH VỤ BỆNH VIỆN & ĐIỀU CHỈNH GIÁ
// =============================================================================

interface EditServiceModalProps {
  service: ServiceItem;
  rooms: Room[];
  standardTechnicals: StandardTechnicalItem[];
  onClose: () => void;
  onSaved: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export function EditServiceModal({
  service,
  rooms,
  standardTechnicals,
  onClose,
  onSaved,
  onNotify,
}: EditServiceModalProps) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: service.name,
    category: service.category as ServiceCategory,
    unit: service.unit || 'Lần',
    unitPrice: String(Number(service.unitPrice)),
    standardTechnicalCode: service.standardTechnicalCode || '',
    nationalServiceCode: service.nationalServiceCode || service.standardTechnicalCode || '',
    defaultRoomId: service.defaultRoomId || '',
    isActive: service.isActive,
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.patch(`/catalogs/services/${service.id}`, {
        name: form.name.trim(),
        category: form.category,
        unit: form.unit.trim() || 'Lần',
        unitPrice: Number(form.unitPrice),
        standardTechnicalCode: form.standardTechnicalCode.trim() || null,
        nationalServiceCode:
          form.nationalServiceCode.trim() || form.standardTechnicalCode.trim() || undefined,
        defaultRoomId: form.defaultRoomId || null,
        isActive: form.isActive,
      });
      onNotify(
        'ok',
        `Đã cập nhật dịch vụ "${form.name.trim()}" — Giá mới: ${Number(form.unitPrice).toLocaleString('vi-VN')} đ`,
      );
      onSaved();
      onClose();
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Cập nhật Dịch vụ Bệnh viện & Điều chỉnh giá
            </h3>
            <p className="font-mono text-xs text-slate-500">Mã dịch vụ: {service.code}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên dịch vụ / kỹ thuật *
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-teal-800">
              Đơn giá bệnh viện (VNĐ) *
            </label>
            <input
              required
              type="number"
              min={0}
              step={1000}
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              className="w-full rounded-lg border border-teal-400 bg-teal-50/30 px-3 py-2 text-sm font-bold text-teal-800"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Đơn vị tính</label>
            <input
              required
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nhóm dịch vụ</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as ServiceCategory })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="EXAMINATION">Công khám (EXAMINATION)</option>
              <option value="LAB">Xét nghiệm (LAB)</option>
              <option value="IMAGING">Chẩn đoán hình ảnh (IMAGING)</option>
              <option value="PROCEDURE">Thủ thuật (PROCEDURE)</option>
              <option value="OTHER">Khác (OTHER)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Phòng thực hiện mặc định
            </label>
            <select
              value={form.defaultRoomId}
              onChange={(e) => setForm({ ...form, defaultRoomId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">-- Không gán mặc định --</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} - {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Liên kết Danh mục Kỹ thuật chuẩn BYT
            </label>
            <select
              value={form.standardTechnicalCode}
              onChange={(e) =>
                setForm({
                  ...form,
                  standardTechnicalCode: e.target.value,
                  nationalServiceCode: e.target.value,
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">-- Chưa liên kết mã chuẩn BYT --</option>
              {standardTechnicals.map((t) => (
                <option key={t.code} value={t.code}>
                  [{t.code}] {t.name} ({t.specialtyGroup})
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            className="h-4 w-4 accent-teal-600"
          />
          Đang hoạt động (cho phép bác sĩ chỉ định & thu ngân tính tiền)
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>
    </div>
  );
}

// =============================================================================
// 2. MODAL SỬA DANH MỤC KỸ THUẬT CHUẨN BYT & GIÁ THAM CHIẾU
// =============================================================================

interface EditStandardTechnicalModalProps {
  item: StandardTechnicalItem;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export function EditStandardTechnicalModal({
  item,
  onClose,
  onSaved,
  onNotify,
}: EditStandardTechnicalModalProps) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: item.name,
    specialtyGroup: item.specialtyGroup,
    category: item.category as ServiceCategory,
    surgicalClass: item.surgicalClass || 'KPL',
    circularRef: item.circularRef || 'TT 23/2024/TT-BYT',
    referencePrice:
      item.referencePrice !== null && item.referencePrice !== undefined
        ? String(Number(item.referencePrice))
        : '',
    isActive: item.isActive,
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.patch(`/catalogs/standard-technicals/${encodeURIComponent(item.code)}`, {
        name: form.name.trim(),
        specialtyGroup: form.specialtyGroup.trim(),
        category: form.category,
        surgicalClass: form.surgicalClass.trim() || 'KPL',
        circularRef: form.circularRef.trim() || 'TT 23/2024/TT-BYT',
        referencePrice: form.referencePrice.trim() !== '' ? Number(form.referencePrice) : null,
        isActive: form.isActive,
      });
      onNotify('ok', `Đã cập nhật DMKT chuẩn BYT [${item.code}] — ${form.name.trim()}`);
      onSaved();
      onClose();
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Cập nhật Danh mục Kỹ thuật chuẩn Bộ Y tế
            </h3>
            <p className="font-mono text-xs text-teal-700">Mã kỹ thuật chuẩn: {item.code}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên kỹ thuật chuẩn *
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Chương / Chuyên khoa *
            </label>
            <input
              required
              value={form.specialtyGroup}
              onChange={(e) => setForm({ ...form, specialtyGroup: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-teal-800">
              Giá tham chiếu BYT / BHYT (VNĐ)
            </label>
            <input
              type="number"
              min={0}
              step={100}
              placeholder="Để trống nếu chưa có"
              value={form.referencePrice}
              onChange={(e) => setForm({ ...form, referencePrice: e.target.value })}
              className="w-full rounded-lg border border-teal-400 bg-teal-50/30 px-3 py-2 text-sm font-bold text-teal-800"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nhóm dịch vụ</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as ServiceCategory })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="EXAMINATION">Khám bệnh</option>
              <option value="LAB">Xét nghiệm</option>
              <option value="IMAGING">CĐHA / Điện quang</option>
              <option value="PROCEDURE">Thủ thuật</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Phân loại PTTT</label>
            <select
              value={form.surgicalClass}
              onChange={(e) => setForm({ ...form, surgicalClass: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="KPL">KPL (Không PL)</option>
              <option value="L3">PTTT Loại 3</option>
              <option value="L2">PTTT Loại 2</option>
              <option value="L1">PTTT Loại 1</option>
              <option value="DB">PTTT Đặc biệt</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Văn bản / Quyết định phê duyệt
            </label>
            <input
              value={form.circularRef}
              onChange={(e) => setForm({ ...form, circularRef: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            className="h-4 w-4 accent-teal-600"
          />
          Đang áp dụng
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>
    </div>
  );
}

// =============================================================================
// 3. MODAL SỬA THUỐC, ĐIỀU CHỈNH GIÁ BÁN & CẬP NHẬT MÃ DƯỢC QUỐC GIA
// =============================================================================

interface EditMedicineModalProps {
  medicine: MedicineItem;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export function EditMedicineModal({
  medicine,
  onClose,
  onSaved,
  onNotify,
}: EditMedicineModalProps) {
  const [saving, setSaving] = useState(false);
  const [davLoading, setDavLoading] = useState(false);
  const [davResults, setDavResults] = useState<DavDrugLookupItem[]>([]);
  const [form, setForm] = useState({
    name: medicine.name,
    nationalDrugCode: medicine.nationalDrugCode,
    activeIngredient: medicine.activeIngredient,
    concentration: medicine.concentration || '',
    dosageForm: medicine.dosageForm || '',
    route: medicine.route || '',
    unit: medicine.unit,
    drugType: medicine.drugType as DrugType,
    unitPrice: String(Number(medicine.unitPrice)),
    stockQuantity: String(medicine.stockQuantity),
    isActive: medicine.isActive,
  });

  async function handleQuickDavLookup() {
    const q = form.name.trim().split(' ').slice(0, 2).join(' ');
    if (q.length < 2) return;
    setDavLoading(true);
    try {
      const { data } = await apiClient.get<DavDrugLookupItem[]>('/catalogs/medicines/dav-lookup', {
        params: { q, limit: 8 },
      });
      setDavResults(data);
      if (data.length === 0) {
        onNotify('err', `Không tìm thấy "${q}" trên Cổng Cục Quản lý Dược`);
      }
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setDavLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.patch(`/catalogs/medicines/${medicine.id}`, {
        name: form.name.trim(),
        nationalDrugCode: form.nationalDrugCode.trim(),
        activeIngredient: form.activeIngredient.trim(),
        concentration: form.concentration.trim() || undefined,
        dosageForm: form.dosageForm.trim() || undefined,
        route: form.route.trim() || undefined,
        unit: form.unit.trim(),
        drugType: form.drugType,
        unitPrice: Number(form.unitPrice),
        stockQuantity: Math.round(Number(form.stockQuantity)),
        isActive: form.isActive,
      });
      onNotify(
        'ok',
        `Đã cập nhật thuốc "${form.name.trim()}" — Giá bán mới: ${Number(form.unitPrice).toLocaleString('vi-VN')} đ/${form.unit}`,
      );
      onSaved();
      onClose();
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Cập nhật Tên thuốc, Giá bán & Mã Dược Quốc gia
            </h3>
            <p className="font-mono text-xs text-slate-500">
              Mã nội bộ: {medicine.internalCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên thương mại thuốc *
            </label>
            <div className="flex gap-2">
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium"
              />
              <button
                type="button"
                disabled={davLoading}
                onClick={() => void handleQuickDavLookup()}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                <Search className="h-3.5 w-3.5" />
                {davLoading ? 'Đang tra...' : 'Đối chiếu Cổng QLD'}
              </button>
            </div>
            {davResults.length > 0 && (
              <div className="mt-2 max-h-40 divide-y divide-teal-100 overflow-y-auto rounded-lg border border-teal-200 bg-teal-50/30 text-xs">
                {davResults.map((d, idx) => (
                  <button
                    key={`${d.soDangKy}-${idx}`}
                    type="button"
                    onClick={() => {
                      const sdk = d.soDangKy || d.soDangKyCu;
                      setForm((prev) => ({
                        ...prev,
                        nationalDrugCode: sdk,
                        name:
                          d.hamLuong &&
                          !d.tenThuoc.toLowerCase().includes(d.hamLuong.toLowerCase())
                            ? `${d.tenThuoc} ${d.hamLuong}`
                            : d.tenThuoc,
                        activeIngredient: d.hoatChatChinh || prev.activeIngredient,
                        concentration: d.hamLuong || prev.concentration,
                        dosageForm: d.dangBaoChe || prev.dosageForm,
                        route: d.tenDuongDung || prev.route,
                      }));
                      setDavResults([]);
                    }}
                    className="block w-full px-3 py-1.5 text-left hover:bg-teal-100/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{d.tenThuoc}</span>
                      <span className="font-mono font-bold text-teal-700">
                        {d.soDangKy || d.soDangKyCu}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {d.hoatChatChinh} · {d.hamLuong} · {d.congTySanXuat}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-teal-800">
              Mã dược Quốc gia / Số ĐKLH (BYT) *
            </label>
            <input
              required
              value={form.nationalDrugCode}
              onChange={(e) => setForm({ ...form, nationalDrugCode: e.target.value })}
              className="w-full rounded-lg border border-teal-400 bg-teal-50/30 px-3 py-2 font-mono text-sm font-semibold text-teal-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-teal-800">
              Đơn giá bán (VNĐ) *
            </label>
            <input
              required
              type="number"
              min={0}
              step={100}
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              className="w-full rounded-lg border border-teal-400 bg-teal-50/30 px-3 py-2 text-sm font-bold text-teal-800"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Hoạt chất *</label>
            <input
              required
              value={form.activeIngredient}
              onChange={(e) => setForm({ ...form, activeIngredient: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Hàm lượng</label>
            <input
              value={form.concentration}
              onChange={(e) => setForm({ ...form, concentration: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Dạng bào chế</label>
            <input
              value={form.dosageForm}
              onChange={(e) => setForm({ ...form, dosageForm: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Đường dùng</label>
            <input
              value={form.route}
              onChange={(e) => setForm({ ...form, route: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Đơn vị tính *</label>
            <input
              required
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Loại thuốc BYT</label>
            <select
              value={form.drugType}
              onChange={(e) => setForm({ ...form, drugType: e.target.value as DrugType })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="NORMAL">NORMAL (Đơn c)</option>
              <option value="ANTIBIOTIC">ANTIBIOTIC (Đơn c)</option>
              <option value="PSYCHOTROPIC">PSYCHOTROPIC (Đơn h)</option>
              <option value="NARCOTIC">NARCOTIC (Đơn n)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tồn kho *</label>
            <input
              required
              type="number"
              min={0}
              value={form.stockQuantity}
              onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            className="h-4 w-4 accent-teal-600"
          />
          Đang kinh doanh (hiển thị trên màn hình bác sĩ kê đơn)
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>
    </div>
  );
}
