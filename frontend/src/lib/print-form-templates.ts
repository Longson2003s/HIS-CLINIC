export interface PrintHeaderTemplate {
  logoUrl: string;
  logoBadgeTop: string;
  logoBadgeBottom: string;
  clinicNameOverride: string;
  addressOverride: string;
  phoneLabel: string;
  hotlineLabel: string;
  workingHoursPrefix: string;
  showWebsite: boolean;
  showWorkingHours: boolean;
}

export interface PrescriptionFormTemplate {
  formCode: string;
  title: string;
  ticketCodeLabel: string;
  showBarcode: boolean;
  showQrCode: boolean;
  patientNameLabel: string;
  dobLabel: string;
  weightLabel: string;
  phoneLabel: string;
  genderLabel: string;
  cccdLabel: string;
  showCccdRow: boolean;
  bhytLabel: string;
  showBhytRow: boolean;
  showDosageScheduleTimes: boolean;
  addressLabel: string;
  diagnosisLabel: string;
  adviceLabel: string;
  followUpLabel: string;
  signatureTitle: string;
  doctorPrefix: string;
  showFooterBox: boolean;
  doctorNoteBoxTitle: string;
  footerNote: string;
  footerNotes: string;
  footerPhoneLabel: string;
  footerGuardianLabel: string;
}

export interface OphthalmologyFormTemplate {
  formCode: string;
  title: string;
  opticalRxTitle: string;
  ticketCodeLabel: string;
  showQrCode: boolean;
  patientNameLabel: string;
  dobLabel: string;
  weightLabel: string;
  genderLabel: string;
  ethnicityLabel: string;
  occupationLabel: string;
  showEthnicityOccupation: boolean;
  bhytLabel: string;
  addressLabel: string;
  diagnosisLabel: string;
  oldGlassTitle: string;
  currentRefractionTitle: string;
  cycloplegicTitle: string;
  skiascopyTitle: string;
  recommendedGlassTitle: string;
  renewalTargetsTitle: string;
  recommendedLensTitle: string;
  adviceLabel: string;
  defaultAdvice: string;
  signatureTitle: string;
  footerNote: string;
}

export interface InvoiceFormTemplate {
  clinicInvoiceTitle: string;
  retailInvoiceTitle: string;
  retailSubtitle: string;
  numberLabel: string;
  patientLabel: string;
  retailCustomerLabel: string;
  phoneLabel: string;
  paymentMethodLabel: string;
  cashierLabel: string;
  totalLabel: string;
  amountInWordsLabel: string;
  payerSignatureTitle: string;
  cashierSignatureTitle: string;
  retailCashierSignatureTitle: string;
  signatureHint: string;
  footerNote: string;
}

export interface PrintFormTemplates {
  header?: Partial<PrintHeaderTemplate>;
  prescription?: Partial<PrescriptionFormTemplate>;
  ophthalmology?: Partial<OphthalmologyFormTemplate>;
  invoice?: Partial<InvoiceFormTemplate>;
}

export interface ResolvedPrintFormTemplates {
  header: PrintHeaderTemplate;
  prescription: PrescriptionFormTemplate;
  ophthalmology: OphthalmologyFormTemplate;
  invoice: InvoiceFormTemplate;
}

export const DEFAULT_PRINT_FORM_TEMPLATES: ResolvedPrintFormTemplates = {
  header: {
    logoUrl: '/clinic-logo.jpg',
    logoBadgeTop: 'DR',
    logoBadgeBottom: 'THOẠI',
    clinicNameOverride: '',
    addressOverride: '',
    phoneLabel: 'ĐT',
    hotlineLabel: 'Hotline',
    workingHoursPrefix: 'Giờ làm việc:',
    showWebsite: true,
    showWorkingHours: true,
  },
  prescription: {
    formCode: 'OP004_BYT',
    title: 'ĐƠN THUỐC',
    ticketCodeLabel: 'Mã phiếu:',
    showBarcode: true,
    showQrCode: true,
    patientNameLabel: 'Họ tên BN:',
    dobLabel: 'Ngày sinh:',
    weightLabel: 'Cân nặng:',
    phoneLabel: 'ĐT:',
    genderLabel: 'Giới tính:',
    cccdLabel:
      'Số định danh cá nhân/số căn cước công dân/số căn cước/số hộ chiếu của người bệnh (nếu có):',
    showCccdRow: true,
    bhytLabel: 'Số BHYT:',
    showBhytRow: true,
    showDosageScheduleTimes: true,
    addressLabel: 'Địa chỉ:',
    diagnosisLabel: 'Chẩn đoán:',
    adviceLabel: 'Lời dặn:',
    followUpLabel: 'Hẹn tái khám:',
    signatureTitle: '',
    doctorPrefix: 'BS',
    showFooterBox: true,
    doctorNoteBoxTitle: 'Chú ý của bác sĩ:',
    footerNote: '',
    footerNotes: '',
    footerPhoneLabel: '',
    footerGuardianLabel: '',
  },
  ophthalmology: {
    formCode: 'OP002_BYT',
    title: 'PHIẾU KẾT QUẢ ĐO THỊ LỰC/ĐO KHÚC XẠ MÁY',
    opticalRxTitle: 'ĐƠN KÍNH',
    ticketCodeLabel: 'Mã phiếu:',
    showQrCode: true,
    patientNameLabel: 'Họ tên BN:',
    dobLabel: 'Ngày sinh:',
    weightLabel: 'Cân nặng:',
    genderLabel: 'Giới tính:',
    ethnicityLabel: 'Dân tộc:',
    occupationLabel: 'Nghề nghiệp:',
    showEthnicityOccupation: true,
    bhytLabel: 'Số BHYT:',
    addressLabel: 'Địa chỉ:',
    diagnosisLabel: 'Chẩn đoán:',
    oldGlassTitle: 'Kính Cũ:',
    currentRefractionTitle: 'Khúc Xạ Hiện Tại:',
    cycloplegicTitle: 'Khúc Xạ Sau Liệt Điều Tiết:',
    skiascopyTitle: 'Skiascopy:',
    recommendedGlassTitle: 'Kính Đề Nghị:',
    renewalTargetsTitle: 'Đề nghị cấp mới / thay mới tròng kính:',
    recommendedLensTitle: 'Loại tròng đề nghị:',
    adviceLabel: 'Lời dặn:',
    defaultAdvice: '',
    signatureTitle: '',
    footerNote: '',
  },
  invoice: {
    clinicInvoiceTitle: 'PHIẾU THU TIỀN VIỆN PHÍ',
    retailInvoiceTitle: 'HÓA ĐƠN BÁN LẺ NHÀ THUỐC',
    retailSubtitle: 'Nhà thuốc Phòng khám đạt chuẩn GPP',
    numberLabel: 'Số:',
    patientLabel: 'Bệnh nhân:',
    retailCustomerLabel: 'Khách hàng:',
    phoneLabel: 'Số điện thoại:',
    paymentMethodLabel: 'Hình thức thanh toán:',
    cashierLabel: 'Thu ngân:',
    totalLabel: 'TỔNG CỘNG THANH TOÁN:',
    amountInWordsLabel: 'Bằng chữ:',
    payerSignatureTitle: 'Người nộp tiền',
    cashierSignatureTitle: 'Nhân viên Thu ngân',
    retailCashierSignatureTitle: 'Dược sĩ / Thu ngân',
    signatureHint: '(Ký, ghi rõ họ tên)',
    footerNote: '',
  },
};

