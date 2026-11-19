import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class CreateIcd10Dto {
  @ApiProperty({ example: 'J00' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;

  @ApiProperty({ example: 'Viêm mũi họng cấp (cảm lạnh thông thường)' })
  @IsString()
  @IsNotEmpty()
  nameVi!: string;

  @ApiPropertyOptional({ example: 'Acute nasopharyngitis [common cold]' })
  @IsOptional()
  @IsString()
  nameEn?: string;

  @ApiPropertyOptional({ example: 'Bệnh hệ hô hấp' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  chapter?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateIcd10Dto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameVi?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  chapter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class BulkImportIcd10Dto {
  @ApiProperty({ type: [CreateIcd10Dto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateIcd10Dto)
  items!: CreateIcd10Dto[];
}
