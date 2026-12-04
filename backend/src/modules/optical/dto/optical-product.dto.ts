import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { OpticalProductCategory } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateOpticalProductDto {
  @ApiProperty({ example: 'ESS-CRZ-160' })
  @IsString()
  @IsNotEmpty({ message: 'Mã SKU sản phẩm không được để trống' })
  @MaxLength(60)
  sku!: string;

  @ApiProperty({ description: 'UUID Hãng kính' })
  @IsUUID()
  brandId!: string;

  @ApiProperty({ enum: OpticalProductCategory, example: OpticalProductCategory.LENS })
  @IsEnum(OpticalProductCategory)
  category!: OpticalProductCategory;

  @ApiProperty({ example: 'Tròng Essilor Crizal Rock 1.60 AS' })
  @IsString()
  @IsNotEmpty({ message: 'Tên sản phẩm không được để trống' })
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ example: 'Cặp', default: 'Cặp' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  unit?: string;

  // --- Lens attributes ---
  @ApiPropertyOptional({ example: '1.60' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  refractiveIndex?: string;

  @ApiPropertyOptional({ example: 'SINGLE_VISION' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  lensDesign?: string;

  @ApiPropertyOptional({ example: ['BLUE_CUT', 'ANTI_GLARE', 'UV400'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  coatings?: string[];

  @ApiPropertyOptional({ example: -10.0 })
  @IsOptional()
  @IsNumber()
  @Min(-30)
  @Max(30)
  sphMin?: number;

  @ApiPropertyOptional({ example: 6.0 })
  @IsOptional()
  @IsNumber()
  @Min(-30)
  @Max(30)
  sphMax?: number;

  @ApiPropertyOptional({ example: -4.0 })
  @IsOptional()
  @IsNumber()
  @Min(-15)
  @Max(15)
  cylMin?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(-15)
  @Max(15)
  cylMax?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isRxOrder?: boolean;

  // --- Frame attributes ---
  @ApiPropertyOptional({ example: 'Titanium' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  frameMaterial?: string;

  @ApiPropertyOptional({ example: 'Nguyên khung' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  frameStyle?: string;

  @ApiPropertyOptional({ example: 'Đen nhám' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  frameColor?: string;

  @ApiPropertyOptional({ example: '52-18-140' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  frameSize?: string;

  @ApiPropertyOptional({ example: 'Unisex' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  targetGender?: string;

  // --- Pricing & stock ---
  @ApiProperty({ example: 2200000, description: 'Giá niêm yết hãng (VNĐ)' })
  @IsNumber()
  @Min(0)
  manufacturerPrice!: number;

  @ApiPropertyOptional({ example: 1320000, description: 'Giá nhập (VNĐ)', default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  costPrice?: number;

  @ApiProperty({ example: 1980000, description: 'Giá bán phòng khám (VNĐ)' })
  @IsNumber()
  @Min(0)
  sellPrice!: number;

  @ApiPropertyOptional({ example: 20, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  stockQuantity?: number;

  @ApiPropertyOptional({ example: 2, default: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  minStockLevel?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateOpticalProductDto extends PartialType(CreateOpticalProductDto) {}
