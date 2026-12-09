import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export const RECEPTION_QUEUE_ACTIONS = [
  'next',
  'call',
  'recall',
  'skip',
  'complete',
  'reset',
] as const;

export type ReceptionQueueActionType = (typeof RECEPTION_QUEUE_ACTIONS)[number];

export class RegisterReceptionTicketDto {
  @ApiPropertyOptional({ description: 'Mã phiếu đã lưu trên trình duyệt của bệnh nhân' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  ticketId?: string;

  @ApiPropertyOptional({ description: 'Mã định danh trình duyệt ngẫu nhiên (hq_device_id)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  deviceId?: string;
}

export class ReceptionQueueActionDto {
  @ApiProperty({ enum: RECEPTION_QUEUE_ACTIONS })
  @IsIn(RECEPTION_QUEUE_ACTIONS)
  action!: ReceptionQueueActionType;

  @ApiPropertyOptional({ description: 'UUID phiếu cụ thể (dùng cho call / recall / complete)' })
  @IsOptional()
  @IsUUID()
  id?: string;
}
