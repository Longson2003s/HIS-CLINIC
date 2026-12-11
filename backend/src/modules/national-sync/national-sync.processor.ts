import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { NationalSyncStatus, Prisma } from '@prisma/client';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import {
  getRetryDelayMs,
  MAX_SYNC_ATTEMPTS,
  NATIONAL_SYNC_QUEUE,
} from './national-sync.constants';
import { NationalGatewayClient } from './national-gateway.client';

export interface SyncPrescriptionJobData {
  prescriptionId: string;
  syncLogId: string;
}

@Processor(NATIONAL_SYNC_QUEUE, {
  settings: {
    backoffStrategy: (attemptsMade: number) => getRetryDelayMs(attemptsMade),
  },
})
export class NationalSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(NationalSyncProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gatewayClient: NationalGatewayClient,
  ) {
    super();
  }

  async process(job: Job<SyncPrescriptionJobData>): Promise<void> {
    const { prescriptionId, syncLogId } = job.data;
    const currentAttempt = job.attemptsMade + 1;

    this.logger.log(
      `Processing sync job ${job.id} for prescription ${prescriptionId} (attempt ${currentAttempt}/${MAX_SYNC_ATTEMPTS})`,
    );

    const [prescription, clinicConfig] = await Promise.all([
      this.prisma.prescription.findUnique({
        where: { id: prescriptionId },
        include: {
          patient: true,
          doctor: true,
          items: true,
        },
      }),
      this.prisma.clinicConfig.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    if (!prescription) {
      this.logger.warn(`Prescription ${prescriptionId} not found, skipping sync.`);
      return;
    }

    // Do not push if prescription was cancelled/replaced while waiting in queue
    if (prescription.status !== 'ACTIVE' || prescription.syncStatus === NationalSyncStatus.CANCELLED) {
      this.logger.log(`Prescription ${prescription.nationalPrescriptionCode} is ${prescription.status}, skipping sync.`);
      return;
    }

    if (!clinicConfig) {
      throw new Error('Chưa cấu hình ClinicConfig (ma_cskcb & clinic_token)');
    }

    if (!clinicConfig.enableNationalPrescriptionSync) {
      this.logger.log(
        `National prescription sync mode is DISABLED — skipping push for ${prescription.nationalPrescriptionCode}`,
      );
      await this.prisma.nationalSyncLog.update({
        where: { id: syncLogId },
        data: {
          syncStatus: NationalSyncStatus.PENDING,
          errorMessage: 'Đã tạm dừng đẩy do chế độ liên thông đơn thuốc quốc gia đang TẮT',
          nextRetryAt: null,
        },
      });
      return;
    }

    const requestPayload = this.gatewayClient.buildSubmitPayload({
      clinicConfig,
      doctor: prescription.doctor,
      patient: prescription.patient,
      prescription,
    });

    const result = await this.gatewayClient.submitPrescription(
      {
        clinicConfig,
        doctor: prescription.doctor,
        patient: prescription.patient,
        prescription,
      },
      requestPayload,
    );

    const now = new Date();

    if (result.success) {
      await this.prisma.$transaction([
        this.prisma.nationalSyncLog.update({
          where: { id: syncLogId },
          data: {
            syncStatus: NationalSyncStatus.SUCCESS,
            retryCount: job.attemptsMade,
            httpStatus: result.httpStatus,
            requestPayload: requestPayload as Prisma.InputJsonValue,
            responsePayload: result.responsePayload as Prisma.InputJsonValue,
            errorMessage: null,
            lastSyncedAt: now,
            nextRetryAt: null,
          },
        }),
        this.prisma.prescription.update({
          where: { id: prescriptionId },
          data: { syncStatus: NationalSyncStatus.SUCCESS },
        }),
      ]);

      this.logger.log(
        `Synced prescription ${prescription.nationalPrescriptionCode} -> SUCCESS`,
      );
      return;
    }

    // Failed: compute next retry timestamp (1p -> 5p -> 15p) or mark FAILED permanently
    const hasMoreRetries = currentAttempt < MAX_SYNC_ATTEMPTS;
    const nextDelayMs = hasMoreRetries ? getRetryDelayMs(currentAttempt) : 0;
    const nextRetryAt = hasMoreRetries ? new Date(now.getTime() + nextDelayMs) : null;
    const nextStatus = hasMoreRetries ? NationalSyncStatus.PENDING : NationalSyncStatus.FAILED;

    await this.prisma.$transaction([
      this.prisma.nationalSyncLog.update({
        where: { id: syncLogId },
        data: {
          syncStatus: nextStatus,
          retryCount: currentAttempt,
          httpStatus: result.httpStatus,
          requestPayload: requestPayload as Prisma.InputJsonValue,
          responsePayload: result.responsePayload as Prisma.InputJsonValue,
          errorMessage: result.errorMessage || 'Đồng bộ cổng đơn thuốc quốc gia thất bại',
          lastSyncedAt: now,
          nextRetryAt,
        },
      }),
      this.prisma.prescription.update({
        where: { id: prescriptionId },
        data: { syncStatus: nextStatus },
      }),
    ]);

    this.logger.error(
      `Sync failed for ${prescription.nationalPrescriptionCode} (attempt ${currentAttempt}/${MAX_SYNC_ATTEMPTS}): ${result.errorMessage}`,
    );

    // Throw so BullMQ schedules the exact custom backoff retry (1p, 5p, 15p)
    throw new Error(result.errorMessage || 'National prescription sync failed');
  }
}
