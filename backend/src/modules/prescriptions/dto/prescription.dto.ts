import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Icd10SelectionDto } from '../../consultation/dto/consultation.dto';
import { GuardianInfoDto } from '../../reception/dto/patient.dto';

export class PrescriptionItemInputDto {
  @ApiProperty({ description: 'UUID thuốc trong bảng medicines' })
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(0.5)
  quantity!: number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  dosageMorning?: string;

  @ApiPropertyOptional({ example: '0' })
  @IsOptional()
  @IsString()
  dosageNoon?: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  dosageAfternoon?: string;

  @ApiPropertyOptional({ example: '0' })
  @IsOptional()
  @IsString()
  dosageEvening?: string;

  @ApiPropertyOptional({
    example: 'OU',
    description: 'Vị trí nhãn khoa: OD (Mắt phải), OS (Mắt trái), OU (2 mắt), ORAL, OTHER',
  })
  @IsOptional()
  @IsString()
  eyeSide?: string;

  @ApiProperty({ example: 'Nhỏ 2 mắt (MP & MT): 1 giọt/lần, 4 lần/ngày (7 ngày)' })
  @IsString()
  @IsNotEmpty({ message: 'Cách dùng thuốc là bắt buộc theo chuẩn đơn thuốc quốc gia' })
  usageInstruction!: string;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  days?: number;
}

export class CreatePrescriptionDto {
  @ApiProperty({ description: 'UUID lượt khám' })
  @IsUUID()
  visitId!: string;

  @ApiPropertyOptional({ description: 'UUID bác sĩ kê đơn (mặc định lấy từ tài khoản đăng nhập)' })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiProperty({
    type: [Icd10SelectionDto],
    description: 'BẮT BUỘC: Danh sách mã ICD-10 (tối thiểu 1 bệnh chính)',
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Đơn thuốc bắt buộc phải có ít nhất 1 mã bệnh ICD-10' })
  @ValidateNested({ each: true })
  @Type(() => Icd10SelectionDto)
  icd10Codes!: Icd10SelectionDto[];

  @ApiProperty({ type: [PrescriptionItemInputDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Đơn thuốc phải có ít nhất 1 loại thuốc' })
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInputDto)
  items!: PrescriptionItemInputDto[];

  @ApiPropertyOptional({
    type: GuardianInfoDto,
    description: 'BẮT BUỘC nếu bệnh nhân dưới 72 tháng tuổi (Tên, CCCD, SĐT)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianInfoDto)
  guardianInfo?: GuardianInfoDto;

  @ApiPropertyOptional({ example: 14.5, description: 'Cân nặng (kg) — bắt buộc với trẻ < 72 tháng' })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  patientWeightKg?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  treatmentDays?: number;

  @ApiPropertyOptional({ example: 'Uống nhiều nước, tái khám nếu sốt cao trên 38.5°C' })
  @IsOptional()
  @IsString()
  advice?: string;

  @ApiPropertyOptional({ example: '2026-11-26' })
  @IsOptional()
  @IsDateString()
  followUpDate?: string;
}

export class CancelPrescriptionDto {
  @ApiProperty({ example: 'Bệnh nhân báo dị ứng với kháng sinh vừa kê' })
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc nhập lý do hủy đơn thuốc' })
  reason!: string;
}

export class CancelAndRecreatePrescriptionDto {
  @ApiProperty({ example: 'Điều chỉnh liều kháng sinh sau khi xem lại kết quả CRP' })
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc nhập lý do hủy đơn cũ để kê lại đơn mới' })
  cancelReason!: string;

  @ApiProperty({ type: [Icd10SelectionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => Icd10SelectionDto)
  icd10Codes!: Icd10SelectionDto[];

  @ApiProperty({ type: [PrescriptionItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInputDto)
  items!: PrescriptionItemInputDto[];

  @ApiPropertyOptional({ type: GuardianInfoDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianInfoDto)
  guardianInfo?: GuardianInfoDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  patientWeightKg?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  treatmentDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  advice?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  followUpDate?: string;
}
