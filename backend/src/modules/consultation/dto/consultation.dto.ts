import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class Icd10SelectionDto {
  @ApiProperty({ example: 'J06.9' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Nhiễm trùng đường hô hấp trên cấp, không đặc hiệu' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  is_primary!: boolean;
}

export class SaveClinicalDto {
  @ApiPropertyOptional({
    example: { pulse: 84, temperature: 37.5, bp_systolic: 120, bp_diastolic: 80, weight: 60, height: 168 },
  })
  @IsOptional()
  @IsObject()
  vitalSigns?: Record<string, number | undefined>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clinicalNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  preliminaryDiagnosis?: string;

  @ApiPropertyOptional({ type: [Icd10SelectionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Icd10SelectionDto)
  finalIcd10Codes?: Icd10SelectionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  doctorAdvice?: string;

  @ApiPropertyOptional({ example: '2026-11-26' })
  @IsOptional()
  @IsDateString()
  followUpDate?: string | null;
}

export class ServiceOrderItemInputDto {
  @ApiProperty({ description: 'UUID dịch vụ kỹ thuật CLS' })
  @IsUUID()
  serviceId!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ example: 'Kiểm tra công thức máu, bạch cầu' })
  @IsOptional()
  @IsString()
  clinicalIndication?: string;
}

export class CreateServiceOrdersDto {
  @ApiProperty({ type: [ServiceOrderItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ServiceOrderItemInputDto)
  items!: ServiceOrderItemInputDto[];
}

export class SubmitClsResultDto {
  @ApiProperty({ example: 'Bạch cầu tăng nhẹ (12.5 G/L), CRP 18 mg/L.' })
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc nhập kết luận kết quả CLS' })
  resultSummary!: string;

  @ApiPropertyOptional({
    example: { WBC: '12.5 G/L', RBC: '4.6 T/L', HGB: '138 g/L', PLT: '240 G/L' },
  })
  @IsOptional()
  @IsObject()
  resultData?: Record<string, unknown>;

  @ApiPropertyOptional({
    example: [{ url: 'https://cdn.hisclinic.vn/ultrasound-01.jpg', name: 'sieu-am-o-bung.jpg' }],
  })
  @IsOptional()
  @IsArray()
  attachments?: Record<string, unknown>[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isAbnormal?: boolean;
}
