import { randomUUID } from 'crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Request, Response } from 'express';
import { AuthenticatedUser, CurrentUser, Public, Roles } from '../../common/decorators';
import { ReceptionQueueActionDto, RegisterReceptionTicketDto } from './dto/queue.dto';
import { QueueEventsService } from './queue-events.service';
import { QueueService } from './queue.service';

const TICKET_COOKIE_NAME = 'hq_ticket_id';
const DEVICE_COOKIE_NAME = 'hq_device_id';
const COOKIE_MAX_AGE_SECONDS = 86400;

function readCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function buildCookieString(name: string, value: string, maxAge = COOKIE_MAX_AGE_SECONDS): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}

@ApiTags('Queue & Calling System')
@Controller('queue')
export class QueueController {
  constructor(
    private readonly queueService: QueueService,
    private readonly queueEvents: QueueEventsService,
  ) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: '[PUBLIC] Snapshot hàng đợi Quầy tiếp nhận & Phòng khám bác sĩ' })
  getPublicQueue() {
    return this.queueService.getPublicSnapshot();
  }

  @Public()
  @Get('stream')
  @ApiOperation({ summary: '[PUBLIC] Luồng SSE đồng bộ realtime cho TV & Phiếu điện tử' })
  async streamQueue(@Req() req: Request, @Res() res: Response) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    let sub: { unsubscribe: () => void } | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (heartbeat) {
        clearInterval(heartbeat);
        heartbeat = null;
      }
      if (sub) {
        sub.unsubscribe();
        sub = null;
      }
      if (!res.writableEnded) {
        res.end();
      }
    };

    req.on('close', cleanup);
    res.on('close', cleanup);

    const sendSnapshot = async () => {
      if (closed || req.destroyed || res.writableEnded) return;
      try {
        const snapshot = await this.queueService.getPublicSnapshot();
        if (!closed && !req.destroyed && !res.writableEnded) {
          res.write(`data: ${JSON.stringify(snapshot)}\n\n`);
        }
      } catch {
        // Ignore transient query errors; next heartbeat/event will recover
      }
    };

    await sendSnapshot();

    if (closed || req.destroyed || res.writableEnded) {
      cleanup();
      return;
    }

    sub = this.queueEvents.changes$.subscribe(() => {
      void sendSnapshot();
    });

    heartbeat = setInterval(() => {
      if (!closed && !req.destroyed && !res.writableEnded) {
        res.write(': ping\n\n');
      } else {
        cleanup();
      }
    }, 15000);
  }

  @Public()
  @Post('reception/register')
  @ApiOperation({ summary: '[PUBLIC] Bệnh nhân tự lấy số thứ tự vào Quầy tiếp nhận (chống trùng theo thiết bị)' })
  async registerReceptionTicket(
    @Body() dto: RegisterReceptionTicketDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ticketId = dto.ticketId?.trim() || readCookie(req, TICKET_COOKIE_NAME);
    const deviceKey =
      dto.deviceId?.trim() || readCookie(req, DEVICE_COOKIE_NAME) || randomUUID();

    const ticket = await this.queueService.registerReceptionTicket({
      ticketId,
      deviceKey,
    });

    res.setHeader('Set-Cookie', [
      buildCookieString(TICKET_COOKIE_NAME, ticket.id),
      buildCookieString(DEVICE_COOKIE_NAME, deviceKey, 86400 * 30),
    ]);

    return ticket;
  }

  @Public()
  @Get('reception/my-ticket')
  @ApiOperation({ summary: '[PUBLIC] Kiểm tra phiếu đang chờ/đang gọi của thiết bị trong ngày hôm nay' })
  @ApiQuery({ name: 'id', required: false })
  @ApiQuery({ name: 'deviceId', required: false })
  async getMyReceptionTicket(
    @Query('id') queryId: unknown,
    @Query('deviceId') queryDeviceId: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (queryId !== undefined && typeof queryId !== 'string') {
      throw new BadRequestException('Tham số id không hợp lệ');
    }
    if (queryDeviceId !== undefined && typeof queryDeviceId !== 'string') {
      throw new BadRequestException('Tham số deviceId không hợp lệ');
    }

    const ticketId = queryId?.trim() || readCookie(req, TICKET_COOKIE_NAME);
    const deviceKey = queryDeviceId?.trim() || readCookie(req, DEVICE_COOKIE_NAME);

    const ticket = await this.queueService.findClientReceptionTicket({
      ticketId,
      deviceKey,
    });

    if (ticket) {
      const cookies = [buildCookieString(TICKET_COOKIE_NAME, ticket.id)];
      if (deviceKey) {
        cookies.push(buildCookieString(DEVICE_COOKIE_NAME, deviceKey, 86400 * 30));
      }
      res.setHeader('Set-Cookie', cookies);
    }

    return { ticket };
  }

  @Public()
  @Get('reception/ticket/:id')
  @ApiOperation({ summary: '[PUBLIC] Chi tiết phiếu số thứ tự trong ngày hôm nay' })
  getReceptionTicketById(@Param('id', ParseUUIDPipe) id: string) {
    return this.queueService.getReceptionTicketById(id);
  }

  @ApiBearerAuth()
  @Roles(UserRole.RECEPTIONIST, UserRole.ADMIN)
  @Post('reception/action')
  @ApiOperation({ summary: '[RECEPTIONIST/ADMIN] Điều khiển gọi số Quầy tiếp nhận (next/call/recall/skip/complete/reset)' })
  performReceptionAction(
    @Body() dto: ReceptionQueueActionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.queueService.performReceptionAction(dto, actor.id, ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post('rooms/visits/:id/call')
  @ApiOperation({ summary: '[DOCTOR/ADMIN] Gọi hoặc Gọi lại bệnh nhân vào phòng khám & phát loa TV' })
  callRoomVisit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.queueService.callVisit(id, actor.id, actor.doctorId);
  }

  @ApiBearerAuth()
  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post('rooms/:roomId/call-next')
  @ApiOperation({ summary: '[DOCTOR/ADMIN] Gọi bệnh nhân WAITING_FOR_DOCTOR tiếp theo của phòng khám & phát loa TV' })
  callNextInRoom(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.queueService.callNextInRoom(roomId, actor.id, actor.doctorId);
  }

  @Public()
  @Get('tts')
  @ApiOperation({ summary: '[PUBLIC] Proxy phát âm thanh tiếng Việt TTS cho TV phòng chờ' })
  @ApiQuery({ name: 'text', required: true })
  async getTtsAudio(@Query('text') text: unknown, @Res() res: Response) {
    const audioBuffer = await this.queueService.synthesizeVietnameseTts(text);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(audioBuffer);
  }
}
