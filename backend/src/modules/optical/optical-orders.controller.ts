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
import { OpticalOrderStatus, UserRole } from '@prisma/client';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { OpticalOrdersService } from './optical-orders.service';
import {
  CreateOpticalPrescriptionDto,
  UpdateOpticalOrderStatusDto,
  UpdateOpticalPrescriptionDto,
} from './dto/optical-prescription.dto';

@ApiTags('Optical Prescriptions & Orders (OP002_BYT)')
@ApiBearerAuth()
@Controller('optical/prescriptions')
export class OpticalOrdersController {
  constructor(private readonly opticalOrdersService: OpticalOrdersService) {}

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post()
  @ApiOperation({ summary: '[DOCTOR/ADMIN] Tạo Đơn kính mắt chuẩn OP002_BYT (có thể kèm Tròng/Gọng)' })
  create(
    @Body() dto: CreateOpticalPrescriptionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalOrdersService.createOpticalPrescription(
      dto,
      actor.id,
      actor.doctorId,
      ip,
    );
  }

  @Roles(UserRole.DOCTOR, UserRole.CASHIER, UserRole.ADMIN)
  @Get()
  @ApiOperation({ summary: 'Danh sách Đơn kính mắt (lọc trạng thái, thanh toán, ngày, BN)' })
  @ApiQuery({ name: 'date', required: false })
  @ApiQuery({ name: 'status', enum: OpticalOrderStatus, required: false })
  @ApiQuery({ name: 'isPaid', type: Boolean, required: false })
  @ApiQuery({ name: 'patientId', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  list(
    @Query('date') date?: string,
    @Query('status') status?: OpticalOrderStatus,
    @Query('isPaid') isPaid?: string,
    @Query('patientId') patientId?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.opticalOrdersService.listOpticalPrescriptions({
      date,
      status,
      isPaid: isPaid === undefined ? undefined : isPaid === 'true',
      patientId,
      search,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết Đơn kính & Phiếu đo khúc xạ phục vụ in chuẩn OP002_BYT' })
  getDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.opticalOrdersService.getOpticalPrescriptionDetail(id);
  }

  @Roles(UserRole.DOCTOR, UserRole.CASHIER, UserRole.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật thông số hoặc Tròng/Gọng của đơn kính chưa thanh toán' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOpticalPrescriptionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalOrdersService.updateOpticalPrescription(id, dto, actor.id, ip);
  }

  @Roles(UserRole.DOCTOR, UserRole.CASHIER, UserRole.ADMIN)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Chuyển trạng thái đơn kính (ORDERED / IN_LAB / READY / DELIVERED / CANCELLED)' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOpticalOrderStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalOrdersService.updateOrderStatus(id, dto, actor.id, ip);
  }
}
