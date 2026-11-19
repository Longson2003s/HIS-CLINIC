import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import {
  MAX_SYNC_ATTEMPTS,
  NATIONAL_SYNC_JOB_SUBMIT,
  NATIONAL_SYNC_QUEUE,
} from './national-sync.constants';
import { SyncPrescriptionJobData } from './national-sync.processor';

@Injectable()
export class NationalSyncService {
  private readonly logger = new Logger(NationalSyncService.name);

  constructor(
    @InjectQueue(NATIONAL_SYNC_QUEUE)
    private readonly syncQueue: Queue<SyncPrescriptionJobData>,
  ) {}

  /**
   * Đẩy job bất đồng bộ lên Redis + BullMQ với cơ chế Retry Exponential Backoff (1p -> 5p -> 15p)
   */
  async enqueuePrescriptionSync(prescriptionId: string, syncLogId: string): Promise<string> {
    const job = await this.syncQueue.add(
      NATIONAL_SYNC_JOB_SUBMIT,
      { prescriptionId, syncLogId },
      {
        attempts: MAX_SYNC_ATTEMPTS,
        backoff: {
          type: 'custom',
        },
        removeOnComplete: { age: 86400, count: 1000 },
        removeOnFail: { age: 7 * 86400 },
      },
    );

    this.logger.log(
      `Enqueued national sync job #${job.id} for prescription ${prescriptionId}`,
    );
    return String(job.id);
  }
}