function mergeSection<T extends object>(defaults: T, incoming?: Partial<T> | null): T {
  if (!incoming || typeof incoming !== 'object') {
    return { ...defaults };
  }
  const result = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    const val = incoming[key];
    if (val !== undefined && val !== null) {
      result[key] = val as T[keyof T];
    }
  }
  return result;
}

export function resolvePrintFormTemplates(
  raw?: PrintFormTemplates | null,
): ResolvedPrintFormTemplates {
  return {
    header: mergeSection(DEFAULT_PRINT_FORM_TEMPLATES.header, raw?.header),
    prescription: mergeSection(DEFAULT_PRINT_FORM_TEMPLATES.prescription, raw?.prescription),
    ophthalmology: mergeSection(DEFAULT_PRINT_FORM_TEMPLATES.ophthalmology, raw?.ophthalmology),
    invoice: mergeSection(DEFAULT_PRINT_FORM_TEMPLATES.invoice, raw?.invoice),
  };
}

function classifySlotPeriod(time: string): string {
  const [hh, mm] = time.split(':').map(Number);
  const mins = (Number.isFinite(hh) ? hh : 8) * 60 + (Number.isFinite(mm) ? mm : 0);
  if (mins < 11 * 60 + 30) return 'Sáng';
  if (mins < 13 * 60 + 30) return 'Trưa';
  if (mins < 17 * 60 + 30) return 'Chiều';
  return 'Tối';
}

export function formatPrescriptionUsageForPrint(
  usageInstruction: string,
  showDosageScheduleTimes: boolean,
): string {
  const trimmed = usageInstruction.trim();
  if (!trimmed || showDosageScheduleTimes) {
    return trimmed;
  }

  const pattern =
    /(\d+\s*lần\/ngày)\s*,?\s*\(([^()]*\d{1,2}:\d{2}[^()]*)\)(?:\s*[-–]\s*(\d+)\s*ngày)?/gi;

  return trimmed.replace(
    pattern,
    (fullMatch, freqPart: string, slotsPart: string, daysPart?: string) => {
      const rawSlots = slotsPart
        .split(/\s*-\s*/)
        .map((s) => s.trim())
        .filter(Boolean);

      const parsedSlots = rawSlots
        .map((s) => {
          const m = s.match(/^(\d{1,2}:\d{2})\s+(.+)$/);
          if (!m) return null;
          return { time: m[1], doseText: m[2].trim() };
        })
        .filter((s): s is { time: string; doseText: string } => Boolean(s));

      if (parsedSlots.length === 0) {
        return fullMatch;
      }

      const uniqueDoses = Array.from(
        new Set(parsedSlots.map((s) => s.doseText.toLowerCase())),
      );

      let doseClause = '';
      if (uniqueDoses.length === 1) {
        const doseText = parsedSlots[0].doseText;
        if (!/^1\s+lần$/i.test(doseText)) {
          doseClause = `, mỗi lần ${doseText}`;
        }
      } else {
        const periodSummary = parsedSlots
          .map((s) => `${classifySlotPeriod(s.time)} ${s.doseText}`)
          .join(', ');
        doseClause = ` (${periodSummary})`;
      }

      const daysClause = daysPart ? `, trong ${daysPart} ngày` : '';
      return `${freqPart.trim()}${doseClause}${daysClause}`;
    },
  );
}

export function splitPrescriptionUsagePrefix(usage: string): {
  prefix: string;
  rest: string;
} {
  const trimmed = usage.trim();
  const match = trimmed.match(/^([^:,.;\n]{1,40}:)(\s*[\s\S]+)$/);
  if (match && !/\d:$/.test(match[1]) && !/^ghi\s*chú:/i.test(match[1])) {
    return { prefix: match[1], rest: match[2] };
  }
  return { prefix: '', rest: trimmed };
}
