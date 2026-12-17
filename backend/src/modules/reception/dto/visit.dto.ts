import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class VitalSignsInputDto {
  @IsOptional() @IsNumber() pulse?: number;
  @IsOptional() @IsNumber() temperature?: number;
  @IsOptional() @IsNumber() bp_systolic?: number;
  @IsOptional() @IsNumber() bp_diastolic?: number;
  @IsOptional() @IsNumber() spo2?: number;
  @IsOptional() @IsNumber() resp_rate?: number;
  @IsOptional() @IsNumber() weight?: number;
  @IsOptional() @IsNumber() height?: number;
  @IsOptional() @IsNumber() bmi?: number;
}

export class CreateVisitDto {
  @ApiProperty({ description: 'UUID bệnh nhân' })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ description: 'UUID phòng khám chuyên khoa (roomType = CONSULTATION)' })
  @IsUUID()
  roomId!: string;

  @ApiPropertyOptional({ description: 'UUID bác sĩ khám (tùy chọn, mặc định lấy theo phòng)' })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional({ description: 'UUID dịch vụ Công khám (ServiceCategory = EXAMINATION)' })
  @IsOptional()
  @IsUUID()
  examServiceId?: string;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Danh sách UUID các dịch vụ Công khám chọn cùng lúc (VD: vừa Khám mắt tổng quát vừa Khám, tư vấn khúc xạ)',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  examServiceIds?: string[];

  @ApiPropertyOptional({ example: 'Ho, sốt nhẹ 2 ngày nay' })
  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  @ApiPropertyOptional({
    example: { pulse: 82, temperature: 37.8, bp_systolic: 120, bp_diastolic: 80, weight: 62 },
  })
  @IsOptional()
  @IsObject()
  vitalSigns?: Record<string, unknown>;
}

export class ReassignRoomDto {
  @ApiProperty({ description: 'UUID phòng khám chuyên khoa mới' })
  @IsUUID()
  targetRoomId!: string;

  @ApiPropertyOptional({ description: 'UUID bác sĩ mới (nếu có)' })
  @IsOptional()
  @IsUUID()
  targetDoctorId?: string;
}

export class CancelVisitDto {
  @ApiProperty({ example: 'Bệnh nhân bận việc xin hủy lượt khám' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập lý do hủy lượt khám' })
  reason!: string;
}
