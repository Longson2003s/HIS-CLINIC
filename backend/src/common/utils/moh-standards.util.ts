/**
 * Chuẩn hóa & Kiểm tra Mã Y tế theo quy định Bộ Y tế Việt Nam:
 * 1. Mã dược quốc gia / Số ĐKLH (Cục Quản lý Dược - TT 08/2022/TT-BYT, TT 27/2021/TT-BYT)
 * 2. Mã đơn thuốc quốc gia 14 ký tự (TT 27/2021/TT-BYT & TT 04/2022/TT-BYT)
 * 3. Mã dịch vụ kỹ thuật chuẩn BYT / Mã tương đương BHXH-BYT (TT 43/2013, TT 21/2017, TT 23/2024/TT-BYT)
 */

export interface MohCodeValidationResult {
  valid: boolean;
  normalized: string;
  standardFormat?: string;
  reason?: string;
}

/**
 * Các mẫu Số ĐKLH / Mã thuốc quốc gia hợp lệ do Bộ Y tế (Cục QLD / Cục YDCT) cấp:
 * - Định dạng truyền thống: VD-28345-17, VN-21567-18, VS-1234-15, VNA-1234-15, VNB-1234-15,
 *   VN2-123-15, VD2-123-15, VN3-123-15, QLDB-123-15, QLSP-123-15, QLVX-123-15,
 *   GC-123-15, SP-123-15, NC-123-15, VCT-123-15, VDL-123-15, DCT-123-15, GCN-123-15
 * - Định dạng mới 12-13 chữ số theo Thông tư 08/2022/TT-BYT (VD: 893100123423, 893110234524)
 * - Định dạng mã thuốc quốc gia mở rộng có tiền tố chuẩn BYT (VD: DQ-..., SDK-...)
 */
const CLASSIC_MOH_DRUG_REGEX =
  /^(VD|VN|VS|VNA|VNB|VN1|VN2|VN3|VD1|VD2|VD3|QLDB|QLSP|QLVX|GC|GCN|SP|NC|VCT|VDL|DCT|SDK|DQ)-[A-Z0-9]{2,12}-[A-Z0-9]{2,6}$/i;

const TT08_NUMERIC_DRUG_REGEX = /^\d{12,13}$/;

const SLASH_MOH_DRUG_REGEX =
  /^(VD|VN|VS|VNA|VNB|VN1|VN2|VN3|VD1|VD2|VD3|QLDB|QLSP|QLVX|GC|SP|VCT|VDL|DCT)[-/\s][A-Z0-9]{2,12}[-/\s]\d{2,4}$/i;

export function validateVietnamNationalDrugCode(rawCode?: string | null): MohCodeValidationResult {
  const trimmed = (rawCode ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      reason: 'Thiếu Mã dược quốc gia / Số ĐKLH theo quy định Bộ Y tế',
    };
  }

  const normalized = trimmed.toUpperCase().replace(/\s+/g, '');

  if (TT08_NUMERIC_DRUG_REGEX.test(normalized)) {
    return {
      valid: true,
      normalized,
      standardFormat: 'TT 08/2022/TT-BYT (12-13 chữ số)',
    };
  }

  if (CLASSIC_MOH_DRUG_REGEX.test(normalized)) {
    return {
      valid: true,
      normalized,
      standardFormat: 'Số ĐKLH Cục Quản lý Dược (BYT)',
    };
  }

  if (SLASH_MOH_DRUG_REGEX.test(trimmed)) {
    const dashed = trimmed.toUpperCase().replace(/[/\s]+/g, '-');
    return {
      valid: true,
      normalized: dashed,
      standardFormat: 'Số ĐKLH Cục Quản lý Dược (BYT)',
    };
  }

  return {
    valid: false,
    normalized,
    reason:
      'Mã thuốc chưa đúng chuẩn BYT (VD hợp lệ: VD-28345-17, VN-21567-18, QLDB-123-19 hoặc mã 12 số TT 08/2022 như 893100123423)',
  };
}

/**
 * Kiểm tra mã đơn thuốc quốc gia 14 ký tự theo Thông tư 27/2021/TT-BYT:
 * [5 ký tự Mã CSKCB][7 ký tự ngẫu nhiên A-Z0-9]-[Loại đơn c/h/n]
 */
export function validateVietnamNationalPrescriptionCode(
  rawCode?: string | null,
  expectedMaCskcb?: string | null,
): MohCodeValidationResult {
  const normalized = (rawCode ?? '').trim();
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      reason: 'Thiếu mã đơn thuốc quốc gia 14 ký tự',
    };
  }

  if (normalized.length !== 14 || !/^[A-Z0-9]{5}[A-Z0-9]{7}-[chn]$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason:
        'Mã đơn thuốc không đúng chuẩn 14 ký tự TT 27/2021/TT-BYT ([5 ký tự CSKCB][7 ký tự A-Z0-9]-[c|h|n])',
    };
  }

  if (expectedMaCskcb) {
    const facility = expectedMaCskcb.trim().toUpperCase();
    if (facility.length === 5 && !normalized.startsWith(facility)) {
      return {
        valid: false,
        normalized,
        reason: `5 ký tự đầu của mã đơn (${normalized.slice(0, 5)}) không khớp Mã CSKCB phòng khám (${facility})`,
      };
    }
  }

  const rxType = normalized.slice(-1);
  const typeLabel =
    rxType === 'n'
      ? 'Đơn thuốc gây nghiện (n)'
      : rxType === 'h'
        ? 'Đơn thuốc hướng thần (h)'
        : 'Đơn thuốc cơ bản (c)';

  return {
    valid: true,
    normalized,
    standardFormat: `TT 27/2021/TT-BYT - ${typeLabel}`,
  };
}

/**
 * Kiểm tra mã kỹ thuật chuẩn Bộ Y tế / mã tương đương BHXH-BYT (TT 43/2013, TT 23/2024/TT-BYT)
 * Ví dụ: 01.0001, 22.0085, 18.0001.0001
 */
export function validateVietnamTechnicalCode(rawCode?: string | null): MohCodeValidationResult {
  const normalized = (rawCode ?? '').trim().toUpperCase();
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      reason: 'Thiếu mã kỹ thuật chuẩn BYT',
    };
  }

  if (/^\d{2}\.\d{4}(\.\d{4})?$/.test(normalized) || /^[A-Z0-9]{2,4}\.\d{3,5}(\.\d{2,4})?$/.test(normalized)) {
    return {
      valid: true,
      normalized,
      standardFormat: 'Danh mục KT chuẩn BYT (TT 23/2024/TT-BYT)',
    };
  }

  return {
    valid: false,
    normalized,
    reason: 'Mã kỹ thuật BYT chưa đúng định dạng (VD chuẩn: 01.0001, 22.0085, 18.0001.0001)',
  };
}

/**
 * Chuẩn hóa chuỗi tiếng Việt không dấu để so khớp tên dịch vụ / header Excel linh hoạt
 */
export function normalizeVietnameseKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
