import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'bs.minh' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  username!: string;

  @ApiPropertyOptional({ example: 'bs.minh@hisclinic.vn' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ example: 'HisClinic@123' })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải từ 8 ký tự trở lên' })
  password!: string;

  @ApiProperty({ example: 'BS. Nguyễn Văn Minh' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName!: string;

  @ApiPropertyOptional({ example: '0909123456' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({
    enum: UserRole,
    example: UserRole.DOCTOR,
    description: 'Vai trò chính (tương thích ngược nếu không truyền mảng roles)',
  })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({
    enum: UserRole,
    isArray: true,
    example: [UserRole.DOCTOR, UserRole.CASHIER],
    description: 'Danh sách nhiều vai trò RBAC cho 1 tài khoản (1..4 vai trò)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Tài khoản phải có ít nhất 1 vai trò RBAC' })
  @ArrayUnique()
  @IsEnum(UserRole, { each: true })
  roles?: UserRole[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
