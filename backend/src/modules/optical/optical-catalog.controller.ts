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
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { OpticalBrandScope, OpticalProductCategory, UserRole } from '@prisma/client';
import type { Response } from 'express';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { OpticalCatalogService } from './optical-catalog.service';
import { CreateOpticalBrandDto, UpdateOpticalBrandDto } from './dto/optical-brand.dto';
import { CreateOpticalProductDto, UpdateOpticalProductDto } from './dto/optical-product.dto';
import { BulkBrandPriceUpdateDto } from './dto/optical-price.dto';

@ApiTags('Optical Master Data & Brand Pricing')
@ApiBearerAuth()
@Controller('optical')
export class OpticalCatalogController {
  constructor(private readonly opticalCatalogService: OpticalCatalogService) {}

  // --- Brands ---
  @Get('brands')
  @ApiOperation({ summary: 'Danh mục Hãng kính thuốc (Essilor, Zeiss, Hoya, Chemi, Ray-Ban...)' })
  @ApiQuery({ name: 'scope', enum: OpticalBrandScope, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  listBrands(
    @Query('scope') scope?: OpticalBrandScope,
    @Query('isActive') isActive?: string,
    @Query('search') search?: string,
  ) {
    return this.opticalCatalogService.listBrands({
      scope,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      search,
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('brands')
  @ApiOperation({ summary: '[ADMIN] Thêm mới hãng kính thuốc' })
  createBrand(
    @Body() dto: CreateOpticalBrandDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalCatalogService.createBrand(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Patch('brands/:id')
  @ApiOperation({ summary: '[ADMIN] Cập nhật hãng kính thuốc' })
  updateBrand(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOpticalBrandDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalCatalogService.updateBrand(id, dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Delete('brands/:id')
  @ApiOperation({ summary: '[ADMIN] Xóa hãng kính thuốc (khi chưa có sản phẩm)' })
  deleteBrand(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalCatalogService.deleteBrand(id, actor.id, ip);
  }

  // --- Products (Lenses, Frames, Contact Lenses, Accessories) ---
  @Get('products')
  @ApiOperation({ summary: 'Danh mục Tròng kính, Gọng kính, Kính áp tròng & Phụ kiện' })
  @ApiQuery({ name: 'brandId', required: false })
  @ApiQuery({ name: 'category', enum: OpticalProductCategory, required: false })
  @ApiQuery({ name: 'refractiveIndex', required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'inStockOnly', type: Boolean, required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  listProducts(
    @Query('brandId') brandId?: string,
    @Query('category') category?: OpticalProductCategory,
    @Query('refractiveIndex') refractiveIndex?: string,
    @Query('isActive') isActive?: string,
    @Query('inStockOnly') inStockOnly?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.opticalCatalogService.listProducts({
      brandId,
      category,
      refractiveIndex,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      inStockOnly: inStockOnly === 'true',
      search,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Roles(UserRole.ADMIN)
  @Post('products')
  @ApiOperation({ summary: '[ADMIN] Thêm mới Tròng kính / Gọng kính' })
  createProduct(
    @Body() dto: CreateOpticalProductDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalCatalogService.createProduct(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Patch('products/:id')
  @ApiOperation({ summary: '[ADMIN] Cập nhật Tròng kính / Gọng kính & ghi lịch sử nếu đổi giá' })
  updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOpticalProductDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalCatalogService.updateProduct(id, dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Delete('products/:id')
  @ApiOperation({ summary: '[ADMIN] Xóa sản phẩm kính thuốc chưa phát sinh đơn' })
  deleteProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalCatalogService.deleteProduct(id, actor.id, ip);
  }

  // --- Brand Price Update (Bulk Rule + Excel Import + History) ---
  @Roles(UserRole.ADMIN)
  @Post('prices/bulk-adjust')
  @ApiOperation({
    summary: '[ADMIN] Update giá hãng hàng loạt theo quy tắc (dryRun=true để xem trước, false để áp dụng)',
  })
  bulkAdjustBrandPrices(
    @Body() dto: BulkBrandPriceUpdateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.opticalCatalogService.bulkAdjustBrandPrices(dto, actor.id, ip);
  }

  @Roles(UserRole.ADMIN)
  @Get('prices/import-template')
  @ApiOperation({ summary: '[ADMIN] Tải file mẫu Excel (.xlsx) Bảng giá Hãng kính' })
  downloadBrandPriceTemplate(@Res() res: Response) {
    const buffer = this.opticalCatalogService.buildBrandPriceTemplateXlsx();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Mau_Bang_Gia_Hang_Kinh.xlsx"',
    );
    res.send(buffer);
  }

  @Roles(UserRole.ADMIN)
  @Post('prices/import-xlsx')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiQuery({ name: 'brandId', required: false })
  @ApiQuery({ name: 'reason', required: false })
  @ApiOperation({ summary: '[ADMIN] Import bảng giá hãng kính từ file Excel (.xlsx)' })
  importBrandPriceXlsx(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Query('brandId') brandId?: string,
    @Query('reason') reason?: string,
  ) {
    if (!file) throw new BadRequestException('Vui lòng chọn file Excel (.xlsx) để tải lên');
    return this.opticalCatalogService.importBrandPriceXlsx(file.buffer, actor.id, ip, {
      brandId,
      reason,
    });
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER)
  @Get('prices/batches')
  @ApiOperation({ summary: 'Lịch sử các đợt cập nhật giá hãng kính thuốc' })
  @ApiQuery({ name: 'brandId', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  listPriceBatches(@Query('brandId') brandId?: string, @Query('limit') limit?: string) {
    return this.opticalCatalogService.listPriceBatches(brandId, limit ? Number(limit) : 30);
  }

  @Roles(UserRole.ADMIN, UserRole.CASHIER)
  @Get('prices/batches/:id')
  @ApiOperation({ summary: 'Chi tiết giá cũ -> giá mới trong một đợt cập nhật giá hãng' })
  getPriceBatchDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.opticalCatalogService.getPriceBatchDetail(id);
  }
}
