import { EyeSide } from '@/types/his.types';

export type DosePeriod = 'Sáng' | 'Trưa' | 'Chiều' | 'Tối';

export type RegimenMode = 'CONTINUOUS' | 'ALTERNATE_DAYS' | 'PRN' | 'TAPER';

export interface DoseScheduleSlot {
  id: string;
  period: DosePeriod;
  time: string; // HH:mm
  dose: number; // e.g. 1, 0.5, 2
}

export interface RegimenCourse {
  id: string;
  mode: RegimenMode;
  dosePerTime: number;
  timesPerDay: number;
  days: number;
  startDate: string; // YYYY-MM-DD
  slots: DoseScheduleSlot[];
}

export interface RouteOption {
  code: string;
  label: string;
  eyeSide: EyeSide;
  doseUnit: string; // giọt, viên, lần, ml...
}

export const ROUTE_OPTIONS: RouteOption[] = [
  { code: 'DROP_OU', label: 'Nhỏ 2 mắt', eyeSide: 'OU', doseUnit: 'giọt' },
  { code: 'DROP_OD', label: 'Nhỏ mắt phải (MP)', eyeSide: 'OD', doseUnit: 'giọt' },
  { code: 'DROP_OS', label: 'Nhỏ mắt trái (MT)', eyeSide: 'OS', doseUnit: 'giọt' },
  { code: 'OINT_OU', label: 'Tra mỡ 2 mắt', eyeSide: 'OU', doseUnit: 'lần' },
  { code: 'OINT_OD', label: 'Tra mỡ mắt phải (MP)', eyeSide: 'OD', doseUnit: 'lần' },
  { code: 'OINT_OS', label: 'Tra mỡ mắt trái (MT)', eyeSide: 'OS', doseUnit: 'lần' },
  { code: 'ORAL_AFTER', label: 'Uống sau ăn', eyeSide: 'ORAL', doseUnit: 'viên' },
  { code: 'ORAL_BEFORE', label: 'Uống trước ăn', eyeSide: 'ORAL', doseUnit: 'viên' },
  { code: 'ORAL', label: 'Uống', eyeSide: 'ORAL', doseUnit: 'viên' },
  { code: 'TOPICAL', label: 'Dùng ngoài', eyeSide: 'OTHER', doseUnit: 'lần' },
];

export const REGIMEN_MODE_LABELS: Record<RegimenMode, string> = {
  CONTINUOUS: 'Dùng liên tục',
  ALTERNATE_DAYS: 'Dùng cách ngày',
  PRN: 'Khi cần (PRN)',
  TAPER: 'Giảm liều dần',
};

export interface RichDraftRxItem {
  id: string;
  medicineId: string;
  medicineName: string;
  activeIngredient?: string | null;
  concentration?: string | null;
  nationalDrugCode: string;
  drugType?: string;
  unit: string;
  route?: string | null;
  dosageForm?: string | null;
  unitPrice: number;
  stockQuantity?: number;
  quantity: number;
  routeCode: string;
  routeLabel: string;
  eyeSide: EyeSide;
  doseUnit: string;
  courses: RegimenCourse[];
  note: string;
  /** Derived fields for BYT / backend compatibility */
  dosageMorning: string;
  dosageNoon: string;
  dosageAfternoon: string;
  dosageEvening: string;
  days: number;
  usageInstruction: string;
}

export interface SavedRxTemplate {
  id: string;
  name: string;
  description?: string;
  advice?: string;
  createdAt: string;
  items: {
    medicineId?: string;
    medicineName: string;
    searchKeyword?: string;
    quantity: number;
    routeCode: string;
    dosePerTime: number;
    timesPerDay: number;
    days: number;
    note?: string;
  }[];
}

export interface ParsedQuickSyntax {
  searchTerm: string;
  mode: 'none' | 'xyz' | 'qty';
  timesPerDay?: number;
  dosePerTime?: number;
  days?: number;
  quantity?: number;
  summary?: string;
}

