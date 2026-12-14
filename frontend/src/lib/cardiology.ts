import type {
  CardiologyExamData,
  EdemaLevel,
  HeartRhythm,
  NyhaClass,
} from '@/types/his.types';

export type BpGradeKey =
  | 'HYPOTENSION'
  | 'OPTIMAL'
  | 'NORMAL'
  | 'HIGH_NORMAL'
  | 'GRADE_1'
  | 'GRADE_2'
  | 'GRADE_3';

export type BpTone = 'emerald' | 'amber' | 'orange' | 'rose';

export interface BpClassification {
  grade: BpGradeKey;
  label: string;
  shortLabel: string;
  tone: BpTone;
  isCritical: boolean;
  isAbnormal: boolean;
}

export const CARDIOLOGY_SYMPTOMS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'chest_pain', label: 'Đau tức ngực' },
  { key: 'dyspnea', label: 'Khó thở gắng sức' },
  { key: 'orthopnea', label: 'Khó thở khi nằm' },
  { key: 'palpitations', label: 'Hồi hộp / Đánh trống ngực' },
  { key: 'dizziness', label: 'Chóng mặt / Choáng váng' },
  { key: 'syncope', label: 'Ngất / Tiền ngất' },
  { key: 'edema', label: 'Phù 2 chi dưới' },
  { key: 'fatigue', label: 'Mệt mỏi / Giảm gắng sức' },
];

export const CARDIOLOGY_RISK_FACTORS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'hypertension', label: 'Tăng huyết áp' },
  { key: 'diabetes', label: 'Đái tháo đường' },
  { key: 'dyslipidemia', label: 'Rối loạn lipid máu' },
  { key: 'smoking', label: 'Hút thuốc lá' },
  { key: 'cad_history', label: 'Bệnh mạch vành / NMCT' },
  { key: 'afib_history', label: 'Rung nhĩ / Loạn nhịp' },
  { key: 'stroke_history', label: 'Tiền sử đột quỵ / TIA' },
  { key: 'ckd', label: 'Bệnh thận mạn' },
  { key: 'family_cvd', label: 'Gia đình bệnh tim sớm' },
];

export const NYHA_OPTIONS: ReadonlyArray<{ value: NyhaClass; label: string; desc: string }> = [
  { value: 'I', label: 'NYHA I', desc: 'Không hạn chế vận động' },
  { value: 'II', label: 'NYHA II', desc: 'Hạn chế nhẹ khi gắng sức' },
  { value: 'III', label: 'NYHA III', desc: 'Hạn chế rõ khi vận động nhẹ' },
  { value: 'IV', label: 'NYHA IV', desc: 'Khó thở cả khi nghỉ ngơi' },
];

export const RHYTHM_OPTIONS: ReadonlyArray<{ value: HeartRhythm; label: string }> = [
  { value: 'REGULAR', label: 'Nhịp đều' },
  { value: 'IRREGULAR', label: 'Loạn nhịp' },
];

export const EDEMA_OPTIONS: ReadonlyArray<{ value: EdemaLevel; label: string }> = [
  { value: 'NONE', label: 'Không phù' },
  { value: 'MILD', label: 'Phù nhẹ (+)' },
  { value: 'MODERATE', label: 'Phù vừa (++)' },
  { value: 'SEVERE', label: 'Phù nhiều (+++)' },
];

/**
 * Phân độ Huyết áp theo ESC / VNHA dành cho bệnh nhân >= 16 tuổi.
 * - Trả về null với bệnh nhi (< 16 tuổi) để tránh cảnh báo sai ở phòng khám Nhi.
 * - Kiểm tra nhóm Tăng huyết áp trước Hạ huyết áp để THA tâm thu đơn độc (VD: 160/55)
 *   vẫn phân độ đúng là THA Độ 2 thay vì bị nhận nhầm là Hạ huyết áp.
 */
