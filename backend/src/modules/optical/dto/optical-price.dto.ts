import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OpticalProductCategory } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class BulkBrandPriceUpdateDto {
  @ApiPropertyOptional({ description: 'UUID Hãng kính (bỏ trống = áp dụng cho tất cả hãng)' })
  @IsOptional()
  @IsUUID()
  brandId?: string;

  @ApiPropertyOptional({ enum: OpticalProductCategory, description: 'Lọc theo nhóm (LENS, FRAME...)' })
  @IsOptional()
  @IsEnum(OpticalProductCategory)
  category?: OpticalProductCategory;

  @ApiPropertyOptional({ example: '1.60', description: 'Lọc theo chiết suất tròng kính (nếu có)' })
  @IsOptional()
  @IsString()
  refractiveIndex?: string;

  @ApiProperty({
    enum: ['MANUFACTURER', 'COST', 'SELL', 'ALL'],
    example: 'MANUFACTURER',
    description: 'Cột giá cần điều chỉnh',
  })
  @IsIn(['MANUFACTURER', 'COST', 'SELL', 'ALL'])
  targetField!: 'MANUFACTURER' | 'COST' | 'SELL' | 'ALL';

  @ApiProperty({
    enum: ['PERCENT', 'FIXED'],
    example: 'PERCENT',
    description: 'Tăng/giảm theo phần trăm (%) hoặc số tiền cố định (VNĐ)',
  })
  @IsIn(['PERCENT', 'FIXED'])
  adjustmentType!: 'PERCENT' | 'FIXED';

  @ApiProperty({
    example: 8,
    description: 'Giá trị điều chỉnh (VD: 8 = tăng 8%, -5 = giảm 5%, hoặc 100000 = +100.000đ)',
  })
  @IsNumber()
  @Min(-90_000_000)
  @Max(90_000_000)
  adjustmentValue!: number;

  @ApiPropertyOptional({
    default: false,
    description: 'Tự động tính lại Giá bán = Giá niêm yết hãng mới × (1 - sellDiscountPct/100)',
  })
  @IsOptional()
  @IsBoolean()
  syncSellFromManufacturer?: boolean;

  @ApiPropertyOptional({
    example: 10,
    description: '% chiết khấu từ giá niêm yết hãng để tính giá bán (0 = bằng giá niêm yết hãng)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(90)
  sellDiscountPct?: number;

  @ApiPropertyOptional({
    default: 1000,
    description: 'Bước làm tròn VNĐ (1000, 10000, 50000)',
  })
  @IsOptional()
  @IsNumber()
  @IsIn([1, 1000, 5000, 10000, 50000])
  roundingStep?: number;

  @ApiPropertyOptional({
    default: true,
    description: 'true = Chỉ xem trước (Dry-run Preview), false = Áp dụng và lưu lịch sử giá',
  })
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @ApiProperty({ example: 'Cập nhật bảng giá hãng Essilor Q4/2026 (+8%)' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập lý do / đợt cập nhật giá hãng' })
  reason!: string;
}
