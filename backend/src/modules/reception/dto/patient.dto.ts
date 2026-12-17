import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class GuardianInfoDto {
  @ApiProperty({ example: 'Nguyễn Văn Hùng' })
  @IsString()
  @IsNotEmpty({ message: 'Họ tên người giám hộ không được để trống' })
  full_name!: string;

  @ApiProperty({ example: '079088001234' })
  @IsString()
  @IsNotEmpty({ message: 'CCCD/CMND người giám hộ không được để trống' })
  cccd!: string;

  @ApiProperty({ example: '0909123456' })
  @IsString()
  @IsNotEmpty({ message: 'Số điện thoại người giám hộ không được để trống' })
  phone!: string;

  @ApiPropertyOptional({ example: 'Cha/Mẹ' })
  @IsOptional()
  @IsString()
  relationship?: string;
}

export class CreatePatientDto {
  @ApiProperty({ example: 'Nguyễn Minh Anh' })
  @IsString()
  @IsNotEmpty({ message: 'Họ tên bệnh nhân là bắt buộc' })
  @MaxLength(150)
  fullName!: string;

  @ApiProperty({ example: '1992-05-14', description: 'Định dạng YYYY-MM-DD' })
  @IsDateString({}, { message: 'Ngày sinh phải đúng định dạng YYYY-MM-DD' })
  dob!: string;

  @ApiProperty({ enum: Gender, example: Gender.FEMALE })
  @IsEnum(Gender)
  gender!: Gender;

  @ApiProperty({ example: '0912345678' })
  @IsString()
  @IsNotEmpty({ message: 'Số điện thoại là bắt buộc' })
  @MaxLength(20)
  phone!: string;

  @ApiPropertyOptional({ example: '079192004567' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cccd?: string;

  @ApiPropertyOptional({ example: 'DN4791234567890' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  healthInsuranceNo?: string;

  @ApiPropertyOptional({ example: 'Kinh' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ethnicity?: string;

  @ApiPropertyOptional({ example: 'Nhân viên văn phòng' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  occupation?: string;

  @ApiPropertyOptional({ example: '45 Lê Văn Sỹ, Quận 3, TP.HCM' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: 55.5 })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  weightKg?: number;

  @ApiPropertyOptional({ example: 'Dị ứng Penicillin' })
  @IsOptional()
  @IsString()
  allergies?: string;

  @ApiPropertyOptional({ type: GuardianInfoDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianInfoDto)
  defaultGuardianInfo?: GuardianInfoDto;
}

export class CreatePatientWithVisitDto extends CreatePatientDto {
  @ApiPropertyOptional({
    description:
      'UUID phòng khám chuyên khoa (tùy chọn — nếu bỏ trống sẽ tự động chọn phòng mặc định của bác sĩ hoặc phòng khám đầu tiên đang hoạt động)',
  })
  @IsOptional()
  @IsUUID()
  roomId?: string;

  @ApiPropertyOptional({
    description: 'UUID bác sĩ khám (tùy chọn — mặc định lấy theo phòng hoặc bác sĩ đang thao tác)',
  })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional({
    description: 'UUID dịch vụ Công khám (tùy chọn — mặc định lấy công khám gắn với phòng)',
  })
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

  @ApiPropertyOptional({ example: 'Mờ mắt nhìn xa, mỏi mắt khi đọc sách' })
  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  @ApiPropertyOptional({
    example: { pulse: 82, temperature: 36.8, bp_systolic: 120, bp_diastolic: 80, weight: 58 },
  })
  @IsOptional()
  @IsObject()
  vitalSigns?: Record<string, unknown>;
}

export class UpdatePatientDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dob?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cccd?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  healthInsuranceNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ethnicity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  occupation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  weightKg?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  allergies?: string;

  @ApiPropertyOptional({ type: GuardianInfoDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianInfoDto)
  defaultGuardianInfo?: GuardianInfoDto | null;
}
