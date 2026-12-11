import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { DrugType, RoomType, ServiceCategory, UserRole } from '@prisma/client';
import type { Response } from 'express';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { CatalogsService } from './catalogs.service';
import { CatalogsImportService } from './catalogs-import.service';
import { ToggleNationalSyncModeDto, UpsertClinicConfigDto } from './dto/clinic-config.dto';
import { UpdatePrintFormTemplatesDto } from './dto/print-form-templates.dto';
import { CreateRoomDto, UpdateRoomDto } from './dto/room.dto';
import { CreateDoctorDto, UpdateDoctorDto } from './dto/doctor.dto';
import { CreateServiceDto, UpdateServiceDto } from './dto/service.dto';
import { CreateMedicineDto, UpdateMedicineDto } from './dto/medicine.dto';
import { BulkImportIcd10Dto, CreateIcd10Dto, UpdateIcd10Dto } from './dto/icd10.dto';
import {
  CreateStandardTechnicalDto,
  LinkServiceStandardTechnicalDto,
  UpdateStandardTechnicalDto,
} from './dto/standard-technical.dto';

@ApiTags('Catalogs & Clinic Config')
@ApiBearerAuth()
@Controller('catalogs')
export class CatalogsController {
  constructor(
    private readonly catalogsService: CatalogsService,
    private readonly catalogsImportService: CatalogsImportService,
  ) {}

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

  @Roles(UserRole.ADMIN)
  @Patch('clinic-config/national-sync-mode')
  @ApiOperation({
    summary: '[ADMIN] Bật/tắt nhanh chế độ đẩy đơn thuốc lên Cổng đơn thuốc quốc gia',
  })
  toggleNationalSyncMode(
    @Body() dto: ToggleNationalSyncModeDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.updateNationalSyncMode(
      dto.enableNationalPrescriptionSync,
      actor.id,
      ip,
    );
  }

  // --- Print Form Templates (Cấu hình nhãn & trường trên các form phiếu in) ---
  @Get('print-form-templates')
  @ApiOperation({ summary: 'Lấy cấu hình nhãn trường & mẫu in các form phiếu (OP004_BYT, OP002_BYT, Phiếu thu)' })
  getPrintFormTemplates() {
    return this.catalogsService.getPrintFormTemplates();
  }

