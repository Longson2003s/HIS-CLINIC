'use client';

import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  Building2,
  Eye,
  FileText,
  Image as ImageIcon,
  Pill,
  Receipt,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { Code128Barcode } from '@/components/ui/Code128Barcode';
import { apiClient } from '@/lib/api';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';
import {
  DEFAULT_PRINT_FORM_TEMPLATES,
  formatPrescriptionUsageForPrint,
  InvoiceFormTemplate,
  OphthalmologyFormTemplate,
  PrescriptionFormTemplate,
  PrintFormTemplates,
  PrintHeaderTemplate,
  ResolvedPrintFormTemplates,
  resolvePrintFormTemplates,
  splitPrescriptionUsagePrefix,
} from '@/lib/print-form-templates';

type SectionKey = 'header' | 'prescription' | 'ophthalmology' | 'invoice';

interface ClinicMeta {
  maCskcb: string;
  clinicName: string;
  address: string;
  phone?: string | null;
  secondaryPhone?: string | null;
  website?: string | null;
  workingHours?: string | null;
  taxCode?: string | null;
}

interface PrintFormTemplatesTabProps {
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

const SECTION_TABS: {
  key: SectionKey;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'header', label: 'Đầu trang & Logo', sub: 'Chung tất cả phiếu', icon: Building2 },
  { key: 'prescription', label: 'Đơn thuốc', sub: 'Chuẩn OP004_BYT', icon: Pill },
  { key: 'ophthalmology', label: 'Đo khúc xạ & Đơn kính', sub: 'Chuẩn OP002_BYT', icon: Eye },
  { key: 'invoice', label: 'Phiếu thu / Hóa đơn', sub: 'Viện phí & Nhà thuốc', icon: Receipt },
];

