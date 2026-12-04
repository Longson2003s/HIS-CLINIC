import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OpticalBrandScope,
  OpticalProductCategory,
  PriceUpdateSource,
  Prisma,
} from '@prisma/client';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { formatDateCompact, getLocalDateOnly } from '../../common/utils/date.util';
import { normalizeVietnameseKey } from '../../common/utils/moh-standards.util';
import { CreateOpticalBrandDto, UpdateOpticalBrandDto } from './dto/optical-brand.dto';
import { CreateOpticalProductDto, UpdateOpticalProductDto } from './dto/optical-product.dto';
import { BulkBrandPriceUpdateDto } from './dto/optical-price.dto';
import { roundPriceVnd } from './optical-power.util';

export interface OpticalPricePreviewRow {
  productId: string;
  sku: string;
  name: string;
  brandName: string;
  category: OpticalProductCategory;
  refractiveIndex?: string | null;
  oldManufacturerPrice: number;
  newManufacturerPrice: number;
  oldCostPrice: number;
  newCostPrice: number;
  oldSellPrice: number;
  newSellPrice: number;
  sellDiffAmount: number;
  sellDiffPercent: number;
}

@Injectable()
export class OpticalCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  private async nextBatchCode(): Promise<string> {
    const compactDate = formatDateCompact(getLocalDateOnly());
    const count = await this.prisma.opticalPriceBatch.count();
    return `BG${compactDate}-${String(count + 1).padStart(4, '0')}`;
  }

  // ===========================================================================
  // 1. OPTICAL BRANDS (HÃNG KÍNH)
  // ===========================================================================

  async listBrands(params?: { scope?: OpticalBrandScope; isActive?: boolean; search?: string }) {
    const q = params?.search?.trim();
    return this.prisma.opticalBrand.findMany({
      where: {
        ...(params?.scope ? { scope: params.scope } : {}),
        ...(params?.isActive !== undefined ? { isActive: params.isActive } : {}),
        ...(q
          ? {
              OR: [
                { code: { contains: q, mode: 'insensitive' } },
                { name: { contains: q, mode: 'insensitive' } },
                { country: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        _count: { select: { products: true, priceBatches: true } },
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  }

  async createBrand(dto: CreateOpticalBrandDto, actorId: string, ip?: string) {
    const code = dto.code.trim().toUpperCase();
    const name = dto.name.trim();

    const exists = await this.prisma.opticalBrand.findFirst({
      where: {
        OR: [{ code }, { name: { equals: name, mode: 'insensitive' } }],
      },
    });
    if (exists) {
      throw new ConflictException(`Hãng kính "${code}" hoặc "${name}" đã tồn tại`);
    }

    const brand = await this.prisma.opticalBrand.create({
      data: {
        code,
        name,
        country: dto.country?.trim() || null,
        scope: dto.scope ?? OpticalBrandScope.BOTH,
        defaultMarginPct: dto.defaultMarginPct ?? null,
        contactNote: dto.contactNote?.trim() || null,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_BRAND_CREATE',
      entityType: 'OpticalBrand',
      entityId: brand.id,
      newValues: { code: brand.code, name: brand.name, scope: brand.scope },
      ipAddress: ip,
    });

    return brand;
  }

  async updateBrand(id: string, dto: UpdateOpticalBrandDto, actorId: string, ip?: string) {
    const existing = await this.prisma.opticalBrand.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy hãng kính');

    const updated = await this.prisma.opticalBrand.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.country !== undefined ? { country: dto.country?.trim() || null } : {}),
        ...(dto.scope !== undefined ? { scope: dto.scope } : {}),
        ...(dto.defaultMarginPct !== undefined ? { defaultMarginPct: dto.defaultMarginPct } : {}),
        ...(dto.contactNote !== undefined ? { contactNote: dto.contactNote?.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_BRAND_UPDATE',
      entityType: 'OpticalBrand',
      entityId: id,
      oldValues: { code: existing.code, name: existing.name, isActive: existing.isActive },
      newValues: { code: updated.code, name: updated.name, isActive: updated.isActive },
      ipAddress: ip,
    });

    return updated;
  }

  async deleteBrand(id: string, actorId: string, ip?: string) {
    const existing = await this.prisma.opticalBrand.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy hãng kính');
    if (existing._count.products > 0) {
      throw new BadRequestException(
        `Không thể xóa hãng "${existing.name}" vì đang có ${existing._count.products} sản phẩm tròng/gọng liên kết. Hãy chuyển sang trạng thái Ngừng hoạt động.`,
      );
    }

    await this.prisma.opticalBrand.delete({ where: { id } });
    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_BRAND_DELETE',
      entityType: 'OpticalBrand',
      entityId: id,
      oldValues: { code: existing.code, name: existing.name },
      ipAddress: ip,
    });

    return { deleted: true, id };
  }

  // ===========================================================================
  // 2. OPTICAL PRODUCTS (TRÒNG KÍNH, GỌNG KÍNH, KÍNH ÁP TRÒNG, PHỤ KIỆN)
  // ===========================================================================

  async listProducts(params?: {
    brandId?: string;
    category?: OpticalProductCategory;
    refractiveIndex?: string;
    isActive?: boolean;
    inStockOnly?: boolean;
    search?: string;
    limit?: number;
  }) {
    const q = params?.search?.trim();
    return this.prisma.opticalProduct.findMany({
      where: {
        ...(params?.brandId ? { brandId: params.brandId } : {}),
        ...(params?.category ? { category: params.category } : {}),
        ...(params?.refractiveIndex ? { refractiveIndex: params.refractiveIndex } : {}),
        ...(params?.isActive !== undefined ? { isActive: params.isActive } : {}),
        ...(params?.inStockOnly ? { stockQuantity: { gt: 0 } } : {}),
        ...(q
          ? {
              OR: [
                { sku: { contains: q, mode: 'insensitive' } },
                { name: { contains: q, mode: 'insensitive' } },
                { frameColor: { contains: q, mode: 'insensitive' } },
                { frameMaterial: { contains: q, mode: 'insensitive' } },
                { brand: { name: { contains: q, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        brand: { select: { id: true, code: true, name: true, country: true } },
      },
      orderBy: [{ category: 'asc' }, { brand: { name: 'asc' } }, { name: 'asc' }],
      ...(params?.limit ? { take: Math.min(params.limit, 500) } : {}),
    });
  }

  async createProduct(dto: CreateOpticalProductDto, actorId: string, ip?: string) {
    const sku = dto.sku.trim().toUpperCase();
    const [existingSku, brand] = await Promise.all([
      this.prisma.opticalProduct.findUnique({ where: { sku } }),
      this.prisma.opticalBrand.findUnique({ where: { id: dto.brandId } }),
    ]);

    if (existingSku) throw new ConflictException(`Mã SKU "${sku}" đã tồn tại`);
    if (!brand) throw new NotFoundException('Không tìm thấy hãng kính đã chọn');

    const defaultUnit =
      dto.unit?.trim() ||
      (dto.category === OpticalProductCategory.LENS
        ? 'Cặp'
        : dto.category === OpticalProductCategory.FRAME
          ? 'Chiếc'
          : 'Hộp');

    const product = await this.prisma.opticalProduct.create({
      data: {
        sku,
        brandId: dto.brandId,
        category: dto.category,
        name: dto.name.trim(),
        unit: defaultUnit,
        refractiveIndex: dto.refractiveIndex?.trim() || null,
        lensDesign: dto.lensDesign?.trim() || null,
        coatings: dto.coatings ?? [],
        sphMin: dto.sphMin ?? null,
        sphMax: dto.sphMax ?? null,
        cylMin: dto.cylMin ?? null,
        cylMax: dto.cylMax ?? null,
        isRxOrder: dto.isRxOrder ?? false,
        frameMaterial: dto.frameMaterial?.trim() || null,
        frameStyle: dto.frameStyle?.trim() || null,
        frameColor: dto.frameColor?.trim() || null,
        frameSize: dto.frameSize?.trim() || null,
        targetGender: dto.targetGender?.trim() || null,
        manufacturerPrice: dto.manufacturerPrice,
        costPrice: dto.costPrice ?? 0,
        sellPrice: dto.sellPrice,
        stockQuantity: dto.stockQuantity ?? 0,
        minStockLevel: dto.minStockLevel ?? 2,
        lastPriceUpdatedAt: new Date(),
        notes: dto.notes?.trim() || null,
        isActive: dto.isActive ?? true,
      },
      include: {
        brand: { select: { id: true, code: true, name: true, country: true } },
      },
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_PRODUCT_CREATE',
      entityType: 'OpticalProduct',
      entityId: product.id,
      newValues: {
        sku: product.sku,
        name: product.name,
        category: product.category,
        manufacturerPrice: Number(product.manufacturerPrice),
        sellPrice: Number(product.sellPrice),
      },
      ipAddress: ip,
    });

    return product;
  }

  async updateProduct(id: string, dto: UpdateOpticalProductDto, actorId: string, ip?: string) {
    const existing = await this.prisma.opticalProduct.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy sản phẩm kính thuốc');

    const oldManufacturer = Number(existing.manufacturerPrice);
    const oldCost = Number(existing.costPrice);
    const oldSell = Number(existing.sellPrice);

    const newManufacturer = dto.manufacturerPrice ?? oldManufacturer;
    const newCost = dto.costPrice ?? oldCost;
    const newSell = dto.sellPrice ?? oldSell;
    const priceChanged =
      newManufacturer !== oldManufacturer || newCost !== oldCost || newSell !== oldSell;

    const batchCode = priceChanged ? await this.nextBatchCode() : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.opticalProduct.update({
        where: { id },
        data: {
          ...(dto.sku !== undefined ? { sku: dto.sku.trim().toUpperCase() } : {}),
          ...(dto.brandId !== undefined ? { brandId: dto.brandId } : {}),
          ...(dto.category !== undefined ? { category: dto.category } : {}),
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
          ...(dto.refractiveIndex !== undefined
            ? { refractiveIndex: dto.refractiveIndex?.trim() || null }
            : {}),
          ...(dto.lensDesign !== undefined ? { lensDesign: dto.lensDesign?.trim() || null } : {}),
          ...(dto.coatings !== undefined ? { coatings: dto.coatings } : {}),
          ...(dto.sphMin !== undefined ? { sphMin: dto.sphMin } : {}),
          ...(dto.sphMax !== undefined ? { sphMax: dto.sphMax } : {}),
          ...(dto.cylMin !== undefined ? { cylMin: dto.cylMin } : {}),
          ...(dto.cylMax !== undefined ? { cylMax: dto.cylMax } : {}),
          ...(dto.isRxOrder !== undefined ? { isRxOrder: dto.isRxOrder } : {}),
          ...(dto.frameMaterial !== undefined
            ? { frameMaterial: dto.frameMaterial?.trim() || null }
            : {}),
          ...(dto.frameStyle !== undefined ? { frameStyle: dto.frameStyle?.trim() || null } : {}),
          ...(dto.frameColor !== undefined ? { frameColor: dto.frameColor?.trim() || null } : {}),
          ...(dto.frameSize !== undefined ? { frameSize: dto.frameSize?.trim() || null } : {}),
          ...(dto.targetGender !== undefined
            ? { targetGender: dto.targetGender?.trim() || null }
            : {}),
          ...(dto.manufacturerPrice !== undefined
            ? { manufacturerPrice: dto.manufacturerPrice }
            : {}),
          ...(dto.costPrice !== undefined ? { costPrice: dto.costPrice } : {}),
          ...(dto.sellPrice !== undefined ? { sellPrice: dto.sellPrice } : {}),
          ...(dto.stockQuantity !== undefined ? { stockQuantity: dto.stockQuantity } : {}),
          ...(dto.minStockLevel !== undefined ? { minStockLevel: dto.minStockLevel } : {}),
          ...(priceChanged ? { lastPriceUpdatedAt: new Date() } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        include: {
          brand: { select: { id: true, code: true, name: true, country: true } },
        },
      });

      if (priceChanged && batchCode) {
        await tx.opticalPriceBatch.create({
          data: {
            batchCode,
            brandId: saved.brandId,
            source: PriceUpdateSource.MANUAL,
            ruleSummary: `Điều chỉnh thủ công ${saved.sku}`,
            reason: `Cập nhật giá sản phẩm ${saved.sku} - ${saved.name}`,
            affectedCount: 1,
            appliedById: actorId,
            items: {
              create: {
                productId: saved.id,
                oldManufacturerPrice: oldManufacturer,
                newManufacturerPrice: newManufacturer,
                oldCostPrice: oldCost,
                newCostPrice: newCost,
                oldSellPrice: oldSell,
                newSellPrice: newSell,
              },
            },
          },
        });
      }

      return saved;
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_PRODUCT_UPDATE',
      entityType: 'OpticalProduct',
      entityId: id,
      oldValues: {
        manufacturerPrice: oldManufacturer,
        costPrice: oldCost,
        sellPrice: oldSell,
        stockQuantity: existing.stockQuantity,
      },
      newValues: {
        manufacturerPrice: newManufacturer,
        costPrice: newCost,
        sellPrice: newSell,
        stockQuantity: updated.stockQuantity,
      },
      ipAddress: ip,
    });

    return updated;
  }

  async deleteProduct(id: string, actorId: string, ip?: string) {
    const existing = await this.prisma.opticalProduct.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy sản phẩm kính thuốc');

    const [usedInRx, usedInInvoice] = await Promise.all([
      this.prisma.opticalPrescription.count({
        where: { OR: [{ lensProductId: id }, { frameProductId: id }] },
      }),
      this.prisma.invoiceItem.count({ where: { opticalProductId: id } }),
    ]);

    if (usedInRx > 0 || usedInInvoice > 0) {
      throw new BadRequestException(
        'Sản phẩm đã phát sinh trong Đơn kính hoặc Hóa đơn. Vui lòng chuyển sang Ngừng kinh doanh thay vì xóa.',
      );
    }

    await this.prisma.opticalProduct.delete({ where: { id } });
    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_PRODUCT_DELETE',
      entityType: 'OpticalProduct',
      entityId: id,
      oldValues: { sku: existing.sku, name: existing.name },
      ipAddress: ip,
    });

    return { deleted: true, id };
  }

  // ===========================================================================
  // 3. CẬP NHẬT GIÁ HÃNG HÀNG LOẠT (BULK BRAND PRICE UPDATE + DRY-RUN PREVIEW)
  // ===========================================================================

  private applyAdjustment(
    oldPrice: number,
    type: 'PERCENT' | 'FIXED',
    value: number,
    roundingStep: number,
  ): number {
    const raw = type === 'PERCENT' ? oldPrice * (1 + value / 100) : oldPrice + value;
    return roundPriceVnd(raw, roundingStep);
  }

  async bulkAdjustBrandPrices(dto: BulkBrandPriceUpdateDto, actorId: string, ip?: string) {
    if (dto.adjustmentType === 'PERCENT' && (dto.adjustmentValue < -90 || dto.adjustmentValue > 500)) {
      throw new BadRequestException('Tỷ lệ điều chỉnh % phải nằm trong khoảng -90% đến +500%');
    }

    const brand = dto.brandId
      ? await this.prisma.opticalBrand.findUnique({ where: { id: dto.brandId } })
      : null;
    if (dto.brandId && !brand) {
      throw new NotFoundException('Không tìm thấy hãng kính cần cập nhật giá');
    }

    const products = await this.prisma.opticalProduct.findMany({
      where: {
        isActive: true,
        ...(dto.brandId ? { brandId: dto.brandId } : {}),
        ...(dto.category ? { category: dto.category } : {}),
        ...(dto.refractiveIndex?.trim() ? { refractiveIndex: dto.refractiveIndex.trim() } : {}),
      },
      include: {
        brand: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ brand: { name: 'asc' } }, { category: 'asc' }, { sku: 'asc' }],
    });

    if (products.length === 0) {
      throw new BadRequestException('Không có sản phẩm nào phù hợp điều kiện lọc để cập nhật giá');
    }

    const roundingStep = dto.roundingStep ?? 1000;
    const sellDiscountPct = dto.sellDiscountPct ?? 0;

    const previewItems: OpticalPricePreviewRow[] = products.map((p) => {
      const oldMan = Number(p.manufacturerPrice);
      const oldCost = Number(p.costPrice);
      const oldSell = Number(p.sellPrice);

      const newMan =
        dto.targetField === 'MANUFACTURER' || dto.targetField === 'ALL'
          ? this.applyAdjustment(oldMan, dto.adjustmentType, dto.adjustmentValue, roundingStep)
          : oldMan;

      const newCost =
        dto.targetField === 'COST' || dto.targetField === 'ALL'
          ? this.applyAdjustment(oldCost, dto.adjustmentType, dto.adjustmentValue, roundingStep)
          : oldCost;

      let newSell =
        dto.targetField === 'SELL' || dto.targetField === 'ALL'
          ? this.applyAdjustment(oldSell, dto.adjustmentType, dto.adjustmentValue, roundingStep)
          : oldSell;

      if (dto.syncSellFromManufacturer) {
        newSell = roundPriceVnd(newMan * (1 - sellDiscountPct / 100), roundingStep);
      }

      const sellDiffAmount = newSell - oldSell;
      const sellDiffPercent =
        oldSell > 0 ? Number(((sellDiffAmount / oldSell) * 100).toFixed(1)) : 0;

      return {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        brandName: p.brand.name,
        category: p.category,
        refractiveIndex: p.refractiveIndex,
        oldManufacturerPrice: oldMan,
        newManufacturerPrice: newMan,
        oldCostPrice: oldCost,
        newCostPrice: newCost,
        oldSellPrice: oldSell,
        newSellPrice: newSell,
        sellDiffAmount,
        sellDiffPercent,
      };
    });

    const changedItems = previewItems.filter(
      (r) =>
        r.newManufacturerPrice !== r.oldManufacturerPrice ||
        r.newCostPrice !== r.oldCostPrice ||
        r.newSellPrice !== r.oldSellPrice,
    );

    const sign = dto.adjustmentValue >= 0 ? '+' : '';
    const unitLabel = dto.adjustmentType === 'PERCENT' ? '%' : 'đ';
    const ruleSummary = [
      brand ? `Hãng ${brand.name}` : 'Tất cả hãng',
      dto.category ? `Nhóm ${dto.category}` : null,
      dto.refractiveIndex ? `Chiết suất ${dto.refractiveIndex}` : null,
      `${dto.targetField}: ${sign}${dto.adjustmentValue}${unitLabel}`,
      dto.syncSellFromManufacturer
        ? `Đồng bộ giá bán (-${sellDiscountPct}% từ giá hãng)`
        : null,
    ]
      .filter(Boolean)
      .join(' • ');

    const isDryRun = dto.dryRun !== false;
    if (isDryRun) {
      return {
        dryRun: true,
        totalMatched: products.length,
        changedCount: changedItems.length,
        ruleSummary,
        previewItems,
      };
    }

    if (changedItems.length === 0) {
      return {
        dryRun: false,
        batchCode: null,
        totalMatched: products.length,
        changedCount: 0,
        ruleSummary,
        previewItems,
      };
    }

    const batchCode = await this.nextBatchCode();
    const now = new Date();

    const batch = await this.prisma.$transaction(async (tx) => {
      const createdBatch = await tx.opticalPriceBatch.create({
        data: {
          batchCode,
          brandId: dto.brandId ?? null,
          source: PriceUpdateSource.BULK_RULE,
          ruleSummary,
          reason: dto.reason.trim(),
          affectedCount: changedItems.length,
          appliedById: actorId,
          effectiveAt: now,
        },
      });

      for (const item of changedItems) {
        await tx.opticalProduct.update({
          where: { id: item.productId },
          data: {
            manufacturerPrice: item.newManufacturerPrice,
            costPrice: item.newCostPrice,
            sellPrice: item.newSellPrice,
            lastPriceUpdatedAt: now,
          },
        });

        await tx.opticalPriceHistory.create({
          data: {
            batchId: createdBatch.id,
            productId: item.productId,
            oldManufacturerPrice: item.oldManufacturerPrice,
            newManufacturerPrice: item.newManufacturerPrice,
            oldCostPrice: item.oldCostPrice,
            newCostPrice: item.newCostPrice,
            oldSellPrice: item.oldSellPrice,
            newSellPrice: item.newSellPrice,
          },
        });
      }

      return createdBatch;
    });

    await this.auditLog.record({
      userId: actorId,
      action: 'OPTICAL_BRAND_PRICE_BULK_UPDATE',
      entityType: 'OpticalPriceBatch',
      entityId: batch.id,
      newValues: {
        batchCode: batch.batchCode,
        ruleSummary,
        reason: dto.reason.trim(),
        affectedCount: changedItems.length,
      },
      ipAddress: ip,
    });

    return {
      dryRun: false,
      batchId: batch.id,
      batchCode: batch.batchCode,
      totalMatched: products.length,
      changedCount: changedItems.length,
      ruleSummary,
      previewItems: changedItems,
    };
  }

  // ===========================================================================
  // 4. IMPORT BẢNG GIÁ HÃNG TỪ EXCEL (.XLSX)
  // ===========================================================================

  buildBrandPriceTemplateXlsx(): Buffer {
    const rows = [
      {
        Ma_SKU: 'ESS-CRZ-160',
        Ma_Hang: 'ESSILOR',
        Ten_Hang: 'Essilor',
        Nhom_SP: 'LENS',
        Ten_San_Pham: 'Tròng Essilor Crizal Rock 1.60 AS',
        Don_Vi: 'Cặp',
        Chiet_Suat: '1.60',
        Thiet_Ke: 'SINGLE_VISION',
        Lop_Phu: 'ANTI_GLARE,UV400,BLUE_CUT',
        Chat_Lieu_Gong: '',
        Kich_Thuoc: '',
        Mau_Sac: '',
        Gia_Niem_Yet_Hang: 2350000,
        Gia_Nhap: 1410000,
        Gia_Ban: 2150000,
        Ton_Kho: 25,
      },
      {
        Ma_SKU: 'RB-5154-BLK',
        Ma_Hang: 'RAYBAN',
        Ten_Hang: 'Ray-Ban',
        Nhom_SP: 'FRAME',
        Ten_San_Pham: 'Gọng Ray-Ban Clubmaster RX5154 Đen Vàng',
        Don_Vi: 'Chiếc',
        Chiet_Suat: '',
        Thiet_Ke: '',
        Lop_Phu: '',
        Chat_Lieu_Gong: 'Acetate + Kim loại',
        Kich_Thuoc: '51-21-145',
        Mau_Sac: 'Đen / Vàng',
        Gia_Niem_Yet_Hang: 4200000,
        Gia_Nhap: 2650000,
        Gia_Ban: 3900000,
        Ton_Kho: 8,
      },
    ];

    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet['!cols'] = [
      { wch: 16 },
      { wch: 12 },
      { wch: 16 },
      { wch: 12 },
      { wch: 38 },
      { wch: 10 },
      { wch: 12 },
      { wch: 18 },
      { wch: 24 },
      { wch: 20 },
      { wch: 14 },
      { wch: 16 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 10 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Bang_Gia_Hang_Kinh');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  private getCell(row: Record<string, unknown>, aliases: string[]): string {
    const entries = Object.entries(row);
    const normAliases = aliases.map((a) => normalizeVietnameseKey(a));
    for (const alias of normAliases) {
      for (const [k, v] of entries) {
        const nk = normalizeVietnameseKey(k);
        if (nk === alias || nk.startsWith(alias) || (alias.length >= 6 && nk.includes(alias))) {
          const str = String(v ?? '').trim();
          if (str !== '') return str;
        }
      }
    }
    return '';
  }

  private parseMoney(raw: string): number | null {
    if (!raw) return null;
    const cleaned = raw.replace(/[^\d.,-]/g, '').trim();
    if (!cleaned) return null;
    if (/^\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
      return Number(cleaned.replace(/[.,]/g, ''));
    }
    const num = Number(cleaned.replace(/,/g, ''));
    return Number.isFinite(num) && num >= 0 ? num : null;
  }

  private parseCategory(raw: string): OpticalProductCategory {
    const n = normalizeVietnameseKey(raw);
    if (n.includes('frame') || n.includes('gong')) return OpticalProductCategory.FRAME;
    if (n.includes('contact') || n.includes('ap trong')) return OpticalProductCategory.CONTACT_LENS;
    if (n.includes('accessory') || n.includes('phu kien')) return OpticalProductCategory.ACCESSORY;
    return OpticalProductCategory.LENS;
  }

  async importBrandPriceXlsx(
    buffer: Buffer,
    actorId: string,
    ip?: string,
    options?: { brandId?: string; reason?: string },
  ) {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('File Excel tải lên rỗng hoặc không hợp lệ');
    }

    const workbook = XLSX.read(buffer, { type: 'buffer' });
    if (!workbook.SheetNames.length) {
      throw new BadRequestException('File Excel không có sheet dữ liệu');
    }
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      workbook.Sheets[workbook.SheetNames[0]],
      { defval: '', raw: false },
    );
    if (!rawRows.length) {
      throw new BadRequestException('File Excel không có dòng dữ liệu nào');
    }

    const brands = await this.prisma.opticalBrand.findMany();
    const brandByCode = new Map(brands.map((b) => [b.code.toUpperCase(), b]));
    const brandByName = new Map(brands.map((b) => [b.name.toLowerCase(), b]));
    const defaultBrand = options?.brandId
      ? brands.find((b) => b.id === options.brandId) ?? null
      : null;

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: { row: number; code: string; name?: string; message: string }[] = [];
    const priceChanges: {
      productId: string;
      oldManufacturerPrice: number;
      newManufacturerPrice: number;
      oldCostPrice: number;
      newCostPrice: number;
      oldSellPrice: number;
      newSellPrice: number;
    }[] = [];

    const now = new Date();

    for (let idx = 0; idx < rawRows.length; idx++) {
      const rowNum = idx + 2;
      const row = rawRows[idx];
      const sku = this.getCell(row, ['ma_sku', 'sku', 'ma_sp', 'ma_san_pham']).toUpperCase();
      const name = this.getCell(row, ['ten_san_pham', 'ten_sp', 'name', 'san_pham']);
      const brandCodeRaw = this.getCell(row, ['ma_hang', 'brand_code']).toUpperCase();
      const brandNameRaw = this.getCell(row, ['ten_hang', 'hang', 'brand']);
      const manufacturerPrice = this.parseMoney(
        this.getCell(row, ['gia_niem_yet_hang', 'gia_hang', 'manufacturer_price', 'list_price']),
      );
      const costPrice = this.parseMoney(this.getCell(row, ['gia_nhap', 'cost_price']));
      const sellPrice = this.parseMoney(
        this.getCell(row, ['gia_ban', 'sell_price', 'don_gia']),
      );
      const stockRaw = this.parseMoney(this.getCell(row, ['ton_kho', 'stock_quantity']));

      if (!sku) {
        skippedCount++;
        errors.push({ row: rowNum, code: '', name, message: 'Thiếu cột Ma_SKU' });
        continue;
      }

      const existing = await this.prisma.opticalProduct.findUnique({ where: { sku } });

      if (existing) {
        const oldMan = Number(existing.manufacturerPrice);
        const oldCost = Number(existing.costPrice);
        const oldSell = Number(existing.sellPrice);
        const nextMan = manufacturerPrice ?? oldMan;
        const nextCost = costPrice ?? oldCost;
        const nextSell = sellPrice ?? oldSell;
        const changed = nextMan !== oldMan || nextCost !== oldCost || nextSell !== oldSell;

        await this.prisma.opticalProduct.update({
          where: { id: existing.id },
          data: {
            ...(name ? { name } : {}),
            manufacturerPrice: nextMan,
            costPrice: nextCost,
            sellPrice: nextSell,
            ...(stockRaw !== null ? { stockQuantity: Math.round(stockRaw) } : {}),
            ...(changed ? { lastPriceUpdatedAt: now } : {}),
          },
        });

        if (changed) {
          priceChanges.push({
            productId: existing.id,
            oldManufacturerPrice: oldMan,
            newManufacturerPrice: nextMan,
            oldCostPrice: oldCost,
            newCostPrice: nextCost,
            oldSellPrice: oldSell,
            newSellPrice: nextSell,
          });
        }
        updatedCount++;
      } else {
        if (!name) {
          skippedCount++;
          errors.push({
            row: rowNum,
            code: sku,
            message: 'SKU chưa có trong hệ thống và thiếu cột Ten_San_Pham để tạo mới',
          });
          continue;
        }
        if (manufacturerPrice === null && sellPrice === null) {
          skippedCount++;
          errors.push({
            row: rowNum,
            code: sku,
            name,
            message: 'Thiếu cột Gia_Niem_Yet_Hang hoặc Gia_Ban',
          });
          continue;
        }

        let resolvedBrand =
          (brandCodeRaw ? brandByCode.get(brandCodeRaw) : undefined) ||
          (brandNameRaw ? brandByName.get(brandNameRaw.toLowerCase()) : undefined) ||
          defaultBrand;

        if (!resolvedBrand && (brandCodeRaw || brandNameRaw)) {
          const newCode = (brandCodeRaw || normalizeVietnameseKey(brandNameRaw).replace(/\s+/g, '').toUpperCase()).slice(0, 30);
          const newName = brandNameRaw || brandCodeRaw;
          resolvedBrand = await this.prisma.opticalBrand.create({
            data: {
              code: newCode,
              name: newName,
              scope: OpticalBrandScope.BOTH,
            },
          });
          brandByCode.set(resolvedBrand.code.toUpperCase(), resolvedBrand);
          brandByName.set(resolvedBrand.name.toLowerCase(), resolvedBrand);
        }

        if (!resolvedBrand) {
          skippedCount++;
          errors.push({
            row: rowNum,
            code: sku,
            name,
            message: 'Không xác định được Hãng kính (thiếu Ma_Hang / Ten_Hang)',
          });
          continue;
        }

        const cat = this.parseCategory(this.getCell(row, ['nhom_sp', 'category', 'loai']));
        const unit =
          this.getCell(row, ['don_vi', 'unit']) ||
          (cat === OpticalProductCategory.LENS ? 'Cặp' : 'Chiếc');
        const coatingsRaw = this.getCell(row, ['lop_phu', 'coatings']);
        const coatings = coatingsRaw
          ? coatingsRaw.split(/[,;|]/).map((s) => s.trim()).filter(Boolean)
          : [];

        const finalMan = manufacturerPrice ?? sellPrice ?? 0;
        const finalSell = sellPrice ?? manufacturerPrice ?? 0;
        const finalCost = costPrice ?? 0;

        const created = await this.prisma.opticalProduct.create({
          data: {
            sku,
            brandId: resolvedBrand.id,
            category: cat,
            name,
            unit,
            refractiveIndex: this.getCell(row, ['chiet_suat', 'refractive_index']) || null,
            lensDesign: this.getCell(row, ['thiet_ke', 'lens_design']) || null,
            coatings,
            frameMaterial: this.getCell(row, ['chat_lieu_gong', 'frame_material']) || null,
            frameSize: this.getCell(row, ['kich_thuoc', 'frame_size']) || null,
            frameColor: this.getCell(row, ['mau_sac', 'frame_color']) || null,
            manufacturerPrice: finalMan,
            costPrice: finalCost,
            sellPrice: finalSell,
            stockQuantity: stockRaw !== null ? Math.round(stockRaw) : 0,
            lastPriceUpdatedAt: now,
          },
        });

        priceChanges.push({
          productId: created.id,
          oldManufacturerPrice: 0,
          newManufacturerPrice: finalMan,
          oldCostPrice: 0,
          newCostPrice: finalCost,
          oldSellPrice: 0,
          newSellPrice: finalSell,
        });
        createdCount++;
      }
    }

    let batchCode: string | null = null;
    if (priceChanges.length > 0) {
      batchCode = await this.nextBatchCode();
      const batch = await this.prisma.opticalPriceBatch.create({
        data: {
          batchCode,
          brandId: options?.brandId ?? null,
          source: PriceUpdateSource.XLSX_IMPORT,
          ruleSummary: `Import Excel bảng giá hãng (${createdCount} mới, ${updatedCount} cập nhật)`,
          reason: options?.reason?.trim() || 'Import bảng giá hãng từ file Excel (.xlsx)',
          affectedCount: priceChanges.length,
          appliedById: actorId,
          effectiveAt: now,
          items: {
            createMany: {
              data: priceChanges,
            },
          },
        },
      });

      await this.auditLog.record({
        userId: actorId,
        action: 'OPTICAL_BRAND_PRICE_IMPORT_XLSX',
        entityType: 'OpticalPriceBatch',
        entityId: batch.id,
        newValues: {
          batchCode,
          totalRows: rawRows.length,
          createdCount,
          updatedCount,
          skippedCount,
        },
        ipAddress: ip,
      });
    }

    return {
      totalRows: rawRows.length,
      createdCount,
      updatedCount,
      skippedCount,
      errors,
      batchCode,
    };
  }

  // ===========================================================================
  // 5. LỊCH SỬ CẬP NHẬT GIÁ HÃNG (PRICE BATCHES & HISTORIES)
  // ===========================================================================

  async listPriceBatches(brandId?: string, limit = 30) {
    return this.prisma.opticalPriceBatch.findMany({
      where: brandId ? { brandId } : undefined,
      include: {
        brand: { select: { id: true, code: true, name: true } },
        appliedBy: { select: { id: true, fullName: true, username: true } },
        _count: { select: { items: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
    });
  }

  async getPriceBatchDetail(id: string) {
    const batch = await this.prisma.opticalPriceBatch.findUnique({
      where: { id },
      include: {
        brand: { select: { id: true, code: true, name: true } },
        appliedBy: { select: { id: true, fullName: true, username: true } },
        items: {
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                name: true,
                category: true,
                refractiveIndex: true,
                brand: { select: { name: true } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!batch) throw new NotFoundException('Không tìm thấy đợt cập nhật giá hãng');
    return batch;
  }
}
