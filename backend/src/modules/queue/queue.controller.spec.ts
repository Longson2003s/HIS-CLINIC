import { EventEmitter } from 'events';
import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole, VisitStatus } from '@prisma/client';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../../common/decorators';
import { ConsultationService } from '../consultation/consultation.service';
import { PrescriptionsService } from '../prescriptions/prescriptions.service';
import { QueueEventsService } from './queue-events.service';
import { QueueController } from './queue.controller';

describe('QueueController RBAC & Public Metadata', () => {
  const reflector = new Reflector();

  it('marks public display, self-registration, ticket lookup, SSE, and TTS routes as @Public()', () => {
    const publicMethods: Array<keyof QueueController> = [
      'getPublicQueue',
      'streamQueue',
      'registerReceptionTicket',
      'getMyReceptionTicket',
      'getReceptionTicketById',
      'getTtsAudio',
    ];

    for (const method of publicMethods) {
      const isPublic = reflector.get<boolean>(IS_PUBLIC_KEY, QueueController.prototype[method]);
      expect(isPublic).toBe(true);
    }
  });

  it('enforces RECEPTIONIST/ADMIN roles on reception actions and DOCTOR/ADMIN roles on room calling', () => {
    const receptionRoles = reflector.get<UserRole[]>(
      ROLES_KEY,
      QueueController.prototype.performReceptionAction,
    );
    expect(receptionRoles).toEqual([UserRole.RECEPTIONIST, UserRole.ADMIN]);

    const callVisitRoles = reflector.get<UserRole[]>(
      ROLES_KEY,
      QueueController.prototype.callRoomVisit,
    );
    expect(callVisitRoles).toEqual([UserRole.DOCTOR, UserRole.ADMIN]);

    const callNextRoles = reflector.get<UserRole[]>(
      ROLES_KEY,
      QueueController.prototype.callNextInRoom,
    );
    expect(callNextRoles).toEqual([UserRole.DOCTOR, UserRole.ADMIN]);
  });
});

describe('ConsultationService.startConsultation announce hook', () => {
  function buildConsultationService(visitRow: Record<string, unknown>) {
    const updateMock = jest.fn().mockResolvedValue(visitRow);
    const prisma = {
      visit: {
        findUnique: jest.fn().mockResolvedValue(visitRow),
        update: updateMock,
      },
      clinicConfig: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    const auditLog = { record: jest.fn().mockResolvedValue(undefined) };
    const queueEvents = { notifyChange: jest.fn() } as unknown as QueueEventsService;

    const service = new ConsultationService(prisma as never, auditLog as never, queueEvents);
    jest.spyOn(service, 'getVisitDetail').mockResolvedValue(visitRow as never);
    return { service, updateMock, queueEvents };
  }

  it('increments announceToken and notifies SSE when transitioning from WAITING_FOR_DOCTOR to IN_CONSULTATION', async () => {
    const { service, updateMock, queueEvents } = buildConsultationService({
      id: 'visit-1',
      status: VisitStatus.WAITING_FOR_DOCTOR,
      doctorId: null,
      startedAt: null,
    });

    await service.startConsultation('visit-1', 'user-1', 'doc-1');

    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'visit-1' },
        data: expect.objectContaining({
          status: VisitStatus.IN_CONSULTATION,
          calledAt: expect.any(Date),
          announceToken: { increment: 1 },
        }),
      }),
    );
    expect(queueEvents.notifyChange).toHaveBeenCalledTimes(1);
  });

  it('does NOT increment announceToken when re-opening a visit already IN_CONSULTATION', async () => {
    const { service, updateMock, queueEvents } = buildConsultationService({
      id: 'visit-2',
      status: VisitStatus.IN_CONSULTATION,
      doctorId: 'doc-1',
      startedAt: new Date('2026-12-09T01:00:00.000Z'),
    });

    await service.startConsultation('visit-2', 'user-1', 'doc-1');

    const updateArgs = updateMock.mock.calls[0][0].data as Record<string, unknown>;
    expect(updateArgs.announceToken).toBeUndefined();
    expect(updateArgs.calledAt).toBeUndefined();
    expect(queueEvents.notifyChange).not.toHaveBeenCalled();
  });
});

