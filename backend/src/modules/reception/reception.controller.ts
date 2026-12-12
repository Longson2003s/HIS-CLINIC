import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { UserRole, VisitStatus } from '@prisma/client';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { ReceptionService } from './reception.service';
import {
  CreatePatientDto,
  CreatePatientWithVisitDto,
  UpdatePatientDto,
} from './dto/patient.dto';
import { CancelVisitDto, CreateVisitDto, ReassignRoomDto } from './dto/visit.dto';

@ApiTags('Reception & Queue')
@ApiBearerAuth()
@Controller('reception')
export class ReceptionController {
  constructor(private readonly receptionService: ReceptionService) {}

  // --- Patients ---
  @Get('patients/search')
  @ApiOperation({ summary: 'Tra cứu nhanh bệnh nhân qua SĐT / CCCD / Mã BN / Họ tên (< 1s)' })
  @ApiQuery({ name: 'q', required: false, description: 'SĐT, CCCD, Mã BN hoặc Họ tên' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  searchPatients(@Query('q') q?: string, @Query('limit') limit?: string) {
    return this.receptionService.searchPatients(q, limit ? Number(limit) : 20);
  }

  @Get('patients/:id')
  @ApiOperation({ summary: 'Chi tiết hồ sơ bệnh nhân & lịch sử lượt khám' })
  getPatient(@Param('id', ParseUUIDPipe) id: string) {
    return this.receptionService.getPatientById(id);
  }

  @Roles(UserRole.RECEPTIONIST, UserRole.DOCTOR, UserRole.ADMIN)
  @Post('patients')
  @ApiOperation({ summary: '[RECEPTIONIST/DOCTOR/ADMIN] Tạo mới hồ sơ bệnh nhân' })
  createPatient(
    @Body() dto: CreatePatientDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.receptionService.createPatient(dto, actor.id, ip);
  }

  @Roles(UserRole.RECEPTIONIST, UserRole.DOCTOR, UserRole.ADMIN)
  @Post('patients/with-visit')
  @ApiOperation({
    summary:
      '[RECEPTIONIST/DOCTOR/ADMIN] Tạo bệnh nhân mới và tự động tạo lượt khám + cấp số thứ tự trong 1 giao dịch',
  })
  createPatientWithVisit(
    @Body() dto: CreatePatientWithVisitDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.receptionService.createPatientWithVisit(
      dto,
      { id: actor.id, doctorId: actor.doctorId },
      ip,
    );
  }

  @Roles(UserRole.RECEPTIONIST, UserRole.DOCTOR, UserRole.ADMIN)
  @Patch('patients/:id')
  @ApiOperation({ summary: 'Cập nhật hồ sơ bệnh nhân (dị ứng, cân nặng, người giám hộ...)' })
  updatePatient(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePatientDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.receptionService.updatePatient(id, dto, actor.id, ip);
  }

  // --- Visits & Queue ---
  @Roles(UserRole.RECEPTIONIST, UserRole.DOCTOR, UserRole.ADMIN)
  @Post('visits')
  @ApiOperation({
    summary:
      '[RECEPTIONIST/DOCTOR/ADMIN] Tạo lượt khám & phân luồng phòng (tự sinh STT và WAITING_PAYMENT_EXAM / WAITING_FOR_DOCTOR)',
  })
  createVisit(
    @Body() dto: CreateVisitDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.receptionService.createVisit(dto, actor.id, ip);
  }

  @Get('queue')
  @ApiOperation({ summary: 'Danh sách hàng đợi lượt khám theo ngày / phòng / trạng thái' })
  @ApiQuery({ name: 'date', required: false, example: '2026-11-19' })
  @ApiQuery({ name: 'roomId', required: false })
  @ApiQuery({ name: 'status', enum: VisitStatus, required: false })
  @ApiQuery({ name: 'search', required: false })
  getQueue(
    @Query('date') date?: string,
    @Query('roomId') roomId?: string,
    @Query('status') status?: VisitStatus,
    @Query('search') search?: string,
  ) {
    return this.receptionService.getQueue({ date, roomId, status, search });
  }

  @Get('queue/board')
  @ApiOperation({ summary: 'Bảng hiển thị hàng đợi theo từng phòng khám (Waiting Board)' })
  @ApiQuery({ name: 'date', required: false })
  getQueueBoard(@Query('date') date?: string) {
    return this.receptionService.getQueueBoard(date);
  }

  @Roles(UserRole.RECEPTIONIST, UserRole.ADMIN)
  @Patch('visits/:id/reassign-room')
  @ApiOperation({ summary: '[RECEPTIONIST/ADMIN] Chuyển lượt khám đang chờ sang phòng khám khác' })
  reassignRoom(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReassignRoomDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.receptionService.reassignRoom(id, dto, actor.id, ip);
  }

  @Roles(UserRole.RECEPTIONIST, UserRole.ADMIN)
  @Patch('visits/:id/cancel')
  @ApiOperation({ summary: '[RECEPTIONIST/ADMIN] Hủy lượt khám chưa hoàn tất' })
  cancelVisit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelVisitDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.receptionService.cancelVisit(id, dto, actor.id, ip);
  }
}