let uidCounter = 0;
export function nextUid(prefix = 'rx'): string {
  uidCounter += 1;
  return `${prefix}-${Date.now()}-${uidCounter}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatIsoToVi(isoDate: string, short = false): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return short ? `${parts[2]}/${parts[1]}` : `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatCourseDateRange(startDate: string, days: number, short = false): string {
  const safeDays = Math.max(1, Math.round(days || 1));
  const endDate = addDaysIso(startDate, safeDays - 1);
  return `${formatIsoToVi(startDate, short)} - ${formatIsoToVi(endDate, short)}`;
}

function hasStandaloneWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}])${escaped}(?:$|[^\\p{L}])`, 'iu').test(text);
}

export function isPackOrContainerUnit(unit?: string | null): boolean {
  const unitLower = (unit || '').trim().toLowerCase();
  if (!unitLower) return false;
  return (
    /^\d+\s+/.test(unitLower) ||
    hasStandaloneWord(unitLower, 'hộp') ||
    hasStandaloneWord(unitLower, 'lọ') ||
    hasStandaloneWord(unitLower, 'vỉ') ||
    hasStandaloneWord(unitLower, 'chai') ||
    hasStandaloneWord(unitLower, 'tuýp') ||
    hasStandaloneWord(unitLower, 'tép')
  );
}

export function isOphthalmicTopical(
  unit?: string | null,
  route?: string | null,
  dosageForm?: string | null,
): boolean {
  const routeLower = (route || '').toLowerCase();
  const dosageLower = (dosageForm || '').toLowerCase();
  const combined = `${unit || ''} ${routeLower} ${dosageLower}`.toLowerCase();

  if (
    combined.includes('nhỏ mắt') ||
    combined.includes('tra mắt') ||
    combined.includes('chườm mắt')
  ) {
    return true;
  }

  if (
    hasStandaloneWord(routeLower, 'uống') ||
    hasStandaloneWord(dosageLower, 'uống') ||
    hasStandaloneWord(dosageLower, 'viên')
  ) {
    return false;
  }

  return (
    hasStandaloneWord(combined, 'lọ') ||
    hasStandaloneWord(combined, 'tuýp') ||
    hasStandaloneWord(combined, 'tép') ||
    hasStandaloneWord(combined, 'ống')
  );
}

export function isOintment(
  unit?: string | null,
  route?: string | null,
  dosageForm?: string | null,
): boolean {
  const combined = `${unit || ''} ${route || ''} ${dosageForm || ''}`.toLowerCase();
  return combined.includes('mỡ') || combined.includes('tra mắt') || combined.includes('tuýp') || combined.includes('gel');
}

export function inferDefaultRouteOption(
  unit?: string | null,
  route?: string | null,
  dosageForm?: string | null,
): RouteOption {
  if (isOintment(unit, route, dosageForm)) {
    return ROUTE_OPTIONS.find((r) => r.code === 'OINT_OU')!;
  }
  if (isOphthalmicTopical(unit, route, dosageForm)) {
    return ROUTE_OPTIONS.find((r) => r.code === 'DROP_OU')!;
  }
  return ROUTE_OPTIONS.find((r) => r.code === 'ORAL_AFTER')!;
}

export function inferDoseUnit(
  routeOpt: RouteOption,
  unit?: string | null,
  dosageForm?: string | null,
): string {
  if (routeOpt.code.startsWith('DROP_')) return 'giọt';
  if (routeOpt.code.startsWith('OINT_')) return 'lần';
  const combined = `${unit || ''} ${dosageForm || ''}`.toLowerCase();
  if (hasStandaloneWord(combined, 'viên')) return 'viên';
  if (hasStandaloneWord(combined, 'gói')) return 'gói';
  if (hasStandaloneWord(combined, 'ml') || combined.includes('siro')) return 'ml';
  if (hasStandaloneWord(combined, 'ống')) return 'ống';
  return routeOpt.doseUnit || 'viên';
}

export function classifyPeriodFromTime(time: string): DosePeriod {
  const [hh, mm] = time.split(':').map(Number);
  const mins = (Number.isFinite(hh) ? hh : 8) * 60 + (Number.isFinite(mm) ? mm : 0);
  if (mins < 11 * 60 + 30) return 'Sáng';
  if (mins < 13 * 60 + 30) return 'Trưa';
  if (mins < 17 * 60 + 30) return 'Chiều';
  return 'Tối';
}

function minutesToTimeStr(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Generates evenly spaced clinical dosing times.
 * - 1x/day: 08:00 (or 21:00 for ointment)
 * - 2x/day: 08:00, 19:00
 * - 3x/day: 08:00, 12:30, 19:00
 * - 4x/day: 08:00, 12:00, 16:00, 20:00
 * - >=5x/day: evenly spaced 08:00 -> 16:00 (for 6x/day: 08:00, 09:36, 11:12, 12:48, 14:24, 16:00)
 */
export function generateScheduleSlots(
  timesPerDay: number,
  dosePerTime: number,
  preferNightForSingle = false,
): DoseScheduleSlot[] {
  const count = Math.max(1, Math.min(12, Math.round(timesPerDay || 1)));
  const dose = Math.max(0.25, Number(dosePerTime) || 1);

  let times: string[] = [];
  if (count === 1) {
    times = [preferNightForSingle ? '21:00' : '08:00'];
  } else if (count === 2) {
    times = ['08:00', '19:00'];
  } else if (count === 3) {
    times = ['08:00', '12:30', '19:00'];
  } else if (count === 4) {
    times = ['08:00', '12:00', '16:00', '20:00'];
  } else {
    const startMins = 8 * 60; // 08:00
    const endMins = 16 * 60; // 16:00
    const step = (endMins - startMins) / (count - 1);
    times = Array.from({ length: count }, (_, i) => minutesToTimeStr(startMins + i * step));
  }

  return times.map((time) => ({
    id: nextUid('slot'),
    period: classifyPeriodFromTime(time),
    time,
    dose,
  }));
}

export function createCourse(params: {
  mode?: RegimenMode;
  dosePerTime?: number;
  timesPerDay?: number;
  days?: number;
  startDate?: string;
  preferNightForSingle?: boolean;
}): RegimenCourse {
  const dosePerTime = params.dosePerTime ?? 1;
  const timesPerDay = params.timesPerDay ?? 4;
  const days = params.days ?? 7;
  const startDate = params.startDate ?? todayIsoDate();
  return {
    id: nextUid('course'),
    mode: params.mode ?? 'CONTINUOUS',
    dosePerTime,
    timesPerDay,
    days,
    startDate,
    slots: generateScheduleSlots(timesPerDay, dosePerTime, params.preferNightForSingle),
  };
}

/**
 * Parses clinician quick-syntax in search bar:
 * - "cravit /617"  -> searchTerm="cravit", 6 lần/ngày, 1 đơn vị/lần, 7 ngày
 * - "effe /234"    -> searchTerm="effe",   2 lần/ngày, 3 đơn vị/lần, 4 ngày (24 viên)
 * - "gau /5"       -> searchTerm="gau",    quantity=5
 * Also supports 2-digit days like "/4114" (4 lần, 1 đơn vị, 14 ngày) or "/2110" (2 lần, 1 đơn vị, 10 ngày)
 */
export function parseQuickPrescriptionSyntax(rawInput: string): ParsedQuickSyntax {
  const trimmed = rawInput.trim();
  const slashIdx = trimmed.lastIndexOf('/');
  if (slashIdx === -1) {
    return { searchTerm: trimmed, mode: 'none' };
  }

  const searchTerm = trimmed.slice(0, slashIdx).trim();
  const code = trimmed.slice(slashIdx + 1).trim();

  if (!code || !/^\d+$/.test(code)) {
    return { searchTerm: trimmed, mode: 'none' };
  }

  // /XYZ (3 digits) or /XYZZ (4 digits where ZZ <= 30)
  if (code.length === 3 || code.length === 4) {
    const x = Number(code[0]); // lần/ngày (1..9)
    const y = Number(code[1]); // đơn vị/lần (1..9)
    const z = Number(code.slice(2)); // ngày (1..30)
    if (x >= 1 && x <= 9 && y >= 1 && y <= 9 && z >= 1 && z <= 30) {
      return {
        searchTerm,
        mode: 'xyz',
        timesPerDay: x,
        dosePerTime: y,
        days: z,
        summary: `${x} lần/ngày × ${y} đơn vị/lần × ${z} ngày`,
      };
    }
  }

  // /N (1-2 digits -> direct quantity)
  const qty = Number(code);
  if (qty >= 1 && qty <= 999) {
    return {
      searchTerm,
      mode: 'qty',
      quantity: qty,
      summary: `Số lượng: ${qty}`,
    };
  }

  return { searchTerm: trimmed, mode: 'none' };
}

export function formatDoseNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

export function summarizeCourseSlots(slots: DoseScheduleSlot[], doseUnit: string): string {
  return slots.map((s) => `${s.time} ${formatDoseNumber(s.dose)} ${doseUnit}`).join(' - ');
}

export function deriveBytFields(
  courses: RegimenCourse[],
  routeLabel: string,
  doseUnit: string,
  note: string,
): {
  dosageMorning: string;
  dosageNoon: string;
  dosageAfternoon: string;
  dosageEvening: string;
  days: number;
  usageInstruction: string;
} {
  const firstCourse = courses[0];
  let morning = 0;
  let noon = 0;
  let afternoon = 0;
  let evening = 0;

  if (firstCourse) {
    for (const slot of firstCourse.slots) {
      if (slot.period === 'Sáng') morning += slot.dose;
      else if (slot.period === 'Trưa') noon += slot.dose;
      else if (slot.period === 'Chiều') afternoon += slot.dose;
      else evening += slot.dose;
    }
  }

  const totalDays = Math.max(
    1,
    courses.reduce((acc, c) => acc + Math.max(1, Number(c.days) || 1), 0),
  );

  const courseTexts = courses.map((c, idx) => {
    const modePrefix = c.mode !== 'CONTINUOUS' ? `${REGIMEN_MODE_LABELS[c.mode]}: ` : '';
    const slotSummary = summarizeCourseSlots(c.slots, doseUnit);
    const prefix = courses.length > 1 ? `Liệu trình ${idx + 1} (${c.days} ngày): ` : '';
    if (c.slots.length === 0) {
      return `${prefix}${modePrefix}dùng theo chỉ dẫn (${c.days} ngày)`;
    }
    return `${prefix}${modePrefix}${c.slots.length} lần/ngày (${slotSummary}) - ${c.days} ngày`;
  });

  const baseInstruction = `${routeLabel}: ${courseTexts.join(' | ')}`;
  const usageInstruction = note.trim() ? `${baseInstruction}. Ghi chú: ${note.trim()}` : baseInstruction;

  return {
    dosageMorning: morning > 0 ? formatDoseNumber(morning) : '0',
    dosageNoon: noon > 0 ? formatDoseNumber(noon) : '0',
    dosageAfternoon: afternoon > 0 ? formatDoseNumber(afternoon) : '0',
    dosageEvening: evening > 0 ? formatDoseNumber(evening) : '0',
    days: totalDays,
    usageInstruction,
  };
}

export function calculateSuggestedQuantity(
  courses: RegimenCourse[],
  unit?: string | null,
  route?: string | null,
  dosageForm?: string | null,
): number {
  if (isOphthalmicTopical(unit, route, dosageForm) || isPackOrContainerUnit(unit)) {
    return 1;
  }
  const totalUnits = courses.reduce((sum, c) => {
    const dailyDose = c.slots.reduce((s, slot) => s + (Number(slot.dose) || 0), 0);
    const effectiveDays = c.mode === 'ALTERNATE_DAYS' ? Math.ceil(c.days / 2) : c.days;
    return sum + dailyDose * Math.max(1, effectiveDays);
  }, 0);
  return Math.max(1, Math.ceil(totalUnits));
}

const TEMPLATES_STORAGE_KEY = 'cliniceyes_rx_templates_v1';

export const DEFAULT_OPHTHALMIC_TEMPLATES: SavedRxTemplate[] = [
  {
    id: 'tpl-allergic-conj',
    name: 'Viêm kết mạc dị ứng (Mắt)',
    description: 'Nhỏ chống dị ứng + nước mắt nhân tạo rửa trôi dị nguyên',
    advice: 'Nhỏ cách nhau 5–10 phút giữa các lọ thuốc; không dụi mắt; chườm mát khi ngứa mắt.',
    createdAt: '2026-01-01T00:00:00.000Z',
    items: [
      {
        medicineName: 'Olopatadine / Pataday',
        searchKeyword: 'olopatadine',
        quantity: 1,
        routeCode: 'DROP_OU',
        dosePerTime: 1,
        timesPerDay: 2,
        days: 14,
      },
      {
        medicineName: 'Nước mắt nhân tạo (Sanlein / Systane)',
        searchKeyword: 'sanlein',
        quantity: 1,
        routeCode: 'DROP_OU',
        dosePerTime: 1,
        timesPerDay: 4,
        days: 14,
      },
    ],
  },
  {
    id: 'tpl-bacterial-conj',
    name: 'Viêm kết mạc nhiễm khuẩn',
    description: 'Kháng sinh nhỏ mắt phổ rộng + nước mắt nhân tạo',
    advice: 'Rửa tay sạch trước khi nhỏ thuốc; không để đầu lọ chạm mi mắt; dùng đủ liệu trình 7 ngày.',
    createdAt: '2026-01-01T00:00:00.000Z',
    items: [
      {
        medicineName: 'Cravit 0.5% (Levofloxacin)',
        searchKeyword: 'cravit',
        quantity: 1,
        routeCode: 'DROP_OU',
        dosePerTime: 1,
        timesPerDay: 6,
        days: 7,
      },
    ],
  },
  {
    id: 'tpl-dry-eye',
    name: 'Khô mắt & Mỏi điều tiết',
    description: 'Dưỡng ẩm bề mặt nhãn cầu cho bệnh nhân làm việc màn hình',
    advice: 'Áp dụng quy tắc 20-20-20 khi dùng máy tính; chớp mắt chủ động; tránh gió điều hòa thổi trực tiếp.',
    createdAt: '2026-01-01T00:00:00.000Z',
    items: [
      {
        medicineName: 'Sanlein / Hyalein / Systane',
        searchKeyword: 'hyaluronate',
        quantity: 1,
        routeCode: 'DROP_OU',
        dosePerTime: 1,
        timesPerDay: 4,
        days: 30,
      },
    ],
  },
];

export function loadSavedTemplates(): SavedRxTemplate[] {
  if (typeof window === 'undefined') return DEFAULT_OPHTHALMIC_TEMPLATES;
  try {
    const raw = window.localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return DEFAULT_OPHTHALMIC_TEMPLATES;
    const parsed = JSON.parse(raw) as SavedRxTemplate[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_OPHTHALMIC_TEMPLATES;
    return parsed;
  } catch {
    return DEFAULT_OPHTHALMIC_TEMPLATES;
  }
}

export function saveTemplatesToStorage(templates: SavedRxTemplate[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(templates));
  } catch {
    // ignore quota errors
  }
}