describe('QueueController.streamQueue disconnect cleanup & PrescriptionsService hook', () => {
  it('does not leak SSE subscription or heartbeat timer if client disconnects during initial getPublicSnapshot', async () => {
    let resolveSnapshot!: (val: unknown) => void;
    const snapshotPromise = new Promise((resolve) => {
      resolveSnapshot = resolve;
    });

    const queueService = {
      getPublicSnapshot: jest.fn().mockReturnValue(snapshotPromise),
    };
    const subscribeMock = jest.fn().mockReturnValue({ unsubscribe: jest.fn() });
    const queueEvents = {
      changes$: { subscribe: subscribeMock },
    };

    const controller = new QueueController(queueService as never, queueEvents as never);

    const req = Object.assign(new EventEmitter(), { destroyed: false });
    const res = Object.assign(new EventEmitter(), {
      writableEnded: false,
      setHeader: jest.fn(),
      flushHeaders: jest.fn(),
      write: jest.fn(),
      end: jest.fn(),
    });

    const streamPromise = controller.streamQueue(req as never, res as never);
    // Client aborts BEFORE initial snapshot resolves
    req.destroyed = true;
    req.emit('close');
    resolveSnapshot({ date: '2026-12-09' });
    await streamPromise;

    expect(subscribeMock).not.toHaveBeenCalled();
    expect(res.write).not.toHaveBeenCalled();
  });

  it('rejects duplicate/array query params on getMyReceptionTicket with BadRequestException instead of TypeError', async () => {
    const queueService = {
      findClientReceptionTicket: jest.fn(),
    };
    const controller = new QueueController(queueService as never, {} as never);
    const req = { headers: {} };
    const res = { setHeader: jest.fn() };

    await expect(
      controller.getMyReceptionTicket(
        ['id-1', 'id-2'] as unknown as string,
        undefined,
        req as never,
        res as never,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      controller.getMyReceptionTicket(
        undefined,
        ['dev-1', 'dev-2'] as unknown as string,
        req as never,
        res as never,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('PrescriptionsService accepts QueueEventsService and notifies when visit completes via prescription', async () => {
    const queueEvents = { notifyChange: jest.fn() } as unknown as QueueEventsService;
    const prisma = {
      $transaction: jest.fn().mockResolvedValue({
        prescription: {
          id: 'rx-1',
          nationalPrescriptionCode: '79EYE1234567-c',
          items: [],
          doctor: { id: 'doc-1', fullName: 'BS A', maLienThongBacSi: 'BS01' },
        },
        syncLog: { id: 'log-1' },
      }),
    };
    const auditLog = { record: jest.fn().mockResolvedValue(undefined) };
    const nationalSyncService = { enqueuePrescriptionSync: jest.fn().mockResolvedValue('job-1') };
    const gatewayClient = { buildSubmitPayload: jest.fn().mockReturnValue({ ok: true }) };

    const service = new PrescriptionsService(
      prisma as never,
      auditLog as never,
      nationalSyncService as never,
      gatewayClient as never,
      queueEvents,
    );

    jest.spyOn(service as never, 'validateAndPreparePrescription' as never).mockResolvedValue({
      visit: {
        id: 'visit-1',
        patientId: 'pat-1',
        patient: { id: 'pat-1', patientCode: 'BN01', fullName: 'BN A' },
        doctorAdvice: null,
        followUpDate: null,
      },
      doctor: { id: 'doc-1', fullName: 'BS A', maLienThongBacSi: 'BS01' },
      clinicConfig: { maCskcb: '79EYE', clinicName: 'ClinicEyes' },
      prescriptionType: 'c',
      nationalPrescriptionCode: '79EYE1234567-c',
      normalizedIcd10: [{ code: 'H52.1', name: 'Cận thị', is_primary: true }],
      resolvedGuardian: null,
      resolvedWeight: null,
      preparedItems: [],
    } as never);

    await service.createPrescription(
      { visitId: 'visit-1', icd10Codes: [{ code: 'H52.1', name: 'Cận thị', is_primary: true }], items: [] } as never,
      'user-1',
      'doc-1',
    );

    expect(queueEvents.notifyChange).toHaveBeenCalledTimes(1);
  });
});
