import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OpticalOrderStatus } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateOpticalPrescriptionDto {
  @ApiProperty({ description: 'UUID lượt khám' })
  @IsUUID()
  visitId!: string;

  @ApiPropertyOptional({ description: 'UUID bác sĩ kê đơn (mặc định lấy từ tài khoản hoặc lượt khám)' })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  // --- Mắt Phải (OD) ---
  @ApiPropertyOptional({ example: '+3.50' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  odSph?: string;

  @ApiPropertyOptional({ example: '-0.50' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  odCyl?: string;

  @ApiPropertyOptional({ example: 75 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  odAxis?: number | null;

  @ApiPropertyOptional({ example: '+3.00' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  odAdd?: string;

  @ApiPropertyOptional({ example: '7/10' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  odVa?: string;

  // --- Mắt Trái (OS) ---
  @ApiPropertyOptional({ example: '+3.75' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  osSph?: string;

  @ApiPropertyOptional({ example: '-0.50' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  osCyl?: string;

  @ApiPropertyOptional({ example: 135 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  osAxis?: number | null;

  @ApiPropertyOptional({ example: '+3.00' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  osAdd?: string;

  @ApiPropertyOptional({ example: '9/10' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  osVa?: string;

  // --- KCĐT ---
  @ApiPropertyOptional({ example: '59' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  pdFar?: string;

  @ApiPropertyOptional({ example: '57' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  pdNear?: string;

  // --- Checkbox OP002_BYT ---
  @ApiPropertyOptional({
    example: ['SINGLE_VISION', 'PROGRESSIVE'],
    description: '10 loại tròng đề nghị theo chuẩn OP002_BYT',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recommendedLensTypes?: string[];

  @ApiPropertyOptional({
    example: ['MP', 'MT', 'DISTANCE', 'NEAR'],
    description: 'Đề nghị cấp mới / thay mới tròng kính',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  renewalTargets?: string[];

  // --- Chọn Tròng & Gọng từ Master Data ---
  @ApiPropertyOptional({ description: 'UUID Tròng kính (nếu bệnh nhân chọn cắt tại phòng khám)' })
  @IsOptional()
  @IsUUID()
  lensProductId?: string | null;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  lensQuantity?: number;

  @ApiPropertyOptional({ description: 'UUID Gọng kính (nếu bệnh nhân mua gọng tại phòng khám)' })
  @IsOptional()
  @IsUUID()
  frameProductId?: string | null;

  @ApiPropertyOptional({ default: 0, description: 'Công mài lắp gia công (VNĐ)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  assemblyFee?: number;

  @ApiPropertyOptional({ example: 'Thay kính mới đúng độ. Tập thích nghi kính mới thời gian đầu.' })
  @IsOptional()
  @IsString()
  advice?: string;

  @ApiPropertyOptional({ example: 'Mài lắp tâm chuẩn KCĐT xa 59mm' })
  @IsOptional()
  @IsString()
  labNotes?: string;

  @ApiPropertyOptional({
    enum: [OpticalOrderStatus.PRESCRIBED, OpticalOrderStatus.ORDERED],
    default: OpticalOrderStatus.PRESCRIBED,
  })
  @IsOptional()
  @IsEnum(OpticalOrderStatus)
  status?: OpticalOrderStatus;
}

export class UpdateOpticalPrescriptionDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  odSph?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  odCyl?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  odAxis?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  odAdd?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  odVa?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  osSph?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  osCyl?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  osAxis?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  osAdd?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  osVa?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  pdFar?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  pdNear?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recommendedLensTypes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  renewalTargets?: string[];

  @IsOptional()
  @IsUUID()
  lensProductId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  lensQuantity?: number;

  @IsOptional()
  @IsUUID()
  frameProductId?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  assemblyFee?: number;

  @IsOptional()
  @IsString()
  advice?: string;

  @IsOptional()
  @IsString()
  labNotes?: string;
}

export class UpdateOpticalOrderStatusDto {
  @ApiProperty({ enum: OpticalOrderStatus })
  @IsEnum(OpticalOrderStatus)
  status!: OpticalOrderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  labNotes?: string;
}
