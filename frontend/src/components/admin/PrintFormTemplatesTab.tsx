'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  FileText,
  Pill,
  Receipt,
  RotateCcw,
  Save,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  DEFAULT_INVOICE_TEMPLATE,
  DEFAULT_PRESCRIPTION_TEMPLATE,
  InvoicePrintTemplate,
  PrescriptionPrintTemplate,
  PrintFormTemplatesConfig,
  resolvePrintFormTemplates,
} from '@/lib/print-form-templates';

interface ClinicFormContext {
  id: string;
  maCskcb: string;
  clinicName: string;
  address: string;
  phone?: string | null;
  secondaryPhone?: string | null;
  website?: string | null;
  workingHours?: string | null;
  taxCode?: string | null;
  printFormTemplates?: Partial<PrintFormTemplatesConfig> | null;
}

type FormSectionKey = 'prescription' | 'invoice';

interface PrintFormTemplatesTabProps {
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export function PrintFormTemplatesTab({ onNotify }: PrintFormTemplatesTabProps) {
  const [section, setSection] = useState<FormSectionKey>('prescription');
  const [invoicePreviewMode, setInvoicePreviewMode] = useState<'receipt' | 'retail'>('receipt');
  const [clinic, setClinic] = useState<ClinicFormContext | null>(null);
  const [templates, setTemplates] = useState<PrintFormTemplatesConfig>(() =>
    resolvePrintFormTemplates(null),
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get<ClinicFormContext | null>(
        '/catalogs/print-form-templates',
      );
      setClinic(data);
      setTemplates(resolvePrintFormTemplates(data?.printFormTemplates));
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const updateRx = <K extends keyof PrescriptionPrintTemplate>(
    key: K,
    value: PrescriptionPrintTemplate[K],
  ) => {
    setTemplates((prev) => ({
      ...prev,
      prescription: { ...prev.prescription, [key]: value },
    }));
  };

  const updateInv = <K extends keyof InvoicePrintTemplate>(
    key: K,
    value: InvoicePrintTemplate[K],
  ) => {
    setTemplates((prev) => ({
      ...prev,
      invoice: { ...prev.invoice, [key]: value },
    }));
  };

  async function handleSave() {
    setSaving(true);
    try {
      const cleanedPrescription: PrescriptionPrintTemplate = {
        ...templates.prescription,
        footerNotes: templates.prescription.footerNotes
          .map((l) => l.trim())
          .filter(Boolean),
      };
      const payload: PrintFormTemplatesConfig = {
        prescription: cleanedPrescription,
        invoice: templates.invoice,
      };
      const { data } = await apiClient.put<ClinicFormContext>(
        '/catalogs/print-form-templates',
        payload,
      );
      setClinic(data);
      setTemplates(resolvePrintFormTemplates(data.printFormTemplates));
      onNotify('ok', 'Đã lưu cấu hình Master Data mẫu phiếu in — áp dụng ngay khi in phiếu!');
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSaving(false);
    }
  }

  function handleResetCurrentSection() {
    const label =
      section === 'prescription' ? 'Mẫu Đơn thuốc (OP004_BYT)' : 'Mẫu Phiếu thu / Hóa đơn';
    if (!window.confirm(`Khôi phục toàn bộ trường của "${label}" về mặc định ban đầu?`)) {
      return;
    }
    if (section === 'prescription') {
      setTemplates((prev) => ({
        ...prev,
        prescription: {
          ...DEFAULT_PRESCRIPTION_TEMPLATE,
          footerNotes: [...DEFAULT_PRESCRIPTION_TEMPLATE.footerNotes],
        },
      }));
    } else {
      setTemplates((prev) => ({
        ...prev,
        invoice: { ...DEFAULT_INVOICE_TEMPLATE },
      }));
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DCEBF0] bg-white p-10 text-center text-sm text-slate-500">
        Đang tải cấu hình Master Data mẫu phiếu in...
      </div>
    );
  }

  const rx = templates.prescription;
  const inv = templates.invoice;

  // Effective clinic values for live preview
  const rxClinicName = rx.headerClinicName.trim() || clinic?.clinicName || 'PHÒNG KHÁM ĐA KHOA HIS';
  const rxAddress = rx.headerAddress.trim() || clinic?.address || 'Địa chỉ cơ sở khám chữa bệnh';
  const rxPhone = rx.headerPhone.trim() || clinic?.phone || '';
  const rxHotline = rx.headerHotline.trim() || clinic?.secondaryPhone || '';
  const rxWebsite = rx.headerWebsite.trim() || clinic?.website || '';
  const rxWorkingHours = rx.headerWorkingHours.trim() || clinic?.workingHours || '';
  const rxLogoBadge = rx.logoBadgeText.trim() || clinic?.maCskcb || 'HIS';

  const invClinicName = inv.headerClinicName.trim() || clinic?.clinicName || 'PHÒNG KHÁM ĐA KHOA HIS';
  const invAddress = inv.headerAddress.trim() || clinic?.address || 'Địa chỉ cơ sở khám chữa bệnh';
  const invPhone = inv.headerPhone.trim() || clinic?.phone || '';
  const invTaxCode = inv.headerTaxCode.trim() || clinic?.taxCode || '';

  const rxVisibilityToggles: Array<{ key: keyof PrescriptionPrintTemplate; label: string }> = [
    { key: 'showLogo', label: 'Biểu tượng y tế & Mã CSKCB' },
    { key: 'showBarcode', label: 'Mã vạch 1D (Code 39)' },
    { key: 'showQrCode', label: 'Mã QR đơn thuốc QG' },
    { key: 'showWebsite', label: 'Website cơ sở KCB' },
    { key: 'showWorkingHours', label: 'Giờ khám bệnh' },
    { key: 'showWeight', label: 'Cân nặng bệnh nhân' },
    { key: 'showIdNumber', label: 'Số định danh / CCCD' },
    { key: 'showInsurance', label: 'Số thẻ BHYT' },
    { key: 'showAddress', label: 'Địa chỉ bệnh nhân' },
    { key: 'showActiveIngredient', label: 'Hoạt chất & hàm lượng' },
    { key: 'showRouteAndDays', label: 'Đường dùng & số ngày' },
    { key: 'showFooterBox', label: 'Khung lưu ý cuối đơn' },
    { key: 'showContactPhone', label: 'SĐT liên hệ trong khung' },
    { key: 'showGuardianLine', label: 'Dòng người đưa trẻ đến khám' },
  ];

  const invVisibilityToggles: Array<{ key: keyof InvoicePrintTemplate; label: string }> = [
    { key: 'showTaxCode', label: 'Mã số thuế (MST)' },
    { key: 'showPatientCode', label: 'Mã bệnh nhân' },
    { key: 'showVisitCode', label: 'Mã lượt khám' },
    { key: 'showDrugCode', label: 'Số ĐKLH thuốc (SĐK)' },
    { key: 'showUsageInstruction', label: 'Cách dùng thuốc trên hóa đơn' },
    { key: 'showAmountInWords', label: 'Số tiền viết bằng chữ' },
    { key: 'showSignatures', label: 'Khu vực chữ ký hai bên' },
  ];

  const inputClass =
    'w-full rounded-lg border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-1.5 text-xs text-[#0F172A]';
  const labelClass = 'mb-1 block text-[11px] font-semibold text-slate-600';

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#164E63]">
            <FileText className="h-4 w-4 text-[#0E7490]" aria-hidden="true" />
            Master Data — Cấu hình Trường &amp; Nhãn trên Các Form Phiếu In
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Chỉnh sửa thông tin đầu phiếu, đổi nhãn tên trường, ẩn/hiện mục thông tin và ghi chú chân
            trang. Thay đổi sẽ tự động áp dụng khi in trên toàn hệ thống.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetCurrentSection}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE4EC] bg-white px-3 py-2 text-xs font-semibold text-[#164E63] transition hover:bg-[#ECFEFF]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Khôi phục mặc định
          </button>
          <button
            type="button"
            disabled={saving || !clinic}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#155E75] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Đang lưu...' : 'Lưu cấu hình mẫu phiếu'}
          </button>
        </div>
      </div>

      {/* Form Selector Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSection('prescription')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            section === 'prescription'
              ? 'bg-[#0E7490] text-white shadow-xs'
              : 'border border-[#DCEBF0] bg-white text-slate-600 hover:bg-[#ECFEFF] hover:text-[#164E63]'
          }`}
        >
          <Pill className="h-4 w-4" aria-hidden="true" />
          1. Mẫu Đơn thuốc ({rx.formCode || 'OP004_BYT'})
        </button>
        <button
          type="button"
          onClick={() => setSection('invoice')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            section === 'invoice'
              ? 'bg-[#0E7490] text-white shadow-xs'
              : 'border border-[#DCEBF0] bg-white text-slate-600 hover:bg-[#ECFEFF] hover:text-[#164E63]'
          }`}
        >
          <Receipt className="h-4 w-4" aria-hidden="true" />
          2. Mẫu Phiếu thu viện phí &amp; Hóa đơn bán lẻ
        </button>
      </div>

      {/* Split Editor + Live Paper Preview */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* LEFT: Field & Toggle Editors */}
        <div className="space-y-4 xl:col-span-6">
          {section === 'prescription' ? (
            <>
              {/* Group 1: Header & Title */}
              <div className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
                <h3 className="border-b border-[#E8F1F6] pb-2 text-xs font-bold tracking-wider text-[#0E7490] uppercase">
                  A. Thông tin đầu phiếu &amp; Tiêu đề (Để trống = tự lấy từ Cấu hình CSKCB)
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Mã biểu mẫu (góc phải trên QR)</label>
                    <input
                      value={rx.formCode}
                      onChange={(e) => updateRx('formCode', e.target.value)}
                      placeholder="OP004_BYT"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Tiêu đề chính của đơn</label>
                    <input
                      value={rx.title}
                      onChange={(e) => updateRx('title', e.target.value)}
                      placeholder="ĐƠN THUỐC"
                      className={`${inputClass} font-semibold`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Tên cơ sở hiển thị trên đơn (ghi đè)</label>
                    <input
                      value={rx.headerClinicName}
                      onChange={(e) => updateRx('headerClinicName', e.target.value)}
                      placeholder={clinic?.clinicName || 'Mặc định theo Cấu hình CSKCB'}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Địa chỉ hiển thị trên đơn (ghi đè)</label>
                    <input
                      value={rx.headerAddress}
                      onChange={(e) => updateRx('headerAddress', e.target.value)}
                      placeholder={clinic?.address || 'Mặc định theo Cấu hình CSKCB'}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Số điện thoại Tel (ghi đè)</label>
                    <input
                      value={rx.headerPhone}
                      onChange={(e) => updateRx('headerPhone', e.target.value)}
                      placeholder={clinic?.phone || 'Mặc định theo CSKCB'}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Hotline (ghi đè)</label>
                    <input
                      value={rx.headerHotline}
                      onChange={(e) => updateRx('headerHotline', e.target.value)}
                      placeholder={clinic?.secondaryPhone || 'Mặc định theo CSKCB'}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Website (ghi đè)</label>
                    <input
                      value={rx.headerWebsite}
                      onChange={(e) => updateRx('headerWebsite', e.target.value)}
                      placeholder={clinic?.website || 'Mặc định theo CSKCB'}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Chữ nhỏ dưới biểu tượng logo</label>
                    <input
                      value={rx.logoBadgeText}
                      onChange={(e) => updateRx('logoBadgeText', e.target.value)}
                      placeholder={clinic?.maCskcb || 'Mã CSKCB'}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Giờ khám bệnh (ghi đè)</label>
                    <textarea
                      rows={2}
                      value={rx.headerWorkingHours}
                      onChange={(e) => updateRx('headerWorkingHours', e.target.value)}
                      placeholder={clinic?.workingHours || 'VD: Thứ 2 - Thứ 7: 7h30 - 16h30'}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              {/* Group 2: Visibility Switches */}
              <div className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
                <h3 className="border-b border-[#E8F1F6] pb-2 text-xs font-bold tracking-wider text-[#0E7490] uppercase">
                  B. Bật / Tắt hiển thị từng trường trên Đơn thuốc
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {rxVisibilityToggles.map(({ key, label }) => {
                    const checked = Boolean(rx[key]);
                    return (
                      <label
                        key={key}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                          checked
                            ? 'border-[#0891B2]/50 bg-[#ECFEFF]/60 font-medium text-[#164E63]'
                            : 'border-[#DCEBF0] bg-[#FBFDFE] text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            updateRx(
                              key,
                              e.target.checked as PrescriptionPrintTemplate[typeof key],
                            )
                          }
                          className="h-3.5 w-3.5 accent-[#0E7490]"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Group 3: Editable Field Labels */}
              <div className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
                <h3 className="border-b border-[#E8F1F6] pb-2 text-xs font-bold tracking-wider text-[#0E7490] uppercase">
                  C. Tùy chỉnh nhãn tên trường &amp; Chữ ký bác sĩ
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Nhãn Họ tên bệnh nhân</label>
                    <input
                      value={rx.labelPatientName}
                      onChange={(e) => updateRx('labelPatientName', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Mã phiếu (dưới QR)</label>
                    <input
                      value={rx.labelTicketCode}
                      onChange={(e) => updateRx('labelTicketCode', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Ngày sinh</label>
                    <input
                      value={rx.labelDob}
                      onChange={(e) => updateRx('labelDob', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Cân nặng</label>
                    <input
                      value={rx.labelWeight}
                      onChange={(e) => updateRx('labelWeight', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Giới tính</label>
                    <input
                      value={rx.labelGender}
                      onChange={(e) => updateRx('labelGender', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Số BHYT</label>
                    <input
                      value={rx.labelInsurance}
                      onChange={(e) => updateRx('labelInsurance', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Nhãn Số định danh / CCCD / Hộ chiếu</label>
                    <input
                      value={rx.labelIdNumber}
                      onChange={(e) => updateRx('labelIdNumber', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Địa chỉ</label>
                    <input
                      value={rx.labelAddress}
                      onChange={(e) => updateRx('labelAddress', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Chẩn đoán</label>
                    <input
                      value={rx.labelDiagnosis}
                      onChange={(e) => updateRx('labelDiagnosis', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Lời dặn</label>
                    <input
                      value={rx.labelAdvice}
                      onChange={(e) => updateRx('labelAdvice', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Hẹn tái khám</label>
                    <input
                      value={rx.labelFollowUp}
                      onChange={(e) => updateRx('labelFollowUp', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Tiền tố chức danh chữ ký bác sĩ</label>
                    <input
                      value={rx.doctorTitlePrefix}
                      onChange={(e) => updateRx('doctorTitlePrefix', e.target.value)}
                      placeholder="BS"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn SĐT liên hệ (chân trang)</label>
                    <input
                      value={rx.labelContactPhone}
                      onChange={(e) => updateRx('labelContactPhone', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Nhãn Người đưa trẻ đến khám (chân trang)</label>
                    <input
                      value={rx.labelGuardian}
                      onChange={(e) => updateRx('labelGuardian', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              {/* Group 4: Footer Notes */}
              <div className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
                <h3 className="border-b border-[#E8F1F6] pb-2 text-xs font-bold tracking-wider text-[#0E7490] uppercase">
                  D. Nội dung khung lưu ý cuối đơn (Mỗi dòng là 1 câu lưu ý)
                </h3>
                <textarea
                  rows={3}
                  value={rx.footerNotes.join('\n')}
                  onChange={(e) => updateRx('footerNotes', e.target.value.split('\n'))}
                  placeholder="Xin vui lòng mang theo toa thuốc khi tái khám."
                  className={inputClass}
                />
              </div>
            </>
          ) : (
            <>
              {/* INVOICE GROUP 1: Header & Titles */}
              <div className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
                <h3 className="border-b border-[#E8F1F6] pb-2 text-xs font-bold tracking-wider text-[#0E7490] uppercase">
                  A. Thông tin đầu phiếu &amp; Tiêu đề Phiếu thu / Hóa đơn
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Tên đơn vị hiển thị (để trống = lấy CSKCB)</label>
                    <input
                      value={inv.headerClinicName}
                      onChange={(e) => updateInv('headerClinicName', e.target.value)}
                      placeholder={clinic?.clinicName || 'Mặc định theo CSKCB'}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Địa chỉ hiển thị (để trống = lấy CSKCB)</label>
                    <input
                      value={inv.headerAddress}
                      onChange={(e) => updateInv('headerAddress', e.target.value)}
                      placeholder={clinic?.address || 'Mặc định theo CSKCB'}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Điện thoại (ghi đè)</label>
                    <input
                      value={inv.headerPhone}
                      onChange={(e) => updateInv('headerPhone', e.target.value)}
                      placeholder={clinic?.phone || 'Mặc định theo CSKCB'}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Mã số thuế (ghi đè)</label>
                    <input
                      value={inv.headerTaxCode}
                      onChange={(e) => updateInv('headerTaxCode', e.target.value)}
                      placeholder={clinic?.taxCode || 'Mặc định theo CSKCB'}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Tiêu đề Phiếu thu viện phí</label>
                    <input
                      value={inv.receiptTitle}
                      onChange={(e) => updateInv('receiptTitle', e.target.value)}
                      className={`${inputClass} font-semibold`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Tiêu đề Hóa đơn bán lẻ Nhà thuốc</label>
                    <input
                      value={inv.retailTitle}
                      onChange={(e) => updateInv('retailTitle', e.target.value)}
                      className={`${inputClass} font-semibold`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Dòng phụ Hóa đơn Nhà thuốc</label>
                    <input
                      value={inv.retailSubtitle}
                      onChange={(e) => updateInv('retailSubtitle', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              {/* INVOICE GROUP 2: Visibility Switches */}
              <div className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
                <h3 className="border-b border-[#E8F1F6] pb-2 text-xs font-bold tracking-wider text-[#0E7490] uppercase">
                  B. Bật / Tắt hiển thị các trường trên Phiếu thu / Hóa đơn
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {invVisibilityToggles.map(({ key, label }) => {
                    const checked = Boolean(inv[key]);
                    return (
                      <label
                        key={key}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                          checked
                            ? 'border-[#0891B2]/50 bg-[#ECFEFF]/60 font-medium text-[#164E63]'
                            : 'border-[#DCEBF0] bg-[#FBFDFE] text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            updateInv(key, e.target.checked as InvoicePrintTemplate[typeof key])
                          }
                          className="h-3.5 w-3.5 accent-[#0E7490]"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* INVOICE GROUP 3: Field Labels & Signatures */}
              <div className="space-y-3 rounded-2xl border border-[#DCEBF0] bg-white p-4 shadow-xs">
                <h3 className="border-b border-[#E8F1F6] pb-2 text-xs font-bold tracking-wider text-[#0E7490] uppercase">
                  C. Nhãn tên trường, Chữ ký &amp; Ghi chú cuối phiếu
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Nhãn Bệnh nhân</label>
                    <input
                      value={inv.labelPatient}
                      onChange={(e) => updateInv('labelPatient', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Khách hàng (bán lẻ)</label>
                    <input
                      value={inv.labelCustomer}
                      onChange={(e) => updateInv('labelCustomer', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Số điện thoại</label>
                    <input
                      value={inv.labelPhone}
                      onChange={(e) => updateInv('labelPhone', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Hình thức thanh toán</label>
                    <input
                      value={inv.labelPaymentMethod}
                      onChange={(e) => updateInv('labelPaymentMethod', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Mã bệnh nhân</label>
                    <input
                      value={inv.labelPatientCode}
                      onChange={(e) => updateInv('labelPatientCode', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Mã lượt khám</label>
                    <input
                      value={inv.labelVisitCode}
                      onChange={(e) => updateInv('labelVisitCode', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Tổng cộng thanh toán</label>
                    <input
                      value={inv.labelGrandTotal}
                      onChange={(e) => updateInv('labelGrandTotal', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Nhãn Bằng chữ</label>
                    <input
                      value={inv.labelAmountInWords}
                      onChange={(e) => updateInv('labelAmountInWords', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Chữ ký bên trái (Người nộp)</label>
                    <input
                      value={inv.payerSignatureTitle}
                      onChange={(e) => updateInv('payerSignatureTitle', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Chữ ký bên phải (Thu ngân)</label>
                    <input
                      value={inv.cashierSignatureTitle}
                      onChange={(e) => updateInv('cashierSignatureTitle', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Chữ ký bên phải (Bán lẻ Dược)</label>
                    <input
                      value={inv.pharmacistSignatureTitle}
                      onChange={(e) => updateInv('pharmacistSignatureTitle', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Ghi chú dưới tên chữ ký</label>
                    <input
                      value={inv.signatureHint}
                      onChange={(e) => updateInv('signatureHint', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Dòng ghi chú / cảm ơn cuối phiếu (tùy chọn)</label>
                    <input
                      value={inv.footerNote}
                      onChange={(e) => updateInv('footerNote', e.target.value)}
                      placeholder="VD: Cảm ơn quý khách. Vui lòng giữ phiếu thu để đối chiếu khi cần."
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* RIGHT: Live Paper Preview */}
        <div className="xl:col-span-6">
          <div className="xl:sticky xl:top-4 space-y-2.5 rounded-2xl border border-[#DCEBF0] bg-[#F7FBFD] p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#164E63]">
                <Eye className="h-4 w-4 text-[#0E7490]" aria-hidden="true" />
                Xem trước trực tiếp mẫu phiếu in (A4)
              </div>
              {section === 'invoice' && (
                <div className="inline-flex rounded-lg border border-[#CBE4EC] bg-white p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setInvoicePreviewMode('receipt')}
                    className={`rounded-md px-2 py-0.5 font-semibold ${
                      invoicePreviewMode === 'receipt'
                        ? 'bg-[#0E7490] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Phiếu thu viện phí
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvoicePreviewMode('retail')}
                    className={`rounded-md px-2 py-0.5 font-semibold ${
                      invoicePreviewMode === 'retail'
                        ? 'bg-[#0E7490] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Hóa đơn nhà thuốc
                  </button>
                </div>
              )}
            </div>

            {/* White Paper Sheet Preview */}
            {section === 'prescription' ? (
              <div
                className="his-print-paper rounded-lg border border-slate-300 bg-white p-5 text-black shadow-sm"
                style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3 border-b border-black pb-2">
                  <div className="flex items-start gap-2.5">
                    {rx.showLogo && (
                      <div className="mt-0.5 flex shrink-0 flex-col items-center">
                        <svg viewBox="0 0 48 48" className="h-9 w-9" aria-hidden="true">
                          <path
                            d="M17 5h14v12h12v14H31v12H17V31H5V17h12V5z"
                            fill="#059669"
                          />
                          <circle cx="24" cy="24" r="6.5" fill="#ffffff" />
                          <path
                            d="M21 24h6M24 21v6"
                            stroke="#059669"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                          />
                        </svg>
                        <span className="text-[7px] font-bold text-emerald-800 uppercase">
                          {rxLogoBadge}
                        </span>
                      </div>
                    )}
                    <div className="text-[9.5px] leading-[1.35]">
                      {rx.showBarcode && (
                        <div className="mb-0.5">
                          <div className="h-4 w-28 bg-[repeating-linear-gradient(90deg,#000_0_2px,#fff_2px_3px,#000_3px_4px,#fff_4px_6px)]" />
                          <div className="text-[8.5px]">79EWPY9WQVHV-C</div>
                        </div>
                      )}
                      <div className="text-[10.5px] font-bold uppercase">{rxClinicName}</div>
                      <div>{rxAddress}</div>
                      {(rxPhone || rxHotline) && (
                        <div>
                          {rxPhone ? `Tel: ${rxPhone}` : ''}
                          {rxPhone && rxHotline ? '  ' : ''}
                          {rxHotline ? `Hotline: ${rxHotline}` : ''}
                        </div>
                      )}
                      {rx.showWebsite && rxWebsite && <div>Website: {rxWebsite}</div>}
                      {rx.showWorkingHours && rxWorkingHours && (
                        <div className="whitespace-pre-line text-[8.5px] italic">
                          *Giờ khám bệnh: {rxWorkingHours}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-center text-[8.5px] leading-tight">
                    {rx.formCode && <div>{rx.formCode}</div>}
                    {rx.showQrCode && (
                      <div className="mx-auto my-0.5 flex h-12 w-12 items-center justify-center border border-black text-[8px] font-bold">
                        QR
                      </div>
                    )}
                    <div>BN2612040002</div>
                    <div>
                      {rx.labelTicketCode}: LK20261204-0001
                    </div>
                  </div>
                </div>

                {/* Title */}
                <div className="my-2 text-center text-[15px] font-bold uppercase">
                  {rx.title || 'ĐƠN THUỐC'}
                </div>

                {/* Patient Demographics */}
                <div className="space-y-0.5 text-[11px] leading-[1.45]">
                  <div>
                    <span className="font-semibold">{rx.labelPatientName}:</span>{' '}
                    <strong className="uppercase">NGUYỄN THANH A</strong> <strong>(BN2612040002)</strong>
                  </div>
                  <div className="grid grid-cols-12 gap-1">
                    <div className={rx.showWeight ? 'col-span-5' : 'col-span-8'}>
                      <span className="font-semibold">{rx.labelDob}:</span> 01/01/1990 - 36 tuổi
                    </div>
                    {rx.showWeight && (
                      <div className="col-span-4">
                        <span className="font-semibold">{rx.labelWeight}:</span> 58 kg
                      </div>
                    )}
                    <div className={rx.showWeight ? 'col-span-3' : 'col-span-4'}>
                      <span className="font-semibold">{rx.labelGender}:</span> Nam
                    </div>
                  </div>
                  {rx.showIdNumber && (
                    <div>
                      <span className="font-semibold">{rx.labelIdNumber}:</span> 079090001234
                    </div>
                  )}
                  {rx.showInsurance && (
                    <div>
                      <span className="font-semibold">{rx.labelInsurance}:</span> DN4795121330939
                    </div>
                  )}
                  {rx.showAddress && (
                    <div>
                      <span className="font-semibold">{rx.labelAddress}:</span> Phường Thạnh Lộc, Quận 12, TP.HCM
                    </div>
                  )}
                  <div>
                    <span className="font-semibold">{rx.labelDiagnosis}:</span>{' '}
                    <strong>Sốt, không đặc hiệu - R50.9</strong>
                  </div>
                </div>

                {/* Sample Medication */}
                <div className="mt-2.5 flex items-start justify-between gap-2 text-[11px]">
                  <div className="flex gap-2">
                    <span className="font-bold">1</span>
                    <div>
                      <div className="font-bold">
                        {rx.showActiveIngredient
                          ? 'Paracetamol (Efferalgan 500mg) 500mg'
                          : 'Efferalgan 500mg'}
                      </div>
                      {rx.showRouteAndDays && <div className="text-[10px] font-semibold">Uống 5 ngày</div>}
                      <div className="text-[10px] italic">Uống sau ăn: Sáng 1, Chiều 1 Viên (5 ngày)</div>
                    </div>
                  </div>
                  <div className="shrink-0 font-bold">10 Viên</div>
                </div>

                {/* Advice + Signature */}
                <div className="mt-2 text-[11px]">
                  {rx.labelAdvice}: Uống nhiều nước, nghỉ ngơi.
                </div>
                <div className="mt-2 flex justify-end text-center text-[11px]">
                  <div className="w-44">
                    <div>Ngày 04 tháng 12 năm 2026</div>
                    <div className="mt-8 font-bold">
                      {rx.doctorTitlePrefix ? `${rx.doctorTitlePrefix} ` : ''}Bùi Ánh
                    </div>
                  </div>
                </div>

                {/* Footer Box */}
                {rx.showFooterBox && (
                  <div className="mt-5 border border-slate-700 px-2.5 py-1.5 text-[9.5px] italic leading-[1.45]">
                    {rx.footerNotes.filter((l) => l.trim()).map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                    {rx.showContactPhone && (
                      <div>{rx.labelContactPhone}: 0908002651</div>
                    )}
                    {rx.showGuardianLine && (
                      <div>{rx.labelGuardian}:</div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="his-print-paper rounded-lg border border-slate-300 bg-white p-5 text-slate-900 shadow-sm">
                {/* Invoice Preview Header */}
                <div className="flex items-start justify-between border-b-2 border-slate-800 pb-2.5">
                  <div>
                    <div className="text-xs font-bold uppercase">{invClinicName}</div>
                    <div className="text-[10px] text-slate-600">{invAddress}</div>
                    <div className="text-[10px] text-slate-600">
                      {invPhone ? `ĐT: ${invPhone}` : ''}
                      {inv.showTaxCode && invTaxCode
                        ? `${invPhone ? ' · ' : ''}MST: ${invTaxCode}`
                        : ''}
                    </div>
                  </div>
                  <div className="text-right text-[10px]">
                    <div className="font-mono font-bold">Số: PT20261204-0001</div>
                    <div className="text-slate-600">04/12/2026 09:30</div>
                  </div>
                </div>

                {/* Title */}
                <div className="my-3 text-center">
                  <div className="text-sm font-extrabold uppercase">
                    {invoicePreviewMode === 'retail' ? inv.retailTitle : inv.receiptTitle}
                  </div>
                  <div className="text-[10px] text-slate-600">
                    {invoicePreviewMode === 'retail' ? inv.retailSubtitle : 'Thu phí Khám bệnh'}
                  </div>
                </div>

                {/* Patient Box */}
                <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[10px]">
                  <div>
                    <span className="text-slate-500">
                      {invoicePreviewMode === 'retail' ? `${inv.labelCustomer}:` : `${inv.labelPatient}:`}
                    </span>{' '}
                    <strong>Nguyễn Thanh A</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{inv.labelPhone}:</span>{' '}
                    <strong className="font-mono">0908002651</strong>
                  </div>
                  {inv.showPatientCode && (
                    <div>
                      <span className="text-slate-500">{inv.labelPatientCode}:</span>{' '}
                      <strong className="font-mono">BN2612040002</strong>
                    </div>
                  )}
                  {inv.showVisitCode && invoicePreviewMode === 'receipt' && (
                    <div>
                      <span className="text-slate-500">{inv.labelVisitCode}:</span>{' '}
                      <strong className="font-mono">LK20261204-0001</strong>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500">{inv.labelPaymentMethod}:</span>{' '}
                    <strong>Tiền mặt</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">
                      {invoicePreviewMode === 'retail' ? `${inv.labelPharmacist}:` : `${inv.labelCashier}:`}
                    </span>{' '}
                    <strong>Nguyễn Thị Lan</strong>
                  </div>
                </div>

                {/* Sample Row */}
                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="border-y border-slate-800 bg-slate-100 text-left uppercase">
                      <th className="px-1.5 py-1 text-center">STT</th>
                      <th className="px-1.5 py-1">Nội dung / Tên thuốc</th>
                      <th className="px-1.5 py-1 text-right">SL</th>
                      <th className="px-1.5 py-1 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-200">
                      <td className="px-1.5 py-1.5 text-center">1</td>
                      <td className="px-1.5 py-1.5">
                        <div className="font-semibold">Efferalgan Paracetamol 500mg</div>
                        {inv.showDrugCode && (
                          <div className="font-mono text-[9px] text-slate-500">SĐK: VD-24512-16</div>
                        )}
                        {inv.showUsageInstruction && (
                          <div className="text-[9px] italic text-teal-800">
                            Cách dùng: Sáng 1, Chiều 1 Viên
                          </div>
                        )}
                      </td>
                      <td className="px-1.5 py-1.5 text-right font-mono">10</td>
                      <td className="px-1.5 py-1.5 text-right font-mono font-semibold">50.000</td>
                    </tr>
                  </tbody>
                </table>

                {/* Total */}
                <div className="mt-2.5 space-y-1 border-t border-slate-800 pt-2 text-[10px]">
                  <div className="flex justify-between text-xs font-extrabold">
                    <span>{inv.labelGrandTotal}:</span>
                    <span className="font-mono text-teal-800">50.000 đ</span>
                  </div>
                  {inv.showAmountInWords && (
                    <div className="italic text-slate-700">
                      {inv.labelAmountInWords}: <strong>Năm mươi nghìn đồng chẵn</strong>
                    </div>
                  )}
                </div>

                {/* Signatures */}
                {inv.showSignatures && (
                  <div className="mt-5 grid grid-cols-2 gap-4 text-center text-[10px]">
                    <div>
                      <div className="font-bold uppercase">{inv.payerSignatureTitle}</div>
                      <div className="text-[9px] italic text-slate-500">{inv.signatureHint}</div>
                      <div className="mt-7 font-semibold">Nguyễn Thanh A</div>
                    </div>
                    <div>
                      <div className="font-bold uppercase">
                        {invoicePreviewMode === 'retail'
                          ? inv.pharmacistSignatureTitle
                          : inv.cashierSignatureTitle}
                      </div>
                      <div className="text-[9px] italic text-slate-500">{inv.signatureHint}</div>
                      <div className="mt-7 font-semibold">Nguyễn Thị Lan</div>
                    </div>
                  </div>
                )}

                {inv.footerNote.trim() && (
                  <div className="mt-4 border-t border-dashed border-slate-300 pt-2 text-center text-[10px] italic text-slate-600">
                    {inv.footerNote}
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
