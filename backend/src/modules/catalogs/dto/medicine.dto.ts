import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DrugType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateMedicineDto {
  @ApiProperty({ example: 'THUOC-005' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  internalCode!: string;

  @ApiProperty({
    example: 'VD-29456-18',
    description: 'BẮT BUỘC: Số ĐKLH / Mã dược quốc gia để đẩy cổng đơn thuốc quốc gia',
  })
  @IsString()
  @IsNotEmpty({ message: 'Mã dược quốc gia / Số ĐKLH là bắt buộc theo quy định BYT' })
  @MaxLength(100)
  nationalDrugCode!: string;

  @ApiProperty({ example: 'Panadol Extra 500mg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ example: 'Paracetamol 500mg + Caffeine 65mg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  activeIngredient!: string;

  @ApiPropertyOptional({ example: '500mg/65mg' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  concentration?: string;

  @ApiPropertyOptional({ example: 'Viên nén bao phim' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  dosageForm?: string;

  @ApiPropertyOptional({ example: 'Uống' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  route?: string;

  @ApiProperty({ example: 'Viên' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  unit!: string;

  @ApiProperty({ enum: DrugType, default: DrugType.NORMAL })
  @IsEnum(DrugType)
  drugType!: DrugType;

  @ApiProperty({ example: 2500 })
  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @ApiPropertyOptional({ example: 500, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  stockQuantity?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateMedicineDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Mã dược quốc gia không được để trống' })
  @MaxLength(100)
  nationalDrugCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  activeIngredient?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  concentration?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  dosageForm?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  route?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  unit?: string;

  @ApiPropertyOptional({ enum: DrugType })
  @IsOptional()
  @IsEnum(DrugType)
  drugType?: DrugType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  stockQuantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
