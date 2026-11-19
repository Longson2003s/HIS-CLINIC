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
import { InvoiceStatus, InvoiceType, UserRole } from '@prisma/client';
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
  RequestVoidInvoiceDto,
  VietQrWebhookDto,
} from './dto/billing.dto';

@ApiTags('Billing & Cashier (Viện phí / VietQR)')
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.ADMIN)
  @Get('pending')
  @ApiOperation({ summary: 'Danh sách các đợt chờ thu tiền (Công khám, CLS, Thuốc, VietQR chờ)' })
  @ApiQuery({ name: 'date', required: false })
  getPending(@Query('date') date?: string) {
    return this.billingService.getPendingCharges(date);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.ADMIN)
  @Get('invoices')
  @ApiOperation({ summary: 'Danh sách phiếu thu viện phí' })
  @ApiQuery({ name: 'date', required: false })
  @ApiQuery({ name: 'status', enum: InvoiceStatus, required: false })
  @ApiQuery({ name: 'invoiceType', enum: InvoiceType, required: false })
  listInvoices(
    @Query('date') date?: string,
    @Query('status') status?: InvoiceStatus,
    @Query('invoiceType') invoiceType?: InvoiceType,
  ) {
    return this.billingService.listInvoices({ date, status, invoiceType });
  }

  @ApiBearerAuth()
  @Roles(UserRole.CASHIER, UserRole.ADMIN)
  @Post('invoices')
  @ApiOperation({
    summary: '[CASHIER/ADMIN] Lập phiếu thu tách đợt (Công khám / CLS / Thuốc) — Tiền mặt hoặc VietQR',
  })
  createInvoice(
    @Body() dto: CreateInvoiceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.billingService.createInvoice(dto, actor.id, ip);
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
  @Roles(UserRole.CASHIER, UserRole.ADMIN)
  @Post('invoices/:id/confirm-vietqr')
  @ApiOperation({ summary: '[CASHIER/ADMIN] Xác nhận đối soát giao dịch VietQR thủ công' })
  confirmVietQr(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.billingService.confirmVietQrManual(id, actor.id, ip);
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
