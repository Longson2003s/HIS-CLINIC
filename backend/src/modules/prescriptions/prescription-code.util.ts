import { DrugType, PrescriptionType } from '@prisma/client';
import * as crypto from 'crypto';

const ALPHANUMERIC_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Xác định loại đơn 1 ký tự chuẩn Thông tư 27/2021/TT-BYT dựa trên nhóm thuốc kê:
 * - Có thuốc gây nghiện (NARCOTIC) -> 'n'
 * - Có thuốc hướng thần (PSYCHOTROPIC) -> 'h'
 * - Còn lại (NORMAL / ANTIBIOTIC) -> 'c'
 */
export function resolvePrescriptionType(drugTypes: DrugType[]): PrescriptionType {
  if (drugTypes.includes(DrugType.NARCOTIC)) {
    return PrescriptionType.n;
  }
  if (drugTypes.includes(DrugType.PSYCHOTROPIC)) {
    return PrescriptionType.h;
  }
  return PrescriptionType.c;
}

/**
 * Tự sinh Mã đơn thuốc quốc gia đúng chuẩn 14 ký tự Bộ Y tế:
 * [Mã CSKCB 5 ký tự] + [7 ký tự ngẫu nhiên A-Z0-9] + "-" + [Loại đơn 1 ký tự: c/h/n]
 * Ví dụ: 79001A8K92XP-c (5 + 7 + 1 + 1 = 14 ký tự)
 */
export function generateNationalPrescriptionCode(
  maCskcb: string,
  prescriptionType: PrescriptionType,
): string {
  const facilityCode = maCskcb.trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(facilityCode)) {
    throw new Error(`Mã CSKCB "${maCskcb}" không hợp lệ (bắt buộc đúng 5 ký tự chữ/số)`);
  }

  const randomBytes = crypto.randomBytes(7);
  let randomPart = '';
  for (let i = 0; i < 7; i++) {
    randomPart += ALPHANUMERIC_CHARS[randomBytes[i] % ALPHANUMERIC_CHARS.length];
  }

  const code = `${facilityCode}${randomPart}-${prescriptionType}`;
  if (code.length !== 14 || !/^[A-Za-z0-9]{12}-[chn]$/.test(code)) {
    throw new Error(`Mã đơn thuốc quốc gia sinh ra không đúng chuẩn 14 ký tự: ${code}`);
  }
  return code;
}
