import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReceptionTicketStatus, RoomType, VisitStatus } from '@prisma/client';
import { AuditLogService } from '../../common/services/audit-log.service';
import { getLocalDateOnly } from '../../common/utils/date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ReceptionQueueActionDto } from './dto/queue.dto';
import { QueueEventsService } from './queue-events.service';
import {
  PublicQueueSnapshot,
  PublicReceptionTicket,
  PublicRoomQueue,
  PublicRoomVisit,
} from './queue.types';

const DEFAULT_CLINIC_NAME = 'PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES';
const DEFAULT_CLINIC_SUBTITLE = 'Hệ thống cấp số thứ tự khám bệnh';
const TTS_MAX_LENGTH = 250;
const TTS_CACHE_LIMIT = 200;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class QueueService {
  private readonly ttsCache = new Map<string, Buffer>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly queueEvents: QueueEventsService,
  ) {}

  private toPublicReceptionTicket(ticket: {
    id: string;
    ticketNumber: string;
    status: ReceptionTicketStatus;
    createdAt: Date;
    calledAt: Date | null;
    announceToken: number;
  }): PublicReceptionTicket {
    return {
      id: ticket.id,
      stt: ticket.ticketNumber,
      status: ticket.status,
      createdAt: ticket.createdAt.toISOString(),
      calledAt: ticket.calledAt ? ticket.calledAt.toISOString() : null,
      announceToken: ticket.announceToken,
    };
  }

  private toPublicRoomVisit(visit: {
    id: string;
    queueNumber: number;
    status: VisitStatus;
    calledAt: Date | null;
    announceToken: number;
    patient: { fullName: string };
  }): PublicRoomVisit {
    return {
      id: visit.id,
      queueNumber: visit.queueNumber,
      stt: String(visit.queueNumber).padStart(2, '0'),
      patientName: visit.patient.fullName,
      status:
        visit.status === VisitStatus.IN_CONSULTATION
          ? 'IN_CONSULTATION'
          : 'WAITING_FOR_DOCTOR',
      calledAt: visit.calledAt ? visit.calledAt.toISOString() : null,
      announceToken: visit.announceToken,
    };
  }

  private async findActiveTicketToday(opts: {
    queueDate: Date;
    ticketId?: string | null;
    deviceKey?: string | null;
  }) {
    const activeStatuses = [ReceptionTicketStatus.WAITING, ReceptionTicketStatus.CALLING];
    const cleanTicketId = opts.ticketId?.trim();

    if (cleanTicketId && UUID_REGEX.test(cleanTicketId)) {
      const byId = await this.prisma.receptionTicket.findFirst({
        where: {
          id: cleanTicketId,
          queueDate: opts.queueDate,
          status: { in: activeStatuses },
        },
      });
      if (byId) return byId;
    }

    const cleanDeviceKey = opts.deviceKey?.trim();
    if (cleanDeviceKey) {
      const byDevice = await this.prisma.receptionTicket.findFirst({
        where: {
          deviceKey: cleanDeviceKey,
          queueDate: opts.queueDate,
          status: { in: activeStatuses },
        },
        orderBy: { sequenceNumber: 'desc' },
      });
      if (byDevice) return byDevice;
    }

    return null;
  }

  async getPublicSnapshot(): Promise<PublicQueueSnapshot> {
    const queueDate = getLocalDateOnly();

    const [clinicConfig, receptionTickets, rooms, visits] = await Promise.all([
      this.prisma.clinicConfig.findFirst({
        where: { isActive: true },
        select: { clinicName: true },
      }),
      this.prisma.receptionTicket.findMany({
        where: { queueDate },
        orderBy: { sequenceNumber: 'asc' },
      }),
      this.prisma.room.findMany({
        where: { roomType: RoomType.CONSULTATION, isActive: true },
        select: { id: true, code: true, name: true, department: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.visit.findMany({
        where: {
          queueDate,
          status: {
            in: [
              VisitStatus.WAITING_FOR_DOCTOR,
              VisitStatus.IN_CONSULTATION,
              VisitStatus.WAITING_FOR_CLS,
            ],
          },
        },
        select: {
          id: true,
          roomId: true,
          queueNumber: true,
          status: true,
          calledAt: true,
          startedAt: true,
          announceToken: true,
          patient: { select: { fullName: true } },
        },
        orderBy: { queueNumber: 'asc' },
      }),
    ]);

    const callingTickets = receptionTickets
      .filter((t) => t.status === ReceptionTicketStatus.CALLING)
      .sort((a, b) => (b.calledAt?.getTime() ?? 0) - (a.calledAt?.getTime() ?? 0));

    const waitingTickets = receptionTickets.filter(
      (t) => t.status === ReceptionTicketStatus.WAITING,
    );

    const recentTickets = receptionTickets
      .filter(
        (t) =>
          t.status === ReceptionTicketStatus.DONE || t.status === ReceptionTicketStatus.SKIPPED,
      )
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(0, 8);

    const doneCount = receptionTickets.filter(
      (t) => t.status === ReceptionTicketStatus.DONE,
    ).length;

    const roomQueues: PublicRoomQueue[] = rooms.map((room) => {
      const roomVisits = visits.filter((v) => v.roomId === room.id);
      const inConsultation = roomVisits
        .filter((v) => v.status === VisitStatus.IN_CONSULTATION)
        .sort((a, b) => {
          const bTime = b.calledAt?.getTime() ?? b.startedAt?.getTime() ?? 0;
          const aTime = a.calledAt?.getTime() ?? a.startedAt?.getTime() ?? 0;
          return bTime - aTime;
        });

      const waitingForDoctor = roomVisits.filter(
        (v) => v.status === VisitStatus.WAITING_FOR_DOCTOR,
      );
      const waitingClsCount = roomVisits.filter(
        (v) => v.status === VisitStatus.WAITING_FOR_CLS,
      ).length;

      return {
        room,
        calling: inConsultation[0] ? this.toPublicRoomVisit(inConsultation[0]) : null,
        waiting: waitingForDoctor.map((v) => this.toPublicRoomVisit(v)),
        waitingClsCount,
        counts: {
          waiting: waitingForDoctor.length,
          inConsultation: inConsultation.length,
          waitingCls: waitingClsCount,
        },
      };
    });

    return {
      date: queueDate.toISOString().slice(0, 10),
      clinic: {
        name: clinicConfig?.clinicName?.trim() || DEFAULT_CLINIC_NAME,
        subtitle: DEFAULT_CLINIC_SUBTITLE,
      },
      reception: {
        calling: callingTickets[0] ? this.toPublicReceptionTicket(callingTickets[0]) : null,
        waiting: waitingTickets.map((t) => this.toPublicReceptionTicket(t)),
        recent: recentTickets.map((t) => this.toPublicReceptionTicket(t)),
        counts: {
          waiting: waitingTickets.length,
          calling: callingTickets.length,
          done: doneCount,
        },
      },
      rooms: roomQueues,
    };
  }

  async findClientReceptionTicket(input: {
    ticketId?: string | null;
    deviceKey?: string | null;
  }): Promise<PublicReceptionTicket | null> {
    const queueDate = getLocalDateOnly();
    const active = await this.findActiveTicketToday({
      queueDate,
      ticketId: input.ticketId,
      deviceKey: input.deviceKey,
    });
    return active ? this.toPublicReceptionTicket(active) : null;
  }

  async getReceptionTicketById(id: string): Promise<PublicReceptionTicket> {
    const queueDate = getLocalDateOnly();
    const ticket = await this.prisma.receptionTicket.findFirst({
      where: { id, queueDate },
    });
    if (!ticket) {
      throw new NotFoundException('Không tìm thấy phiếu số thứ tự trong ngày hôm nay');
    }
    return this.toPublicReceptionTicket(ticket);
  }

  async registerReceptionTicket(input: {
    ticketId?: string | null;
    deviceKey?: string | null;
  }): Promise<PublicReceptionTicket> {
    const queueDate = getLocalDateOnly();
    const existing = await this.findActiveTicketToday({
      queueDate,
      ticketId: input.ticketId,
      deviceKey: input.deviceKey,
    });

    if (existing) {
      if (input.deviceKey && !existing.deviceKey) {
        const updated = await this.prisma.receptionTicket.update({
          where: { id: existing.id },
          data: { deviceKey: input.deviceKey.slice(0, 512) },
        });
        return this.toPublicReceptionTicket(updated);
      }
      return this.toPublicReceptionTicket(existing);
    }

    const cleanDeviceKey = input.deviceKey?.trim()?.slice(0, 512) || null;
    const activeStatuses = [ReceptionTicketStatus.WAITING, ReceptionTicketStatus.CALLING];

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const outcome = await this.prisma.$transaction(async (tx) => {
          if (cleanDeviceKey) {
            const activeInTx = await tx.receptionTicket.findFirst({
              where: {
                deviceKey: cleanDeviceKey,
                queueDate,
                status: { in: activeStatuses },
              },
              orderBy: { sequenceNumber: 'desc' },
            });
            if (activeInTx) {
              return { ticket: activeInTx, created: false };
            }
          }

          const agg = await tx.receptionTicket.aggregate({
            where: { queueDate },
            _max: { sequenceNumber: true },
          });
          const nextSeq = (agg._max.sequenceNumber ?? 0) + 1;
          const ticketNumber = String(nextSeq).padStart(3, '0');

          const created = await tx.receptionTicket.create({
            data: {
              queueDate,
              sequenceNumber: nextSeq,
              ticketNumber,
              status: ReceptionTicketStatus.WAITING,
              deviceKey: cleanDeviceKey,
            },
          });
          return { ticket: created, created: true };
        });

        if (outcome.created) {
          this.queueEvents.notifyChange();
        }
        return this.toPublicReceptionTicket(outcome.ticket);
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (code === 'P2002') {
          continue;
        }
        throw err;
      }
    }

    throw new ConflictException('Hệ thống đang cấp số đồng thời, vui lòng bấm lại');
  }

  async performReceptionAction(
    dto: ReceptionQueueActionDto,
    actorId: string,
    ipAddress?: string,
  ): Promise<{ ticket?: PublicReceptionTicket | null; ok?: boolean }> {
    const queueDate = getLocalDateOnly();

    if (dto.action === 'reset') {
      const deleted = await this.prisma.receptionTicket.deleteMany({
        where: { queueDate },
      });
      await this.auditLog.record({
        userId: actorId,
        action: 'RECEPTION_QUEUE_RESET',
        entityType: 'ReceptionTicket',
        entityId: queueDate.toISOString().slice(0, 10),
        newValues: { deletedCount: deleted.count },
        ipAddress,
      });
      this.queueEvents.notifyChange();
      return { ok: true };
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const now = new Date();

      switch (dto.action) {
        case 'next': {
          await tx.receptionTicket.updateMany({
            where: { queueDate, status: ReceptionTicketStatus.CALLING },
            data: { status: ReceptionTicketStatus.DONE },
          });

          const nextWaiting = await tx.receptionTicket.findFirst({
            where: { queueDate, status: ReceptionTicketStatus.WAITING },
            orderBy: { sequenceNumber: 'asc' },
          });
          if (!nextWaiting) return null;

          return tx.receptionTicket.update({
            where: { id: nextWaiting.id },
            data: {
              status: ReceptionTicketStatus.CALLING,
              calledAt: now,
              calledById: actorId,
              announceToken: { increment: 1 },
            },
          });
        }

        case 'call': {
          if (!dto.id) {
            throw new BadRequestException('Thiếu mã phiếu cần gọi');
          }
          const target = await tx.receptionTicket.findFirst({
            where: {
              id: dto.id,
              queueDate,
              status: {
                in: [
                  ReceptionTicketStatus.WAITING,
                  ReceptionTicketStatus.SKIPPED,
                  ReceptionTicketStatus.CALLING,
                ],
              },
            },
          });
          if (!target) {
            throw new NotFoundException('Không tìm thấy phiếu hợp lệ để gọi');
          }

          await tx.receptionTicket.updateMany({
            where: {
              queueDate,
              status: ReceptionTicketStatus.CALLING,
              id: { not: target.id },
            },
            data: { status: ReceptionTicketStatus.WAITING },
          });

          return tx.receptionTicket.update({
            where: { id: target.id },
            data: {
              status: ReceptionTicketStatus.CALLING,
              calledAt: now,
              calledById: actorId,
              announceToken: { increment: 1 },
            },
          });
        }

        case 'recall': {
          const target = dto.id
            ? await tx.receptionTicket.findFirst({
                where: {
                  id: dto.id,
                  queueDate,
                  status: {
                    in: [ReceptionTicketStatus.CALLING, ReceptionTicketStatus.WAITING],
                  },
                },
              })
            : await tx.receptionTicket.findFirst({
                where: { queueDate, status: ReceptionTicketStatus.CALLING },
                orderBy: { calledAt: 'desc' },
              });
          if (!target) return null;

          return tx.receptionTicket.update({
            where: { id: target.id },
            data: {
              status: ReceptionTicketStatus.CALLING,
              calledAt: now,
              calledById: actorId,
              announceToken: { increment: 1 },
            },
          });
        }

        case 'skip': {
          const current = await tx.receptionTicket.findFirst({
            where: { queueDate, status: ReceptionTicketStatus.CALLING },
            orderBy: { calledAt: 'desc' },
          });
          if (current) {
            await tx.receptionTicket.update({
              where: { id: current.id },
              data: { status: ReceptionTicketStatus.SKIPPED },
            });
          }

          const nextWaiting = await tx.receptionTicket.findFirst({
            where: { queueDate, status: ReceptionTicketStatus.WAITING },
            orderBy: { sequenceNumber: 'asc' },
          });
          if (!nextWaiting) return null;

          return tx.receptionTicket.update({
            where: { id: nextWaiting.id },
            data: {
              status: ReceptionTicketStatus.CALLING,
              calledAt: now,
              calledById: actorId,
              announceToken: { increment: 1 },
            },
          });
        }

        case 'complete': {
          const target = dto.id
            ? await tx.receptionTicket.findFirst({
                where: { id: dto.id, queueDate },
              })
            : await tx.receptionTicket.findFirst({
                where: { queueDate, status: ReceptionTicketStatus.CALLING },
                orderBy: { calledAt: 'desc' },
              });
          if (!target) return null;

          return tx.receptionTicket.update({
            where: { id: target.id },
            data: { status: ReceptionTicketStatus.DONE },
          });
        }

        default:
          throw new BadRequestException('Hành động không hợp lệ');
      }
    });

    this.queueEvents.notifyChange();
    return { ticket: result ? this.toPublicReceptionTicket(result) : null };
  }

  async callVisit(
    visitId: string,
    actorId: string,
    doctorId?: string | null,
  ): Promise<{ visit: PublicRoomVisit; room: PublicRoomQueue['room'] }> {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        patient: { select: { fullName: true } },
        room: { select: { id: true, code: true, name: true, department: true } },
      },
    });

    if (!visit) {
      throw new NotFoundException('Không tìm thấy lượt khám');
    }
    if (visit.status === VisitStatus.WAITING_PAYMENT_EXAM) {
      throw new ForbiddenException(
        'Bệnh nhân chưa thanh toán tiền công khám (WAITING_PAYMENT_EXAM). Vui lòng hướng dẫn qua quầy Thu ngân!',
      );
    }
    if (visit.status === VisitStatus.CANCELLED || visit.status === VisitStatus.COMPLETED) {
      throw new BadRequestException(
        `Không thể gọi loa cho lượt khám đã ở trạng thái ${visit.status}`,
      );
    }

    const now = new Date();
    const updated = await this.prisma.visit.update({
      where: { id: visitId },
      data: {
        status: VisitStatus.IN_CONSULTATION,
        doctorId: visit.doctorId ?? doctorId ?? null,
        startedAt: visit.startedAt ?? now,
        calledAt: now,
        announceToken: { increment: 1 },
      },
      include: {
        patient: { select: { fullName: true } },
        room: { select: { id: true, code: true, name: true, department: true } },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'VISIT_CALL_PATIENT',
      entityType: 'Visit',
      entityId: visitId,
      newValues: {
        roomCode: updated.room.code,
        queueNumber: updated.queueNumber,
        announceToken: updated.announceToken,
      },
    });

    this.queueEvents.notifyChange();

    return {
      visit: this.toPublicRoomVisit(updated),
      room: updated.room,
    };
  }

  async callNextInRoom(
    roomId: string,
    actorId: string,
    doctorId?: string | null,
  ): Promise<{ visit: PublicRoomVisit; room: PublicRoomQueue['room'] } | null> {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true, code: true, name: true, department: true, roomType: true, isActive: true },
    });
    if (!room || !room.isActive || room.roomType !== RoomType.CONSULTATION) {
      throw new NotFoundException('Phòng khám không tồn tại hoặc không hoạt động');
    }

    const queueDate = getLocalDateOnly();
    const nextWaiting = await this.prisma.visit.findFirst({
      where: {
        roomId: room.id,
        queueDate,
        status: VisitStatus.WAITING_FOR_DOCTOR,
      },
      orderBy: { queueNumber: 'asc' },
    });

    if (!nextWaiting) {
      return null;
    }

    return this.callVisit(nextWaiting.id, actorId, doctorId);
  }

  async synthesizeVietnameseTts(rawText: unknown): Promise<Buffer> {
    if (typeof rawText !== 'string') {
      throw new BadRequestException('Tham số text không hợp lệ');
    }
    const text = rawText.trim();
    if (!text) {
      throw new BadRequestException('Thiếu nội dung đọc loa');
    }
    if (text.length > TTS_MAX_LENGTH) {
      throw new BadRequestException(`Nội dung đọc loa tối đa ${TTS_MAX_LENGTH} ký tự`);
    }

    const cached = this.ttsCache.get(text);
    if (cached) {
      // Refresh LRU ordering
      this.ttsCache.delete(text);
      this.ttsCache.set(text, cached);
      return cached;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(text)}`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      });

      if (!response.ok) {
        throw new BadGatewayException(`TTS upstream trả mã lỗi ${response.status}`);
      }

      const contentType = response.headers?.get?.('content-type')?.toLowerCase() ?? '';
      if (
        contentType &&
        !contentType.startsWith('audio/') &&
        !contentType.startsWith('application/octet-stream')
      ) {
        throw new BadGatewayException(`TTS upstream trả định dạng không hợp lệ (${contentType})`);
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length === 0) {
        throw new BadGatewayException('TTS upstream trả dữ liệu âm thanh rỗng');
      }

      if (this.ttsCache.size >= TTS_CACHE_LIMIT) {
        const oldestKey = this.ttsCache.keys().next().value;
        if (oldestKey) this.ttsCache.delete(oldestKey);
      }
      this.ttsCache.set(text, buffer);
      return buffer;
    } catch (err) {
      if (err instanceof BadGatewayException || err instanceof BadRequestException) {
        throw err;
      }
      throw new BadGatewayException('Không thể kết nối dịch vụ đọc loa TTS');
    } finally {
      clearTimeout(timeout);
    }
  }
}
