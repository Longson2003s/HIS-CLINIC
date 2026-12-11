import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';

export class UpsertClinicConfigDto {
  @ApiProperty({ example: '79EWP', description: 'Mã CSKCB đúng 5 ký tự do Bộ Y tế cấp' })
  @IsString()
  @Matches(/^[A-Za-z0-9]{5}$/, { message: 'Mã CSKCB phải gồm đúng 5 ký tự chữ hoặc số' })
  maCskcb!: string;

  @ApiProperty({ example: 'PHÒNG KHÁM NỘI TỔNG HỢP (THUỘC CÔNG TY TNHH MUỐNG BIỂN)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  clinicName!: string;

  @ApiPropertyOptional({ example: 'Sở Y tế TP. Hồ Chí Minh' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  healthDepartment?: string;

  @ApiPropertyOptional({ example: 'Phòng khám Nội tổng hợp' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  organizationForm?: string;

  @ApiPropertyOptional({ example: 'Thành phố Hồ Chí Minh' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string;

  @ApiPropertyOptional({ example: 'Phường Thạnh Lộc, Quận 12' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  ward?: string;

  @ApiProperty({
    example: '359/10 Quốc lộ 1A, Khu phố 3B, Phường Thạnh Lộc, Quận 12, Thành phố Hồ Chí Minh, Việt Nam',
  })
  @IsString()
  @IsNotEmpty()
  address!: string;

  @ApiPropertyOptional({ example: '0908002651' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ example: '0917078142' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  secondaryPhone?: string;

  @ApiPropertyOptional({ example: 'lienhe@muongbien.vn' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional({ example: 'longson20062003@gmail.com' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  contactEmailPortal?: string;

  @ApiPropertyOptional({ example: 'muongbien.vn' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  website?: string;

  @ApiPropertyOptional({ example: '0316251352' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  taxCode?: string;

  @ApiPropertyOptional({ example: '28/04/2020 (Thay đổi lần 1: 14/02/2023)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  businessLicenseDate?: string;

  @ApiPropertyOptional({ example: 'EWP' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  insuranceCode?: string;

  @ApiPropertyOptional({ example: '10300/HCM-GPHĐ' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  operatingLicenseNo?: string;

  @ApiPropertyOptional({ example: '29/03/2024' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  operatingLicenseDate?: string;

  @ApiPropertyOptional({ example: 'Sở Y tế TP. Hồ Chí Minh' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  operatingLicenseIssuer?: string;

  @ApiPropertyOptional({ example: 'Bác sĩ Bùi Ánh' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  representativeName?: string;

  @ApiPropertyOptional({ example: '045070004400' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  representativeCccd?: string;

  @ApiPropertyOptional({ example: '001427/BTH-CCHN' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  representativeCchnNo?: string;

  @ApiPropertyOptional({ example: '07/04/2014' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  representativeCchnDate?: string;

  @ApiPropertyOptional({ example: 'Sở Y tế tỉnh Bình Thuận' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  representativeCchnIssuer?: string;

  @ApiPropertyOptional({ example: 'Thứ 2 đến Thứ 7: 17:00 - 21:00; Chủ nhật: 07:00 - 21:00' })
  @IsOptional()
  @IsString()
  workingHours?: string;

  @ApiPropertyOptional({
    example:
      'Thực hiện kỹ thuật chuyên môn được Giám đốc Sở Y tế phê duyệt ban hành kèm theo Giấy phép hoạt động (Nội tổng hợp & Nội tim mạch)',
  })
  @IsOptional()
  @IsString()
  professionalScope?: string;

  @ApiPropertyOptional({ example: 'CÔNG TY TNHH MUỐNG BIỂN' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  invoiceEntityName?: string;

  @ApiPropertyOptional({
    example: '359/10 Quốc lộ 1A, Khu phố 3B, Phường Thạnh Lộc, Quận 12, Thành phố Hồ Chí Minh, Việt Nam',
  })
  @IsOptional()
  @IsString()
  invoiceAddress?: string;

  @ApiPropertyOptional({ example: 'https://donthuocquocgia.vn/api/v1' })
  @IsOptional()
  @IsUrl({ require_tld: false }, { message: 'API Endpoint không đúng định dạng URL' })
  apiEndpoint?: string;

  @ApiPropertyOptional({
    description: 'Token / Mật khẩu liên thông CSKCB do Bộ Y tế cấp (mã hóa AES-256-GCM)',
  })
  @IsOptional()
  @IsString()
  clinicToken?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requireExamPaymentBeforeConsult?: boolean;

  @ApiPropertyOptional({
    default: true,
    description: 'Bật/tắt chế độ đẩy đơn thuốc lên Cổng đơn thuốc quốc gia (donthuocquocgia.vn)',
  })
  @IsOptional()
  @IsBoolean()
  enableNationalPrescriptionSync?: boolean;

  @ApiPropertyOptional({ example: '970436' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  vietqrBankBin?: string;

  @ApiPropertyOptional({ example: '0071001234567' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  vietqrAccountNo?: string;

  @ApiPropertyOptional({ example: 'CONG TY TNHH MUONG BIEN' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  vietqrAccountName?: string;
}

export class ToggleNationalSyncModeDto {
  @ApiProperty({
    example: true,
    description: 'Bật (true) hoặc tắt (false) chế độ đẩy đơn thuốc quốc gia',
  })
  @IsBoolean()
  enableNationalPrescriptionSync!: boolean;
}
