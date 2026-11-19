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
  @ApiProperty({ example: '79001', description: 'Mã CSKCB đúng 5 ký tự do Bộ Y tế cấp' })
  @IsString()
  @Matches(/^[A-Za-z0-9]{5}$/, { message: 'Mã CSKCB phải gồm đúng 5 ký tự chữ hoặc số' })
  maCskcb!: string;

  @ApiProperty({ example: 'Phòng Khám Đa Khoa Quốc Tế Demo HIS' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  clinicName!: string;

  @ApiProperty({ example: '123 Nguyễn Văn Trỗi, Phú Nhuận, TP.HCM' })
  @IsString()
  @IsNotEmpty()
  address!: string;

  @ApiPropertyOptional({ example: '02838445566' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ example: '0312345678' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  taxCode?: string;

  @ApiPropertyOptional({ example: 'BS.CKII Nguyễn Minh Quân' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  representativeName?: string;

  @ApiPropertyOptional({ example: 'https://donthuocquocgia.vn/api/v1' })
  @IsOptional()
  @IsUrl({ require_tld: false }, { message: 'API Endpoint không đúng định dạng URL' })
  apiEndpoint?: string;

  @ApiPropertyOptional({
    description: 'Token CSKCB do Bộ Y tế cấp (sẽ được mã hóa AES-256-GCM trước khi lưu)',
  })
  @IsOptional()
  @IsString()
  clinicToken?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requireExamPaymentBeforeConsult?: boolean;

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

  @ApiPropertyOptional({ example: 'PHONG KHAM DA KHOA HIS' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  vietqrAccountName?: string;
}
