import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ServiceOrderStatus, UserRole } from '@prisma/client';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { ConsultationService } from './consultation.service';
import {
  CreateServiceOrdersDto,
  SaveClinicalDto,
  SubmitClsResultDto,
} from './dto/consultation.dto';

@ApiTags('Doctor Consultation & CLS')
@ApiBearerAuth()
@Controller('consultation')
export class ConsultationController {
  constructor(private readonly consultationService: ConsultationService) {}

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Get('queue')
  @ApiOperation({ summary: '[DOCTOR/ADMIN] Danh sách hàng đợi phòng khám của bác sĩ' })
  @ApiQuery({ name: 'date', required: false })
  @ApiQuery({ name: 'roomId', required: false })
  getDoctorQueue(
    @CurrentUser() user: AuthenticatedUser,
    @Query('date') date?: string,
    @Query('roomId') roomId?: string,
  ) {
    return this.consultationService.getDoctorQueue({
      date,
      roomId,
      doctorId: user.doctorId,
    });
  }

  @Get('visits/:id')
  @ApiOperation({ summary: 'Chi tiết phiếu khám mắt, đo khúc xạ OP002_BYT, sinh hiệu, CLS & đơn kính' })
  getVisitDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.consultationService.getVisitDetail(id);
  }

  @Roles(UserRole.DOCTOR, UserRole.CASHIER, UserRole.ADMIN)
  @Get('patients/:patientId/eye-history')
  @ApiOperation({ summary: 'Tra cứu bệnh án mắt: lịch sử đo thị lực, khúc xạ, nhãn áp & đơn kính' })
  getPatientEyeHistory(@Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.consultationService.getPatientEyeHistory(patientId);
  }

  @Roles(UserRole.DOCTOR, UserRole.CASHIER, UserRole.ADMIN)
  @Get('patients/:patientId/clinical-history')
  @ApiOperation({
    summary: 'Tra cứu bệnh án & diễn tiến Nội Tim Mạch: sinh hiệu, khám tim mạch, CLS & đơn thuốc chi tiết',
  })
  getPatientClinicalHistory(@Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.consultationService.getPatientClinicalHistory(patientId);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post('visits/:id/start')
  @ApiOperation({
    summary: '[DOCTOR] Gọi bệnh nhân vào khám (IN_CONSULTATION) — chặn nếu đang WAITING_PAYMENT_EXAM',
  })
  startConsultation(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consultationService.startConsultation(id, user.id, user.doctorId);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Patch('visits/:id/clinical')
  @ApiOperation({ summary: '[DOCTOR] Lưu sinh hiệu (JSONB), bệnh sử, chẩn đoán & mã ICD-10' })
  saveClinical(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveClinicalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consultationService.saveClinicalNotes(id, dto, user.id);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post('visits/:id/service-orders')
  @ApiOperation({ summary: '[DOCTOR] Tạo chỉ định CLS -> chuyển lượt khám sang WAITING_FOR_CLS' })
  createClsOrders(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateServiceOrdersDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consultationService.createClsOrders(id, dto, user.id);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Delete('service-orders/:orderId')
  @ApiOperation({ summary: '[DOCTOR] Hủy chỉ định CLS chưa thanh toán' })
  cancelServiceOrder(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consultationService.cancelServiceOrder(orderId, user.id);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post('visits/:id/complete')
  @ApiOperation({ summary: '[DOCTOR] Hoàn tất lượt khám (COMPLETED) không cần kê đơn' })
  completeVisit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consultationService.completeVisit(id, user.id);
  }

  // --- CLS Room Endpoints ---
  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Get('cls/orders')
  @ApiOperation({ summary: '[CLS] Danh sách chỉ định CLS trong ngày (hiển thị trạng thái is_paid)' })
  @ApiQuery({ name: 'date', required: false })
  @ApiQuery({ name: 'roomId', required: false })
  @ApiQuery({ name: 'status', enum: ServiceOrderStatus, required: false })
  @ApiQuery({ name: 'onlyPaid', type: Boolean, required: false })
  listClsOrders(
    @Query('date') date?: string,
    @Query('roomId') roomId?: string,
    @Query('status') status?: ServiceOrderStatus,
    @Query('onlyPaid') onlyPaid?: string,
  ) {
    return this.consultationService.listClsOrders({
      date,
      roomId,
      status,
      onlyPaid: onlyPaid === 'true',
    });
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Patch('cls/orders/:id/start')
  @ApiOperation({ summary: '[CLS] Bắt đầu thực hiện CLS (cho phép thực hiện trước, thu gộp sau tại Thu ngân)' })
  startClsOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consultationService.startClsOrder(id, user.id);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post('cls/orders/:id/result')
  @ApiOperation({ summary: '[CLS] Trả kết quả CLS về màn hình bác sĩ (hỗ trợ thu tổng sau tại Thu ngân)' })
  submitClsResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitClsResultDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consultationService.submitClsResult(id, dto, user.id);
  }
}
