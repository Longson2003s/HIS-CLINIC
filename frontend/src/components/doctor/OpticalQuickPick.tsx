'use client';

import { HTMLAttributes, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { SlitLampEye } from '@/types/his.types';

// =============================================================================
// DANH SÁCH THÔNG SỐ CHUYÊN KHOA MẮT CHUẨN CHỌN NHANH (OP002_BYT)
// =============================================================================

export const VA_OPTIONS: string[] = [
  '10/10',
  '9/10',
  '8/10',
  '7/10',
  '6/10',
  '5/10',
  '4/10',
  '3/10',
  '2/10',
  '1/10',
  '0.5/10',
  '12/10',
  '5m ĐNT',
  '4m ĐNT',
  '3m ĐNT',
  '2.5m ĐNT',
  '2m ĐNT',
  '1.5m ĐNT',
  '1m ĐNT',
  '0.5m ĐNT',
  'BBT',
  'ST(+)',
  'ST(-)',
];

function buildDiopterRange(start: number, end: number, step: number, signed = true): string[] {
  const result: string[] = [];
  const count = Math.round(Math.abs(end - start) / step);
  const dir = end >= start ? 1 : -1;
  for (let i = 0; i <= count; i++) {
    const val = Number((start + i * step * dir).toFixed(2));
    if (Math.abs(val) < 0.001) continue;
    const abs = Math.abs(val).toFixed(2);
    result.push(val < 0 ? `-${abs}` : signed ? `+${abs}` : abs);
  }
  return result;
}

export const SPH_OPTIONS: string[] = [
  'plano',
  ...buildDiopterRange(-0.25, -12.0, 0.25),
  ...buildDiopterRange(-12.5, -20.0, 0.5),
  ...buildDiopterRange(0.25, 10.0, 0.25),
];

export const CYL_OPTIONS: string[] = [
  '0.00',
  ...buildDiopterRange(-0.25, -6.0, 0.25),
  ...buildDiopterRange(0.25, 4.0, 0.25),
];

export const AXIS_OPTIONS: string[] = Array.from({ length: 37 }, (_, i) => String(i * 5));

export const ADD_OPTIONS: string[] = buildDiopterRange(0.75, 4.0, 0.25);

export const PD_FAR_OPTIONS: string[] = Array.from({ length: 27 }, (_, i) => String(50 + i));

export const PD_NEAR_OPTIONS: string[] = Array.from({ length: 27 }, (_, i) => String(48 + i));

export const IOP_OPTIONS: string[] = [
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '20',
  '21',
  '22',
  '23',
  '24',
  '25',
  '26',
  '28',
  '30',
  '32',
  '35',
];

export const SKIASCOPY_OPTIONS: string[] = [
  'Bình thường',
  'Cận thị',
  'Viễn thị',
  'Loạn thị',
  'Ánh đồng tử hồng đều',
  'Ánh đồng tử mờ',
];

export const CONCLUSION_OPTIONS: string[] = [
  '2 Mắt: Chính thị',
  '2 Mắt: Cận thị',
  '2 Mắt: Cận thị - Loạn thị',
  '2 Mắt: Viễn thị',
  '2 Mắt: Viễn thị - Loạn thị',
  '2 Mắt: Loạn thị',
  '2 Mắt: Lão thị',
  '2 Mắt: Viễn thị - Loạn thị - Lão thị',
  '2 Mắt: Cận thị - Lão thị',
  '2 Mắt: Bất đồng khúc xạ',
  'Mắt Phải: Cận thị - Loạn thị',
  'Mắt Trái: Cận thị - Loạn thị',
  'Nhược thị',
];

export const SLIT_LAMP_PRESETS: Record<keyof SlitLampEye, string[]> = {
  lidsLacrimal: [
    'Mí không sưng nề, lệ đạo thông',
    'Viêm bờ mi',
    'Chắp mi trên',
    'Chắp mi dưới',
    'Lẹo mi',
    'Sụp mi nhẹ',
    'Quặm mi',
    'Tắc lệ đạo',
  ],
  conjunctiva: [
    'Hồng, không cương tụ',
    'Cương tụ kết mạc nhẹ',
    'Cương tụ kết mạc rìa',
    'Xuất huyết dưới kết mạc',
    'Mộng thịt độ I',
    'Mộng thịt độ II',
    'Mộng thịt độ III',
    'Sạn vôi kết mạc',
    'Nhú gai kết mạc dị ứng',
  ],
  cornea: [
    'Trong suốt, không bắt màu',
    'Chấm nông biểu mô (SPK)',
    'Viêm giác mạc nông',
    'Sẹo giác mạc',
    'Dị vật giác mạc',
    'Phù giác mạc nhẹ',
  ],
  anteriorChamber: [
    'Sâu, sạch',
    'Nông',
    'Tyndall (+)',
    'Xuất huyết tiền phòng',
  ],
  irisPupil: [
    'Đồng tử tròn 3mm, PXAS (+)',
    'Đồng tử giãn thuốc',
    'Dính mống mắt',
    'PXAS kém',
  ],
  lens: [
    'Trong suốt',
    'Đục nhân độ I-II',
    'Đục nhân độ III-IV',
    'Đục vỏ thủy tinh thể',
    'Đục dưới bao sau',
    'IOL đúng vị trí (đã mổ Phaco)',
  ],
  vitreous: [
    'Trong',
    'Đục dịch kính nhẹ (ruồi bay)',
    'Bong dịch kính sau (PVD)',
    'Xuất huyết dịch kính',
  ],
  fundus: [
    'Gai thị hồng, bờ rõ, C/D 0.3, hoàng điểm có ánh trung tâm',
    'Gai thị lõm rộng C/D > 0.6',
    'Xuất huyết võng mạc',
    'Phù hoàng điểm',
    'Thoái hóa hoàng điểm (AMD)',
    'Võng mạc cận thị nặng',
  ],
  motility: [
    'Vận nhãn bình thường các hướng',
    'Lác ngoài',
    'Lác trong',
    'Lác ẩn',
    'Hạn chế vận nhãn',
  ],
};

// =============================================================================
// REUSABLE CLINICAL QUICK-PICK COMBOBOX (CHỌN NHANH 1-CLICK HOẶC GÕ TỰ DO)
// =============================================================================

interface QuickPickInputProps {
  value: string;
  onChange: (val: string) => void;
  options: string[];
  className?: string;
  mono?: boolean;
  /** Optional priority options shown at top of dropdown (e.g., suggested PD_Near = PD_Far - 2) */
  suggestedOptions?: string[];
  /** Highlight specific options in red (e.g., IOP > 21) */
  isDangerOption?: (opt: string) => boolean;
  alignRight?: boolean;
  placeholder?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
}

export function QuickPickInput({
  value,
  onChange,
  options,
  className = '',
  mono = false,
  suggestedOptions,
  isDangerOption,
  alignRight = false,
  placeholder,
  inputMode,
}: QuickPickInputProps) {
  const [open, setOpen] = useState(false);
  const [showAllOnOpen, setShowAllOnOpen] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      return () => document.removeEventListener('mousedown', handleOutside);
    }
  }, [open]);

  const mergedOptions = useMemo(() => {
    const base =
      suggestedOptions && suggestedOptions.length > 0
        ? Array.from(new Set([...suggestedOptions.filter(Boolean), ...options]))
        : options;

    if (showAllOnOpen || !value.trim()) return base;

    const q = value.trim().toLowerCase();
    const filtered = base.filter((opt) => opt.toLowerCase().includes(q));
    return filtered.length > 0 ? filtered : base;
  }, [options, suggestedOptions, value, showAllOnOpen]);

  return (
    <div ref={containerRef} className="relative">
      <input
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        onFocus={() => {
          setShowAllOnOpen(true);
          setOpen(true);
        }}
        onChange={(e) => {
          setShowAllOnOpen(false);
          setOpen(true);
          onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || e.key === 'Tab' || e.key === 'Enter') {
            setOpen(false);
          }
        }}
        className={`w-full pr-6 ${mono ? 'font-mono' : ''} ${className}`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Mở danh sách chọn nhanh"
        onMouseDown={(e) => {
          e.preventDefault();
          setShowAllOnOpen(true);
          setOpen((prev) => !prev);
        }}
        className="absolute inset-y-0 right-0 flex items-center px-1.5 text-slate-400 hover:text-[#0E7490]"
      >
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180 text-[#0E7490]' : ''}`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-40 mt-1 max-h-52 min-w-full overflow-y-auto rounded-lg border border-[#CBE4EC] bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
            alignRight ? 'right-0' : 'left-0'
          }`}
        >
          {mergedOptions.map((opt) => {
            const active = value.trim() === opt;
            const danger = isDangerOption ? isDangerOption(opt) : false;
            return (
              <button
                key={opt}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(opt);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs whitespace-nowrap transition ${
                  mono ? 'font-mono' : ''
                } ${
                  active
                    ? 'bg-[#0E7490] font-bold text-white'
                    : danger
                      ? 'font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50'
                      : 'text-slate-800 hover:bg-[#ECFEFF] dark:text-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{opt}</span>
                {danger && !active && (
                  <span className="ml-2 text-[10px] font-bold text-rose-500">Cao</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
