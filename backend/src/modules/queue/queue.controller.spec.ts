import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { UserRole, VisitStatus } from '@prisma/client';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../../common/decorators';
import { ConsultationService } from '../consultation/consultation.service';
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
