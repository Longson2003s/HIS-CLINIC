import { Controller, Get, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  NationalSyncStatus,
  ServiceCategory,
  ServiceOrderStatus,
  UserRole,
} from '@prisma/client';
import type { Response } from 'express';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { ReportsService } from './reports.service';

@ApiTags('Reports, Dashboard & Excel Export (Báo cáo & Xuất Excel)')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Roles(UserRole.ADMIN, UserRole.CASHIER, UserRole.DOCTOR)
  @Get('overview')
  @ApiOperation({ summary: 'Dashboard tổng quan: Doanh thu, lượt khám, chỉ định DV & liên thông BYT' })
  @ApiQuery({ name: 'from', required: false, example: '2026-11-01' })
  @ApiQuery({ name: 'to', required: false, example: '2026-11-19' })
  getOverview(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getOverview(from, to);
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER)
  @Get('revenue')
  @ApiOperation({ summary: 'Báo cáo doanh thu theo ca thu ngân, dịch vụ, bán lẻ & biểu đồ ngày' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  getRevenue(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getRevenueReport(from, to);
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER)
  @Get('export/revenue')
  @ApiOperation({ summary: 'Xuất file Excel (.xlsx) Báo cáo Doanh thu chi tiết' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async exportRevenue(
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { buffer, filename } = await this.reportsService.exportRevenueReportXlsx(from, to);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER, UserRole.DOCTOR)
  @Get('service-orders')
  @ApiOperation({ summary: 'Báo cáo chỉ định dịch vụ kỹ thuật (theo dịch vụ, bác sĩ & chi tiết)' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'category', enum: ServiceCategory, required: false })
  @ApiQuery({ name: 'status', enum: ServiceOrderStatus, required: false })
  getServiceOrders(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('category') category?: ServiceCategory,
    @Query('status') status?: ServiceOrderStatus,
  ) {
    return this.reportsService.getServiceOrdersReport({ from, to, category, status });
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER, UserRole.DOCTOR)
  @Get('export/service-orders')
  @ApiOperation({ summary: 'Xuất file Excel (.xlsx) Báo cáo Chỉ định Dịch vụ' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'category', enum: ServiceCategory, required: false })
  @ApiQuery({ name: 'status', enum: ServiceOrderStatus, required: false })
  async exportServiceOrders(
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('category') category?: ServiceCategory,
    @Query('status') status?: ServiceOrderStatus,
  ) {
    const { buffer, filename } = await this.reportsService.exportServiceOrdersReportXlsx({
      from,
      to,
      category,
      status,
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER, UserRole.DOCTOR)
  @Get('national-prescriptions')
  @ApiOperation({
    summary: 'Báo cáo lượt đơn thuốc đã đẩy lên Cổng Đơn thuốc Quốc gia (donthuocquocgia.vn)',
  })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'syncStatus', enum: NationalSyncStatus, required: false })
  getNationalPrescriptions(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('syncStatus') syncStatus?: NationalSyncStatus,
  ) {
    return this.reportsService.getNationalPrescriptionsReport({ from, to, syncStatus });
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER, UserRole.DOCTOR)
  @Get('export/national-prescriptions')
  @ApiOperation({
    summary: 'Xuất file Excel (.xlsx) Báo cáo Lượt Đơn thuốc đã đẩy lên Cổng Quốc gia',
  })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'syncStatus', enum: NationalSyncStatus, required: false })
  async exportNationalPrescriptions(
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('syncStatus') syncStatus?: NationalSyncStatus,
  ) {
    const { buffer, filename } = await this.reportsService.exportNationalPrescriptionsReportXlsx({
      from,
      to,
      syncStatus,
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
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
