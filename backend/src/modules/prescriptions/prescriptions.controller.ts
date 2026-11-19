import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { NationalSyncStatus, UserRole } from '@prisma/client';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { PrescriptionsService } from './prescriptions.service';
import {
  CancelAndRecreatePrescriptionDto,
  CancelPrescriptionDto,
  CreatePrescriptionDto,
} from './dto/prescription.dto';

@ApiTags('Prescriptions & National Gateway (donthuocquocgia.vn)')
@ApiBearerAuth()
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post()
  @ApiOperation({
    summary:
      '[DOCTOR] Hoàn tất khám & Kê đơn (Pre-validation ICD-10 / Mã dược QG / <72 tháng -> Sinh mã 14 ký tự -> Đẩy BullMQ)',
  })
  create(
    @Body() dto: CreatePrescriptionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.prescriptionsService.createPrescription(dto, user.id, user.doctorId, ip);
  }

  @Get('national-sync/overview')
  @Roles(UserRole.ADMIN, UserRole.DOCTOR)
  @ApiOperation({
    summary:
      '[ADMIN/DOCTOR] Tổng quan & kiểm tra chuẩn mã BYT toàn bộ đơn thuốc quốc gia (donthuocquocgia.vn)',
  })
  @ApiQuery({ name: 'syncStatus', enum: NationalSyncStatus, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  getNationalSyncOverview(
    @Query('syncStatus') syncStatus?: NationalSyncStatus,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.prescriptionsService.getNationalSyncOverview({
      syncStatus,
      search,
      limit: limit ? Number(limit) : 100,
    });
  }

  @Post('national-sync/sync-all')
  @Roles(UserRole.ADMIN, UserRole.DOCTOR)
  @ApiOperation({
    summary:
      '[ADMIN/DOCTOR] Liên thông tất cả đơn thuốc quốc gia đạt chuẩn mã Bộ Y tế lên donthuocquocgia.vn',
  })
  syncAllNationalPrescriptions(
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.prescriptionsService.syncAllEligiblePrescriptions(user.id, ip);
  }

  @Post('national-sync/standardize-codes')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      '[ADMIN] Chuẩn hóa 5 ký tự đầu mã đơn thuốc (14 ký tự) theo Mã CSKCB hiện tại & đẩy lại cổng BYT',
  })
  standardizeMismatchedCskcbCodes(
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.prescriptionsService.standardizeMismatchedCskcbCodes(user.id, ip);
  }

  @Get('sync-logs')
  @Roles(UserRole.ADMIN, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Danh sách log đồng bộ Cổng đơn thuốc quốc gia (national_sync_logs)' })
  @ApiQuery({ name: 'syncStatus', enum: NationalSyncStatus, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  listSyncLogs(
    @Query('syncStatus') syncStatus?: NationalSyncStatus,
    @Query('limit') limit?: string,
  ) {
    return this.prescriptionsService.listSyncLogs({
      syncStatus,
      limit: limit ? Number(limit) : 50,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết đơn thuốc kèm Mã đơn quốc gia 14 ký tự (QR) & lịch sử sync' })
  getDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.prescriptionsService.getPrescriptionDetail(id);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post(':id/cancel')
  @ApiOperation({
    summary: '[DOCTOR] Hủy đơn thuốc (gọi API Hủy trên donthuocquocgia.vn nếu đã SUCCESS)',
  })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelPrescriptionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.prescriptionsService.cancelPrescription(id, dto, user.id, ip);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post(':id/cancel-and-recreate')
  @ApiOperation({
    summary:
      '[DOCTOR] Sửa đơn đã liên thông: Hủy đơn cũ trên cổng BYT -> Log CANCELLED -> Sinh mã 14 ký tự mới -> Đẩy đơn mới',
  })
  cancelAndRecreate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelAndRecreatePrescriptionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.prescriptionsService.cancelAndRecreate(id, dto, user.id, user.doctorId, ip);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post(':id/retry-sync')
  @ApiOperation({ summary: '[DOCTOR/ADMIN] Đẩy lại (Retry) đơn thuốc FAILED lên donthuocquocgia.vn' })
  retrySync(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.prescriptionsService.retrySync(id, user.id);
  }

  @Roles(UserRole.CASHIER, UserRole.ADMIN)
  @Post(':id/dispense')
  @ApiOperation({ summary: '[CASHIER/PHARMACY] Xác nhận phát thuốc & trừ tồn kho (yêu cầu is_paid = true)' })
  dispense(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.prescriptionsService.dispensePrescription(id, user.id, ip);
  }
}
