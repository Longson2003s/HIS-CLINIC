import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InvoiceType, PaymentMethod } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateInvoiceDto {
  @ApiProperty({ description: 'UUID lượt khám' })
  @IsUUID()
  visitId!: string;

  @ApiProperty({ enum: InvoiceType, example: InvoiceType.CLS })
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

  @ApiPropertyOptional({ default: 0, example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;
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
