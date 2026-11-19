/**
 * Tính chính xác số tháng tuổi của bệnh nhân so với thời điểm hiện tại.
 * Phục vụ quy định Bộ Y tế: bệnh nhân dưới 72 tháng tuổi bắt buộc có thông tin người giám hộ.
 */
export function calculateAgeInMonths(dob: Date, referenceDate: Date = new Date()): number {
  let months =
    (referenceDate.getFullYear() - dob.getFullYear()) * 12 +
    (referenceDate.getMonth() - dob.getMonth());
  if (referenceDate.getDate() < dob.getDate()) {
    months -= 1;
  }
  return Math.max(0, months);
}

/**
 * Chuẩn hóa ngày (UTC midnight đại diện cho ngày lịch VN) dùng cho cột @db.Date (`queue_date`).
 */
export function getLocalDateOnly(dateInput?: string | Date): Date {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    return new Date(`${dateInput}T00:00:00.000Z`);
  }
  const now = dateInput ? new Date(dateInput) : new Date();
  // Format YYYY-MM-DD in Asia/Ho_Chi_Minh timezone
  const vnDateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${vnDateStr}T00:00:00.000Z`);
}

export function formatDateCompact(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}
