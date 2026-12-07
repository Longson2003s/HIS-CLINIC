'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  Glasses,
  History,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  EyeExamRecord,
  EyeRefractionBlock,
  EyeRefractionEyeData,
  SlitLampExam,
  SlitLampEye,
} from '@/types/his.types';
import {
  ADD_OPTIONS,
  AXIS_OPTIONS,
  CONCLUSION_OPTIONS,
  CYL_OPTIONS,
  IOP_OPTIONS,
  PD_FAR_OPTIONS,
  PD_NEAR_OPTIONS,
  QuickPickInput,
  SKIASCOPY_OPTIONS,
  SLIT_LAMP_PRESETS,
  SPH_OPTIONS,
  VA_OPTIONS,
} from './OpticalQuickPick';

export function createEmptyRefractionBlock(): EyeRefractionBlock {
  return {
    od: {
      vaUncorrected: '',
      vaPinhole: '',
      sph: '',
      cyl: '',
      axis: '',
      vaCorrected: '',
      add: '',
    },
    os: {
      vaUncorrected: '',
      vaPinhole: '',
      sph: '',
      cyl: '',
      axis: '',
      vaCorrected: '',
      add: '',
    },
    pdFar: '',
    pdNear: '',
  };
}

export function createEmptySlitLamp(): SlitLampExam {
  return {
    od: {},
    os: {},
  };
}

const NORMAL_SLIT_LAMP_EYE: SlitLampEye = {
  lidsLacrimal: 'Mí không sưng nề, lệ đạo thông',
  conjunctiva: 'Hồng, không cương tụ',
  cornea: 'Trong suốt, không bắt màu',
  anteriorChamber: 'Sâu, sạch',
  irisPupil: 'Đồng tử tròn 3mm, PXAS (+)',
  lens: 'Trong suốt',
  vitreous: 'Trong',
  fundus: 'Gai thị hồng, bờ rõ, C/D 0.3, hoàng điểm có ánh trung tâm',
  motility: 'Vận nhãn bình thường các hướng',
};

const SLIT_LAMP_FIELDS: { key: keyof SlitLampEye; label: string }[] = [
  { key: 'lidsLacrimal', label: 'Mi mắt – Lệ đạo' },
  { key: 'conjunctiva', label: 'Kết mạc' },
  { key: 'cornea', label: 'Giác mạc' },
  { key: 'anteriorChamber', label: 'Tiền phòng' },
  { key: 'irisPupil', label: 'Mống mắt – Đồng tử' },
  { key: 'lens', label: 'Thủy tinh thể' },
  { key: 'vitreous', label: 'Dịch kính' },
  { key: 'fundus', label: 'Đáy mắt / Võng mạc – Gai thị' },
  { key: 'motility', label: 'Vận nhãn – Lác' },
];

const QUICK_ADVICE_TEMPLATES = [
  'Thay kính mới đúng độ. Tập thích nghi kính mới thời gian đầu',
  'Có thể đeo tiếp kính cũ',
  'Đeo kính thường xuyên',
  'Hạn chế thiết bị điện tử (<30phut/ngày)',
  'Áp dụng quy tắc 20-20-20 (làm việc 20p -> nghỉ ngơi mắt 20s -> nhìn xa 20 feet)',
  'Tái khám sau 6 tháng',
];

interface EyeRefractionExamPanelProps {
  value: EyeExamRecord;
  onChange: (next: EyeExamRecord) => void;
  onOpenOpticalRxModal: () => void;
  onOpenPrintRefraction: () => void;
  onOpenHistory: () => void;
  embedded?: boolean;
}

type RefractionSectionKey = 'oldGlass' | 'currentRefraction' | 'skiascopy' | 'cycloplegicRefraction' | 'recommendedGlass';

function hasRefractionBlockData(block?: EyeRefractionBlock | null): boolean {
  if (!block) return false;
  const fields = [
    block.pdFar,
    block.pdNear,
    block.od?.vaUncorrected,
    block.od?.vaPinhole,
    block.od?.sph,
    block.od?.cyl,
    block.od?.axis,
    block.od?.vaCorrected,
    block.od?.add,
    block.os?.vaUncorrected,
    block.os?.vaPinhole,
    block.os?.sph,
    block.os?.cyl,
    block.os?.axis,
    block.os?.vaCorrected,
    block.os?.add,
  ];
  return fields.some((v) => typeof v === 'string' && v.trim() !== '');
}

