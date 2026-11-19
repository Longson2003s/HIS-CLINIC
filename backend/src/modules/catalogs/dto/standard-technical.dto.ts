import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ServiceCategory } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateStandardTechnicalDto {
  @ApiProperty({ example: '22.0001', description: 'Mã kỹ thuật chuẩn / Mã tương đương Bộ Y tế' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code!: string;

  @ApiProperty({ example: 'Tổng phân tích tế bào máu ngoại vi (bằng máy đếm laser)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  name!: string;

  @ApiProperty({ example: 'Huyết học - Truyền máu' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  specialtyGroup!: string;

  @ApiProperty({ enum: ServiceCategory, example: ServiceCategory.LAB })
  @IsEnum(ServiceCategory)
  category!: ServiceCategory;

  @ApiPropertyOptional({ example: 'KPL', description: 'Phân loại PTTT: DB, L1, L2, L3, KPL' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  surgicalClass?: string;

  @ApiPropertyOptional({ example: 'TT 23/2024/TT-BYT' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  circularRef?: string;

  @ApiPropertyOptional({ example: 44700 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  referencePrice?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateStandardTechnicalDto {
  @ApiPropertyOptional({ example: 'Tổng phân tích tế bào máu ngoại vi (bằng máy đếm laser)' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  name?: string;

  @ApiPropertyOptional({ example: 'Huyết học - Truyền máu' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  specialtyGroup?: string;

  @ApiPropertyOptional({ enum: ServiceCategory })
  @IsOptional()
  @IsEnum(ServiceCategory)
  category?: ServiceCategory;

  @ApiPropertyOptional({ example: 'KPL' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  surgicalClass?: string | null;

  @ApiPropertyOptional({ example: 'TT 23/2024/TT-BYT' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  circularRef?: string;

  @ApiPropertyOptional({ example: 44700 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  referencePrice?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class LinkServiceStandardTechnicalDto {
  @ApiPropertyOptional({
    example: '22.0001',
    description: 'Mã danh mục kỹ thuật chuẩn BYT cần liên kết (null để hủy liên kết)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  standardTechnicalCode?: string | null;
}
