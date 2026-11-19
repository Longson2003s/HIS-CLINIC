import { Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { NationalSyncStatus, UserRole } from '@prisma/client';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { ReportsService } from './reports.service';

@ApiTags('Reports, ICD-10 Analytics & National Sync Monitoring')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Roles(UserRole.ADMIN, UserRole.CASHIER)
  @Get('overview')
  @ApiOperation({ summary: 'KPI tổng quan: Doanh thu, lượt khám & tỷ lệ liên thông BYT' })
  @ApiQuery({ name: 'from', required: false, example: '2026-11-01' })
  @ApiQuery({ name: 'to', required: false, example: '2026-11-19' })
  getOverview(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getOverview(from, to);
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER)
  @Get('revenue')
  @ApiOperation({ summary: 'Báo cáo doanh thu theo ca thu ngân, dịch vụ & biểu đồ ngày' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  getRevenue(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getRevenueReport(from, to);
  }

  @Roles(UserRole.ADMIN, UserRole.DOCTOR, UserRole.CASHIER)
  @Get('icd10-morbidity')
  @ApiOperation({ summary: 'Thống kê top mặt bệnh ICD-10 (PostgreSQL JSONB Analytics)' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getIcd10Morbidity(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reportsService.getIcd10Morbidity(from, to, limit ? Number(limit) : 15);
  }

  @Roles(UserRole.ADMIN, UserRole.DOCTOR)
  @Get('national-sync-monitor')
  @ApiOperation({ summary: 'Giám sát trạng thái đẩy đơn thuốc quốc gia (donthuocquocgia.vn)' })
  @ApiQuery({ name: 'syncStatus', enum: NationalSyncStatus, required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getNationalSyncMonitor(
    @Query('syncStatus') syncStatus?: NationalSyncStatus,
    @Query('limit') limit?: string,
  ) {
    return this.reportsService.getNationalSyncMonitor({
      syncStatus,
      limit: limit ? Number(limit) : 60,
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('national-sync-monitor/retry-all-failed')
  @ApiOperation({ summary: '[ADMIN] Đẩy lại hàng loạt tất cả đơn thuốc đang ở trạng thái FAILED' })
  retryAllFailed(@CurrentUser() admin: AuthenticatedUser) {
    return this.reportsService.retryAllFailedPrescriptions(admin.id);
  }

  @Roles(UserRole.ADMIN)
  @Get('audit-logs')
  @ApiOperation({ summary: '[ADMIN] Nhật ký kiểm toán hệ thống (Audit Logs)' })
  @ApiQuery({ name: 'entityType', required: false })
  @ApiQuery({ name: 'action', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getAuditLogs(
    @Query('entityType') entityType?: string,
    @Query('action') action?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reportsService.getAuditLogs({
      entityType,
      action,
      limit: limit ? Number(limit) : 60,
    });
  }
}