export function classifyBloodPressure(
  systolic?: number | null,
  diastolic?: number | null,
  ageYears?: number | null,
): BpClassification | null {
  if (typeof ageYears === 'number' && ageYears < 16) {
    return null;
  }

  const sys = typeof systolic === 'number' && Number.isFinite(systolic) && systolic > 0 ? systolic : null;
  const dia = typeof diastolic === 'number' && Number.isFinite(diastolic) && diastolic > 0 ? diastolic : null;

  if (sys === null && dia === null) {
    return null;
  }

  // 1. THA Độ 3 / Cơn THA (>= 180 hoặc >= 110)
  if ((sys !== null && sys >= 180) || (dia !== null && dia >= 110)) {
    return {
      grade: 'GRADE_3',
      label: 'THA Độ 3 / Cơn THA',
      shortLabel: 'THA Độ 3',
      tone: 'rose',
      isCritical: true,
      isAbnormal: true,
    };
  }

  // 2. THA Độ 2 (160–179 hoặc 100–109)
  if ((sys !== null && sys >= 160) || (dia !== null && dia >= 100)) {
    return {
      grade: 'GRADE_2',
      label: 'THA Độ 2',
      shortLabel: 'THA Độ 2',
      tone: 'orange',
      isCritical: false,
      isAbnormal: true,
    };
  }

  // 3. THA Độ 1 (140–159 hoặc 90–99)
  if ((sys !== null && sys >= 140) || (dia !== null && dia >= 90)) {
    return {
      grade: 'GRADE_1',
      label: 'THA Độ 1',
      shortLabel: 'THA Độ 1',
      tone: 'amber',
      isCritical: false,
      isAbnormal: true,
    };
  }

  // 4. Hạ huyết áp (tâm thu < 90, hoặc tâm thu < 120 kèm tâm trương < 60)
  if (
    (sys !== null && sys < 90) ||
    (dia !== null && dia < 60 && (sys === null || sys < 120))
  ) {
    return {
      grade: 'HYPOTENSION',
      label: 'Hạ huyết áp',
      shortLabel: 'Hạ HA',
      tone: 'rose',
      isCritical: true,
      isAbnormal: true,
    };
  }

  // 5. Bình thường cao / Tiền THA (130–139 hoặc 85–89)
  if ((sys !== null && sys >= 130) || (dia !== null && dia >= 85)) {
    return {
      grade: 'HIGH_NORMAL',
      label: 'Bình thường cao (Tiền THA)',
      shortLabel: 'Tiền THA',
      tone: 'amber',
      isCritical: false,
      isAbnormal: false,
    };
  }

  // 6. Bình thường (120–129 hoặc 80–84)
  if ((sys !== null && sys >= 120) || (dia !== null && dia >= 80)) {
    return {
      grade: 'NORMAL',
      label: 'Bình thường',
      shortLabel: 'Bình thường',
      tone: 'emerald',
      isCritical: false,
      isAbnormal: false,
    };
  }

  // 7. Tối ưu (90 <= sys < 120 và 60 <= dia < 80)
  return {
    grade: 'OPTIMAL',
    label: 'Tối ưu',
    shortLabel: 'Tối ưu',
    tone: 'emerald',
    isCritical: false,
    isAbnormal: false,
  };
}

export function getBpBadgeClasses(tone: BpTone): string {
  switch (tone) {
    case 'rose':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    case 'orange':
      return 'bg-orange-100 text-orange-800 border-orange-300';
    case 'amber':
      return 'bg-amber-100 text-amber-800 border-amber-300';
    case 'emerald':
    default:
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  }
}

export function createEmptyCardiologyExam(): CardiologyExamData {
  return {
    nyhaClass: null,
    rhythm: null,
    symptoms: [],
    riskFactors: [],
    heartSounds: '',
    murmur: '',
    lungs: '',
    edema: null,
    peripheralPulse: '',
    cardiovascularHistory: '',
    assessmentSummary: '',
  };
}

export function createNormalCardiologyExam(
  existing?: CardiologyExamData | null,
): CardiologyExamData {
  return {
    ...(existing || createEmptyCardiologyExam()),
    rhythm: existing?.rhythm || 'REGULAR',
    heartSounds: 'T1, T2 đều rõ, không tiếng tim bệnh lý',
    murmur: 'Không nghe âm thổi bệnh lý',
    lungs: 'Phổi trong, rì rào phế nang êm dịu hai phế trường, không ran',
    edema: 'NONE',
    peripheralPulse: 'Mạch ngoại biên bắt rõ, đều hai bên',
  };
}

export function normalizeCardiologyExamForSave(
  exam: CardiologyExamData,
): CardiologyExamData | null {
  const cleaned: CardiologyExamData = {
    nyhaClass: exam.nyhaClass || null,
    rhythm: exam.rhythm || null,
    symptoms: Array.isArray(exam.symptoms) ? exam.symptoms.filter(Boolean) : [],
    riskFactors: Array.isArray(exam.riskFactors) ? exam.riskFactors.filter(Boolean) : [],
    heartSounds: exam.heartSounds?.trim() || null,
    murmur: exam.murmur?.trim() || null,
    lungs: exam.lungs?.trim() || null,
    edema: exam.edema || null,
    peripheralPulse: exam.peripheralPulse?.trim() || null,
    cardiovascularHistory: exam.cardiovascularHistory?.trim() || null,
    assessmentSummary: exam.assessmentSummary?.trim() || null,
  };

  return hasCardiologyExamData(cleaned) ? cleaned : null;
}

export function hasCardiologyExamData(exam?: CardiologyExamData | null): boolean {
  if (!exam) return false;
  return Boolean(
    exam.nyhaClass ||
      exam.rhythm ||
      (exam.symptoms && exam.symptoms.length > 0) ||
      (exam.riskFactors && exam.riskFactors.length > 0) ||
      exam.heartSounds?.trim() ||
      exam.murmur?.trim() ||
      exam.lungs?.trim() ||
      exam.edema ||
      exam.peripheralPulse?.trim() ||
      exam.cardiovascularHistory?.trim() ||
      exam.assessmentSummary?.trim(),
  );
}

export function getSymptomLabel(key: string): string {
  return CARDIOLOGY_SYMPTOMS.find((s) => s.key === key)?.label || key;
}

export function getRiskFactorLabel(key: string): string {
  return CARDIOLOGY_RISK_FACTORS.find((r) => r.key === key)?.label || key;
}

export function getEdemaLabel(level?: EdemaLevel | null): string {
  if (!level) return '';
  return EDEMA_OPTIONS.find((e) => e.value === level)?.label || level;
}
