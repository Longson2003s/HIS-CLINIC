import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InvoiceStatus, InvoiceType, PaymentMethod, UserRole } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  Roles,
} from '../../common/decorators';
import { BillingService } from './billing.service';
import {
  ApproveVoidInvoiceDto,
  CreateInvoiceDto,
  CreateRetailOpticalSaleDto,
  CreateRetailSaleDto,
  RequestVoidInvoiceDto,
  VietQrWebhookDto,
} from './dto/billing.dto';

@ApiTags('Billing, Cashier & Pharmacy (Thu ngân / Nhà thuốc / VietQR)')
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.ADMIN)
  @Get('summary')
  @ApiOperation({
    summary: 'Tổng hợp doanh thu Thu ngân theo Ngày, Tháng, Năm (Viện phí + Nhà thuốc bán lẻ)',
  })
  @ApiQuery({ name: 'date', required: false, description: 'YYYY-MM-DD (mặc định hôm nay)' })
  getCashierSummary(@Query('date') date?: string) {
    return this.billingService.getCashierSummary(date);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.ADMIN)
  @Get('pending')
  @ApiOperation({ summary: 'Danh sách các đợt chờ thu tiền (Công khám, CLS, Thuốc, VietQR chờ)' })
  @ApiQuery({ name: 'date', required: false })
  getPending(@Query('date') date?: string) {
    return this.billingService.getPendingCharges(date);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.DOCTOR, UserRole.ADMIN)
  @Get('pharmacy/dispense-queue')
  @ApiOperation({ summary: '[NHÀ THUỐC] Danh sách đơn thuốc bác sĩ kê (chờ thu tiền / chờ phát thuốc)' })
  @ApiQuery({ name: 'date', required: false })
  getPharmacyDispenseQueue(@Query('date') date?: string) {
    return this.billingService.getPharmacyDispenseQueue(date);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.DOCTOR, UserRole.ADMIN)
  @Post('pharmacy/retail-sale')
  @ApiOperation({
    summary: '[NHÀ THUỐC] Kê đơn bán lẻ thu tiền (Tiền mặt / VietQR / Thẻ) & tự động trừ tồn kho',
  })
  createRetailSale(
    @Body() dto: CreateRetailSaleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.billingService.createRetailPharmacySale(dto, actor.id, ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.DOCTOR, UserRole.ADMIN)
  @Post('optical/retail-sale')
  @ApiOperation({
    summary: '[QUẦY KÍNH] Bán lẻ Tròng kính / Gọng kính / Phụ kiện & tự động trừ tồn kho',
  })
  createRetailOpticalSale(
    @Body() dto: CreateRetailOpticalSaleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.billingService.createRetailOpticalSale(dto, actor.id, ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.DOCTOR, UserRole.ADMIN)
  @Get('invoices')
  @ApiOperation({ summary: 'Lịch sử phiếu thu (lọc theo ngày / tháng / năm / bán lẻ / tìm kiếm)' })
  @ApiQuery({ name: 'period', required: false, enum: ['day', 'month', 'year', 'all'] })
  @ApiQuery({ name: 'date', required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'status', enum: InvoiceStatus, required: false })
  @ApiQuery({ name: 'invoiceType', enum: InvoiceType, required: false })
  @ApiQuery({ name: 'paymentMethod', enum: PaymentMethod, required: false })
  @ApiQuery({ name: 'isRetailPharmacy', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  listInvoices(
    @Query('period') period?: 'day' | 'month' | 'year' | 'all',
    @Query('date') date?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('status') status?: InvoiceStatus,
    @Query('invoiceType') invoiceType?: InvoiceType,
    @Query('paymentMethod') paymentMethod?: PaymentMethod,
    @Query('isRetailPharmacy') isRetailPharmacy?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.billingService.listInvoices({
      period,
      date,
      from,
      to,
      status,
      invoiceType,
      paymentMethod,
      isRetailPharmacy:
        isRetailPharmacy === undefined ? undefined : isRetailPharmacy === 'true',
      search,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.RECEPTIONIST, UserRole.DOCTOR, UserRole.ADMIN)
  @Get('invoices/:id')
  @ApiOperation({ summary: 'Chi tiết phiếu thu / hóa đơn bán lẻ để in phiếu' })
  getInvoiceDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.getInvoiceDetail(id);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.RECEPTIONIST, UserRole.ADMIN)
  @Post('invoices')
  @ApiOperation({
    summary:
      '[CASHIER/RECEPTIONIST(EXAM)/ADMIN] Lập phiếu thu tách đợt (Lễ tân chỉ được thu Công khám ban đầu)',
  })
  createInvoice(
    @Body() dto: CreateInvoiceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const actorRoles = actor.roles?.length ? actor.roles : [actor.role];
    return this.billingService.createInvoice(dto, actor.id, ip, actorRoles);
  }

  @Public()
  @Post('vietqr/webhook')
  @ApiOperation({ summary: '[WEBHOOK] Tự động đối soát thanh toán VietQR & bật is_paid = true' })
  vietQrWebhook(
    @Body() dto: VietQrWebhookDto,
    @Headers('x-vietqr-secret') secret: string | undefined,
    @Ip() ip: string,
  ) {
    return this.billingService.handleVietQrWebhook(dto, secret, ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.RECEPTIONIST, UserRole.ADMIN)
  @Post('invoices/:id/confirm-vietqr')
  @ApiOperation({
    summary:
      '[CASHIER/RECEPTIONIST(EXAM)/ADMIN] Xác nhận đối soát giao dịch VietQR thủ công',
  })
  confirmVietQr(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const actorRoles = actor.roles?.length ? actor.roles : [actor.role];
    return this.billingService.confirmVietQrManual(id, actor.id, ip, actorRoles);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.ADMIN)
  @Post('invoices/:id/request-void')
  @ApiOperation({ summary: '[CASHIER] Gửi yêu cầu hủy phiếu thu (chờ ADMIN duyệt)' })
  requestVoid(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestVoidInvoiceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.billingService.requestVoidInvoice(id, dto, actor.id, ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @Post('invoices/:id/approve-void')
  @ApiOperation({ summary: '[ADMIN ONLY] Duyệt hoặc từ chối yêu cầu hủy phiếu thu' })
  approveVoid(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveVoidInvoiceDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.billingService.approveVoidInvoice(id, dto, admin.id, ip);
  }
}
