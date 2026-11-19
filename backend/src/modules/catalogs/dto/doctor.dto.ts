import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateDoctorDto {
  @ApiPropertyOptional({ description: 'Liên kết với tài khoản User có role DOCTOR' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiProperty({ example: 'BS. Bùi Ánh' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName!: string;

  @ApiPropertyOptional({ example: '15/04/1970' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  dob?: string;

  @ApiPropertyOptional({ example: '045070004400' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  cccd?: string;

  @ApiPropertyOptional({ example: 'Nội tổng hợp - Nội tim mạch' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  specialty?: string;

  @ApiPropertyOptional({ example: '001427/BTH-CCHN' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  licenseNumber?: string;

  @ApiPropertyOptional({ example: '07/04/2014' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  licenseIssueDate?: string;

  @ApiPropertyOptional({ example: 'Sở Y tế tỉnh Bình Thuận' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  licenseIssuer?: string;

  @ApiPropertyOptional({
    example: 'QĐ số 1236/QĐ-SYT ngày 03/08/2026 (SYT tỉnh Lâm Đồng): Bổ sung chuyên khoa Nội tim mạch',
  })
  @IsOptional()
  @IsString()
  scopeAdjustmentDecision?: string;

  @ApiProperty({ example: '001427BTHCCHN', description: 'Mã liên thông bác sĩ BYT cấp' })
  @IsString()
  @IsNotEmpty({ message: 'Mã liên thông bác sĩ là bắt buộc' })
  @MaxLength(50)
  maLienThongBacSi!: string;

  @ApiProperty({ description: 'Token / Mật khẩu xác thực bác sĩ (mã hóa AES-256-GCM)' })
  @IsString()
  @IsNotEmpty({ message: 'Token liên thông bác sĩ là bắt buộc' })
  doctorToken!: string;

  @ApiPropertyOptional({ description: 'Thông tin chứng thư số ký đơn thuốc điện tử' })
  @IsOptional()
  @IsString()
  digitalSignatureCert?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  defaultRoomId?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateDoctorDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  dob?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  cccd?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  specialty?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  licenseNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  licenseIssueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  licenseIssuer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scopeAdjustmentDecision?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  maLienThongBacSi?: string;

  @ApiPropertyOptional({ description: 'Chỉ truyền khi muốn cập nhật token bác sĩ mới' })
  @IsOptional()
  @IsString()
  doctorToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  digitalSignatureCert?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  defaultRoomId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
