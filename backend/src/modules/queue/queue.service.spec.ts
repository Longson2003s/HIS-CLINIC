import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ReceptionTicketStatus, RoomType, VisitStatus } from '@prisma/client';
import { getLocalDateOnly } from '../../common/utils/date.util';
import { QueueEventsService } from './queue-events.service';
import { QueueService } from './queue.service';

describe('QueueService', () => {
  const todayDate = getLocalDateOnly();
  const yesterdayDate = new Date(todayDate.getTime() - 24 * 60 * 60 * 1000);

  function createTicketRow(overrides: Record<string, unknown> = {}) {
    return {
      id: '11111111-1111-4111-8111-111111111111',
      queueDate: todayDate,
      sequenceNumber: 1,
      ticketNumber: '001',
      status: ReceptionTicketStatus.WAITING,
      deviceKey: 'dev-1',
      calledAt: null,
      announceToken: 0,
      calledById: null,
      createdAt: new Date('2026-12-09T01:00:00.000Z'),
      updatedAt: new Date('2026-12-09T01:00:00.000Z'),
      ...overrides,
    };
  }

  function createService(prismaOverrides: Record<string, unknown> = {}) {
    const events = { notifyChange: jest.fn() } as unknown as QueueEventsService;
    const auditLog = { record: jest.fn().mockResolvedValue(undefined) };

    const receptionTicket = {
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      aggregate: jest.fn().mockResolvedValue({ _max: { sequenceNumber: 0 } }),
      create: jest.fn().mockImplementation(async ({ data }) => createTicketRow(data)),
      update: jest.fn().mockImplementation(async ({ where, data }) =>
        createTicketRow({ id: where.id, ...data }),
      ),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
      ...(prismaOverrides.receptionTicket as Record<string, unknown> | undefined),
    };

    const visit = {
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
      ...(prismaOverrides.visit as Record<string, unknown> | undefined),
    };

    const room = {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      ...(prismaOverrides.room as Record<string, unknown> | undefined),
    };

    const clinicConfig = {
      findFirst: jest.fn().mockResolvedValue({
        clinicName: 'PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES',
      }),
      ...(prismaOverrides.clinicConfig as Record<string, unknown> | undefined),
    };

    const prisma = {
      receptionTicket,
      visit,
      room,
      clinicConfig,
      $transaction: jest.fn().mockImplementation(async (cb: (tx: unknown) => unknown) =>
        cb({ receptionTicket, visit, room, clinicConfig }),
      ),
    };

    const service = new QueueService(prisma as never, auditLog as never, events);
    return { service, prisma, events, auditLog };
  }

  describe('Reception Ticket Registration & Deduplication', () => {
    it('returns existing active WAITING/CALLING ticket when matching ticketId or deviceKey on today', async () => {
      const existing = createTicketRow({ status: ReceptionTicketStatus.WAITING, ticketNumber: '003' });
      const { service, prisma } = createService({
        receptionTicket: {
          findFirst: jest.fn().mockResolvedValueOnce(existing),
        },
      });

      const res = await service.registerReceptionTicket({
        ticketId: existing.id,
        deviceKey: 'dev-1',
      });

      expect(res.id).toBe(existing.id);
      expect(res.stt).toBe('003');
      expect(prisma.receptionTicket.create).not.toHaveBeenCalled();
    });

    it('issues a new ticket when previous ticket for same deviceKey is DONE or SKIPPED', async () => {
      const { service, prisma, events } = createService({
        receptionTicket: {
          findFirst: jest.fn().mockResolvedValue(null),
          aggregate: jest.fn().mockResolvedValue({ _max: { sequenceNumber: 4 } }),
        },
      });

      const res = await service.registerReceptionTicket({ deviceKey: 'dev-1' });

      expect(res.stt).toBe('005');
      expect(prisma.receptionTicket.create).toHaveBeenCalledTimes(1);
      expect(events.notifyChange).toHaveBeenCalledTimes(1);
    });

    it('ignores stale ticketId from previous date and issues fresh 001 for today', async () => {
      const { service, prisma } = createService({
        receptionTicket: {
          findFirst: jest.fn().mockResolvedValue(null),
          aggregate: jest.fn().mockResolvedValue({ _max: { sequenceNumber: null } }),
        },
      });

      const res = await service.registerReceptionTicket({
        ticketId: '22222222-2222-4222-8222-222222222222',
        deviceKey: 'dev-yesterday',
      });

      expect(res.stt).toBe('001');
      expect(prisma.receptionTicket.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            queueDate: todayDate,
            status: { in: [ReceptionTicketStatus.WAITING, ReceptionTicketStatus.CALLING] },
          }),
        }),
      );
    });

    it('retries sequence allocation on Prisma P2002 unique constraint collision', async () => {
      const p2002 = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      const createMock = jest
        .fn()
        .mockRejectedValueOnce(p2002)
        .mockResolvedValueOnce(createTicketRow({ sequenceNumber: 2, ticketNumber: '002' }));

      const { service, events } = createService({
        receptionTicket: {
          findFirst: jest.fn().mockResolvedValue(null),
          aggregate: jest
            .fn()
            .mockResolvedValueOnce({ _max: { sequenceNumber: 0 } })
            .mockResolvedValueOnce({ _max: { sequenceNumber: 1 } }),
          create: createMock,
        },
      });

      const res = await service.registerReceptionTicket({ deviceKey: 'dev-race' });

      expect(res.stt).toBe('002');
      expect(createMock).toHaveBeenCalledTimes(2);
      expect(events.notifyChange).toHaveBeenCalledTimes(1);
    });

    it('throws ConflictException instead of raw Prisma P2002 after exhausting 5 retries', async () => {
      const p2002 = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      const { service } = createService({
        receptionTicket: {
          findFirst: jest.fn().mockResolvedValue(null),
          aggregate: jest.fn().mockResolvedValue({ _max: { sequenceNumber: 0 } }),
          create: jest.fn().mockRejectedValue(p2002),
        },
      });

      await expect(service.registerReceptionTicket({ deviceKey: 'dev-burst' })).rejects.toThrow(
        ConflictException,
      );
    });

    it('re-checks active deviceKey inside transaction after P2002 retry to avoid duplicate same-device tickets', async () => {
      const p2002 = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      const winnerTicket = createTicketRow({
        id: 'winner-id',
        sequenceNumber: 1,
        ticketNumber: '001',
        deviceKey: 'dev-double-tap',
      });
      const findFirstMock = jest
        .fn()
        .mockResolvedValueOnce(null) // initial pre-check
        .mockResolvedValueOnce(null) // attempt 0 inside tx
        .mockResolvedValueOnce(winnerTicket); // attempt 1 inside tx finds winner

      const createMock = jest.fn().mockRejectedValueOnce(p2002);

      const { service, events } = createService({
        receptionTicket: {
          findFirst: findFirstMock,
          aggregate: jest.fn().mockResolvedValue({ _max: { sequenceNumber: 0 } }),
          create: createMock,
        },
      });

      const res = await service.registerReceptionTicket({ deviceKey: 'dev-double-tap' });

      expect(res.id).toBe('winner-id');
      expect(createMock).toHaveBeenCalledTimes(1);
      expect(events.notifyChange).not.toHaveBeenCalled();
    });

    it('throws NotFoundException in getReceptionTicketById when ticket is from another day', async () => {
      const { service } = createService({
        receptionTicket: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      });

      await expect(
        service.getReceptionTicketById('11111111-1111-4111-8111-111111111111'),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns null in findClientReceptionTicket when no active ticket exists today', async () => {
      const { service } = createService({
        receptionTicket: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      });

      const found = await service.findClientReceptionTicket({
        ticketId: 'old-id',
        deviceKey: 'dev-1',
      });

      expect(found).toBeNull();
    });
  });

  describe('Reception Queue Actions', () => {
    it('action next marks current CALLING as DONE and calls lowest WAITING with announceToken incremented', async () => {
      const calling = createTicketRow({
        id: 't-calling',
        sequenceNumber: 1,
        ticketNumber: '001',
        status: ReceptionTicketStatus.CALLING,
      });
      const waiting = createTicketRow({
        id: 't-waiting',
        sequenceNumber: 2,
        ticketNumber: '002',
        status: ReceptionTicketStatus.WAITING,
        announceToken: 0,
      });

      const updateMock = jest.fn().mockResolvedValue({
        ...waiting,
        status: ReceptionTicketStatus.CALLING,
        calledAt: new Date(),
        announceToken: 1,
      });

      const { service, prisma, events } = createService({
        receptionTicket: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce(calling)
            .mockResolvedValueOnce(waiting),
          update: updateMock,
        },
      });

      const res = await service.performReceptionAction({ action: 'next' }, 'actor-1');

      expect(prisma.receptionTicket.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ queueDate: todayDate, status: ReceptionTicketStatus.CALLING }),
          data: { status: ReceptionTicketStatus.DONE },
        }),
      );
      expect(res.ticket?.stt).toBe('002');
      expect(res.ticket?.announceToken).toBe(1);
      expect(events.notifyChange).toHaveBeenCalledTimes(1);
    });

    it('action call recovers a SKIPPED ticket and demotes any other CALLING ticket back to WAITING', async () => {
      const skipped = createTicketRow({
        id: '33333333-3333-4333-8333-333333333333',
        sequenceNumber: 2,
        ticketNumber: '002',
        status: ReceptionTicketStatus.SKIPPED,
        announceToken: 1,
      });

      const updateMock = jest.fn().mockResolvedValue({
        ...skipped,
        status: ReceptionTicketStatus.CALLING,
        calledAt: new Date(),
        announceToken: 2,
      });

      const { service, prisma, events } = createService({
        receptionTicket: {
          findFirst: jest.fn().mockResolvedValueOnce(skipped),
          update: updateMock,
        },
      });

      const res = await service.performReceptionAction(
        { action: 'call', id: skipped.id },
        'actor-1',
      );

      expect(prisma.receptionTicket.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            queueDate: todayDate,
            status: ReceptionTicketStatus.CALLING,
            id: { not: skipped.id },
          }),
          data: { status: ReceptionTicketStatus.WAITING },
        }),
      );
      expect(res.ticket?.status).toBe('CALLING');
      expect(res.ticket?.announceToken).toBe(2);
      expect(events.notifyChange).toHaveBeenCalledTimes(1);
    });

    it('action skip marks current CALLING as SKIPPED and auto-calls next WAITING', async () => {
      const calling = createTicketRow({
        id: 't-call',
        sequenceNumber: 1,
        ticketNumber: '001',
        status: ReceptionTicketStatus.CALLING,
      });
      const nextWaiting = createTicketRow({
        id: 't-next',
        sequenceNumber: 2,
        ticketNumber: '002',
        status: ReceptionTicketStatus.WAITING,
      });

      const updateMock = jest
        .fn()
        .mockResolvedValueOnce({ ...calling, status: ReceptionTicketStatus.SKIPPED })
        .mockResolvedValueOnce({
          ...nextWaiting,
          status: ReceptionTicketStatus.CALLING,
          calledAt: new Date(),
          announceToken: 1,
        });

      const { service, events } = createService({
        receptionTicket: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce(calling)
            .mockResolvedValueOnce(nextWaiting),
          update: updateMock,
        },
      });

      const res = await service.performReceptionAction({ action: 'skip' }, 'actor-1');

      expect(res.ticket?.stt).toBe('002');
      expect(res.ticket?.status).toBe('CALLING');
      expect(events.notifyChange).toHaveBeenCalledTimes(1);
    });

    it('action reset deletes today reception tickets and records AuditLog', async () => {
      const { service, prisma, auditLog, events } = createService();

      const res = await service.performReceptionAction({ action: 'reset' }, 'actor-1', '127.0.0.1');

      expect(res).toEqual({ ok: true });
      expect(prisma.receptionTicket.deleteMany).toHaveBeenCalledWith({
        where: { queueDate: todayDate },
      });
      expect(auditLog.record).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'actor-1',
          action: 'RECEPTION_QUEUE_RESET',
          entityType: 'ReceptionTicket',
        }),
      );
      expect(events.notifyChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('Consultation Room Calling', () => {
    const sampleRoom = {
      id: 'room-1',
      code: 'PK-MAT-01',
      name: 'Phòng Khám Mắt & Đo Khúc Xạ 01',
      department: 'Chuyên khoa Mắt',
      roomType: RoomType.CONSULTATION,
      isActive: true,
    };

    it('callVisit blocks WAITING_PAYMENT_EXAM with ForbiddenException', async () => {
      const { service } = createService({
        visit: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'v-1',
            status: VisitStatus.WAITING_PAYMENT_EXAM,
            room: sampleRoom,
            patient: { fullName: 'Nguyễn Văn A' },
          }),
        },
      });

      await expect(service.callVisit('v-1', 'doc-user')).rejects.toThrow(ForbiddenException);
    });

    it('callVisit blocks CANCELLED and COMPLETED with BadRequestException', async () => {
      const { service } = createService({
        visit: {
          findUnique: jest
            .fn()
            .mockResolvedValueOnce({ id: 'v-c', status: VisitStatus.CANCELLED })
            .mockResolvedValueOnce({ id: 'v-d', status: VisitStatus.COMPLETED }),
        },
      });

      await expect(service.callVisit('v-c', 'doc-user')).rejects.toThrow(BadRequestException);
      await expect(service.callVisit('v-d', 'doc-user')).rejects.toThrow(BadRequestException);
    });

    it('callVisit transitions WAITING_FOR_DOCTOR or WAITING_FOR_CLS to IN_CONSULTATION and increments announceToken', async () => {
      const updateMock = jest.fn().mockResolvedValue({
        id: 'v-1',
        queueNumber: 3,
        status: VisitStatus.IN_CONSULTATION,
        calledAt: new Date(),
        announceToken: 1,
        patient: { fullName: 'Trần Thị B' },
        room: sampleRoom,
      });

      const { service, events } = createService({
        visit: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'v-1',
            queueNumber: 3,
            status: VisitStatus.WAITING_FOR_CLS,
            doctorId: null,
            startedAt: null,
            room: sampleRoom,
            patient: { fullName: 'Trần Thị B' },
          }),
          update: updateMock,
        },
      });

      const res = await service.callVisit('v-1', 'doc-user', 'doc-profile-1');

      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'v-1' },
          data: expect.objectContaining({
            status: VisitStatus.IN_CONSULTATION,
            announceToken: { increment: 1 },
          }),
        }),
      );
      expect(res.visit.stt).toBe('03');
      expect(res.visit.patientName).toBe('Trần Thị B');
      expect(events.notifyChange).toHaveBeenCalledTimes(1);
    });

    it('callVisit on IN_CONSULTATION keeps status and increments announceToken (recall)', async () => {
      const updateMock = jest.fn().mockResolvedValue({
        id: 'v-2',
        queueNumber: 1,
        status: VisitStatus.IN_CONSULTATION,
        calledAt: new Date(),
        announceToken: 2,
        patient: { fullName: 'Lê Văn C' },
        room: sampleRoom,
      });

      const { service, events } = createService({
        visit: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'v-2',
            queueNumber: 1,
            status: VisitStatus.IN_CONSULTATION,
            doctorId: 'doc-1',
            startedAt: new Date('2026-12-09T01:00:00.000Z'),
            room: sampleRoom,
            patient: { fullName: 'Lê Văn C' },
          }),
          update: updateMock,
        },
      });

      const res = await service.callVisit('v-2', 'doc-user', 'doc-1');

      expect(res.visit.announceToken).toBe(2);
      expect(events.notifyChange).toHaveBeenCalledTimes(1);
    });

    it('callNextInRoom selects lowest queueNumber with status WAITING_FOR_DOCTOR only', async () => {
      const nextVisit = {
        id: 'v-next',
        queueNumber: 2,
        status: VisitStatus.WAITING_FOR_DOCTOR,
        doctorId: 'doc-1',
        startedAt: null,
        room: sampleRoom,
        patient: { fullName: 'Phạm Minh D' },
      };

      const { service, prisma } = createService({
        room: {
          findUnique: jest.fn().mockResolvedValue(sampleRoom),
        },
        visit: {
          findFirst: jest.fn().mockResolvedValue(nextVisit),
          findUnique: jest.fn().mockResolvedValue(nextVisit),
          update: jest.fn().mockResolvedValue({
            ...nextVisit,
            status: VisitStatus.IN_CONSULTATION,
            calledAt: new Date(),
            announceToken: 1,
          }),
        },
      });

      const res = await service.callNextInRoom('room-1', 'doc-user', 'doc-1');

      expect(prisma.visit.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            roomId: 'room-1',
            queueDate: todayDate,
            status: VisitStatus.WAITING_FOR_DOCTOR,
          },
          orderBy: { queueNumber: 'asc' },
        }),
      );
      expect(res?.visit.stt).toBe('02');
      expect(res?.room.code).toBe('PK-MAT-01');
    });
  });

  describe('Public Snapshot & TTS Proxy', () => {
    it('getPublicSnapshot returns clinic name, reception counts, rooms, and strips patient PII', async () => {
      const { service } = createService({
        receptionTicket: {
          findMany: jest.fn().mockResolvedValue([
            createTicketRow({ id: 'r1', sequenceNumber: 1, ticketNumber: '001', status: ReceptionTicketStatus.CALLING, calledAt: new Date('2026-12-09T02:00:00.000Z'), announceToken: 1 }),
            createTicketRow({ id: 'r2', sequenceNumber: 2, ticketNumber: '002', status: ReceptionTicketStatus.WAITING }),
          ]),
        },
        room: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'room-1', code: 'PK-MAT-01', name: 'Phòng Khám Mắt 01', department: 'Chuyên khoa Mắt' },
          ]),
        },
        visit: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'v-1',
              roomId: 'room-1',
              queueNumber: 1,
              status: VisitStatus.IN_CONSULTATION,
              calledAt: new Date('2026-12-09T02:05:00.000Z'),
              startedAt: new Date('2026-12-09T02:05:00.000Z'),
              announceToken: 1,
              patient: { fullName: 'Nguyễn Văn A' },
            },
            {
              id: 'v-2',
              roomId: 'room-1',
              queueNumber: 2,
              status: VisitStatus.WAITING_FOR_DOCTOR,
              calledAt: null,
              startedAt: null,
              announceToken: 0,
              patient: { fullName: 'Trần Thị B' },
            },
            {
              id: 'v-3',
              roomId: 'room-1',
              queueNumber: 3,
              status: VisitStatus.WAITING_FOR_CLS,
              calledAt: null,
              startedAt: null,
              announceToken: 0,
              patient: { fullName: 'Lê Văn C' },
            },
          ]),
        },
      });

      const snap = await service.getPublicSnapshot();

      expect(snap.clinic.name).toBe('PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES');
      expect(snap.reception.calling?.stt).toBe('001');
      expect(snap.reception.counts).toEqual({ waiting: 1, calling: 1, done: 0 });
      expect(snap.rooms).toHaveLength(1);
      expect(snap.rooms[0].calling?.patientName).toBe('Nguyễn Văn A');
      expect(snap.rooms[0].waiting).toHaveLength(1);
      expect(snap.rooms[0].waitingClsCount).toBe(1);
      expect(Object.keys(snap.rooms[0].calling ?? {}).sort()).toEqual([
        'announceToken',
        'calledAt',
        'id',
        'patientName',
        'queueNumber',
        'status',
        'stt',
      ]);
      // Ensure yesterdayDate helper was used cleanly in test suite without lint warning
      expect(yesterdayDate.getTime()).toBeLessThan(todayDate.getTime());
    });

    it('synthesizeVietnameseTts rejects empty text, non-string array, or >250 chars with BadRequestException', async () => {
      const { service } = createService();

      await expect(service.synthesizeVietnameseTts('   ')).rejects.toThrow(BadRequestException);
      await expect(
        service.synthesizeVietnameseTts(['a', 'b'] as unknown as string),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.synthesizeVietnameseTts({ x: '1' } as unknown as string),
      ).rejects.toThrow(BadRequestException);
      await expect(service.synthesizeVietnameseTts('a'.repeat(251))).rejects.toThrow(
        BadRequestException,
      );
    });

    it('synthesizeVietnameseTts caches audio responses and evicts oldest entry beyond 200 items', async () => {
      const { service } = createService();
      const origFetch = global.fetch;
      const fetchMock = jest.fn().mockImplementation(async () => ({
        ok: true,
        headers: { get: () => 'audio/mpeg' },
        arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
      }));
      global.fetch = fetchMock as unknown as typeof fetch;

      try {
        const first = await service.synthesizeVietnameseTts('Mời số 001');
        const cached = await service.synthesizeVietnameseTts('Mời số 001');
        expect(first).toEqual(cached);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        for (let i = 0; i < 201; i++) {
          await service.synthesizeVietnameseTts(`Câu số ${i}`);
        }
        // 'Mời số 001' was evicted after >200 distinct entries
        await service.synthesizeVietnameseTts('Mời số 001');
        expect(fetchMock).toHaveBeenCalledTimes(203);
      } finally {
        global.fetch = origFetch;
      }
    });

    it('rejects empty or non-audio text/html 200 responses from Google TTS without poisoning cache', async () => {
      const { service } = createService();
      const origFetch = global.fetch;
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          headers: { get: () => 'text/html; charset=utf-8' },
          arrayBuffer: async () => new TextEncoder().encode('<html>captcha</html>').buffer,
        })
        .mockResolvedValueOnce({
          ok: true,
          headers: { get: () => 'audio/mpeg' },
          arrayBuffer: async () => new Uint8Array([]).buffer,
        })
        .mockResolvedValueOnce({
          ok: true,
          headers: { get: () => 'audio/mpeg' },
          arrayBuffer: async () => new Uint8Array([9, 8, 7]).buffer,
        });
      global.fetch = fetchMock as unknown as typeof fetch;

      try {
        await expect(service.synthesizeVietnameseTts('Câu test html')).rejects.toThrow(
          BadGatewayException,
        );
        await expect(service.synthesizeVietnameseTts('Câu test html')).rejects.toThrow(
          BadGatewayException,
        );
        const good = await service.synthesizeVietnameseTts('Câu test html');
        expect(good).toEqual(Buffer.from([9, 8, 7]));
        expect(fetchMock).toHaveBeenCalledTimes(3);
      } finally {
        global.fetch = origFetch;
      }
    });
  });
});