function parseIopNumber(raw: number | string | null | undefined): number | null {
  if (raw === undefined || raw === null) return null;
  const normalized = String(raw).trim().replace(',', '.');
  if (!normalized || normalized === '.') return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function sanitizeIopInput(raw: string): string | null | undefined {
  const normalized = raw.replace(',', '.').trim();
  if (normalized === '') return null;
  // Cho phép nhập số nguyên hoặc số thập phân 1 chữ số (VD: 1.1, 1.2, 15.5) kể cả khi đang gõ dở "1." hoặc ".5"
  if (!/^\d{0,2}(\.\d{0,1})?$/.test(normalized)) return undefined;
  return normalized;
}

const REFRACTION_SECTION_META: { key: RefractionSectionKey; label: string }[] = [
  { key: 'oldGlass', label: 'Kính cũ' },
  { key: 'currentRefraction', label: 'Khúc xạ hiện tại' },
  { key: 'skiascopy', label: 'Skiascopy' },
  { key: 'cycloplegicRefraction', label: 'Sau liệt điều tiết' },
  { key: 'recommendedGlass', label: 'Kính đề nghị' },
];

export function EyeRefractionExamPanel({
  value,
  onChange,
  onOpenOpticalRxModal,
  onOpenPrintRefraction,
  onOpenHistory,
  embedded = false,
}: EyeRefractionExamPanelProps) {
  const [showSlitLamp, setShowSlitLamp] = useState(false);
  const [visibleBlocks, setVisibleBlocks] = useState<Record<RefractionSectionKey, boolean>>({
    oldGlass: hasRefractionBlockData(value.oldGlass),
    currentRefraction: true,
    skiascopy: Boolean(value.skiascopyOd?.trim() || value.skiascopyOs?.trim()),
    cycloplegicRefraction: hasRefractionBlockData(value.cycloplegicRefraction),
    recommendedGlass: true,
  });

  // Auto-reveal any refraction block that already holds data when switching patients
  useEffect(() => {
    setVisibleBlocks((prev) => ({
      oldGlass: prev.oldGlass || hasRefractionBlockData(value.oldGlass),
      currentRefraction: true,
      skiascopy: prev.skiascopy || Boolean(value.skiascopyOd?.trim() || value.skiascopyOs?.trim()),
      cycloplegicRefraction:
        prev.cycloplegicRefraction || hasRefractionBlockData(value.cycloplegicRefraction),
      recommendedGlass: true,
    }));
  }, [value.id]);

  const oldGlass = value.oldGlass || createEmptyRefractionBlock();
  const currentRefraction = value.currentRefraction || createEmptyRefractionBlock();
  const cycloplegicRefraction = value.cycloplegicRefraction || createEmptyRefractionBlock();
  const recommendedGlass = value.recommendedGlass || createEmptyRefractionBlock();
  const slitLamp = value.slitLamp || createEmptySlitLamp();

  const filledSlitLampCount = SLIT_LAMP_FIELDS.filter(
    (f) => Boolean(slitLamp.od?.[f.key]?.trim() || slitLamp.os?.[f.key]?.trim()),
  ).length;

  const blockHasData: Record<RefractionSectionKey, boolean> = {
    oldGlass: hasRefractionBlockData(oldGlass),
    currentRefraction: hasRefractionBlockData(currentRefraction),
    skiascopy: Boolean(value.skiascopyOd?.trim() || value.skiascopyOs?.trim()),
    cycloplegicRefraction: hasRefractionBlockData(cycloplegicRefraction),
    recommendedGlass: hasRefractionBlockData(recommendedGlass),
  };

  const allBlocksVisible = REFRACTION_SECTION_META.every((m) => visibleBlocks[m.key]);

  function toggleBlockVisibility(key: RefractionSectionKey) {
    setVisibleBlocks((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleAllBlocks() {
    if (allBlocksVisible) {
      setVisibleBlocks({
        oldGlass: false,
        currentRefraction: true,
        skiascopy: false,
        cycloplegicRefraction: false,
        recommendedGlass: true,
      });
    } else {
      setVisibleBlocks({
        oldGlass: true,
        currentRefraction: true,
        skiascopy: true,
        cycloplegicRefraction: true,
        recommendedGlass: true,
      });
    }
  }

  const iopOdNum = parseIopNumber(value.iopOd);
  const iopOsNum = parseIopNumber(value.iopOs);
  const isIopHigh = (iopOdNum !== null && iopOdNum > 21) || (iopOsNum !== null && iopOsNum > 21);

  function updateBlock(
    blockKey: 'oldGlass' | 'currentRefraction' | 'cycloplegicRefraction' | 'recommendedGlass',
    side: 'od' | 'os',
    field: keyof EyeRefractionEyeData,
    val: string,
  ) {
    const currentBlock = value[blockKey] || createEmptyRefractionBlock();
    onChange({
      ...value,
      [blockKey]: {
        ...currentBlock,
        [side]: {
          ...currentBlock[side],
          [field]: val,
        },
      },
    });
  }

  function updateBlockPd(
    blockKey: 'oldGlass' | 'currentRefraction' | 'cycloplegicRefraction' | 'recommendedGlass',
    field: 'pdFar' | 'pdNear',
    val: string,
  ) {
    const currentBlock = value[blockKey] || createEmptyRefractionBlock();
    onChange({
      ...value,
      [blockKey]: {
        ...currentBlock,
        [field]: val,
      },
    });
  }

  function copyCurrentToRecommended() {
    const src = value.currentRefraction || createEmptyRefractionBlock();
    onChange({
      ...value,
      recommendedGlass: {
        od: { ...src.od },
        os: { ...src.os },
        pdFar: src.pdFar || '',
        pdNear: src.pdNear || '',
      },
    });
  }

  function fillNormalSlitLamp() {
    onChange({
      ...value,
      slitLamp: {
        od: { ...NORMAL_SLIT_LAMP_EYE },
        os: { ...NORMAL_SLIT_LAMP_EYE },
      },
    });
  }

  function copySlitLampOdToOs() {
    onChange({
      ...value,
      slitLamp: {
        od: { ...(slitLamp.od || {}) },
        os: { ...(slitLamp.od || {}) },
      },
    });
  }

  function appendAdvice(line: string) {
    const existing = (value.refractionAdvice || '').trim();
    if (existing.includes(line)) return;
    onChange({
      ...value,
      refractionAdvice: existing ? `${existing}\n${line}` : line,
    });
  }

  function renderEyeBlockInputs(
    blockKey: 'oldGlass' | 'currentRefraction' | 'cycloplegicRefraction' | 'recommendedGlass',
    block: EyeRefractionBlock,
    side: 'od' | 'os',
    showVa = true,
  ) {
    const eye = block[side] || {};
    const parsedPdFar = Number(block.pdFar);
    const suggestedPdNear =
      Number.isFinite(parsedPdFar) && parsedPdFar >= 50 && parsedPdFar <= 76
        ? [String(parsedPdFar - 2)]
        : undefined;

    return (
      <div className="space-y-1.5 rounded-xl border border-[#E2EEF2] bg-[#FBFDFE] p-2.5 text-xs">
        {showVa && (
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="block text-[10px] font-semibold text-[#0E7490]">
                Thị lực không kính
              </label>
              <QuickPickInput
                value={eye.vaUncorrected || ''}
                onChange={(val) => updateBlock(blockKey, side, 'vaUncorrected', val)}
                options={VA_OPTIONS}
                className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[#0E7490]">
                Thị lực kính lỗ
              </label>
              <QuickPickInput
                value={eye.vaPinhole || ''}
                onChange={(val) => updateBlock(blockKey, side, 'vaPinhole', val)}
                options={VA_OPTIONS}
                className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          <div>
            <label className="block text-[10px] font-semibold text-[#0E7490]">Cầu (SPH)</label>
            <QuickPickInput
              value={eye.sph || ''}
              onChange={(val) => updateBlock(blockKey, side, 'sph', val)}
              options={SPH_OPTIONS}
              mono
              className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-[#0E7490]">Trụ (CYL)</label>
            <QuickPickInput
              value={eye.cyl || ''}
              onChange={(val) => updateBlock(blockKey, side, 'cyl', val)}
              options={CYL_OPTIONS}
              mono
              className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-[#0E7490]">Trục (AXIS)</label>
            <QuickPickInput
              value={eye.axis || ''}
              onChange={(val) => updateBlock(blockKey, side, 'axis', val)}
              options={AXIS_OPTIONS}
              mono
              alignRight
              className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {showVa && (
            <div>
              <label className="block text-[10px] font-semibold text-[#0E7490]">
                Thị lực có kính
              </label>
              <QuickPickInput
                value={eye.vaCorrected || ''}
                onChange={(val) => updateBlock(blockKey, side, 'vaCorrected', val)}
                options={VA_OPTIONS}
                className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
              />
            </div>
          )}
          <div className={showVa ? '' : 'col-span-2'}>
            <label className="block text-[10px] font-semibold text-[#0E7490]">ADD</label>
            <QuickPickInput
              value={eye.add || ''}
              onChange={(val) => updateBlock(blockKey, side, 'add', val)}
              options={ADD_OPTIONS}
              mono
              className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
            />
          </div>
        </div>

        {side === 'od' && (
          <div className="grid grid-cols-2 gap-1.5 border-t border-dashed border-[#DCEBF0] pt-1.5">
            <div>
              <label className="block text-[10px] font-semibold text-slate-600">KCĐT_Xa (mm)</label>
              <QuickPickInput
                value={block.pdFar || ''}
                onChange={(val) => {
                  const num = Number(val);
                  const autoNear =
                    !block.pdNear && Number.isFinite(num) && num >= 50 && num <= 76
                      ? String(num - 2)
                      : block.pdNear;
                  const currentBlock = value[blockKey] || createEmptyRefractionBlock();
                  onChange({
                    ...value,
                    [blockKey]: {
                      ...currentBlock,
                      pdFar: val,
                      pdNear: autoNear,
                    },
                  });
                }}
                options={PD_FAR_OPTIONS}
                mono
                className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-600">KCĐT_Gần (mm)</label>
              <QuickPickInput
                value={block.pdNear || ''}
                onChange={(val) => updateBlockPd(blockKey, 'pdNear', val)}
                options={PD_NEAR_OPTIONS}
                suggestedOptions={suggestedPdNear}
                mono
                className="mt-0.5 rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? 'space-y-4'
          : 'space-y-4 rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs'
      }
    >
      {/* Header & Quick Actions (shown only when standalone) */}
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F1F6] pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFEFF] text-[#0E7490]">
              <Eye className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#164E63]">
                Đo Thị Lực / Đo Khúc Xạ Máy &amp; Khám Mắt Chuyên Khoa (Chuẩn OP002_BYT)
              </h3>
              <p className="text-[11px] text-slate-500">
                Nhập 5 khối khúc xạ (hỗ trợ plano, 3m ĐNT, KCĐT), nhãn áp &amp; sinh hiển vi tách MP / MT.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenHistory}
              className="flex items-center gap-1.5 rounded-xl border border-[#CBE4EC] bg-[#F7FBFD] px-3 py-1.5 text-xs font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
            >
              <History className="h-3.5 w-3.5" /> Tra cứu bệnh án mắt cũ
            </button>
            <button
              type="button"
              onClick={onOpenPrintRefraction}
              className="flex items-center gap-1.5 rounded-xl border border-[#0E7490] bg-white px-3 py-1.5 text-xs font-semibold text-[#0E7490] hover:bg-[#ECFEFF]"
            >
              <Printer className="h-3.5 w-3.5" /> In phiếu đo khúc xạ (OP002)
            </button>
            <button
              type="button"
              onClick={onOpenOpticalRxModal}
              className="flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-teal-700"
            >
              <Glasses className="h-3.5 w-3.5" /> Tạo Đơn Kính Mắt
            </button>
          </div>
        </div>
      )}

      {/* IOP (Nhãn áp) Strip */}
      <div
        className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${
          isIopHigh ? 'border-rose-300 bg-rose-50/70' : 'border-[#E2EEF2] bg-[#F7FBFD]'
        }`}
      >
        <div className="text-xs font-bold text-[#164E63]">Nhãn áp (IOP - mmHg):</div>
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600">MP (OD):</label>
          <div className="w-24">
            <QuickPickInput
              value={value.iopOd !== undefined && value.iopOd !== null ? String(value.iopOd) : ''}
              onChange={(val) => {
                const next = sanitizeIopInput(val);
                if (next === undefined) return;
                onChange({ ...value, iopOd: next });
              }}
              options={IOP_OPTIONS}
              isDangerOption={(opt) => Number(opt) > 21}
              placeholder="VD: 15.5"
              inputMode="decimal"
              mono
              className={`rounded-lg border px-2 py-1 text-xs font-bold ${
                iopOdNum !== null && iopOdNum > 21
                  ? 'border-rose-500 bg-rose-100 text-rose-800'
                  : 'border-[#CBE4EC] bg-white'
              }`}
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600">MT (OS):</label>
          <div className="w-24">
            <QuickPickInput
              value={value.iopOs !== undefined && value.iopOs !== null ? String(value.iopOs) : ''}
              onChange={(val) => {
                const next = sanitizeIopInput(val);
                if (next === undefined) return;
                onChange({ ...value, iopOs: next });
              }}
              options={IOP_OPTIONS}
              isDangerOption={(opt) => Number(opt) > 21}
              placeholder="VD: 15.5"
              inputMode="decimal"
              mono
              className={`rounded-lg border px-2 py-1 text-xs font-bold ${
                iopOsNum !== null && iopOsNum > 21
                  ? 'border-rose-500 bg-rose-100 text-rose-800'
                  : 'border-[#CBE4EC] bg-white'
              }`}
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-600">Phương pháp:</label>
          <select
            value={value.iopMethod || 'NCT'}
            onChange={(e) => onChange({ ...value, iopMethod: e.target.value })}
            className="rounded-lg border border-[#CBE4EC] bg-white px-2 py-1 text-xs"
          >
            <option value="NCT">Nhãn áp hơi (NCT)</option>
            <option value="GOLDMANN">Goldmann (GAT)</option>
            <option value="ICARE">iCare</option>
            <option value="SCHIOTZ">Schiotz</option>
          </select>
        </div>
        {isIopHigh && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
            <AlertTriangle className="h-3 w-3" /> CẢNH BÁO NHÃN ÁP CAO (&gt;21 mmHg)
          </span>
        )}
      </div>

      {/* Block Visibility Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2EEF2] bg-[#F8FCFD] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold text-slate-500">Hiển thị khối đo:</span>
          {REFRACTION_SECTION_META.map((sec) => {
            const active = visibleBlocks[sec.key];
            const filled = blockHasData[sec.key];
            return (
              <button
                key={sec.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleBlockVisibility(sec.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'border-[#0891B2] bg-[#ECFEFF] text-[#0E7490]'
                    : 'border-[#DCEBF0] bg-white text-slate-600 hover:border-[#0891B2]/50 hover:text-[#164E63]'
                }`}
              >
                {filled && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                    title="Đã có dữ liệu"
                  />
                )}
                {sec.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={toggleAllBlocks}
          className="text-[11px] font-semibold text-[#0E7490] hover:underline"
        >
          {allBlocksVisible ? 'Thu gọn về 2 khối chính' : 'Hiện đủ 5 khối'}
        </button>
      </div>

      {/* 5-Block OP002_BYT Refraction Table */}
      <div className="overflow-x-auto rounded-xl border border-[#DCEBF0] lg:overflow-visible">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#DCEBF0] bg-[#F1F5F9] text-[11px] font-bold tracking-wide text-[#164E63] uppercase">
              <th className="w-40 px-3 py-2.5">MẮT</th>
              <th className="px-3 py-2.5 text-center">MẮT PHẢI (MP / OD)</th>
              <th className="px-3 py-2.5 text-center">MẮT TRÁI (MT / OS)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCEBF0]">
            {/* 1. KÍNH CŨ */}
            {visibleBlocks.oldGlass && (
              <tr>
                <td className="bg-[#F8FCFD] px-3 py-3 align-top font-bold text-slate-800">
                  KÍNH CŨ
                </td>
                <td className="p-2 align-top">{renderEyeBlockInputs('oldGlass', oldGlass, 'od', true)}</td>
                <td className="p-2 align-top">{renderEyeBlockInputs('oldGlass', oldGlass, 'os', true)}</td>
              </tr>
            )}

            {/* 2. KHÚC XẠ HIỆN TẠI */}
            {visibleBlocks.currentRefraction && (
              <tr>
                <td className="bg-[#F8FCFD] px-3 py-3 align-top font-bold text-[#0E7490]">
                  <div>KHÚC XẠ HIỆN TẠI</div>
                  <button
                    type="button"
                    onClick={copyCurrentToRecommended}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg border border-cyan-300 bg-[#ECFEFF] px-2 py-1 text-[10px] font-semibold text-[#164E63] hover:bg-cyan-100"
                  >
                    <Copy className="h-3 w-3" /> Chép → Kính đề nghị
                  </button>
                </td>
                <td className="p-2 align-top">
                  {renderEyeBlockInputs('currentRefraction', currentRefraction, 'od', true)}
                </td>
                <td className="p-2 align-top">
                  {renderEyeBlockInputs('currentRefraction', currentRefraction, 'os', true)}
                </td>
              </tr>
            )}

            {/* 3. SKIASCOPY */}
            {visibleBlocks.skiascopy && (
              <tr>
                <td className="bg-[#F8FCFD] px-3 py-3 align-middle font-bold text-slate-800">
                  SKIASCOPY
                </td>
                <td className="p-2">
                  <QuickPickInput
                    value={value.skiascopyOd || ''}
                    onChange={(val) => onChange({ ...value, skiascopyOd: val })}
                    options={SKIASCOPY_OPTIONS}
                    className="rounded-lg border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-1.5 text-xs"
                  />
                </td>
                <td className="p-2">
                  <QuickPickInput
                    value={value.skiascopyOs || ''}
                    onChange={(val) => onChange({ ...value, skiascopyOs: val })}
                    options={SKIASCOPY_OPTIONS}
                    className="rounded-lg border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-1.5 text-xs"
                  />
                </td>
              </tr>
            )}

            {/* 4. KHÚC XẠ SAU LIỆT ĐIỀU TIẾT */}
            {visibleBlocks.cycloplegicRefraction && (
              <tr>
                <td className="bg-[#F8FCFD] px-3 py-3 align-top font-bold text-slate-800">
                  KHÚC XẠ SAU LIỆT ĐIỀU TIẾT
                </td>
                <td className="p-2 align-top">
                  {renderEyeBlockInputs('cycloplegicRefraction', cycloplegicRefraction, 'od', true)}
                </td>
                <td className="p-2 align-top">
                  {renderEyeBlockInputs('cycloplegicRefraction', cycloplegicRefraction, 'os', true)}
                </td>
              </tr>
            )}

            {/* 5. KÍNH ĐỀ NGHỊ - NHÌN XA */}
            {visibleBlocks.recommendedGlass && (
              <tr>
                <td className="bg-[#ECFEFF]/50 px-3 py-3 align-top font-bold text-[#164E63]">
                  KÍNH ĐỀ NGHỊ - NHÌN XA
                </td>
                <td className="p-2 align-top">
                  {renderEyeBlockInputs('recommendedGlass', recommendedGlass, 'od', true)}
                </td>
                <td className="p-2 align-top">
                  {renderEyeBlockInputs('recommendedGlass', recommendedGlass, 'os', true)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Kết luận & Tường trình / Lời dặn */}
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-[#164E63]">
            Kết luận đo khúc xạ
          </label>
          <QuickPickInput
            value={value.conclusion || ''}
            onChange={(val) => onChange({ ...value, conclusion: val })}
            options={CONCLUSION_OPTIONS}
            className="rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-xs font-semibold"
          />
          <label className="mt-2.5 mb-1 block text-xs font-semibold text-slate-600">
            Tiền sử Nhãn khoa (phẫu thuật mắt, đeo kính áp tròng, Glôcôm gia đình...)
          </label>
          <input
            value={value.ocularHistory || ''}
            onChange={(e) => onChange({ ...value, ocularHistory: e.target.value })}
            className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-[#164E63]">
            Tường trình / Lời dặn (in trên phiếu OP002_BYT)
          </label>
          <textarea
            rows={4}
            value={value.refractionAdvice || ''}
            onChange={(e) => onChange({ ...value, refractionAdvice: e.target.value })}
            className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] px-3 py-2 text-xs"
          />
          <div className="mt-1.5 flex flex-wrap gap-1">
            {QUICK_ADVICE_TEMPLATES.map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => appendAdvice(tpl)}
                className="rounded-full border border-[#CBE4EC] bg-[#F4FAFC] px-2 py-0.5 text-[10px] font-medium text-[#164E63] hover:bg-[#ECFEFF]"
              >
                + {tpl.length > 36 ? `${tpl.slice(0, 36)}…` : tpl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Slit-Lamp & Fundus Section (Collapsible) */}
      <div className="rounded-xl border border-[#DCEBF0] bg-[#FAFDFF] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={showSlitLamp}
            onClick={() => setShowSlitLamp((v) => !v)}
            className="flex items-center gap-2 text-xs font-bold text-[#164E63]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0891B2]" />
            <span>Khám Sinh hiển vi (Slit-Lamp) &amp; Đáy mắt</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                filledSlitLampCount > 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {filledSlitLampCount > 0
                ? `Đã nhập ${filledSlitLampCount}/${SLIT_LAMP_FIELDS.length} mục`
                : 'Chưa nhập'}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-500 transition-transform ${showSlitLamp ? 'rotate-180' : ''}`}
            />
          </button>
          {showSlitLamp && (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={fillNormalSlitLamp}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-3 w-3" /> Bình thường (2 mắt)
              </button>
              <button
                type="button"
                onClick={copySlitLampOdToOs}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#164E63] hover:bg-[#ECFEFF]"
              >
                <Copy className="h-3 w-3" /> Chép MP → MT
              </button>
            </div>
          )}
        </div>

        {showSlitLamp && (
          <div className="mt-3 grid gap-2">
            <div className="grid grid-cols-12 gap-2 px-1 text-[10px] font-bold text-slate-500 uppercase">
              <div className="col-span-3">Bộ phận</div>
              <div className="col-span-4">Mắt Phải (MP / OD)</div>
              <div className="col-span-5">Mắt Trái (MT / OS)</div>
            </div>
            {SLIT_LAMP_FIELDS.map((f) => (
              <div key={f.key} className="grid grid-cols-12 items-center gap-2">
                <div className="col-span-3 text-[11px] font-semibold text-slate-700">{f.label}</div>
                <div className="col-span-4">
                  <QuickPickInput
                    value={slitLamp.od?.[f.key] || ''}
                    onChange={(val) =>
                      onChange({
                        ...value,
                        slitLamp: {
                          ...slitLamp,
                          od: { ...slitLamp.od, [f.key]: val },
                        },
                      })
                    }
                    options={SLIT_LAMP_PRESETS[f.key]}
                    className="rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1 text-xs"
                  />
                </div>
                <div className="col-span-5">
                  <QuickPickInput
                    value={slitLamp.os?.[f.key] || ''}
                    onChange={(val) =>
                      onChange({
                        ...value,
                        slitLamp: {
                          ...slitLamp,
                          os: { ...slitLamp.os, [f.key]: val },
                        },
                      })
                    }
                    options={SLIT_LAMP_PRESETS[f.key]}
                    className="rounded-lg border border-[#CBE4EC] bg-white px-2.5 py-1 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
