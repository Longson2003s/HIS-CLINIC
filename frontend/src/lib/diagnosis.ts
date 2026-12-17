import type { DiagnosisEyeSide, Icd10Entry } from '@/types/his.types';

export interface DiagnosisEyeSideMeta {
  code: DiagnosisEyeSide;
  label: string;
  shortLabel: string;
  fullLabel: string;
  badgeClass: string;
  activeTabClass: string;
  groupHeaderClass: string;
  groupBorderClass: string;
}

export const DIAGNOSIS_EYE_SIDES: readonly DiagnosisEyeSideMeta[] = [
  {
    code: 'OD',
    label: 'Mắt phải',
    shortLabel: 'MP',
    fullLabel: 'Mắt phải (MP / OD)',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
    activeTabClass: 'border-sky-600 bg-sky-600 text-white shadow-xs',
    groupHeaderClass: 'bg-sky-50/90 text-sky-900 border-sky-200',
    groupBorderClass: 'border-sky-200/80',
  },
  {
    code: 'OS',
    label: 'Mắt trái',
    shortLabel: 'MT',
    fullLabel: 'Mắt trái (MT / OS)',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-800',
    activeTabClass: 'border-violet-600 bg-violet-600 text-white shadow-xs',
    groupHeaderClass: 'bg-violet-50/90 text-violet-900 border-violet-200',
    groupBorderClass: 'border-violet-200/80',
  },
  {
    code: 'OU',
    label: '2 mắt',
    shortLabel: '2 mắt',
    fullLabel: '2 mắt (OU)',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    activeTabClass: 'border-emerald-600 bg-emerald-600 text-white shadow-xs',
    groupHeaderClass: 'bg-emerald-50/90 text-emerald-900 border-emerald-200',
    groupBorderClass: 'border-emerald-200/80',
  },
] as const;

const EYE_SIDE_MAP: Record<DiagnosisEyeSide, DiagnosisEyeSideMeta> = {
  OD: DIAGNOSIS_EYE_SIDES[0],
  OS: DIAGNOSIS_EYE_SIDES[1],
  OU: DIAGNOSIS_EYE_SIDES[2],
};

export function normalizeDiagnosisEyeSide(side?: string | null): DiagnosisEyeSide | null {
  const s = side?.trim().toUpperCase();
  if (s === 'OD' || s === 'OS' || s === 'OU') return s;
  return null;
}

export function getDiagnosisEyeSideMeta(side?: string | null): DiagnosisEyeSideMeta | null {
  const normalized = normalizeDiagnosisEyeSide(side);
  return normalized ? EYE_SIDE_MAP[normalized] : null;
}

export function getDiagnosisEntryKey(entry: Pick<Icd10Entry, 'code' | 'eye_side'>): string {
  return `${entry.code.trim().toUpperCase()}::${normalizeDiagnosisEyeSide(entry.eye_side) || ''}`;
}

export interface GroupedDiagnosisSection {
  side: DiagnosisEyeSide | null;
  label: string;
  shortLabel: string;
  meta: DiagnosisEyeSideMeta | null;
  items: { entry: Icd10Entry; index: number }[];
}

export function groupIcd10ByEyeSide(entries: Icd10Entry[]): GroupedDiagnosisSection[] {
  const buckets = new Map<DiagnosisEyeSide | null, { entry: Icd10Entry; index: number }[]>([
    ['OD', []],
    ['OS', []],
    ['OU', []],
    [null, []],
  ]);

  entries.forEach((entry, index) => {
    const side = normalizeDiagnosisEyeSide(entry.eye_side);
    buckets.get(side)!.push({ entry, index });
  });

  const sections: GroupedDiagnosisSection[] = [];
  (['OD', 'OS', 'OU', null] as const).forEach((side) => {
    const items = buckets.get(side)!;
    if (items.length === 0) return;
    const meta = side ? EYE_SIDE_MAP[side] : null;
    sections.push({
      side,
      label: meta ? meta.label : 'Chẩn đoán chung',
      shortLabel: meta ? meta.shortLabel : 'Chung',
      meta,
      items,
    });
  });

  return sections;
}

function formatSingleIcdText(
  entry: Icd10Entry,
  codePosition: 'before' | 'after' = 'after',
): string {
  const code = entry.code.trim();
  const name = entry.name.trim();
  if (!name) return code;
  if (codePosition === 'before') {
    return `${code} - ${name}`;
  }
  return `${name} (${code})`;
}

/**
 * Định dạng danh sách chẩn đoán ICD-10 theo từng mắt:
 * VD: "Mắt phải: Đục thể thủy tinh tuổi già (H25.9); Mắt trái: Cận thị (H52.1); 2 mắt: Hội chứng khô mắt (H04.1)"
 */
export function formatGroupedDiagnoses(
  icd10Codes?: Icd10Entry[] | null,
  options?: {
    codePosition?: 'before' | 'after';
    preliminaryDiagnosis?: string | null;
  },
): string {
  const icds = Array.isArray(icd10Codes) ? icd10Codes : [];
  const codePosition = options?.codePosition ?? 'after';
  const prelim = options?.preliminaryDiagnosis?.trim() || '';

  if (icds.length > 0) {
    const sections = groupIcd10ByEyeSide(icds);
    const hasAnyEyeSide = sections.some((s) => s.side !== null);

    const formattedIcd = sections
      .map((section) => {
        const joined = section.items
          .map(({ entry }) => formatSingleIcdText(entry, codePosition))
          .join(', ');
        if (!section.side) return joined;
        return `${section.label}: ${joined}`;
      })
      .join('; ');

    if (prelim) {
      if (hasAnyEyeSide) {
        // Nếu đã có phân mắt chi tiết, hiển thị kèm chẩn đoán sơ bộ nếu khác nội dung
        const prelimLower = prelim.toLowerCase();
        const allCodesPresent = icds.every((c) =>
          prelimLower.includes(c.code.trim().toLowerCase()),
        );
        return allCodesPresent ? prelim : `${formattedIcd} — ${prelim}`;
      }
      const missingCodes = icds
        .map((c) => c.code.trim())
        .filter((code) => code && !prelim.toUpperCase().includes(code.toUpperCase()));
      return missingCodes.length > 0 ? `${prelim} - ${missingCodes.join(', ')}` : prelim;
    }

    return formattedIcd;
  }

  return prelim;
}
