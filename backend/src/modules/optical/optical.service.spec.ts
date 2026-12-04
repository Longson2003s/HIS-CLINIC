import { OpticalProductCategory } from '@prisma/client';
import {
  calculateSphericalEquivalent,
  checkLensRangeCompatibility,
  isQuarterDiopterStep,
  normalizeOpticalPower,
  parseOpticalPower,
  roundPriceVnd,
} from './optical-power.util';
import { OpticalCatalogService } from './optical-catalog.service';

describe('Optical Power Utilities (OP002_BYT)', () => {
  it('parses plano and signed diopter strings accurately', () => {
    expect(parseOpticalPower('plano')).toBe(0);
    expect(parseOpticalPower('PL')).toBe(0);
    expect(parseOpticalPower('+3.50')).toBe(3.5);
    expect(parseOpticalPower('- 0.50')).toBe(-0.5);
    expect(parseOpticalPower('-7,75')).toBe(-7.75);
    expect(parseOpticalPower('')).toBeNull();
  });

  it('normalizes optical powers while preserving plano', () => {
    expect(normalizeOpticalPower('plano', { allowPlano: true })).toBe('plano');
    expect(normalizeOpticalPower('0', { allowPlano: true })).toBe('plano');
    expect(normalizeOpticalPower('3.5')).toBe('+3.50');
    expect(normalizeOpticalPower('- 2.25')).toBe('-2.25');
  });

  it('validates 0.25D steps and calculates Spherical Equivalent (SE)', () => {
    expect(isQuarterDiopterStep(-5.25)).toBe(true);
    expect(isQuarterDiopterStep(3.75)).toBe(true);
    expect(isQuarterDiopterStep(-1.1)).toBe(false);

    expect(calculateSphericalEquivalent('+3.50', '-0.50')).toBe(3.25);
    expect(calculateSphericalEquivalent('-5.00', '-2.75')).toBe(-6.38);
    expect(calculateSphericalEquivalent('plano', '-0.50')).toBe(-0.25);
  });

  it('detects out-of-range lens compatibility warnings', () => {
    const lens = {
      name: 'Chemi U6 1.60',
      sphMin: -10,
      sphMax: 6,
      cylMin: -2,
      cylMax: 0,
    };

    const ok = checkLensRangeCompatibility(lens, {
      odSph: '-5.00',
      odCyl: '-1.50',
      osSph: '-4.25',
      osCyl: '-0.75',
    });
    expect(ok.compatible).toBe(true);
    expect(ok.warnings).toHaveLength(0);

    const warn = checkLensRangeCompatibility(lens, {
      odSph: '-11.50',
      odCyl: '-2.75',
      osSph: '-7.75',
      osCyl: '-3.00',
    });
    expect(warn.compatible).toBe(false);
    expect(warn.warnings.length).toBeGreaterThanOrEqual(3);
  });

  it('rounds VND prices cleanly', () => {
    expect(roundPriceVnd(2345678, 10000)).toBe(2350000);
    expect(roundPriceVnd(1184200, 1000)).toBe(1184000);
    expect(roundPriceVnd(-5000, 1000)).toBe(0);
  });
});

