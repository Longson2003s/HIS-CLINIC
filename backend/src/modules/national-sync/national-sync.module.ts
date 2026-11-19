import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { NATIONAL_SYNC_QUEUE } from './national-sync.constants';
import { NationalGatewayClient } from './national-gateway.client';
import { NationalSyncProcessor } from './national-sync.processor';
import { NationalSyncService } from './national-sync.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: NATIONAL_SYNC_QUEUE,
    }),
  ],
  providers: [NationalGatewayClient, NationalSyncProcessor, NationalSyncService],
  exports: [NationalGatewayClient, NationalSyncService],
})
export class NationalSyncModule {}
