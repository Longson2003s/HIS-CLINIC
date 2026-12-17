import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class PrintHeaderTemplateDto {
  @ApiPropertyOptional({ description: 'URL hoặc Data URL (base64) ảnh logo phòng khám' })
  @IsOptional()
  @IsString()
  @MaxLength(120000)
  logoUrl?: string;

  @ApiPropertyOptional({ example: 'EYE' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  logoBadgeTop?: string;

  @ApiPropertyOptional({ example: 'HIS' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  logoBadgeBottom?: string;

  @ApiPropertyOptional({ description: 'Tên phòng khám hiển thị trên đầu phiếu (bỏ trống = lấy từ CSKCB)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  clinicNameOverride?: string;

  @ApiPropertyOptional({ description: 'Địa chỉ hiển thị trên đầu phiếu (bỏ trống = lấy từ CSKCB)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  addressOverride?: string;

  @ApiPropertyOptional({ example: 'Tel' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phoneLabel?: string;

  @ApiPropertyOptional({ example: 'Hotline' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  hotlineLabel?: string;

  @ApiPropertyOptional({ example: '*Giờ khám bệnh:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  workingHoursPrefix?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showWebsite?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showWorkingHours?: boolean;
}

export class PrescriptionFormTemplateDto {
  @ApiPropertyOptional({ example: 'OP004_BYT' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  formCode?: string;

  @ApiPropertyOptional({ example: 'ĐƠN THUỐC' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  title?: string;

  @ApiPropertyOptional({ example: 'Mã phiếu:' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ticketCodeLabel?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showBarcode?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showQrCode?: boolean;

  @ApiPropertyOptional({ example: 'Họ tên BN:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  patientNameLabel?: string;

  @ApiPropertyOptional({ example: 'Ngày sinh:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  dobLabel?: string;

  @ApiPropertyOptional({ example: 'Cân nặng:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  weightLabel?: string;

  @ApiPropertyOptional({ example: 'ĐT:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  phoneLabel?: string;

  @ApiPropertyOptional({ example: 'Giới tính:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  genderLabel?: string;

  @ApiPropertyOptional({
    example: 'Số định danh cá nhân/số căn cước công dân/số căn cước/số hộ chiếu của người bệnh (nếu có):',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cccdLabel?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showCccdRow?: boolean;

  @ApiPropertyOptional({ example: 'Số BHYT:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  bhytLabel?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showBhytRow?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showDosageScheduleTimes?: boolean;

  @ApiPropertyOptional({ example: 'Địa chỉ:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  addressLabel?: string;

  @ApiPropertyOptional({ example: 'Chẩn đoán:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  diagnosisLabel?: string;

  @ApiPropertyOptional({ example: 'Lời dặn:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  adviceLabel?: string;

  @ApiPropertyOptional({ example: 'Hẹn tái khám:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  followUpLabel?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  signatureTitle?: string;

  @ApiPropertyOptional({ example: 'BS' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  doctorPrefix?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showFooterBox?: boolean;

  @ApiPropertyOptional({ example: 'Chú ý của bác sĩ:' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  doctorNoteBoxTitle?: string;

  @ApiPropertyOptional({ description: 'Ghi chú chân trang đơn thuốc (tùy chọn)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  footerNote?: string;

  @ApiPropertyOptional({
    description: 'Các dòng lưu ý cố định trong khung chân trang (legacy)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  footerNotes?: string;

  @ApiPropertyOptional({ example: 'Số điện thoại liên hệ:' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  footerPhoneLabel?: string;

  @ApiPropertyOptional({ example: 'Họ và tên người đưa trẻ đến khám bệnh, chữa bệnh:' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerGuardianLabel?: string;
}

export class OphthalmologyFormTemplateDto {
  @ApiPropertyOptional({ example: 'OP002_BYT' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  formCode?: string;

  @ApiPropertyOptional({ example: 'PHIẾU KẾT QUẢ ĐO THỊ LỰC/ĐO KHÚC XẠ MÁY' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ example: 'ĐƠN KÍNH' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  opticalRxTitle?: string;

  @ApiPropertyOptional({ example: 'Mã phiếu:' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ticketCodeLabel?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showQrCode?: boolean;

  @ApiPropertyOptional({ example: 'Họ tên BN:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  patientNameLabel?: string;

  @ApiPropertyOptional({ example: 'Ngày sinh:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  dobLabel?: string;

  @ApiPropertyOptional({ example: 'Cân nặng:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  weightLabel?: string;

  @ApiPropertyOptional({ example: 'ĐT:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  phoneLabel?: string;

  @ApiPropertyOptional({ example: 'Giới tính:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  genderLabel?: string;

  @ApiPropertyOptional({ example: 'Dân tộc:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  ethnicityLabel?: string;

  @ApiPropertyOptional({ example: 'Nghề nghiệp:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  occupationLabel?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showEthnicityOccupation?: boolean;

  @ApiPropertyOptional({ example: 'Số BHYT:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  bhytLabel?: string;

  @ApiPropertyOptional({ example: 'Địa chỉ:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  addressLabel?: string;

  @ApiPropertyOptional({ example: 'Chẩn đoán:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  diagnosisLabel?: string;

  @ApiPropertyOptional({ example: 'Kính Cũ:' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  oldGlassTitle?: string;

  @ApiPropertyOptional({ example: 'Khúc Xạ Hiện Tại:' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  currentRefractionTitle?: string;

  @ApiPropertyOptional({ example: 'Khúc Xạ Sau Liệt Điều Tiết:' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  cycloplegicTitle?: string;

  @ApiPropertyOptional({ example: 'Skiascopy:' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  skiascopyTitle?: string;

  @ApiPropertyOptional({ example: 'Kính Đề Nghị:' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  recommendedGlassTitle?: string;

  @ApiPropertyOptional({ example: 'Đề nghị cấp mới / thay mới tròng kính:' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  renewalTargetsTitle?: string;

  @ApiPropertyOptional({ example: 'Loại tròng đề nghị:' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  recommendedLensTitle?: string;

  @ApiPropertyOptional({ example: 'Lời dặn:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  adviceLabel?: string;

  @ApiPropertyOptional({ description: 'Lời dặn mặc định khi bác sĩ để trống' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  defaultAdvice?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  signatureTitle?: string;

  @ApiPropertyOptional({ description: 'Ghi chú chân trang (tùy chọn)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  footerNote?: string;
}

export class InvoiceFormTemplateDto {
  @ApiPropertyOptional({ example: 'PHIẾU THU TIỀN VIỆN PHÍ' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  clinicInvoiceTitle?: string;

  @ApiPropertyOptional({ example: 'HÓA ĐƠN BÁN LẺ NHÀ THUỐC' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  retailInvoiceTitle?: string;

  @ApiPropertyOptional({ example: 'Nhà thuốc Phòng khám đạt chuẩn GPP' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  retailSubtitle?: string;

  @ApiPropertyOptional({ example: 'Số:' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  numberLabel?: string;

  @ApiPropertyOptional({ example: 'Bệnh nhân:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  patientLabel?: string;

  @ApiPropertyOptional({ example: 'Khách hàng:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  retailCustomerLabel?: string;

  @ApiPropertyOptional({ example: 'Số điện thoại:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  phoneLabel?: string;

  @ApiPropertyOptional({ example: 'Hình thức thanh toán:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  paymentMethodLabel?: string;

  @ApiPropertyOptional({ example: 'Thu ngân:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  cashierLabel?: string;

  @ApiPropertyOptional({ example: 'TỔNG CỘNG THANH TOÁN:' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  totalLabel?: string;

  @ApiPropertyOptional({ example: 'Bằng chữ:' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  amountInWordsLabel?: string;

  @ApiPropertyOptional({ example: 'Người nộp tiền' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  payerSignatureTitle?: string;

  @ApiPropertyOptional({ example: 'Nhân viên Thu ngân' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  cashierSignatureTitle?: string;

  @ApiPropertyOptional({ example: 'Dược sĩ / Thu ngân' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  retailCashierSignatureTitle?: string;

  @ApiPropertyOptional({ example: '(Ký, ghi rõ họ tên)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  signatureHint?: string;

  @ApiPropertyOptional({ description: 'Ghi chú chân trang phiếu thu (tùy chọn)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  footerNote?: string;
}

export class UpdatePrintFormTemplatesDto {
  @ApiPropertyOptional({ type: PrintHeaderTemplateDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PrintHeaderTemplateDto)
  header?: PrintHeaderTemplateDto;

  @ApiPropertyOptional({ type: PrescriptionFormTemplateDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PrescriptionFormTemplateDto)
  prescription?: PrescriptionFormTemplateDto;

  @ApiPropertyOptional({ type: OphthalmologyFormTemplateDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => OphthalmologyFormTemplateDto)
  ophthalmology?: OphthalmologyFormTemplateDto;

  @ApiPropertyOptional({ type: InvoiceFormTemplateDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => InvoiceFormTemplateDto)
  invoice?: InvoiceFormTemplateDto;
}
