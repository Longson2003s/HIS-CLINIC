import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InvoiceType, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateInvoiceDto {
  @ApiPropertyOptional({
    description: 'UUID lượt khám (tùy chọn nếu truyền patientId để thu gộp theo bệnh nhân)',
  })
  @IsOptional()
  @IsUUID()
  visitId?: string;

  @ApiPropertyOptional({
    description: 'UUID bệnh nhân (dùng khi thu gộp tổng tiền nhiều khoản / nhiều lượt của 1 bệnh nhân)',
  })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ enum: InvoiceType, example: InvoiceType.COMBINED })
  @IsEnum(InvoiceType)
  invoiceType!: InvoiceType;

  @ApiProperty({ enum: PaymentMethod, default: PaymentMethod.CASH })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({
    type: [String],
    description: 'Danh sách UUID service_orders cần thanh toán trong đợt thu này',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  serviceOrderIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Danh sách UUID prescriptions cần thanh toán tiền thuốc',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  prescriptionIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Danh sách UUID optical_prescriptions (Đơn kính) cần thanh toán',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  opticalPrescriptionIds?: string[];

  @ApiPropertyOptional({ default: 0, example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional({ example: 'Thu phí khám ngoại trú' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class RetailPharmacyItemDto {
  @ApiProperty({ description: 'UUID thuốc trong danh mục thuốc phòng khám' })
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 10, description: 'Số lượng bán lẻ' })
  @IsNumber()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({ example: 'Uống sáng 1 viên, tối 1 viên sau ăn' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  usageInstruction?: string;
}

export class CreateRetailSaleDto {
  @ApiPropertyOptional({ example: 'Nguyễn Văn A (Khách lẻ)' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  customerName?: string;

  @ApiPropertyOptional({ example: '0909123456' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerPhone?: string;

  @ApiPropertyOptional({ description: 'UUID bệnh nhân nếu liên kết hồ sơ có sẵn' })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ enum: PaymentMethod, default: PaymentMethod.CASH })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({ default: 0, example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional({ example: 'Tư vấn uống nhiều nước, theo dõi sốt' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiProperty({ type: [RetailPharmacyItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Đơn bán lẻ phải có ít nhất 1 loại thuốc' })
  @ValidateNested({ each: true })
  @Type(() => RetailPharmacyItemDto)
  items!: RetailPharmacyItemDto[];
}

export class RetailOpticalItemDto {
  @ApiProperty({ description: 'UUID sản phẩm trong bảng optical_products (Tròng / Gọng / Phụ kiện)' })
  @IsUUID()
  opticalProductId!: string;

  @ApiProperty({ example: 1, description: 'Số lượng bán lẻ' })
  @IsNumber()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({ example: 'Gọng nguyên khung Titanium + hộp kính' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class CreateRetailOpticalSaleDto {
  @ApiPropertyOptional({ example: 'Trần Văn B (Khách mua kính)' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  customerName?: string;

  @ApiPropertyOptional({ example: '0909123456' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerPhone?: string;

  @ApiPropertyOptional({ description: 'UUID bệnh nhân nếu liên kết hồ sơ có sẵn' })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ enum: PaymentMethod, default: PaymentMethod.CASH })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional({ default: 0, description: 'Công mài lắp gia công (nếu có)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  assemblyFee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiProperty({ type: [RetailOpticalItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Đơn bán lẻ kính thuốc phải có ít nhất 1 sản phẩm' })
  @ValidateNested({ each: true })
  @Type(() => RetailOpticalItemDto)
  items!: RetailOpticalItemDto[];
}

export class VietQrWebhookDto {
  @ApiProperty({ example: 'HIS20261119ABCD' })
  @IsString()
  @IsNotEmpty()
  transactionRef!: string;

  @ApiProperty({ example: 150000 })
  @IsNumber()
  @Min(1)
  amount!: number;

  @ApiPropertyOptional({ example: 'FT26323123456' })
  @IsOptional()
  @IsString()
  bankRef?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class RequestVoidInvoiceDto {
  @ApiProperty({ example: 'Thu nhầm phương thức thanh toán, cần hủy lập lại' })
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc nhập lý do yêu cầu hủy phiếu thu' })
  reason!: string;
}

export class ApproveVoidInvoiceDto {
  @ApiProperty({ description: 'true = Duyệt hủy phiếu thu (VOIDED), false = Từ chối trả về PAID' })
  @IsBoolean()
  approve!: boolean;

  @ApiPropertyOptional({ example: 'Đã kiểm tra đối soát ca thu ngân' })
  @IsOptional()
  @IsString()
  note?: string;
}