  @Roles(UserRole.ADMIN)
  @Put('print-form-templates')
  @ApiOperation({ summary: '[ADMIN] Cập nhật cấu hình nhãn trường & nội dung cố định trên các form phiếu in' })
  updatePrintFormTemplates(
    @Body() dto: UpdatePrintFormTemplatesDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.updatePrintFormTemplates(dto, actor.id, ip);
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

  @Roles(UserRole.ADMIN)
  @Delete('rooms/:id')
  @ApiOperation({ summary: '[ADMIN] Xóa phòng khám / phòng CLS' })
  deleteRoom(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.deleteRoom(id, actor.id, ip);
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

  @Roles(UserRole.ADMIN)
  @Delete('doctors/:id')
  @ApiOperation({ summary: '[ADMIN] Xóa hồ sơ bác sĩ' })
  deleteDoctor(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.deleteDoctor(id, actor.id, ip);
  }

  // --- Standard Technical Catalog (Danh mục kỹ thuật chuẩn BYT) ---
  @Get('standard-technicals')
  @ApiOperation({
    summary: 'Tra cứu Danh mục kỹ thuật chuẩn Bộ Y tế (TT 43/2013, TT 23/2024/TT-BYT)',
  })
  @ApiQuery({ name: 'category', enum: ServiceCategory, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  listStandardTechnicals(
    @Query('category') category?: ServiceCategory,
    @Query('isActive') isActive?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.catalogsService.listStandardTechnicals({
      category,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      search,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('standard-technicals')
  @ApiOperation({ summary: '[ADMIN] Thêm / cập nhật mã Danh mục kỹ thuật chuẩn BYT' })
  createStandardTechnical(
    @Body() dto: CreateStandardTechnicalDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.createStandardTechnical(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Patch('standard-technicals/:code')
  @ApiOperation({ summary: '[ADMIN] Cập nhật tên, nhóm & giá tham chiếu DMKT chuẩn BYT' })
  updateStandardTechnical(
    @Param('code') code: string,
    @Body() dto: UpdateStandardTechnicalDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.updateStandardTechnical(code, dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Get('standard-technicals/import-template')
  @ApiOperation({ summary: '[ADMIN] Tải file mẫu Excel (.xlsx) Danh mục kỹ thuật chuẩn BYT' })
  downloadStandardTechnicalTemplate(@Res() res: Response) {
    const buffer = this.catalogsImportService.buildStandardTechnicalTemplateXlsx();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Mau_DMKT_Chuan_BYT.xlsx"',
    );
    res.send(buffer);
  }

  @Roles(UserRole.ADMIN)
  @Post('standard-technicals/import-xlsx')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: '[ADMIN] Import file Excel (.xlsx) Danh mục kỹ thuật chuẩn BYT' })
  importStandardTechnicalsXlsx(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    if (!file) throw new BadRequestException('Vui lòng chọn file .xlsx để tải lên');
    return this.catalogsImportService.importStandardTechnicalsXlsx(file.buffer, actor.id, ip);
  }

  // --- Services ---
  @Get('services')
  @ApiOperation({
    summary: 'Danh mục dịch vụ kỹ thuật (Công khám, Xét nghiệm, CĐHA) kèm liên kết chuẩn BYT',
  })
  @ApiQuery({ name: 'category', enum: ServiceCategory, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'linkedOnly', type: Boolean, required: false })
  listServices(
    @Query('category') category?: ServiceCategory,
    @Query('isActive') isActive?: string,
    @Query('search') search?: string,
    @Query('linkedOnly') linkedOnly?: string,
  ) {
    return this.catalogsService.listServices({
      category,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      search,
      linkedOnly: linkedOnly === undefined ? undefined : linkedOnly === 'true',
    });
  }

  @Roles(UserRole.ADMIN)
  @Get('services/import-template')
  @ApiOperation({ summary: '[ADMIN] Tải file mẫu Excel (.xlsx) Danh mục kỹ thuật phòng khám' })
  downloadServicesTemplate(@Res() res: Response) {
    const buffer = this.catalogsImportService.buildServicesTemplateXlsx();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Mau_Import_Danh_Muc_Ky_Thuat.xlsx"',
    );
    res.send(buffer);
  }

  @Roles(UserRole.ADMIN)
  @Post('services/import-xlsx')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    summary:
      '[ADMIN] Import file Excel (.xlsx) Danh mục kỹ thuật & tự động liên kết chuẩn Bộ Y tế',
  })
  importServicesXlsx(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    if (!file) throw new BadRequestException('Vui lòng chọn file .xlsx để tải lên');
    return this.catalogsImportService.importServicesXlsx(file.buffer, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Post('services/auto-link-standard')
  @ApiOperation({
    summary: '[ADMIN] Tự động liên kết tất cả dịch vụ chưa gắn mã sang Danh mục kỹ thuật chuẩn BYT',
  })
  autoLinkServicesToStandard(
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.autoLinkAllServicesToStandardTechnical(actor.id, ip);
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
  @Patch('services/:id/link-standard')
  @ApiOperation({ summary: '[ADMIN] Liên kết dịch vụ với Danh mục kỹ thuật chuẩn Bộ Y tế' })
  linkServiceStandard(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkServiceStandardTechnicalDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.catalogsService.linkServiceToStandardTechnical(
      id,
      dto.standardTechnicalCode,
      actor.id,
      ip,
    );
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

  @Roles(UserRole.ADMIN, UserRole.DOCTOR)
  @Get('medicines/dav-lookup')
  @ApiOperation({
    summary: 'Tra cứu trực tiếp Số ĐKLH & tên thuốc chuẩn trên Cổng Cục Quản lý Dược BYT',
  })
  @ApiQuery({ name: 'q', type: String, required: true })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  lookupDavDrugPortal(@Query('q') q: string, @Query('limit') limit?: string) {
    return this.catalogsImportService.lookupDavDrugPortal(q, limit ? Number(limit) : 10);
  }

  @Roles(UserRole.ADMIN)
  @Get('medicines/import-template')
  @ApiOperation({ summary: '[ADMIN] Tải file mẫu Excel (.xlsx) Danh mục thuốc chuẩn BYT' })
  downloadMedicinesTemplate(@Res() res: Response) {
    const buffer = this.catalogsImportService.buildMedicinesTemplateXlsx();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Mau_Import_Thuoc_Chuan_BYT.xlsx"',
    );
    res.send(buffer);
  }

  @Roles(UserRole.ADMIN)
  @Post('medicines/import-xlsx')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    summary: '[ADMIN] Import file Excel (.xlsx) Danh mục thuốc (bắt buộc mã dược quốc gia chuẩn BYT)',
  })
  importMedicinesXlsx(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    if (!file) throw new BadRequestException('Vui lòng chọn file .xlsx để tải lên');
    return this.catalogsImportService.importMedicinesXlsx(file.buffer, actor.id, ip);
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
