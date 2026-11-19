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

  @ApiProperty({ example: 'BS.CKI Trần Minh Tuấn' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName!: string;

  @ApiPropertyOptional({ example: 'Tai Mũi Họng' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  specialty?: string;

  @ApiPropertyOptional({ example: '009876/HCM-CCHN' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  licenseNumber?: string;

  @ApiProperty({ example: '79001BS0003', description: 'Mã liên thông bác sĩ BYT cấp' })
  @IsString()
  @IsNotEmpty({ message: 'Mã liên thông bác sĩ là bắt buộc' })
  @MaxLength(50)
  maLienThongBacSi!: string;

  @ApiProperty({ description: 'Token xác thực bác sĩ (sẽ được mã hóa AES-256-GCM)' })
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
  @MaxLength(150)
  specialty?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  licenseNumber?: string;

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
