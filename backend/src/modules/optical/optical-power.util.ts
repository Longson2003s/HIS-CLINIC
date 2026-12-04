export const RECOMMENDED_LENS_TYPE_CODES = [
  'SINGLE_VISION',
  'PROGRESSIVE',
  'BIFOCAL',
  'MYOPIA_CONTROL',
  'HIGH_INDEX',
  'PHOTOCHROMIC',
  'MYOCARE',
  'STELLEST',
  'MIYOSMART',
  'NO_CHANGE',
] as const;

export type RecommendedLensTypeCode = (typeof RECOMMENDED_LENS_TYPE_CODES)[number];

export const RENEWAL_TARGET_CODES = ['MP', 'MT', 'DISTANCE', 'NEAR'] as const;
export type RenewalTargetCode = (typeof RENEWAL_TARGET_CODES)[number];

/**
 * Parse optical diopter string (e.g. "plano", "+3.50", "- 0.50", "3.00") to numeric diopters.
 * Returns null if empty or unparseable.
 */
export function parseOpticalPower(raw?: string | number | null): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(plano|pl)$/i.test(trimmed)) return 0;
  const compact = trimmed.replace(/\s+/g, '').replace(/,/g, '.');
  const num = Number(compact);
  return Number.isFinite(num) ? num : null;
}

/**
 * Validate whether a numeric diopter is in 0.25D steps (within floating point tolerance).
 */
export function isQuarterDiopterStep(value: number): boolean {
  const scaled = Math.abs(value * 4);
  return Math.abs(scaled - Math.round(scaled)) < 0.001;
}

/**
 * Normalize optical power string for storage & OP002_BYT printing.
 * Preserves "plano" when entered; formats non-zero numbers as "+3.50" or "-0.50".
 */
export function normalizeOpticalPower(
  raw?: string | number | null,
  options?: { allowPlano?: boolean; forcePositiveSign?: boolean },
): string | null {
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (options?.allowPlano && /^(plano|pl)$/i.test(str)) {
    return 'plano';
  }
  const num = parseOpticalPower(str);
  if (num === null) return str;
  if (Math.abs(num) < 0.001) {
    return options?.allowPlano ? 'plano' : '0.00';
  }
  const fixed = Math.abs(num).toFixed(2);
  if (num < 0) return `-${fixed}`;
  return options?.forcePositiveSign === false ? fixed : `+${fixed}`;
}

/**
 * Spherical Equivalent (Cầu tương đương): SE = SPH + CYL / 2
 */
export function calculateSphericalEquivalent(
  sph?: string | number | null,
  cyl?: string | number | null,
): number | null {
  const s = parseOpticalPower(sph);
  if (s === null) return null;
  const c = parseOpticalPower(cyl) ?? 0;
  return Number((s + c / 2).toFixed(2));
}

/**
 * Check if an OpticalProduct (Lens) supports the prescribed OD/OS SPH & CYL ranges.
 */
export function checkLensRangeCompatibility(
  lens: {
    name: string;
    sphMin?: number | string | { toString(): string } | null;
    sphMax?: number | string | { toString(): string } | null;
    cylMin?: number | string | { toString(): string } | null;
    cylMax?: number | string | { toString(): string } | null;
    isRxOrder?: boolean;
  },
  params: {
    odSph?: string | null;
    odCyl?: string | null;
    osSph?: string | null;
    osCyl?: string | null;
  },
): { compatible: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const sphMin = lens.sphMin != null ? Number(lens.sphMin) : null;
  const sphMax = lens.sphMax != null ? Number(lens.sphMax) : null;
  const cylMin = lens.cylMin != null ? Number(lens.cylMin) : null;
  const cylMax = lens.cylMax != null ? Number(lens.cylMax) : null;

  const checkEye = (label: string, sphRaw?: string | null, cylRaw?: string | null) => {
    const sph = parseOpticalPower(sphRaw);
    const cyl = parseOpticalPower(cylRaw);
    if (sph !== null) {
      if (sphMin !== null && sph < sphMin) {
        warnings.push(`${label}: độ Cầu ${sph.toFixed(2)} vượt ngưỡng thấp nhất (${sphMin.toFixed(2)}) của tròng "${lens.name}"`);
      }
      if (sphMax !== null && sph > sphMax) {
        warnings.push(`${label}: độ Cầu +${sph.toFixed(2)} vượt ngưỡng cao nhất (+${sphMax.toFixed(2)}) của tròng "${lens.name}"`);
      }
    }
    if (cyl !== null) {
      if (cylMin !== null && cyl < cylMin) {
        warnings.push(`${label}: độ Trụ ${cyl.toFixed(2)} vượt ngưỡng (${cylMin.toFixed(2)} .. ${cylMax?.toFixed(2) ?? '0.00'}) của tròng "${lens.name}"`);
      }
      if (cylMax !== null && cyl > cylMax) {
        warnings.push(`${label}: độ Trụ ${cyl.toFixed(2)} vượt ngưỡng tối đa (${cylMax.toFixed(2)}) của tròng "${lens.name}"`);
      }
    }
  };

  checkEye('Mắt phải (MP)', params.odSph, params.odCyl);
  checkEye('Mắt trái (MT)', params.osSph, params.osCyl);

  return {
    compatible: warnings.length === 0,
    warnings,
  };
}

/**
 * Round VND price cleanly by step (e.g., 1000, 10000, 50000).
 */
export function roundPriceVnd(value: number, roundingStep = 1000): number {
  const nonNegative = Math.max(0, value);
  if (!roundingStep || roundingStep <= 1) return Math.round(nonNegative);
  return Math.round(nonNegative / roundingStep) * roundingStep;
}
