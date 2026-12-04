import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { OpticalBrandScope } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateOpticalBrandDto {
  @ApiProperty({ example: 'ESSILOR' })
  @IsString()
  @IsNotEmpty({ message: 'Mã hãng không được để trống' })
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'Essilor' })
  @IsString()
  @IsNotEmpty({ message: 'Tên hãng không được để trống' })
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'Pháp' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @ApiPropertyOptional({ enum: OpticalBrandScope, default: OpticalBrandScope.BOTH })
  @IsOptional()
  @IsEnum(OpticalBrandScope)
  scope?: OpticalBrandScope;

  @ApiPropertyOptional({ example: 35, description: '% biên lợi nhuận hoặc chiết khấu mặc định' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  defaultMarginPct?: number;

  @ApiPropertyOptional({ example: 'Nhà phân phối chính hãng tại TP.HCM' })
  @IsOptional()
  @IsString()
  contactNote?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateOpticalBrandDto extends PartialType(CreateOpticalBrandDto) {}
