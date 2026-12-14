import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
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

export class EyeExamInputDto {
  @ApiPropertyOptional({
    description: 'Kính cũ: { od: { vaUncorrected, vaPinhole, sph, cyl, axis, vaCorrected, add }, os: {...}, pdFar, pdNear }',
  })
  @IsOptional()
  @IsObject()
  oldGlass?: Record<string, unknown> | null;

  @ApiPropertyOptional({ description: 'Khúc xạ hiện tại (OP002_BYT)' })
  @IsOptional()
  @IsObject()
  currentRefraction?: Record<string, unknown> | null;

  @ApiPropertyOptional({ description: 'Khúc xạ sau liệt điều tiết (OP002_BYT)' })
  @IsOptional()
  @IsObject()
  cycloplegicRefraction?: Record<string, unknown> | null;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  skiascopyOd?: string | null;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  skiascopyOs?: string | null;

  @ApiPropertyOptional({ description: 'Kính đề nghị - nhìn xa (OP002_BYT)' })
  @IsOptional()
  @IsObject()
  recommendedGlass?: Record<string, unknown> | null;

  @ApiPropertyOptional({ example: 15.5, description: 'Nhãn áp Mắt Phải (mmHg)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(80)
  iopOd?: number | null;

  @ApiPropertyOptional({ example: 16.0, description: 'Nhãn áp Mắt Trái (mmHg)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(80)
  iopOs?: number | null;

  @ApiPropertyOptional({ example: 'NCT', description: 'Phương pháp đo nhãn áp (NCT / GOLDMANN / ICARE / SCHIOTZ)' })
  @IsOptional()
  @IsString()
  iopMethod?: string | null;

  @ApiPropertyOptional({ description: 'Khám sinh hiển vi (Slit-Lamp) & Đáy mắt tách MP/MT' })
  @IsOptional()
  @IsObject()
  slitLamp?: Record<string, unknown> | null;

  @ApiPropertyOptional({ example: '2 Mắt: Cận thị - Loạn thị' })
  @IsOptional()
  @IsString()
  conclusion?: string | null;

  @ApiPropertyOptional({ example: 'Thay kính mới đúng độ. Tập thích nghi kính mới thời gian đầu.' })
  @IsOptional()
  @IsString()
  refractionAdvice?: string | null;

  @ApiPropertyOptional({ example: 'Tiền sử đeo kính cận 5 năm, chưa phẫu thuật mắt' })
  @IsOptional()
  @IsString()
  ocularHistory?: string | null;
}

export class CardiologyExamInputDto {
  @ApiPropertyOptional({ enum: ['I', 'II', 'III', 'IV'] })
  @IsOptional()
  @IsIn(['I', 'II', 'III', 'IV'])
  nyhaClass?: 'I' | 'II' | 'III' | 'IV' | null;

  @ApiPropertyOptional({ enum: ['REGULAR', 'IRREGULAR'] })
  @IsOptional()
  @IsIn(['REGULAR', 'IRREGULAR'])
  rhythm?: 'REGULAR' | 'IRREGULAR' | null;

  @ApiPropertyOptional({ type: [String], example: ['chest_pain', 'dyspnea'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  symptoms?: string[];

  @ApiPropertyOptional({ type: [String], example: ['hypertension', 'dyslipidemia'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  riskFactors?: string[];

  @ApiPropertyOptional({ example: 'T1, T2 đều rõ, không âm thổi bệnh lý' })
  @IsOptional()
  @IsString()
  heartSounds?: string | null;

  @ApiPropertyOptional({ example: 'Không' })
  @IsOptional()
  @IsString()
  murmur?: string | null;

  @ApiPropertyOptional({ example: 'Phổi trong, rì rào phế nang êm dịu hai bên, không ran' })
  @IsOptional()
  @IsString()
  lungs?: string | null;

  @ApiPropertyOptional({ enum: ['NONE', 'MILD', 'MODERATE', 'SEVERE'] })
  @IsOptional()
  @IsIn(['NONE', 'MILD', 'MODERATE', 'SEVERE'])
  edema?: 'NONE' | 'MILD' | 'MODERATE' | 'SEVERE' | null;

  @ApiPropertyOptional({ example: 'Bắt rõ đều hai bên' })
  @IsOptional()
  @IsString()
  peripheralPulse?: string | null;

  @ApiPropertyOptional({ example: 'THA 5 năm đang uống Amlodipin 5mg sáng 1 viên' })
  @IsOptional()
  @IsString()
  cardiovascularHistory?: string | null;

  @ApiPropertyOptional({ example: 'Huyết áp kiểm soát tốt, nhịp xoang đều' })
  @IsOptional()
  @IsString()
  assessmentSummary?: string | null;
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

  @ApiPropertyOptional({ type: EyeExamInputDto, description: 'Phiếu Khám Mắt & Đo Thị Lực / Khúc Xạ chuẩn OP002_BYT' })
  @IsOptional()
  @ValidateNested()
  @Type(() => EyeExamInputDto)
  eyeExam?: EyeExamInputDto;

  @ApiPropertyOptional({ type: CardiologyExamInputDto, description: 'Phiếu Khám Nội Tim Mạch có cấu trúc' })
  @IsOptional()
  @ValidateNested()
  @Type(() => CardiologyExamInputDto)
  cardiologyExam?: CardiologyExamInputDto | null;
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
