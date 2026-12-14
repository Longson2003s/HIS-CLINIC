'use client';

import { CheckCircle2, HeartPulse, RotateCcw } from 'lucide-react';
import {
  CARDIOLOGY_RISK_FACTORS,
  CARDIOLOGY_SYMPTOMS,
  createEmptyCardiologyExam,
  createNormalCardiologyExam,
  EDEMA_OPTIONS,
  hasCardiologyExamData,
  NYHA_OPTIONS,
  RHYTHM_OPTIONS,
} from '@/lib/cardiology';
import type {
  CardiologyExamData,
  EdemaLevel,
  HeartRhythm,
  NyhaClass,
} from '@/types/his.types';

interface CardiologyExamPanelProps {
  value: CardiologyExamData;
  onChange: (next: CardiologyExamData) => void;
  disabled?: boolean;
}

export function CardiologyExamPanel({
  value,
  onChange,
  disabled = false,
}: CardiologyExamPanelProps) {
  const symptoms = value.symptoms || [];
  const riskFactors = value.riskFactors || [];
  const hasData = hasCardiologyExamData(value);

  const toggleInList = (field: 'symptoms' | 'riskFactors', key: string) => {
    if (disabled) return;
    const current = value[field] || [];
    const nextList = current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key];
    onChange({ ...value, [field]: nextList });
  };

  const toggleNyha = (nyha: NyhaClass) => {
    if (disabled) return;
    onChange({ ...value, nyhaClass: value.nyhaClass === nyha ? null : nyha });
  };

  const toggleRhythm = (rhythm: HeartRhythm) => {
    if (disabled) return;
    onChange({ ...value, rhythm: value.rhythm === rhythm ? null : rhythm });
  };

  return (
    <div className="rounded-xl border border-[#CBE4EC] bg-[#F8FCFD] p-3.5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HeartPulse className="h-4 w-4 text-rose-600" aria-hidden="true" />
          <span className="text-xs font-bold tracking-wide text-[#164E63] uppercase">
            Khám Chuyên Khoa Nội Tim Mạch (Tùy chọn — 1 click điền nhanh)
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(createNormalCardiologyExam(value))}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            1-click Tim–Phổi bình thường
          </button>
          {hasData && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(createEmptyCardiologyExam())}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Xóa mục tim mạch
            </button>
          )}
        </div>
      </div>

      {/* Row 1: Rhythm & NYHA */}
      <div className="mb-3 grid gap-3 md:grid-cols-2">
        <div>
          <div className="mb-1 text-[11px] font-semibold text-slate-600">Nhịp tim (Nghe tim / Bắt mạch)</div>
          <div className="flex flex-wrap gap-1.5">
            {RHYTHM_OPTIONS.map((opt) => {
              const active = value.rhythm === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleRhythm(opt.value)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? opt.value === 'IRREGULAR'
                        ? 'border-rose-400 bg-rose-600 text-white shadow-xs'
                        : 'border-emerald-500 bg-emerald-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-[#0891B2]/60 hover:bg-[#ECFEFF]'
                  } disabled:opacity-50`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1 text-[11px] font-semibold text-slate-600">
            Phân độ suy tim / khó thở (NYHA)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {NYHA_OPTIONS.map((opt) => {
              const active = value.nyhaClass === opt.value;
              const isSevere = opt.value === 'III' || opt.value === 'IV';
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  title={opt.desc}
                  onClick={() => toggleNyha(opt.value)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? isSevere
                        ? 'border-rose-400 bg-rose-600 text-white shadow-xs'
                        : 'border-[#0E7490] bg-[#0E7490] text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-[#0891B2]/60 hover:bg-[#ECFEFF]'
                  } disabled:opacity-50`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Symptoms & Risk Factors */}
      <div className="mb-3 space-y-2.5">
        <div>
          <div className="mb-1 text-[11px] font-semibold text-slate-600">
            Triệu chứng tim mạch cơ năng
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CARDIOLOGY_SYMPTOMS.map((sym) => {
              const active = symptoms.includes(sym.key);
              return (
                <button
                  key={sym.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleInList('symptoms', sym.key)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-rose-300 bg-rose-50 font-semibold text-rose-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                  } disabled:opacity-50`}
                >
                  {active ? '✓ ' : '+ '}
                  {sym.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1 text-[11px] font-semibold text-slate-600">
            Yếu tố nguy cơ &amp; Bệnh nền tim mạch
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CARDIOLOGY_RISK_FACTORS.map((rf) => {
              const active = riskFactors.includes(rf.key);
              return (
                <button
                  key={rf.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleInList('riskFactors', rf.key)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-amber-300 bg-amber-50 font-semibold text-amber-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                  } disabled:opacity-50`}
                >
                  {active ? '✓ ' : '+ '}
                  {rf.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Physical Examination Fields */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">Tiếng tim</label>
          <input
            type="text"
            disabled={disabled}
            value={value.heartSounds || ''}
            onChange={(e) => onChange({ ...value, heartSounds: e.target.value })}
            placeholder="VD: T1, T2 đều rõ..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">Âm thổi tim</label>
          <input
            type="text"
            disabled={disabled}
            value={value.murmur || ''}
            onChange={(e) => onChange({ ...value, murmur: e.target.value })}
            placeholder="VD: Không / Thổi tâm thu 2/6 mỏm..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">Khám phổi</label>
          <input
            type="text"
            disabled={disabled}
            value={value.lungs || ''}
            onChange={(e) => onChange({ ...value, lungs: e.target.value })}
            placeholder="VD: Phổi trong, không ran..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Phù ngoại biên
          </label>
          <select
            disabled={disabled}
            value={value.edema || ''}
            onChange={(e) =>
              onChange({ ...value, edema: (e.target.value as EdemaLevel) || null })
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-50"
          >
            <option value="">-- Chọn mức độ phù --</option>
            {EDEMA_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
            Mạch ngoại biên &amp; Tưới máu chi
          </label>
          <input
            type="text"
            disabled={disabled}
            value={value.peripheralPulse || ''}
            onChange={(e) => onChange({ ...value, peripheralPulse: e.target.value })}
            placeholder="VD: Mạch quay, mạch mu chân bắt rõ đều hai bên"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
          />
        </div>
      </div>

      {/* Row 4: Cardiovascular History & Current Home Medications */}
      <div className="mt-2.5">
        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
          Tiền sử tim mạch &amp; Thuốc huyết áp / tim mạch đang dùng tại nhà
        </label>
        <textarea
          rows={2}
          disabled={disabled}
          value={value.cardiovascularHistory || ''}
          onChange={(e) => onChange({ ...value, cardiovascularHistory: e.target.value })}
          placeholder="VD: THA 5 năm, đang uống Amlodipin 5mg sáng 1v + Concor 2.5mg sáng 1v; tự đo HA tại nhà ~135/85 mmHg..."
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
        />
      </div>
    </div>
  );
}
