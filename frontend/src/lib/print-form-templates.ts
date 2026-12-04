export interface PrescriptionPrintTemplate {
  // Header & form identification (empty override = fall back to ClinicConfig)
  formCode: string;
  title: string;
  headerClinicName: string;
  headerAddress: string;
  headerPhone: string;
  headerHotline: string;
  headerWebsite: string;
  headerWorkingHours: string;
  logoBadgeText: string;

  // Editable field labels on the printed prescription
  labelPatientName: string;
  labelDob: string;
  labelWeight: string;
  labelGender: string;
  labelIdNumber: string;
  labelInsurance: string;
  labelAddress: string;
  labelDiagnosis: string;
  labelAdvice: string;
  labelFollowUp: string;
  labelTicketCode: string;
  doctorTitlePrefix: string;
  labelContactPhone: string;
  labelGuardian: string;

  // Editable footer note lines
  footerNotes: string[];

  // Visibility switches for blocks & fields
  showLogo: boolean;
  showBarcode: boolean;
  showQrCode: boolean;
  showWorkingHours: boolean;
  showWebsite: boolean;
  showWeight: boolean;
  showIdNumber: boolean;
  showInsurance: boolean;
  showAddress: boolean;
  showActiveIngredient: boolean;
  showRouteAndDays: boolean;
  showFooterBox: boolean;
  showContactPhone: boolean;
  showGuardianLine: boolean;
}

export interface InvoicePrintTemplate {
  // Header & titles (empty override = fall back to ClinicConfig)
  headerClinicName: string;
  headerAddress: string;
  headerPhone: string;
  headerTaxCode: string;
  receiptTitle: string;
  retailTitle: string;
  retailSubtitle: string;

  // Editable field labels & signatures
  labelPatient: string;
  labelCustomer: string;
  labelPhone: string;
  labelPatientCode: string;
  labelVisitCode: string;
  labelPaymentMethod: string;
  labelCashier: string;
  labelPharmacist: string;
  labelGrandTotal: string;
  labelAmountInWords: string;
  payerSignatureTitle: string;
  cashierSignatureTitle: string;
  pharmacistSignatureTitle: string;
  signatureHint: string;
  footerNote: string;

  // Visibility switches
  showTaxCode: boolean;
  showPatientCode: boolean;
  showVisitCode: boolean;
  showDrugCode: boolean;
  showUsageInstruction: boolean;
  showAmountInWords: boolean;
  showSignatures: boolean;
}

export interface PrintFormTemplatesConfig {
  prescription: PrescriptionPrintTemplate;
  invoice: InvoicePrintTemplate;
}

export const DEFAULT_PRESCRIPTION_TEMPLATE: PrescriptionPrintTemplate = {
  formCode: 'OP004_BYT',
  title: 'ĐƠN THUỐC',
  headerClinicName: '',
  headerAddress: '',
  headerPhone: '',
  headerHotline: '',
  headerWebsite: '',
  headerWorkingHours: '',
  logoBadgeText: '',

  labelPatientName: 'Họ tên BN',
  labelDob: 'Ngày sinh',
  labelWeight: 'Cân nặng',
  labelGender: 'Giới tính',
  labelIdNumber:
    'Số định danh cá nhân/số căn cước công dân/số căn cước/số hộ chiếu của người bệnh (nếu có)',
  labelInsurance: 'Số BHYT',
  labelAddress: 'Địa chỉ',
  labelDiagnosis: 'Chẩn đoán',
  labelAdvice: 'Lời dặn',
  labelFollowUp: 'Hẹn tái khám',
  labelTicketCode: 'Mã phiếu',
  doctorTitlePrefix: 'BS',
  labelContactPhone: 'Số điện thoại liên hệ',
  labelGuardian: 'Họ và tên người đưa trẻ đến khám bệnh, chữa bệnh',

  footerNotes: [
    'Xin vui lòng mang theo toa thuốc khi tái khám.',
    'Đơn thuốc này có giá trị mua, lĩnh trong vòng 5 ngày kể từ khi kê đơn.',
  ],

  showLogo: true,
  showBarcode: true,
  showQrCode: true,
  showWorkingHours: true,
  showWebsite: true,
  showWeight: true,
  showIdNumber: true,
  showInsurance: true,
  showAddress: true,
  showActiveIngredient: true,
  showRouteAndDays: true,
  showFooterBox: true,
  showContactPhone: true,
  showGuardianLine: true,
};

export const DEFAULT_INVOICE_TEMPLATE: InvoicePrintTemplate = {
  headerClinicName: '',
  headerAddress: '',
  headerPhone: '',
  headerTaxCode: '',
  receiptTitle: 'PHIẾU THU TIỀN VIỆN PHÍ',
  retailTitle: 'HÓA ĐƠN BÁN LẺ NHÀ THUỐC',
  retailSubtitle: 'Nhà thuốc Phòng khám đạt chuẩn GPP',

  labelPatient: 'Bệnh nhân',
  labelCustomer: 'Khách hàng',
  labelPhone: 'Số điện thoại',
  labelPatientCode: 'Mã bệnh nhân',
  labelVisitCode: 'Mã lượt khám',
  labelPaymentMethod: 'Hình thức thanh toán',
  labelCashier: 'Thu ngân',
  labelPharmacist: 'Dược sĩ / Thu ngân',
  labelGrandTotal: 'TỔNG CỘNG THANH TOÁN',
  labelAmountInWords: 'Bằng chữ',
  payerSignatureTitle: 'Người nộp tiền',
  cashierSignatureTitle: 'Nhân viên Thu ngân',
  pharmacistSignatureTitle: 'Dược sĩ / Thu ngân',
  signatureHint: '(Ký, ghi rõ họ tên)',
  footerNote: '',

  showTaxCode: true,
  showPatientCode: true,
  showVisitCode: true,
  showDrugCode: true,
  showUsageInstruction: true,
  showAmountInWords: true,
  showSignatures: true,
};

export const DEFAULT_PRINT_FORM_TEMPLATES: PrintFormTemplatesConfig = {
  prescription: DEFAULT_PRESCRIPTION_TEMPLATE,
  invoice: DEFAULT_INVOICE_TEMPLATE,
};

export function resolvePrintFormTemplates(
  raw?: Partial<{
    prescription?: Partial<PrescriptionPrintTemplate> | null;
    invoice?: Partial<InvoicePrintTemplate> | null;
  }> | null,
): PrintFormTemplatesConfig {
  const rxRaw = raw?.prescription || {};
  const invRaw = raw?.invoice || {};

  return {
    prescription: {
      ...DEFAULT_PRESCRIPTION_TEMPLATE,
      ...rxRaw,
      footerNotes: Array.isArray(rxRaw.footerNotes)
        ? rxRaw.footerNotes.map((line) => String(line))
        : [...DEFAULT_PRESCRIPTION_TEMPLATE.footerNotes],
    },
    invoice: {
      ...DEFAULT_INVOICE_TEMPLATE,
      ...invRaw,
    },
  };
}
