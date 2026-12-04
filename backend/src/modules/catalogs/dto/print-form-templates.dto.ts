import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional } from 'class-validator';

export class UpdatePrintFormTemplatesDto {
  @ApiPropertyOptional({
    description: 'Cấu hình trường, nhãn & hiển thị mẫu Đơn thuốc (OP004_BYT)',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  prescription?: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'Cấu hình trường, nhãn & hiển thị mẫu Phiếu thu / Hóa đơn bán lẻ',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  invoice?: Record<string, unknown>;
}
