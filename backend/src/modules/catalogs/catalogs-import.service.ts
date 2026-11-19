import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { DrugType, ServiceCategory } from '@prisma/client';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import {
  normalizeVietnameseKey,
  validateVietnamNationalDrugCode,
} from '../../common/utils/moh-standards.util';

export interface XlsxImportRowError {
  row: number;
  code: string;
  name?: string;
  message: string;
}

export interface XlsxImportReport {
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  linkedStandardCount?: number;
  skippedCount: number;
  errors: XlsxImportRowError[];
}

export interface DavDrugLookupItem {
  soDangKy: string;
  soDangKyCu: string;
  tenThuoc: string;
  hoatChatChinh: string;
  hamLuong: string;
  dangBaoChe: string;
  tenDuongDung: string;
  congTySanXuat: string;
  nuocSanXuat: string;
  isHetHan: boolean;
}

@Injectable()
export class CatalogsImportService {
  private readonly logger = new Logger(CatalogsImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  // ===========================================================================
  // HELPERS
  // ===========================================================================

  private parseWorkbookRows(buffer: Buffer): Record<string, unknown>[] {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('File tải lên rỗng hoặc không hợp lệ');
    }
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    if (!workbook.SheetNames.length) {
      throw new BadRequestException('File Excel không có sheet dữ liệu nào');
    }
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: false,
    });
    if (!rawRows.length) {
      throw new BadRequestException('File Excel không có dòng dữ liệu nào');
    }
    return rawRows;
  }

  private getCellByAliases(row: Record<string, unknown>, aliases: string[]): string {
    const entries = Object.entries(row);
    const normalizedAliases = aliases.map((a) => normalizeVietnameseKey(a));

    for (const alias of normalizedAliases) {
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

  private parseNumber(raw: string, fallback = 0): number {
    if (!raw) return fallback;
    const cleaned = raw.replace(/[^\d.,-]/g, '').trim();
    if (!cleaned) return fallback;
    // Handle Vietnamese thousand separators like 120,000 or 120.000
    if (/^\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
      return Number(cleaned.replace(/[.,]/g, ''));
    }
    const normalized = cleaned.replace(/,/g, '');
    const num = Number(normalized);
    return Number.isFinite(num) && num >= 0 ? num : fallback;
  }

  private parseBoolean(raw: string, fallback = true): boolean {
    if (!raw) return fallback;
    const n = normalizeVietnameseKey(raw);
    if (['0', 'false', 'khong', 'no', 'ngung', 'khoa', 'inactive'].includes(n)) return false;
    if (['1', 'true', 'co', 'yes', 'hoat dong', 'active'].includes(n)) return true;
    return fallback;
  }

  private inferServiceCategory(rawCategory: string, chapterOrName: string): ServiceCategory {
    const combined = normalizeVietnameseKey(`${rawCategory} ${chapterOrName}`);
    if (rawCategory) {
      const upper = rawCategory.trim().toUpperCase();
      if (upper === 'EXAMINATION' || upper === 'KHAM' || upper === 'KHAM BENH') {
        return ServiceCategory.EXAMINATION;
      }
      if (upper === 'LAB' || upper === 'XN' || upper === 'XET NGHIEM') {
        return ServiceCategory.LAB;
      }
      if (upper === 'IMAGING' || upper === 'CDHA' || upper === 'CHAN DOAN HINH ANH') {
        return ServiceCategory.IMAGING;
      }
      if (upper === 'PROCEDURE' || upper === 'TT' || upper === 'PTTT' || upper === 'THU THUAT') {
        return ServiceCategory.PROCEDURE;
      }
      if (upper === 'OTHER' || upper === 'KHAC') {
        return ServiceCategory.OTHER;
      }
    }

    if (combined.includes('kham ')) return ServiceCategory.EXAMINATION;
    if (
      combined.includes('huyet hoc') ||
      combined.includes('hoa sinh') ||
      combined.includes('sinh hoa') ||
      combined.includes('vi sinh') ||
      combined.includes('mien dich') ||
      combined.includes('xet nghiem') ||
      combined.includes('test nhanh') ||
      combined.includes('dinh luong') ||
      combined.includes('te bao mau') ||
      combined.includes('glucose') ||
      combined.includes('hbs') ||
      combined.includes('hcv')
    ) {
      return ServiceCategory.LAB;
    }
    if (
      combined.includes('dien quang') ||
      combined.includes('sieu am') ||
      combined.includes('x quang') ||
      combined.includes('xquang') ||
      combined.includes('ct ') ||
      combined.includes('mri') ||
      combined.includes('dien tim') ||
      combined.includes('ecg') ||
      combined.includes('chan doan hinh anh')
    ) {
      return ServiceCategory.IMAGING;
    }
    if (
      combined.includes('thu thuat') ||
      combined.includes('ky thuat chung') ||
      combined.includes('tiem') ||
      combined.includes('truyen') ||
      combined.includes('khi dung') ||
      combined.includes('noi soi') ||
      combined.includes('canuyn') ||
      combined.includes('bop bong') ||
      combined.includes('ho hap') ||
      combined.includes('tuan hoan') ||
      combined.includes('hoi phuc nhip')
    ) {
      return ServiceCategory.PROCEDURE;
    }
    return ServiceCategory.OTHER;
  }

  private parseDrugType(rawType: string, nameOrActive = ''): DrugType {
    const n = normalizeVietnameseKey(`${rawType}`);
    const upper = rawType.trim().toUpperCase();
    if (upper === 'NARCOTIC' || n.includes('gay nghien') || n === 'n') {
      return DrugType.NARCOTIC;
    }
    if (upper === 'PSYCHOTROPIC' || n.includes('huong than') || n === 'h') {
      return DrugType.PSYCHOTROPIC;
    }
    if (upper === 'ANTIBIOTIC' || n.includes('khang sinh')) {
      return DrugType.ANTIBIOTIC;
    }
    if (upper === 'NORMAL' || n.includes('thong thuong') || n.includes('thuong') || n === 'c') {
      return DrugType.NORMAL;
    }
    // Check controlled substances by active ingredient as safety guard
    const ingNorm = normalizeVietnameseKey(nameOrActive);
    if (['morphin', 'fentanyl', 'pethidin', 'methadon', 'codein'].some((k) => ingNorm.includes(k))) {
      return DrugType.NARCOTIC;
    }
    if (['diazepam', 'midazolam', 'alprazolam', 'zolpidem', 'phenobarbital', 'clonazepam', 'lorazepam', 'bromazepam'].some((k) => ingNorm.includes(k))) {
      return DrugType.PSYCHOTROPIC;
    }
    return DrugType.NORMAL;
  }

  /**
   * Chuẩn hóa mã liên kết kỹ thuật BYT (VD: "2.85; 21.14" -> "2.85", "23234" -> "23.234")
   */
  private normalizeTechnicalCode(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    // Take first code if semicolon/comma separated
    const first = trimmed.split(/[;,]/)[0].trim().toUpperCase();
    // Fix Excel dot-stripped 5-digit BYT code like "23234" -> "23.234"
    if (/^\d{5}$/.test(first)) {
      return `${first.slice(0, 2)}.${first.slice(2)}`;
    }
    return first;
  }

  // ===========================================================================
  // 1. TEMPLATES (.XLSX DOWNLOAD)
  // ===========================================================================

  buildServicesTemplateXlsx(): Buffer {
    const wb = XLSX.utils.book_new();
    const rows = [
      {
        ma_dv: 'DV-KHAM-NOI',
        ma_ky_thuat_byt: '01.0001',
        ten_dich_vu: 'Khám nội tổng quát',
        nhom_dich_vu: 'EXAMINATION',
        don_vi: 'Lần',
        don_gia: 250000,
        ma_phong_mac_dinh: 'PK-NOI-01',
        ten_chuong_byt: '1. Khám bệnh',
        quyet_dinh_phe_duyet: 'TT 23/2024/TT-BYT',
        dang_hoat_dong: 'TRUE',
      },
      {
        ma_dv: 'CDHA-ECG',
        ma_ky_thuat_byt: '19.0001',
        ten_dich_vu: 'Ghi điện tim thường',
        nhom_dich_vu: 'IMAGING',
        don_vi: 'Lần',
        don_gia: 120000,
        ma_phong_mac_dinh: 'CLS-SA-01',
        ten_chuong_byt: '2. Tuần hoàn',
        quyet_dinh_phe_duyet: 'TT 23/2024/TT-BYT',
        dang_hoat_dong: 'TRUE',
      },
      {
        ma_dv: 'XN-CTM',
        ma_ky_thuat_byt: '22.0001',
        ten_dich_vu: 'Tổng phân tích tế bào máu ngoại vi',
        nhom_dich_vu: 'LAB',
        don_vi: 'Lần',
        don_gia: 120000,
        ma_phong_mac_dinh: 'CLS-XN-01',
        ten_chuong_byt: '25. Huyết học',
        quyet_dinh_phe_duyet: 'TT 23/2024/TT-BYT',
        dang_hoat_dong: 'TRUE',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 16 },
      { wch: 18 },
      { wch: 38 },
      { wch: 16 },
      { wch: 10 },
      { wch: 14 },
      { wch: 18 },
      { wch: 22 },
      { wch: 24 },
      { wch: 15 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'DM_KyThuat');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  buildMedicinesTemplateXlsx(): Buffer {
    const wb = XLSX.utils.book_new();
    const rows = [
      {
        ma_noi_bo: 'THUOC-001',
        ma_duoc_quoc_gia: '800110991824',
        ten_thuoc: 'Medrol 16mg',
        hoat_chat: 'Methylprednisolone',
        ham_luong: '16mg',
        dang_bao_che: 'Viên nén',
        duong_dung: 'Uống',
        don_vi: 'Viên',
        loai_thuoc: 'NORMAL',
        don_gia: 4406,
        ton_kho: 500,
        dang_hoat_dong: 'TRUE',
      },
      {
        ma_noi_bo: 'THUOC-002',
        ma_duoc_quoc_gia: 'VN-21567-18',
        ten_thuoc: 'Augmentin 1g',
        hoat_chat: 'Amoxicillin + Acid Clavulanic',
        ham_luong: '875mg/125mg',
        dang_bao_che: 'Viên nén bao phim',
        duong_dung: 'Uống',
        don_vi: 'Viên',
        loai_thuoc: 'ANTIBIOTIC',
        don_gia: 19516,
        ton_kho: 300,
        dang_hoat_dong: 'TRUE',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 14 },
      { wch: 18 },
      { wch: 28 },
      { wch: 30 },
      { wch: 16 },
      { wch: 20 },
      { wch: 14 },
      { wch: 10 },
      { wch: 14 },
      { wch: 12 },
      { wch: 10 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'DM_Thuoc_BYT');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  buildStandardTechnicalTemplateXlsx(): Buffer {
    const wb = XLSX.utils.book_new();
    const rows = [
      {
        ma_ky_thuat_byt: '01.0001',
        ten_ky_thuat: 'Khám bệnh (Phòng khám đa khoa / Nội tổng quát)',
        nhom_chuyen_khoa: 'Khám bệnh',
        nhom_dich_vu: 'EXAMINATION',
        phan_loai_pttt: 'KPL',
        van_ban_ban_hanh: 'TT 23/2024/TT-BYT',
        gia_tham_chieu: 42100,
      },
      {
        ma_ky_thuat_byt: '18.15',
        ten_ky_thuat: 'Siêu âm ổ bụng (gan mật, tụy, lách, thận, bàng quang)',
        nhom_chuyen_khoa: '23. Điện quang',
        nhom_dich_vu: 'IMAGING',
        phan_loai_pttt: 'KPL',
        van_ban_ban_hanh: 'TT 23/2024/TT-BYT',
        gia_tham_chieu: 49300,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 18 },
      { wch: 46 },
      { wch: 24 },
      { wch: 16 },
      { wch: 14 },
      { wch: 22 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'DMKT_Chuan_BYT');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  // ===========================================================================
  // 2. IMPORT SERVICES / DMKT (.XLSX) + AUTO-LINK STANDARD TECHNICAL CATALOG
  // ===========================================================================

  async importServicesXlsx(
    buffer: Buffer,
    actorId: string,
    ipAddress?: string,
  ): Promise<XlsxImportReport> {
    const rows = this.parseWorkbookRows(buffer);

    const [rooms, standardCatalog] = await Promise.all([
      this.prisma.room.findMany({ select: { id: true, code: true, roomType: true } }),
      this.prisma.standardTechnicalCatalog.findMany(),
    ]);

    const roomByCode = new Map(rooms.map((r) => [r.code.toUpperCase(), r.id]));
    const defaultRoomByCategory = new Map<ServiceCategory, string>();
    for (const r of rooms) {
      if (r.roomType === 'CONSULTATION' && !defaultRoomByCategory.has('EXAMINATION')) {
        defaultRoomByCategory.set('EXAMINATION', r.id);
      }
      if (r.roomType === 'LAB' && !defaultRoomByCategory.has('LAB')) {
        defaultRoomByCategory.set('LAB', r.id);
      }
      if (r.roomType === 'IMAGING' && !defaultRoomByCategory.has('IMAGING')) {
        defaultRoomByCategory.set('IMAGING', r.id);
      }
      if (r.roomType === 'PROCEDURE' && !defaultRoomByCategory.has('PROCEDURE')) {
        defaultRoomByCategory.set('PROCEDURE', r.id);
      }
    }

    const stdByCode = new Map(standardCatalog.map((s) => [s.code.toUpperCase(), s]));
    const stdByNormName = new Map(
      standardCatalog.map((s) => [normalizeVietnameseKey(s.name), s]),
    );

    let createdCount = 0;
    let updatedCount = 0;
    let linkedStandardCount = 0;
    const errors: XlsxImportRowError[] = [];

    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2; // Excel row index (row 1 is header)
      const row = rows[i];

      const name = this.getCellByAliases(row, [
        'ten_dich_vu',
        'ten dich vu',
        'ten ky thuat phu luc 2',
        'ten ky thuat moi',
        'ten ky thuat',
        'name',
      ]).replace(/\s+/g, ' ');

      if (!name) {
        // Skip empty trailing rows silently if entire row is blank
        const hasAnyValue = Object.values(row).some((v) => String(v ?? '').trim() !== '');
        if (!hasAnyValue) continue;
        errors.push({ row: rowNum, code: '', message: 'Thiếu tên dịch vụ / tên kỹ thuật' });
        continue;
      }

      const rawStt = this.getCellByAliases(row, ['stt', 'so thu tu']);
      const rawCode = this.getCellByAliases(row, ['ma_dv', 'ma dich vu', 'ma_dich_vu', 'code']);
      const rawBytCode = this.getCellByAliases(row, [
        'ma_ky_thuat_byt',
        'ma ky thuat byt',
        'ma lien ket',
        'ma tuong duong',
        'nationalServiceCode',
        'standardTechnicalCode',
      ]);
      const rawChapter = this.getCellByAliases(row, [
        'ten_chuong',
        'ten chuong',
        'nhom chuyen khoa',
        'specialtyGroup',
      ]);
      const rawCategory = this.getCellByAliases(row, [
        'nhom_dich_vu',
        'nhom dich vu',
        'nhom',
        'category',
      ]);
      const rawDecision = this.getCellByAliases(row, [
        'quyet dinh phe duyet',
        'van ban ban hanh',
        'circularRef',
      ]);
      const rawUnit = this.getCellByAliases(row, ['don_vi', 'don vi', 'unit']) || 'Lần';
      const rawPrice = this.getCellByAliases(row, [
        'don_gia',
        'don gia',
        'gia dmkt',
        'gia',
        'unitPrice',
      ]);
      const rawRoomCode = this.getCellByAliases(row, [
        'ma_phong_mac_dinh',
        'ma phong',
        'defaultRoomCode',
      ]);
      const rawActive = this.getCellByAliases(row, ['dang_hoat_dong', 'hoat dong', 'isActive']);

      const category = this.inferServiceCategory(rawCategory, `${rawChapter} ${name}`);
      const unitPrice = this.parseNumber(rawPrice, 0);
      const isActive = this.parseBoolean(rawActive, true);
      const normalizedBytCode = this.normalizeTechnicalCode(rawBytCode);

      // Resolve or create StandardTechnicalCatalog link
      let matchedStdCode: string | null = null;
      if (normalizedBytCode) {
        const existingStd = stdByCode.get(normalizedBytCode);
        if (existingStd) {
          matchedStdCode = existingStd.code;
        } else {
          // Auto-register official BYT code from TT 23/2024 sheet into standard_technical_catalog
          const createdStd = await this.prisma.standardTechnicalCatalog.upsert({
            where: { code: normalizedBytCode },
            update: {
              name: name.slice(0, 300),
              ...(rawChapter ? { specialtyGroup: rawChapter } : {}),
              ...(rawDecision ? { circularRef: rawDecision } : {}),
            },
            create: {
              code: normalizedBytCode,
              name: name.slice(0, 300),
              specialtyGroup: rawChapter || 'Kỹ thuật chuyên môn',
              category,
              surgicalClass: category === 'PROCEDURE' ? 'L3' : 'KPL',
              circularRef: rawDecision || 'TT 23/2024/TT-BYT',
              referencePrice: unitPrice > 0 ? unitPrice : null,
            },
          });
          stdByCode.set(createdStd.code.toUpperCase(), createdStd);
          stdByNormName.set(normalizeVietnameseKey(createdStd.name), createdStd);
          matchedStdCode = createdStd.code;
        }
      } else {
        // Smart auto-link by normalized name against standard_technical_catalog
        const normName = normalizeVietnameseKey(name);
        const exactStd = stdByNormName.get(normName);
        if (exactStd) {
          matchedStdCode = exactStd.code;
        } else {
          for (const std of standardCatalog) {
            const stdNorm = normalizeVietnameseKey(std.name);
            if (
              (normName.length >= 8 && stdNorm.includes(normName)) ||
              (stdNorm.length >= 8 && normName.includes(stdNorm))
            ) {
              matchedStdCode = std.code;
              break;
            }
          }
        }
      }

      // Generate deterministic service code if clinic sheet (like DMKT_PKNOI.xlsx) doesn't have one
      const prefix =
        category === 'EXAMINATION'
          ? 'KB'
          : category === 'LAB'
            ? 'XN'
            : category === 'IMAGING'
              ? 'CDHA'
              : category === 'PROCEDURE'
                ? 'TT'
                : 'DV';
      const generatedCode = rawCode
        ? rawCode.trim().toUpperCase()
        : matchedStdCode
          ? `${prefix}-${matchedStdCode.replace(/[^A-Z0-9]/g, '')}-${rawStt || i + 1}`
          : `${prefix}-PKN-${String(rawStt || i + 1).padStart(3, '0')}`;
      const serviceCode = generatedCode.slice(0, 50);

      const defaultRoomId =
        (rawRoomCode ? roomByCode.get(rawRoomCode.toUpperCase()) : undefined) ??
        defaultRoomByCategory.get(category) ??
        null;

      try {
        const existing = await this.prisma.service.findUnique({ where: { code: serviceCode } });
        if (existing) {
          await this.prisma.service.update({
            where: { code: serviceCode },
            data: {
              name: name.slice(0, 255),
              category,
              unit: rawUnit.slice(0, 50),
              unitPrice,
              nationalServiceCode: matchedStdCode || normalizedBytCode || existing.nationalServiceCode,
              standardTechnicalCode: matchedStdCode || existing.standardTechnicalCode,
              ...(defaultRoomId ? { defaultRoomId } : {}),
              isActive,
            },
          });
          updatedCount++;
        } else {
          await this.prisma.service.create({
            data: {
              code: serviceCode,
              name: name.slice(0, 255),
              category,
              unit: rawUnit.slice(0, 50),
              unitPrice,
              nationalServiceCode: matchedStdCode || normalizedBytCode || null,
              standardTechnicalCode: matchedStdCode,
              defaultRoomId,
              isActive,
            },
          });
          createdCount++;
        }

        if (matchedStdCode) {
          linkedStandardCount++;
        }
      } catch (err) {
        errors.push({
          row: rowNum,
          code: serviceCode,
          name,
          message: err instanceof Error ? err.message : 'Lỗi lưu dịch vụ',
        });
      }
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'SERVICE_IMPORT_XLSX',
      entityType: 'Service',
      entityId: 'BULK_XLSX',
      newValues: {
        totalRows: rows.length,
        createdCount,
        updatedCount,
        linkedStandardCount,
        errorCount: errors.length,
      },
      ipAddress,
    });

    return {
      totalRows: rows.length,
      createdCount,
      updatedCount,
      linkedStandardCount,
      skippedCount: errors.length,
      errors,
    };
  }

  // ===========================================================================
  // 3. IMPORT STANDARD TECHNICAL CATALOG (.XLSX)
  // ===========================================================================

  async importStandardTechnicalsXlsx(
    buffer: Buffer,
    actorId: string,
    ipAddress?: string,
  ): Promise<XlsxImportReport> {
    const rows = this.parseWorkbookRows(buffer);
    let createdCount = 0;
    let updatedCount = 0;
    const errors: XlsxImportRowError[] = [];

    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2;
      const row = rows[i];

      const rawCode = this.getCellByAliases(row, [
        'ma_ky_thuat_byt',
        'ma ky thuat',
        'ma lien ket',
        'ma tuong duong',
        'code',
      ]);
      const name = this.getCellByAliases(row, [
        'ten_ky_thuat',
        'ten ky thuat phu luc 2',
        'ten ky thuat',
        'name',
      ]).replace(/\s+/g, ' ');

      if (!rawCode && !name) continue;
      const code = this.normalizeTechnicalCode(rawCode);
      if (!code || !name) {
        errors.push({
          row: rowNum,
          code: rawCode,
          name,
          message: 'Bắt buộc có Mã kỹ thuật chuẩn BYT và Tên kỹ thuật',
        });
        continue;
      }

      const specialtyGroup =
        this.getCellByAliases(row, ['nhom_chuyen_khoa', 'ten chuong', 'specialtyGroup']) ||
        'Kỹ thuật chuyên môn';
      const rawCategory = this.getCellByAliases(row, ['nhom_dich_vu', 'nhom', 'category']);
      const category = this.inferServiceCategory(rawCategory, `${specialtyGroup} ${name}`);
      const surgicalClass =
        this.getCellByAliases(row, ['phan_loai_pttt', 'loai pttt', 'surgicalClass']) ||
        (category === 'PROCEDURE' ? 'L3' : 'KPL');
      const circularRef =
        this.getCellByAliases(row, ['van_ban_ban_hanh', 'quyet dinh', 'circularRef']) ||
        'TT 23/2024/TT-BYT';
      const rawPrice = this.getCellByAliases(row, ['gia_tham_chieu', 'gia dmkt', 'referencePrice']);
      const referencePrice = rawPrice ? this.parseNumber(rawPrice, 0) : null;

      try {
        const existing = await this.prisma.standardTechnicalCatalog.findUnique({ where: { code } });
        if (existing) {
          await this.prisma.standardTechnicalCatalog.update({
            where: { code },
            data: {
              name: name.slice(0, 300),
              specialtyGroup: specialtyGroup.slice(0, 150),
              category,
              surgicalClass: surgicalClass.slice(0, 30),
              circularRef: circularRef.slice(0, 100),
              referencePrice,
            },
          });
          updatedCount++;
        } else {
          await this.prisma.standardTechnicalCatalog.create({
            data: {
              code: code.slice(0, 50),
              name: name.slice(0, 300),
              specialtyGroup: specialtyGroup.slice(0, 150),
              category,
              surgicalClass: surgicalClass.slice(0, 30),
              circularRef: circularRef.slice(0, 100),
              referencePrice,
            },
          });
          createdCount++;
        }
      } catch (err) {
        errors.push({
          row: rowNum,
          code,
          name,
          message: err instanceof Error ? err.message : 'Lỗi lưu DMKT chuẩn BYT',
        });
      }
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'STANDARD_TECHNICAL_IMPORT_XLSX',
      entityType: 'StandardTechnicalCatalog',
      entityId: 'BULK_XLSX',
      newValues: { totalRows: rows.length, createdCount, updatedCount, errorCount: errors.length },
      ipAddress,
    });

    return {
      totalRows: rows.length,
      createdCount,
      updatedCount,
      skippedCount: errors.length,
      errors,
    };
  }

  // ===========================================================================
  // 4. IMPORT MEDICINES (.XLSX) WITH STRICT VIETNAM MOH DRUG CODE VALIDATION
  // ===========================================================================

  async importMedicinesXlsx(
    buffer: Buffer,
    actorId: string,
    ipAddress?: string,
  ): Promise<XlsxImportReport> {
    const rows = this.parseWorkbookRows(buffer);
    let createdCount = 0;
    let updatedCount = 0;
    const errors: XlsxImportRowError[] = [];

    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2;
      const row = rows[i];

      const name = this.getCellByAliases(row, [
        'ten_thuoc',
        'ten thuoc',
        'ten thuong mai',
        'name',
      ]).replace(/\s+/g, ' ');
      const rawInternalCode = this.getCellByAliases(row, [
        'ma_noi_bo',
        'ma noi bo',
        'ma thuoc noi bo',
        'internalCode',
        'ma',
      ]);

      if (!name && !rawInternalCode) continue;

      const rawNationalDrugCode = this.getCellByAliases(row, [
        'ma_duoc_quoc_gia',
        'ma duoc quoc gia',
        'so_dklh',
        'so dklh',
        'so dang ky',
        'ma_thuoc_quoc_gia',
        'nationalDrugCode',
      ]);
      const activeIngredient =
        this.getCellByAliases(row, ['hoat_chat', 'hoat chat', 'activeIngredient']) || name;
      const concentration = this.getCellByAliases(row, ['ham_luong', 'ham luong', 'concentration']);
      const dosageForm = this.getCellByAliases(row, ['dang_bao_che', 'dang bao che', 'dosageForm']);
      const route = this.getCellByAliases(row, ['duong_dung', 'duong dung', 'route']);
      const unit = this.getCellByAliases(row, ['don_vi', 'don vi', 'unit']) || 'Viên';
      const rawDrugType = this.getCellByAliases(row, [
        'loai_thuoc',
        'loai thuoc',
        'phan loai',
        'nhom thuoc',
        'drugType',
      ]);
      const rawPrice = this.getCellByAliases(row, ['don_gia', 'don gia', 'gia ban', 'unitPrice']);
      const rawStock = this.getCellByAliases(row, ['ton_kho', 'ton kho', 'stockQuantity']);
      const rawActive = this.getCellByAliases(row, ['dang_hoat_dong', 'hoat dong', 'isActive']);

      if (!name) {
        errors.push({ row: rowNum, code: rawInternalCode, message: 'Thiếu tên thuốc' });
        continue;
      }

      const internalCode = (rawInternalCode || `THUOC-${String(i + 1).padStart(4, '0')}`)
        .trim()
        .toUpperCase()
        .slice(0, 50);

      // STRICT Vietnam MOH Drug Code check (TT 27/2021 & TT 08/2022/TT-BYT)
      const mohCheck = validateVietnamNationalDrugCode(rawNationalDrugCode);
      if (!mohCheck.valid) {
        errors.push({
          row: rowNum,
          code: internalCode,
          name,
          message: mohCheck.reason || 'Mã dược quốc gia không đúng chuẩn Bộ Y tế',
        });
        continue;
      }

      const drugType = this.parseDrugType(rawDrugType, `${name} ${activeIngredient}`);
      const unitPrice = this.parseNumber(rawPrice, 0);
      const stockQuantity = Math.round(this.parseNumber(rawStock, 100));
      const isActive = this.parseBoolean(rawActive, true);

      try {
        const existing = await this.prisma.medicine.findUnique({ where: { internalCode } });
        if (existing) {
          await this.prisma.medicine.update({
            where: { internalCode },
            data: {
              nationalDrugCode: mohCheck.normalized,
              name: name.slice(0, 255),
              activeIngredient: activeIngredient.slice(0, 255),
              concentration: concentration ? concentration.slice(0, 100) : existing.concentration,
              dosageForm: dosageForm ? dosageForm.slice(0, 100) : existing.dosageForm,
              route: route ? route.slice(0, 100) : existing.route,
              unit: unit.slice(0, 50),
              drugType,
              unitPrice,
              stockQuantity,
              isActive,
            },
          });
          updatedCount++;
        } else {
          await this.prisma.medicine.create({
            data: {
              internalCode,
              nationalDrugCode: mohCheck.normalized,
              name: name.slice(0, 255),
              activeIngredient: activeIngredient.slice(0, 255),
              concentration: concentration ? concentration.slice(0, 100) : null,
              dosageForm: dosageForm ? dosageForm.slice(0, 100) : null,
              route: route ? route.slice(0, 100) : null,
              unit: unit.slice(0, 50),
              drugType,
              unitPrice,
              stockQuantity,
              isActive,
            },
          });
          createdCount++;
        }
      } catch (err) {
        errors.push({
          row: rowNum,
          code: internalCode,
          name,
          message: err instanceof Error ? err.message : 'Lỗi lưu thuốc',
        });
      }
    }

    await this.auditLog.record({
      userId: actorId,
      action: 'MEDICINE_IMPORT_XLSX',
      entityType: 'Medicine',
      entityId: 'BULK_XLSX',
      newValues: { totalRows: rows.length, createdCount, updatedCount, errorCount: errors.length },
      ipAddress,
    });

    return {
      totalRows: rows.length,
      createdCount,
      updatedCount,
      skippedCount: errors.length,
      errors,
    };
  }

  // ===========================================================================
  // 5. TRA CỨU TRỰC TIẾP CỔNG CỤC QUẢN LÝ DƯỢC BỘ Y TẾ (dichvucong.dav.gov.vn)
  // ===========================================================================

  async lookupDavDrugPortal(query: string, limit = 10): Promise<DavDrugLookupItem[]> {
    const q = (query || '').trim();
    if (q.length < 2) return [];

    try {
      const response = await axios.post(
        'https://dichvucong.dav.gov.vn/api/services/app/soDangKy/GetAllPublicServerPaging',
        {
          SoDangKyThuoc: { tenThuoc: q },
          maxResultCount: Math.min(Math.max(limit, 1), 30),
          skipCount: 0,
          KichHoat: true,
        },
        {
          timeout: 12_000,
          headers: { 'Content-Type': 'application/json' },
        },
      );

      const items = (response.data?.result?.items ?? []) as Record<string, unknown>[];
      return items.map((it) => {
        const basic = (it.thongTinThuocCoBan ?? {}) as Record<string, unknown>;
        const mfr = (it.congTySanXuat ?? {}) as Record<string, unknown>;
        return {
          soDangKy: String(it.soDangKy ?? '').trim(),
          soDangKyCu: String(it.soDangKyCu ?? '').trim(),
          tenThuoc: String(it.tenThuoc ?? '').trim(),
          hoatChatChinh: String(basic.hoatChatChinh ?? '').trim(),
          hamLuong: String(basic.hamLuong ?? '').trim(),
          dangBaoChe: String(basic.dangBaoChe ?? '').trim(),
          tenDuongDung: String(basic.tenDuongDung ?? '').trim(),
          congTySanXuat: String(mfr.tenCongTySanXuat ?? '').trim(),
          nuocSanXuat: String(mfr.nuocSanXuat ?? '').trim(),
          isHetHan: Boolean(it.isHetHan),
        };
      });
    } catch (err) {
      this.logger.warn(
        `DAV portal lookup failed for "${q}": ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new BadRequestException(
        'Không thể kết nối Cổng Cục Quản lý Dược (dichvucong.dav.gov.vn) lúc này. Vui lòng thử lại sau.',
      );
    }
  }
}
