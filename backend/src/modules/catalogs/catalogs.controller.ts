import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { DrugType, RoomType, ServiceCategory, UserRole } from '@prisma/client';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { CatalogsService } from './catalogs.service';
import { UpsertClinicConfigDto } from './dto/clinic-config.dto';
import { CreateRoomDto, UpdateRoomDto } from './dto/room.dto';
import { CreateDoctorDto, UpdateDoctorDto } from './dto/doctor.dto';
import { CreateServiceDto, UpdateServiceDto } from './dto/service.dto';
import { CreateMedicineDto, UpdateMedicineDto } from './dto/medicine.dto';
import { BulkImportIcd10Dto, CreateIcd10Dto, UpdateIcd10Dto } from './dto/icd10.dto';

@ApiTags('Catalogs & Clinic Config')
@ApiBearerAuth()
@Controller('catalogs')
export class CatalogsController {
  constructor(private readonly catalogsService: CatalogsService) {}

  // --- Clinic Config ---
  @Get('clinic-config')
  @ApiOperation({ summary: 'Lấy cấu hình phòng khám & liên thông CSKCB (ẩn token)' })
  getClinicConfig() {
    return this.catalogsService.getClinicConfig();
  }

  @Roles(UserRole.ADMIN)
  @Put('clinic-config')
  @ApiOperation({ summary: '[ADMIN] Cập nhật cấu hình CSKCB, VietQR & mã hóa clinic_token' })
  upsertClinicConfig(
    @Body() dto: UpsertClinicConfigDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.upsertClinicConfig(dto, actor.id, ip);
  }

  // --- Rooms ---
  @Get('rooms')
  @ApiOperation({ summary: 'Danh sách phòng khám & phòng chức năng CLS' })
  @ApiQuery({ name: 'roomType', enum: RoomType, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  listRooms(@Query('roomType') roomType?: RoomType, @Query('isActive') isActive?: string) {
    return this.catalogsService.listRooms({
      roomType,
      isActive: isActive === undefined ? undefined : isActive === 'true',
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('rooms')
  @ApiOperation({ summary: '[ADMIN] Tạo mới phòng khám / phòng CLS' })
  createRoom(
    @Body() dto: CreateRoomDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.createRoom(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Patch('rooms/:id')
  @ApiOperation({ summary: '[ADMIN] Cập nhật phòng khám / phòng CLS' })
  updateRoom(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoomDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.updateRoom(id, dto, actor.id, ip);
  }

  // --- Doctors ---
  @Get('doctors')
  @ApiOperation({ summary: 'Danh sách bác sĩ (ẩn doctor_token)' })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  listDoctors(@Query('isActive') isActive?: string, @Query('search') search?: string) {
    return this.catalogsService.listDoctors({
      isActive: isActive === undefined ? undefined : isActive === 'true',
      search,
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('doctors')
  @ApiOperation({ summary: '[ADMIN] Thêm bác sĩ & mã hóa doctor_token liên thông BYT' })
  createDoctor(
    @Body() dto: CreateDoctorDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.createDoctor(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Patch('doctors/:id')
  @ApiOperation({ summary: '[ADMIN] Cập nhật thông tin bác sĩ' })
  updateDoctor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDoctorDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.updateDoctor(id, dto, actor.id, ip);
  }

  // --- Services ---
  @Get('services')
  @ApiOperation({ summary: 'Danh mục dịch vụ kỹ thuật (Công khám, Xét nghiệm, CĐHA)' })
  @ApiQuery({ name: 'category', enum: ServiceCategory, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  listServices(
    @Query('category') category?: ServiceCategory,
    @Query('isActive') isActive?: string,
    @Query('search') search?: string,
  ) {
    return this.catalogsService.listServices({
      category,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      search,
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('services')
  @ApiOperation({ summary: '[ADMIN] Thêm dịch vụ kỹ thuật mới' })
  createService(
    @Body() dto: CreateServiceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.createService(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Patch('services/:id')
  @ApiOperation({ summary: '[ADMIN] Cập nhật dịch vụ kỹ thuật & đơn giá' })
  updateService(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.updateService(id, dto, actor.id, ip);
  }

  // --- Medicines ---
  @Get('medicines')
  @ApiOperation({ summary: 'Danh mục thuốc chuẩn mã dược quốc gia (tra cứu nhanh)' })
  @ApiQuery({ name: 'drugType', enum: DrugType, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  listMedicines(
    @Query('drugType') drugType?: DrugType,
    @Query('isActive') isActive?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.catalogsService.listMedicines({
      drugType,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      search,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('medicines')
  @ApiOperation({ summary: '[ADMIN] Thêm thuốc mới (bắt buộc có national_drug_code)' })
  createMedicine(
    @Body() dto: CreateMedicineDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.createMedicine(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Patch('medicines/:id')
  @ApiOperation({ summary: '[ADMIN] Cập nhật thuốc & tồn kho' })
  updateMedicine(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMedicineDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.updateMedicine(id, dto, actor.id, ip);
  }

  // --- ICD-10 ---
  @Get('icd10')
  @ApiOperation({ summary: 'Tra cứu nhanh mã bệnh ICD-10 cho bác sĩ kê đơn' })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  searchIcd10(
    @Query('search') search?: string,
    @Query('isActive') isActive?: string,
    @Query('limit') limit?: string,
  ) {
    return this.catalogsService.searchIcd10({
      search,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('icd10')
  @ApiOperation({ summary: '[ADMIN] Thêm hoặc cập nhật mã bệnh ICD-10' })
  createIcd10(
    @Body() dto: CreateIcd10Dto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.createIcd10(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Post('icd10/bulk-import')
  @ApiOperation({ summary: '[ADMIN] Nhập hàng loạt danh mục mã bệnh ICD-10' })
  bulkImportIcd10(
    @Body() dto: BulkImportIcd10Dto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.bulkImportIcd10(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Patch('icd10/:code')
  @ApiOperation({ summary: '[ADMIN] Cập nhật tên/trạng thái mã bệnh ICD-10' })
  updateIcd10(
    @Param('code') code: string,
    @Body() dto: UpdateIcd10Dto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.updateIcd10(code, dto, actor.id, ip);
  }
}