describe('OpticalCatalogService - Brand Price Updates & Excel Import', () => {
  const mockAuditLog = { record: jest.fn().mockResolvedValue(undefined) };

  function buildService(overrides?: Partial<Record<string, unknown>>) {
    const mockPrisma: Record<string, unknown> = {
      opticalBrand: {
        findUnique: jest.fn().mockResolvedValue({ id: 'brand-1', code: 'ESSILOR', name: 'Essilor' }),
        findMany: jest.fn().mockResolvedValue([{ id: 'brand-1', code: 'ESSILOR', name: 'Essilor' }]),
        create: jest.fn(),
      },
      opticalProduct: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'prod-1',
            sku: 'ESS-CRZ-160',
            name: 'Essilor Crizal Rock 1.60',
            category: OpticalProductCategory.LENS,
            refractiveIndex: '1.60',
            manufacturerPrice: 2000000,
            costPrice: 1200000,
            sellPrice: 1850000,
            brand: { id: 'brand-1', code: 'ESSILOR', name: 'Essilor' },
          },
        ]),
        findUnique: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
      opticalPriceBatch: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'batch-1', batchCode: 'BG20261204-0001' }),
      },
      opticalPriceHistory: {
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockPrisma)),
      ...overrides,
    };

    const service = new OpticalCatalogService(mockPrisma as never, mockAuditLog as never);
    return { service, mockPrisma };
  }

  it('previews bulk brand price increase (+10% & sync sellPrice with 5% discount) without mutating DB', async () => {
    const { service, mockPrisma } = buildService();
    const res = await service.bulkAdjustBrandPrices(
      {
        brandId: 'brand-1',
        targetField: 'MANUFACTURER',
        adjustmentType: 'PERCENT',
        adjustmentValue: 10,
        syncSellFromManufacturer: true,
        sellDiscountPct: 5,
        roundingStep: 10000,
        dryRun: true,
        reason: 'Essilor +10% Q4',
      },
      'admin-1',
    );

    expect(res.dryRun).toBe(true);
    expect(res.changedCount).toBe(1);
    expect(res.previewItems[0].newManufacturerPrice).toBe(2200000);
    // 2,200,000 * 0.95 = 2,090,000
    expect(res.previewItems[0].newSellPrice).toBe(2090000);
    expect((mockPrisma.opticalProduct as { update: jest.Mock }).update).not.toHaveBeenCalled();
  });

  it('applies bulk brand price update and writes OpticalPriceBatch + OpticalPriceHistory', async () => {
    const { service, mockPrisma } = buildService();
    const res = await service.bulkAdjustBrandPrices(
      {
        brandId: 'brand-1',
        targetField: 'MANUFACTURER',
        adjustmentType: 'PERCENT',
        adjustmentValue: 10,
        syncSellFromManufacturer: true,
        sellDiscountPct: 5,
        roundingStep: 10000,
        dryRun: false,
        reason: 'Essilor +10% Q4',
      },
      'admin-1',
    );

    expect(res.dryRun).toBe(false);
    expect(res.batchCode).toBe('BG20261204-0001');
    expect((mockPrisma.opticalProduct as { update: jest.Mock }).update).toHaveBeenCalledTimes(1);
    expect(
      (mockPrisma.opticalPriceHistory as { create: jest.Mock }).create,
    ).toHaveBeenCalledTimes(1);
  });

  it('generates valid Excel template and imports it cleanly', async () => {
    const { service, mockPrisma } = buildService();
    const buffer = service.buildBrandPriceTemplateXlsx();
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(500);

    (mockPrisma.opticalProduct as { findUnique: jest.Mock }).findUnique
      .mockResolvedValueOnce({
        id: 'prod-1',
        sku: 'ESS-CRZ-160',
        manufacturerPrice: 2000000,
        costPrice: 1200000,
        sellPrice: 1850000,
      })
      .mockResolvedValueOnce(null);

    (mockPrisma.opticalBrand as { create: jest.Mock }).create.mockResolvedValue({
      id: 'brand-rb',
      code: 'RAYBAN',
      name: 'Ray-Ban',
    });
    (mockPrisma.opticalProduct as { create: jest.Mock }).create.mockResolvedValue({
      id: 'prod-2',
      sku: 'RB-5154-BLK',
    });

    const report = await service.importBrandPriceXlsx(buffer, 'admin-1');
    expect(report.totalRows).toBe(2);
    expect(report.updatedCount).toBe(1);
    expect(report.createdCount).toBe(1);
    expect(report.errors).toHaveLength(0);
    expect(report.batchCode).toBeTruthy();
  });
});
