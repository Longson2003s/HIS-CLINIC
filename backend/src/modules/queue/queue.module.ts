import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { QueueController } from './queue.controller';
import { QueueEventsService } from './queue-events.service';
import { QueueService } from './queue.service';

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [QueueController],
  providers: [QueueEventsService, QueueService],
  exports: [QueueEventsService, QueueService],
})
export class QueueModule {}