function FieldInput({
  label,
  value,
  onChange,
  placeholder,
  hint,
  className = '',
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="block text-xs font-semibold text-slate-700">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#0E7490] focus:ring-1 focus:ring-[#0E7490] focus:outline-none"
      />
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

function FieldToggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs hover:border-[#0E7490]/40">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-[#0E7490]"
      />
      <span>
        <span className="block font-semibold text-slate-800">{label}</span>
        {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

function resizeLogoFileToDataUrl(file: File, maxSize = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh logo'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Định dạng ảnh logo không hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Không khởi tạo được bộ xử lý ảnh'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function PrintFormTemplatesTab({ onNotify }: PrintFormTemplatesTabProps) {
  const [section, setSection] = useState<SectionKey>('prescription');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clinic, setClinic] = useState<ClinicMeta | null>(null);
  const [form, setForm] = useState<ResolvedPrintFormTemplates>(() =>
    resolvePrintFormTemplates(null),
  );
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const { data } = await apiClient.get<{
          clinic: ClinicMeta | null;
          templates: PrintFormTemplates | null;
        }>('/catalogs/print-form-templates');
        if (!active) return;
        setClinic(data.clinic);
        setForm(resolvePrintFormTemplates(data.templates));
      } catch (err) {
        if (!active) return;
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Không tải được cấu hình mẫu form phiếu';
        onNotify('err', msg);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [onNotify]);

  const updateHeader = <K extends keyof PrintHeaderTemplate>(
    key: K,
    value: PrintHeaderTemplate[K],
  ) => {
    setForm((prev) => ({ ...prev, header: { ...prev.header, [key]: value } }));
  };

  const updatePrescription = <K extends keyof PrescriptionFormTemplate>(
    key: K,
    value: PrescriptionFormTemplate[K],
  ) => {
    setForm((prev) => ({ ...prev, prescription: { ...prev.prescription, [key]: value } }));
  };

  const updateOphthalmology = <K extends keyof OphthalmologyFormTemplate>(
    key: K,
    value: OphthalmologyFormTemplate[K],
  ) => {
    setForm((prev) => ({ ...prev, ophthalmology: { ...prev.ophthalmology, [key]: value } }));
  };

  const updateInvoice = <K extends keyof InvoiceFormTemplate>(
    key: K,
    value: InvoiceFormTemplate[K],
  ) => {
    setForm((prev) => ({ ...prev, invoice: { ...prev.invoice, [key]: value } }));
  };

  async function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file, 160);
      if (dataUrl.length > 115000) {
        onNotify('err', 'Ảnh logo sau nén vẫn quá lớn, vui lòng chọn ảnh đơn giản hơn');
        return;
      }
      updateHeader('logoUrl', dataUrl);
      onNotify('ok', 'Đã nạp ảnh logo — bấm "Lưu cấu hình Form Phiếu" để áp dụng');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Lỗi tải ảnh logo');
    }
  }

  function handleResetCurrentSection() {
    setForm((prev) => ({
      ...prev,
      [section]: { ...DEFAULT_PRINT_FORM_TEMPLATES[section] },
    }));
    onNotify('ok', 'Đã khôi phục mặc định cho mục đang chọn — bấm Lưu để ghi nhận');
  }

  async function handleSave() {
    setSaving(true);
    try {
      const { data } = await apiClient.put<{
        clinic: ClinicMeta | null;
        templates: PrintFormTemplates | null;
      }>('/catalogs/print-form-templates', form);
      setClinic(data.clinic);
      setForm(resolvePrintFormTemplates(data.templates));
      onNotify('ok', 'Đã lưu cấu hình trường trên các form phiếu in thành công');
    } catch (err) {
      const rawMsg = (err as { response?: { data?: { message?: string | string[] } } })?.response
        ?.data?.message;
      const msg = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg || 'Lưu cấu hình thất bại';
      onNotify('err', msg);
    } finally {
      setSaving(false);
    }
  }

  const previewClinicName =
    form.header.clinicNameOverride.trim() ||
    clinic?.clinicName ||
    CLINIC_DEFAULTS.name;
  const previewAddress =
    form.header.addressOverride.trim() ||
    clinic?.address ||
    CLINIC_DEFAULTS.address;
  const previewHotline = clinic?.secondaryPhone || CLINIC_DEFAULTS.secondaryPhone;
  const previewWebsite = clinic?.website || '';
  const previewHours = clinic?.workingHours || CLINIC_DEFAULTS.workingHours;

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DCEBF0] bg-white p-10 text-center text-sm text-slate-500">
        Đang tải Master Data cấu hình mẫu form phiếu...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#164E63]">
            <FileText className="h-4 w-4 text-[#0E7490]" />
            Master Data — Cấu hình Trường &amp; Nhãn trên các Form Phiếu In
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Tùy chỉnh logo, tiêu đề, mã biểu mẫu, nhãn từng trường hành chính, nội dung lưu ý &amp;
            chữ ký trên Đơn thuốc (OP004_BYT), Phiếu đo khúc xạ/Đơn kính (OP002_BYT) và Phiếu thu.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetCurrentSection}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Khôi phục mặc định mục này
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#155E75] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Đang lưu...' : 'Lưu cấu hình Form Phiếu'}
          </button>
        </div>
      </div>

      {/* Sub-tabs for the 4 template sections */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SECTION_TABS.map((item) => {
          const Icon = item.icon;
          const active = section === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key)}
              className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                active
                  ? 'border-[#0E7490] bg-[#ECFEFF] text-[#164E63] shadow-xs'
                  : 'border-[#DCEBF0] bg-white text-slate-600 hover:border-[#0891B2]/50'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  active ? 'bg-[#0E7490] text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold">{item.label}</span>
                <span className="block truncate text-[11px] text-slate-500">{item.sub}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Editor + Live Preview */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* LEFT: Editable Fields */}
        <div className="space-y-5 rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs xl:col-span-7">
          {section === 'header' && (
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-[#164E63]">
                  1. Logo &amp; Thông tin đầu trang chung cho mọi biểu mẫu
                </h3>
                <p className="text-[11px] text-slate-500">
                  Các trường để trống sẽ tự động lấy từ tab &ldquo;Cấu hình CSKCB&rdquo;.
                </p>
              </div>

              {/* Logo upload / URL */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <ImageIcon className="h-3.5 w-3.5 text-[#0E7490]" />
                    Logo cơ sở y tế trên đầu phiếu
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => void handleLogoUpload(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-md border border-[#0E7490] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E7490] hover:bg-[#ECFEFF]"
                    >
                      <Upload className="h-3 w-3" /> Tải ảnh logo
                    </button>
                    {form.header.logoUrl && (
                      <button
                        type="button"
                        onClick={() => updateHeader('logoUrl', '')}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3 w-3" /> Xóa ảnh
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <FieldInput
                      label="URL ảnh logo (hoặc tải file ở trên)"
                      value={form.header.logoUrl}
                      onChange={(v) => updateHeader('logoUrl', v)}
                      placeholder="https://... hoặc để trống để dùng huy hiệu chữ"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:col-span-4">
                    <FieldInput
                      label="Huy hiệu dòng 1"
                      value={form.header.logoBadgeTop}
                      onChange={(v) => updateHeader('logoBadgeTop', v)}
                      placeholder="DR"
                    />
                    <FieldInput
                      label="Huy hiệu dòng 2"
                      value={form.header.logoBadgeBottom}
                      onChange={(v) => updateHeader('logoBadgeBottom', v)}
                      placeholder="THOẠI"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Tên cơ sở in trên phiếu (ghi đè)"
                  value={form.header.clinicNameOverride}
                  onChange={(v) => updateHeader('clinicNameOverride', v)}
                  placeholder={clinic?.clinicName || 'Mặc định theo CSKCB'}
                  className="sm:col-span-2"
                />
                <FieldInput
                  label="Địa chỉ in trên phiếu (ghi đè)"
                  value={form.header.addressOverride}
                  onChange={(v) => updateHeader('addressOverride', v)}
                  placeholder={clinic?.address || 'Mặc định theo CSKCB'}
                  className="sm:col-span-2"
                />
                <FieldInput
                  label="Nhãn số Hotline"
                  value={form.header.hotlineLabel}
                  onChange={(v) => updateHeader('hotlineLabel', v)}
                  placeholder="Hotline"
                  className="sm:col-span-2"
                />
                <FieldInput
                  label="Tiền tố giờ khám bệnh"
                  value={form.header.workingHoursPrefix}
                  onChange={(v) => updateHeader('workingHoursPrefix', v)}
                  placeholder="Giờ làm việc:"
                  className="sm:col-span-2"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FieldToggle
                  label="Hiển thị dòng Website"
                  checked={form.header.showWebsite}
                  onChange={(v) => updateHeader('showWebsite', v)}
                />
                <FieldToggle
                  label="Hiển thị dòng Giờ khám bệnh"
                  checked={form.header.showWorkingHours}
                  onChange={(v) => updateHeader('showWorkingHours', v)}
                />
              </div>
            </div>
          )}

          {section === 'prescription' && (
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-[#164E63]">
                  2. Các trường trên Form Đơn Thuốc (OP004_BYT)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Áp dụng đồng bộ khi in đơn thuốc tại màn hình Bác sĩ, Thu ngân và Nhà thuốc.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Mã biểu mẫu (góc phải)"
                  value={form.prescription.formCode}
                  onChange={(v) => updatePrescription('formCode', v)}
                />
                <FieldInput
                  label="Tiêu đề đơn thuốc"
                  value={form.prescription.title}
                  onChange={(v) => updatePrescription('title', v)}
                />
                <FieldInput
                  label="Nhãn mã phiếu"
                  value={form.prescription.ticketCodeLabel}
                  onChange={(v) => updatePrescription('ticketCodeLabel', v)}
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FieldToggle
                  label="Hiện mã vạch 1D (Code128)"
                  checked={form.prescription.showBarcode}
                  onChange={(v) => updatePrescription('showBarcode', v)}
                  hint="Mã đơn thuốc quốc gia ở góc trái trên"
                />
                <FieldToggle
                  label="Hiện mã QR tra cứu"
                  checked={form.prescription.showQrCode}
                  onChange={(v) => updatePrescription('showQrCode', v)}
                  hint="Góc phải trên dưới mã biểu mẫu"
                />
                <FieldToggle
                  label="Hiện dòng CCCD / Định danh cá nhân"
                  checked={form.prescription.showCccdRow}
                  onChange={(v) => updatePrescription('showCccdRow', v)}
                />
                <FieldToggle
                  label="Hiện dòng Số BHYT (khi BN có BHYT)"
                  checked={form.prescription.showBhytRow}
                  onChange={(v) => updatePrescription('showBhytRow', v)}
                />
                <FieldToggle
                  label="Hiện giờ dùng thuốc chi tiết"
                  checked={form.prescription.showDosageScheduleTimes}
                  onChange={(v) => updatePrescription('showDosageScheduleTimes', v)}
                  hint="Tắt để ẩn khung giờ (07:00 - 10:00...) và hiển thị dạng: mỗi lần 1 giọt, trong 7 ngày"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Nhãn Họ tên bệnh nhân"
                  value={form.prescription.patientNameLabel}
                  onChange={(v) => updatePrescription('patientNameLabel', v)}
                />
                <FieldInput
                  label="Nhãn Ngày sinh"
                  value={form.prescription.dobLabel}
                  onChange={(v) => updatePrescription('dobLabel', v)}
                />
                <FieldInput
                  label="Nhãn Số điện thoại (ĐT)"
                  value={form.prescription.phoneLabel}
                  onChange={(v) => updatePrescription('phoneLabel', v)}
                  placeholder="ĐT:"
                />
                <FieldInput
                  label="Nhãn Giới tính"
                  value={form.prescription.genderLabel}
                  onChange={(v) => updatePrescription('genderLabel', v)}
                />
                <FieldInput
                  label="Nhãn Số định danh / CCCD"
                  value={form.prescription.cccdLabel}
                  onChange={(v) => updatePrescription('cccdLabel', v)}
                  className="sm:col-span-2"
                />
                <FieldInput
                  label="Nhãn Số BHYT"
                  value={form.prescription.bhytLabel}
                  onChange={(v) => updatePrescription('bhytLabel', v)}
                />
                <FieldInput
                  label="Nhãn Địa chỉ"
                  value={form.prescription.addressLabel}
                  onChange={(v) => updatePrescription('addressLabel', v)}
                />
                <FieldInput
                  label="Nhãn Chẩn đoán"
                  value={form.prescription.diagnosisLabel}
                  onChange={(v) => updatePrescription('diagnosisLabel', v)}
                />
                <FieldInput
                  label="Nhãn Lời dặn"
                  value={form.prescription.adviceLabel}
                  onChange={(v) => updatePrescription('adviceLabel', v)}
                />
                <FieldInput
                  label="Nhãn Hẹn tái khám"
                  value={form.prescription.followUpLabel}
                  onChange={(v) => updatePrescription('followUpLabel', v)}
                />
                <FieldInput
                  label="Tiền tố tên bác sĩ ký"
                  value={form.prescription.doctorPrefix}
                  onChange={(v) => updatePrescription('doctorPrefix', v)}
                  hint="Tự ghép nếu tên bác sĩ chưa có BS/ThS/TS..."
                />
                <FieldInput
                  label="Chức danh phía trên chữ ký (tùy chọn)"
                  value={form.prescription.signatureTitle}
                  onChange={(v) => updatePrescription('signatureTitle', v)}
                  placeholder="Để trống theo chuẩn OP004_BYT hoặc nhập: Bác sĩ khám bệnh"
                  className="sm:col-span-2"
                />
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-3">
                <FieldToggle
                  label="Hiển thị ô chú ý của bác sĩ (góc dưới bên trái)"
                  checked={form.prescription.showFooterBox}
                  onChange={(v) => updatePrescription('showFooterBox', v)}
                />
                {form.prescription.showFooterBox && (
                  <FieldInput
                    label="Tiêu đề ô chú ý của bác sĩ"
                    value={form.prescription.doctorNoteBoxTitle}
                    onChange={(v) => updatePrescription('doctorNoteBoxTitle', v)}
                    placeholder="Chú ý của bác sĩ:"
                  />
                )}
                <FieldInput
                  label="Ghi chú chân trang (tùy chọn)"
                  value={form.prescription.footerNote}
                  onChange={(v) => updatePrescription('footerNote', v)}
                  placeholder="VD: Xin vui lòng mang theo đơn thuốc khi tái khám."
                />
              </div>
            </div>
          )}

          {section === 'ophthalmology' && (
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-[#164E63]">
                  3. Các trường trên Phiếu Đo Khúc Xạ &amp; Đơn Kính (OP002_BYT)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Áp dụng khi in tại màn hình Bác sĩ, Lịch sử bệnh án mắt và Quầy Kính thuốc.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldInput
                  label="Mã biểu mẫu"
                  value={form.ophthalmology.formCode}
                  onChange={(v) => updateOphthalmology('formCode', v)}
                />
                <FieldInput
                  label="Tiêu đề phần Đơn Kính"
                  value={form.ophthalmology.opticalRxTitle}
                  onChange={(v) => updateOphthalmology('opticalRxTitle', v)}
                />
                <FieldInput
                  label="Nhãn mã phiếu"
                  value={form.ophthalmology.ticketCodeLabel}
                  onChange={(v) => updateOphthalmology('ticketCodeLabel', v)}
                />
                <FieldInput
                  label="Tiêu đề chính phiếu đo khúc xạ"
                  value={form.ophthalmology.title}
                  onChange={(v) => updateOphthalmology('title', v)}
                  className="sm:col-span-3"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FieldToggle
                  label="Hiển thị mã QR góc phải"
                  checked={form.ophthalmology.showQrCode}
                  onChange={(v) => updateOphthalmology('showQrCode', v)}
                />
                <FieldToggle
                  label="Hiển thị hàng Dân tộc & Nghề nghiệp"
                  checked={form.ophthalmology.showEthnicityOccupation}
                  onChange={(v) => updateOphthalmology('showEthnicityOccupation', v)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Nhãn Họ tên BN"
                  value={form.ophthalmology.patientNameLabel}
                  onChange={(v) => updateOphthalmology('patientNameLabel', v)}
                />
                <FieldInput
                  label="Nhãn Ngày sinh"
                  value={form.ophthalmology.dobLabel}
                  onChange={(v) => updateOphthalmology('dobLabel', v)}
                />
                <FieldInput
                  label="Nhãn Cân nặng"
                  value={form.ophthalmology.weightLabel}
                  onChange={(v) => updateOphthalmology('weightLabel', v)}
                />
                <FieldInput
                  label="Nhãn Giới tính"
                  value={form.ophthalmology.genderLabel}
                  onChange={(v) => updateOphthalmology('genderLabel', v)}
                />
                <FieldInput
                  label="Nhãn Dân tộc"
                  value={form.ophthalmology.ethnicityLabel}
                  onChange={(v) => updateOphthalmology('ethnicityLabel', v)}
                />
                <FieldInput
                  label="Nhãn Nghề nghiệp"
                  value={form.ophthalmology.occupationLabel}
                  onChange={(v) => updateOphthalmology('occupationLabel', v)}
                />
                <FieldInput
                  label="Nhãn Số BHYT"
                  value={form.ophthalmology.bhytLabel}
                  onChange={(v) => updateOphthalmology('bhytLabel', v)}
                />
                <FieldInput
                  label="Nhãn Địa chỉ"
                  value={form.ophthalmology.addressLabel}
                  onChange={(v) => updateOphthalmology('addressLabel', v)}
                />
                <FieldInput
                  label="Nhãn Chẩn đoán"
                  value={form.ophthalmology.diagnosisLabel}
                  onChange={(v) => updateOphthalmology('diagnosisLabel', v)}
                />
                <FieldInput
                  label="Nhãn Lời dặn"
                  value={form.ophthalmology.adviceLabel}
                  onChange={(v) => updateOphthalmology('adviceLabel', v)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <FieldInput
                  label="Tiêu đề bảng Kính cũ"
                  value={form.ophthalmology.oldGlassTitle}
                  onChange={(v) => updateOphthalmology('oldGlassTitle', v)}
                />
                <FieldInput
                  label="Tiêu đề bảng Khúc xạ hiện tại"
                  value={form.ophthalmology.currentRefractionTitle}
                  onChange={(v) => updateOphthalmology('currentRefractionTitle', v)}
                />
                <FieldInput
                  label="Tiêu đề bảng Sau liệt điều tiết"
                  value={form.ophthalmology.cycloplegicTitle}
                  onChange={(v) => updateOphthalmology('cycloplegicTitle', v)}
                />
                <FieldInput
                  label="Tiêu đề mục Skiascopy"
                  value={form.ophthalmology.skiascopyTitle}
                  onChange={(v) => updateOphthalmology('skiascopyTitle', v)}
                />
                <FieldInput
                  label="Tiêu đề bảng Kính đề nghị"
                  value={form.ophthalmology.recommendedGlassTitle}
                  onChange={(v) => updateOphthalmology('recommendedGlassTitle', v)}
                />
                <FieldInput
                  label="Tiêu đề mục Cấp mới / thay mới tròng"
                  value={form.ophthalmology.renewalTargetsTitle}
                  onChange={(v) => updateOphthalmology('renewalTargetsTitle', v)}
                />
                <FieldInput
                  label="Tiêu đề mục Loại tròng đề nghị"
                  value={form.ophthalmology.recommendedLensTitle}
                  onChange={(v) => updateOphthalmology('recommendedLensTitle', v)}
                />
                <FieldInput
                  label="Chức danh phía trên chữ ký (tùy chọn)"
                  value={form.ophthalmology.signatureTitle}
                  onChange={(v) => updateOphthalmology('signatureTitle', v)}
                  placeholder="Để trống hoặc nhập: Bác sĩ / KTV Khúc xạ"
                />
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-3">
                <label className="block space-y-1">
                  <span className="block text-xs font-semibold text-slate-700">
                    Lời dặn mặc định (hiển thị nếu bác sĩ không nhập lời dặn riêng)
                  </span>
                  <textarea
                    rows={2}
                    value={form.ophthalmology.defaultAdvice}
                    onChange={(e) => updateOphthalmology('defaultAdvice', e.target.value)}
                    placeholder="VD: Đeo kính thường xuyên, tái khám đo lại khúc xạ sau 6 tháng."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#0E7490] focus:ring-1 focus:ring-[#0E7490] focus:outline-none"
                  />
                </label>
                <FieldInput
                  label="Ghi chú chân trang (tùy chọn)"
                  value={form.ophthalmology.footerNote}
                  onChange={(v) => updateOphthalmology('footerNote', v)}
                  placeholder="VD: Vui lòng mang theo phiếu đo khúc xạ khi tái khám."
                />
              </div>
            </div>
          )}

          {section === 'invoice' && (
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-[#164E63]">
                  4. Các trường trên Phiếu Thu Viện Phí &amp; Hóa Đơn Bán Lẻ
                </h3>
                <p className="text-[11px] text-slate-500">
                  Áp dụng khi in phiếu thu tại Thu ngân, Nhà thuốc và Quầy Kính thuốc.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FieldInput
                  label="Tiêu đề Phiếu thu viện phí"
                  value={form.invoice.clinicInvoiceTitle}
                  onChange={(v) => updateInvoice('clinicInvoiceTitle', v)}
                />
                <FieldInput
                  label="Tiêu đề Hóa đơn bán lẻ"
                  value={form.invoice.retailInvoiceTitle}
                  onChange={(v) => updateInvoice('retailInvoiceTitle', v)}
                />
                <FieldInput
                  label="Phụ đề Nhà thuốc bán lẻ"
                  value={form.invoice.retailSubtitle}
                  onChange={(v) => updateInvoice('retailSubtitle', v)}
                  className="sm:col-span-2"
                />
                <FieldInput
                  label="Nhãn Số phiếu"
                  value={form.invoice.numberLabel}
                  onChange={(v) => updateInvoice('numberLabel', v)}
                />
                <FieldInput
                  label="Nhãn Bệnh nhân"
                  value={form.invoice.patientLabel}
                  onChange={(v) => updateInvoice('patientLabel', v)}
                />
                <FieldInput
                  label="Nhãn Khách lẻ"
                  value={form.invoice.retailCustomerLabel}
                  onChange={(v) => updateInvoice('retailCustomerLabel', v)}
                />
                <FieldInput
                  label="Nhãn Số điện thoại"
                  value={form.invoice.phoneLabel}
                  onChange={(v) => updateInvoice('phoneLabel', v)}
                />
                <FieldInput
                  label="Nhãn Hình thức thanh toán"
                  value={form.invoice.paymentMethodLabel}
                  onChange={(v) => updateInvoice('paymentMethodLabel', v)}
                />
                <FieldInput
                  label="Nhãn Thu ngân"
                  value={form.invoice.cashierLabel}
                  onChange={(v) => updateInvoice('cashierLabel', v)}
                />
                <FieldInput
                  label="Nhãn Tổng cộng thanh toán"
                  value={form.invoice.totalLabel}
                  onChange={(v) => updateInvoice('totalLabel', v)}
                />
                <FieldInput
                  label="Nhãn Tiền bằng chữ"
                  value={form.invoice.amountInWordsLabel}
                  onChange={(v) => updateInvoice('amountInWordsLabel', v)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <FieldInput
                  label="Chức danh ký bên trái (Người nộp)"
                  value={form.invoice.payerSignatureTitle}
                  onChange={(v) => updateInvoice('payerSignatureTitle', v)}
                />
                <FieldInput
                  label="Chức danh ký bên phải (Thu ngân)"
                  value={form.invoice.cashierSignatureTitle}
                  onChange={(v) => updateInvoice('cashierSignatureTitle', v)}
                />
                <FieldInput
                  label="Chức danh ký bên phải (Bán lẻ GPP)"
                  value={form.invoice.retailCashierSignatureTitle}
                  onChange={(v) => updateInvoice('retailCashierSignatureTitle', v)}
                />
                <FieldInput
                  label="Ghi chú dưới chức danh ký"
                  value={form.invoice.signatureHint}
                  onChange={(v) => updateInvoice('signatureHint', v)}
                />
                <FieldInput
                  label="Ghi chú chân trang phiếu thu (tùy chọn)"
                  value={form.invoice.footerNote}
                  onChange={(v) => updateInvoice('footerNote', v)}
                  placeholder="VD: Vui lòng giữ phiếu thu để đối chiếu hoặc xuất hóa đơn GTGT trong ngày."
                  className="sm:col-span-2"
                />
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Live Preview */}
        <div className="sticky top-20 rounded-2xl border border-[#DCEBF0] bg-slate-100/80 p-4 shadow-xs xl:col-span-5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-[#164E63] uppercase">
              Xem trước trực tiếp (Times New Roman)
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 shadow-2xs">
              Dữ liệu mẫu
            </span>
          </div>

          <div className="his-print-doc rounded-xl border border-slate-300 bg-white p-4 text-[11px] leading-snug text-black shadow-sm">
            {/* Shared Header Preview */}
            {(section === 'header' || section === 'prescription' || section === 'ophthalmology') && (
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {form.header.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.header.logoUrl}
                      alt="Logo"
                      className="mt-1 h-11 w-auto max-w-[58px] shrink-0 object-contain"
                    />
                  ) : (
                    <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded border border-emerald-700 bg-emerald-50 text-center text-[8px] leading-tight font-bold text-emerald-800">
                      {form.header.logoBadgeTop || 'DR'}
                      <br />
                      {form.header.logoBadgeBottom || 'THOẠI'}
                    </div>
                  )}
                  <div className="leading-[1.2]">
                    {(section === 'header' || section === 'prescription') &&
                      form.prescription.showBarcode && (
                        <>
                          <Code128Barcode value="79EYE2600001-C" height={14} className="h-[14px] w-[108px]" />
                          <div className="text-[8.5px] font-semibold">79EYE2600001-C</div>
                        </>
                      )}
                    <div className="text-[10px] font-bold uppercase leading-tight">
                      {previewClinicName}
                    </div>
                    <div className="text-[8px] leading-[1.2]">
                      <div>{previewAddress}</div>
                      {previewHotline && (
                        <div>
                          {form.header.hotlineLabel}: {previewHotline}
                        </div>
                      )}
                      {form.header.showWebsite && previewWebsite && (
                        <div>Website: {previewWebsite}</div>
                      )}
                      {form.header.showWorkingHours && previewHours && (
                        <div className="italic">
                          {form.header.workingHoursPrefix} {previewHours}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-center text-[8.5px] leading-tight">
                  <div>
                    {section === 'ophthalmology'
                      ? form.ophthalmology.formCode
                      : form.prescription.formCode}
                  </div>
                  {(section === 'ophthalmology'
                    ? form.ophthalmology.showQrCode
                    : form.prescription.showQrCode) && (
                    <div className="mx-auto my-0.5 flex h-10 w-10 items-center justify-center border border-black text-[7px]">
                      QR
                    </div>
                  )}
                  <div className="font-semibold">BN-0001</div>
                  <div>
                    {section === 'ophthalmology'
                      ? form.ophthalmology.ticketCodeLabel
                      : form.prescription.ticketCodeLabel}{' '}
                    PK-26001
                  </div>
                </div>
              </div>
            )}

            {/* Prescription Body Preview */}
            {(section === 'header' || section === 'prescription') && (
              <div>
                <div className="my-3 text-center text-[15px] leading-tight font-bold uppercase">
                  {form.prescription.title}
                </div>
                <div className="space-y-0.5 text-[9.5px] leading-[1.25]">
                  <div>
                    <span>{form.prescription.patientNameLabel}</span>{' '}
                    <span className="font-bold uppercase">NGUYỄN THỊ MINH ANH (BN-0001)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <div>
                      <span>{form.prescription.dobLabel}</span> 06/02/1997 - 29 tuổi
                    </div>
                    <div>
                      <span>{form.prescription.phoneLabel}</span> 0901 234 567
                    </div>
                    <div>
                      <span>{form.prescription.genderLabel}</span> Nữ
                    </div>
                  </div>
                  {form.prescription.showCccdRow && (
                    <div>
                      <span>{form.prescription.cccdLabel}</span> 079197012345
                    </div>
                  )}
                  {form.prescription.showBhytRow && (
                    <div>
                      <span>{form.prescription.bhytLabel}</span> DN4795121330939
                    </div>
                  )}
                  <div>
                    <span>{form.prescription.addressLabel}</span> Quận 3, TP. Hồ Chí Minh
                  </div>
                </div>

                <div className="my-2 text-[10.5px] leading-[1.25]">
                  <span>{form.prescription.diagnosisLabel}</span>{' '}
                  <span className="font-bold">2 Mắt: Viêm kết mạc dị ứng - H10.1</span>
                </div>

                {(() => {
                  const previewUsage = formatPrescriptionUsageForPrint(
                    'Nhỏ 2 mắt: 6 lần/ngày (07:00 1 giọt - 10:00 1 giọt - 13:00 1 giọt - 16:00 1 giọt - 19:00 1 giọt - 22:00 1 giọt) - 7 ngày',
                    form.prescription.showDosageScheduleTimes,
                  );
                  const { prefix, rest } = splitPrescriptionUsagePrefix(previewUsage);
                  return (
                    <div className="space-y-1 text-[9.5px] leading-[1.25]">
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[10.5px] font-bold">
                            1  Fluorometholon (Flumetholon 0,1) 0,1% 5ml
                          </span>
                          <span className="shrink-0 font-normal">01 Lọ 5 ml</span>
                        </div>
                        <div className="pl-3.5 text-[9px] italic">
                          {prefix && <span className="font-bold not-italic">{prefix}</span>}
                          {rest}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="mt-3 flex items-stretch justify-between gap-3">
                  <div className="flex w-[48%] flex-col justify-between gap-2">
                    <div className="space-y-0.5 text-[9.5px] leading-snug">
                      <div className="font-bold">{form.prescription.followUpLabel} 11/12/2026</div>
                      {!form.prescription.showFooterBox && (
                        <div>
                          {form.prescription.adviceLabel} Tránh dụi mắt, vệ sinh tay trước khi nhỏ.
                        </div>
                      )}
                    </div>
                    {form.prescription.showFooterBox && (
                      <div className="min-h-[40px] rounded-[2px] border border-black/50 px-2 py-1 text-[9px] leading-snug">
                        <div className="font-normal">
                          {form.prescription.doctorNoteBoxTitle || 'Chú ý của bác sĩ:'}
                        </div>
                        <div className="italic">Tránh dụi mắt, vệ sinh tay trước khi nhỏ.</div>
                      </div>
                    )}
                  </div>
                  <div className="w-40 shrink-0 text-center text-[10px] leading-snug">
                    <div>Ngày 04 tháng 12 năm 2026</div>
                    {form.prescription.signatureTitle && (
                      <div className="font-bold">{form.prescription.signatureTitle}</div>
                    )}
                    <div className="mt-7 font-bold">
                      {form.prescription.doctorPrefix
                        ? `${form.prescription.doctorPrefix} Nguyễn Thanh Thoại`
                        : 'Nguyễn Thanh Thoại'}
                    </div>
                  </div>
                </div>

                {form.prescription.footerNote && (
                  <div className="mt-2 border-t border-black/30 pt-1 text-[9px] italic whitespace-pre-line">
                    {form.prescription.footerNote}
                  </div>
                )}
              </div>
            )}

            {/* Ophthalmology Body Preview */}
            {section === 'ophthalmology' && (
              <div className="space-y-2">
                <div className="text-center text-[13px] font-bold uppercase">
                  {form.ophthalmology.title}
                </div>
                <div className="space-y-0.5 text-[10px]">
                  <div>
                    <span className="font-bold">{form.ophthalmology.patientNameLabel}</span>{' '}
                    <span className="font-bold uppercase">NGUYỄN THỊ MINH ANH (BN-0001)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <div>
                      <span className="font-bold">{form.ophthalmology.dobLabel}</span> 06/02/1997
                    </div>
                    <div>
                      <span className="font-bold">{form.ophthalmology.weightLabel}</span> 50 kg
                    </div>
                    <div>
                      <span className="font-bold">{form.ophthalmology.genderLabel}</span> Nữ
                    </div>
                  </div>
                  {form.ophthalmology.showEthnicityOccupation && (
                    <div className="grid grid-cols-3 gap-1">
                      <div>
                        <span className="font-bold">{form.ophthalmology.ethnicityLabel}</span> Kinh
                      </div>
                      <div className="col-span-2">
                        <span className="font-bold">{form.ophthalmology.occupationLabel}</span> Văn phòng
                      </div>
                    </div>
                  )}
                  <div>
                    <span className="font-bold">{form.ophthalmology.addressLabel}</span> Quận 3, TP. HCM
                  </div>
                  <div>
                    <span className="font-bold">{form.ophthalmology.diagnosisLabel}</span> Cận thị - H52.1
                  </div>
                </div>

                <div className="space-y-1 text-[9.5px]">
                  <div className="font-semibold">{form.ophthalmology.oldGlassTitle}</div>
                  <div className="border border-black px-2 py-1 text-slate-500">
                    [Bảng thông số MP / MT / Cầu / Trụ / Trục / KCĐT]
                  </div>
                  <div className="font-semibold">{form.ophthalmology.currentRefractionTitle}</div>
                  <div className="font-semibold">{form.ophthalmology.cycloplegicTitle}</div>
                  <div className="font-semibold">{form.ophthalmology.skiascopyTitle}</div>
                </div>

                {/* Page 2 Preview: ĐƠN KÍNH with repeated Clinic Header + Patient Info */}
                <div className="space-y-1.5 border-t border-dashed border-slate-400 pt-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5">
                      {form.header.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={form.header.logoUrl}
                          alt="Logo"
                          className="h-8 w-auto max-w-[44px] shrink-0 object-contain"
                        />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-emerald-700 bg-emerald-50 text-center text-[7px] leading-tight font-bold text-emerald-800">
                          {form.header.logoBadgeTop || 'DR'}
                          <br />
                          {form.header.logoBadgeBottom || 'THOẠI'}
                        </div>
                      )}
                      <div className="text-[7.5px] leading-[1.2]">
                        <div className="text-[9px] font-bold uppercase">{previewClinicName}</div>
                        <div>{previewAddress}</div>
                        {previewHotline && (
                          <div>
                            {form.header.hotlineLabel}: {previewHotline}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-center text-[7.5px] leading-tight">
                      <div>{form.ophthalmology.formCode}</div>
                      <div className="font-semibold">BN-0001</div>
                      <div>{form.ophthalmology.ticketCodeLabel} PK-26001</div>
                    </div>
                  </div>

                  <div className="text-center text-[12px] font-bold uppercase">
                    {form.ophthalmology.opticalRxTitle}
                  </div>

                  <div className="space-y-0.5 text-[9.5px]">
                    <div>
                      <span className="font-bold">{form.ophthalmology.patientNameLabel}</span>{' '}
                      <span className="font-bold uppercase">NGUYỄN THỊ MINH ANH (BN-0001)</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <div>
                        <span className="font-bold">{form.ophthalmology.dobLabel}</span> 06/02/1997
                      </div>
                      <div>
                        <span className="font-bold">{form.ophthalmology.weightLabel}</span> 50 kg
                      </div>
                      <div>
                        <span className="font-bold">{form.ophthalmology.genderLabel}</span> Nữ
                      </div>
                    </div>
                    <div>
                      <span className="font-bold">{form.ophthalmology.addressLabel}</span> Quận 3, TP. HCM
                    </div>
                    <div>
                      <span className="font-bold">{form.ophthalmology.diagnosisLabel}</span> Cận thị - H52.1
                    </div>
                  </div>

                  <div className="flex justify-between text-[9px]">
                    <span className="font-semibold">{form.ophthalmology.renewalTargetsTitle}</span>
                    <span className="font-semibold">{form.ophthalmology.recommendedLensTitle}</span>
                  </div>
                </div>

                <div className="text-[10px]">
                  <div className="underline italic">{form.ophthalmology.adviceLabel}</div>
                  <div className="italic">
                    {form.ophthalmology.defaultAdvice || 'Đeo kính thường xuyên, tái khám sau 6 tháng.'}
                  </div>
                </div>

                <div className="flex justify-end">
                  <div className="w-40 text-center text-[10px]">
                    <div>Ngày 04 tháng 12 năm 2026</div>
                    {form.ophthalmology.signatureTitle && (
                      <div className="font-bold">{form.ophthalmology.signatureTitle}</div>
                    )}
                    <div className="mt-6 font-bold">BS. Nguyễn Thanh Thoại</div>
                  </div>
                </div>

                {form.ophthalmology.footerNote && (
                  <div className="border-t border-black/30 pt-1 text-[9px] italic">
                    {form.ophthalmology.footerNote}
                  </div>
                )}
              </div>
            )}

            {/* Invoice Body Preview */}
            {section === 'invoice' && (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between border-b-2 border-black pb-2">
                  <div className="flex items-start gap-2">
                    {form.header.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={form.header.logoUrl}
                        alt="Logo"
                        className="h-11 w-auto max-w-[58px] shrink-0 object-contain"
                      />
                    )}
                    <div className="text-[9.5px]">
                      <div className="text-[10.5px] font-bold uppercase">{previewClinicName}</div>
                      <div>{previewAddress}</div>
                      <div>
                        {[
                          previewHotline ? `${form.header.hotlineLabel}: ${previewHotline}` : '',
                          clinic?.taxCode ? `MST: ${clinic.taxCode}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      {form.header.showWorkingHours && previewHours && (
                        <div className="italic">
                          {form.header.workingHoursPrefix} {previewHours}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-[9.5px]">
                    <div className="font-bold">
                      {form.invoice.numberLabel} PT-261204-001
                    </div>
                    <div>04/12/2026 10:15</div>
                  </div>
                </div>

                <div className="text-center">
                  <div className="text-[13px] font-bold uppercase">
                    {form.invoice.clinicInvoiceTitle}
                  </div>
                  <div className="text-[9.5px] text-slate-600">
                    (Bán lẻ: {form.invoice.retailInvoiceTitle} — {form.invoice.retailSubtitle})
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded border border-slate-200 p-2 text-[10px]">
                  <div>
                    {form.invoice.patientLabel} <strong>Nguyễn Thị Minh Anh</strong>
                  </div>
                  <div>
                    {form.invoice.phoneLabel} <strong>0901234567</strong>
                  </div>
                  <div>
                    {form.invoice.paymentMethodLabel} <strong>Tiền mặt</strong>
                  </div>
                  <div>
                    {form.invoice.cashierLabel} <strong>Lê Hoàng Nam</strong>
                  </div>
                </div>

                <div className="border-t border-black pt-1.5 text-[10.5px]">
                  <div className="flex justify-between font-bold">
                    <span>{form.invoice.totalLabel}</span>
                    <span>250.000 đ</span>
                  </div>
                  <div className="italic">
                    {form.invoice.amountInWordsLabel} <strong>Hai trăm năm mươi nghìn đồng chẵn</strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2 text-center text-[9.5px]">
                  <div>
                    <div className="font-bold uppercase">{form.invoice.payerSignatureTitle}</div>
                    <div className="italic">{form.invoice.signatureHint}</div>
                    <div className="mt-6 font-semibold">Nguyễn Thị Minh Anh</div>
                  </div>
                  <div>
                    <div className="font-bold uppercase">{form.invoice.cashierSignatureTitle}</div>
                    <div className="italic">{form.invoice.signatureHint}</div>
                    <div className="mt-6 font-semibold">Lê Hoàng Nam</div>
                  </div>
                </div>

                {form.invoice.footerNote && (
                  <div className="border-t border-black/30 pt-1 text-center text-[9px] italic">
                    {form.invoice.footerNote}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
