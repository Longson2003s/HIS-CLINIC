'use client';

import { useMemo } from 'react';

// Standard ISO/IEC 15417 Code 128 patterns (indices 0..106)
// Each pattern (0..105) has 6 bar/space widths summing to 11 modules; Stop (106) has 7 widths summing to 13.
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const START_CODE_B = 104;
const STOP_CODE = 106;

function encodeCode128B(raw: string): { bars: { x: number; w: number }[]; totalWidth: number } {
  const text = raw.replace(/[^\x20-\x7e]/g, '');
  if (!text) return { bars: [], totalWidth: 0 };

  const values: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i) - 32;
    values.push(code);
    checksum += code * (i + 1);
  }

  values.push(checksum % 103);
  values.push(STOP_CODE);

  const bars: { x: number; w: number }[] = [];
  let cursor = 0;

  for (const val of values) {
    const pattern = CODE128_PATTERNS[val];
    if (!pattern) continue;
    for (let i = 0; i < pattern.length; i += 1) {
      const width = Number(pattern[i]);
      if (i % 2 === 0) {
        bars.push({ x: cursor, w: width });
      }
      cursor += width;
    }
  }

  return { bars, totalWidth: cursor };
}

interface Code128BarcodeProps {
  value: string;
  height?: number;
  className?: string;
}

export function Code128Barcode({ value, height = 22, className = '' }: Code128BarcodeProps) {
  const { bars, totalWidth } = useMemo(() => encodeCode128B(value), [value]);

  if (!totalWidth || bars.length === 0) return null;

  return (
    <svg
      role="img"
      aria-label={`Mã vạch ${value}`}
      viewBox={`0 0 ${totalWidth} ${height}`}
      preserveAspectRatio="none"
      className={className}
      shapeRendering="crispEdges"
    >
      {bars.map((bar, idx) => (
        <rect key={idx} x={bar.x} y={0} width={bar.w} height={height} fill="#000000" />
      ))}
    </svg>
  );
}
