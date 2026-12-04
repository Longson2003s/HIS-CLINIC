'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Glasses,
  ShoppingBag,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  EyeExamRecord,
  EyeRefractionBlock,
  OpticalPrescriptionItem,
  OpticalProduct,
  RECOMMENDED_LENS_OPTIONS,
  RENEWAL_TARGET_OPTIONS,
} from '@/types/his.types';
import {
  ADD_OPTIONS,
  AXIS_OPTIONS,
  CYL_OPTIONS,
  PD_FAR_OPTIONS,
  PD_NEAR_OPTIONS,
  QuickPickInput,
  SPH_OPTIONS,
  VA_OPTIONS,
} from './OpticalQuickPick';

const fmtVnd = (v: number | string | undefined | null) =>
  `${Number(v || 0).toLocaleString('vi-VN')} đ`;

function parsePowerNum(raw?: string | null): number | null {
  if (!raw?.trim()) return null;
  if (/^(plano|pl)$/i.test(raw.trim())) return 0;
  const n = Number(raw.trim().replace(/\s+/g, '').replace(/,/g, '.'));
  return Number.isFinite(n) ? n : null;
}

function calcSeLabel(sph?: string, cyl?: string): string | null {
  const s = parsePowerNum(sph);
  if (s === null) return null;
  const c = parsePowerNum(cyl) ?? 0;
  const se = s + c / 2;
  return `SE: ${se >= 0 ? '+' : ''}${se.toFixed(2)}D`;
}

interface OpticalPrescriptionModalProps {
  visitId: string;
  eyeExam: EyeExamRecord;
  onClose: () => void;
  onCreated: (created: OpticalPrescriptionItem, warnings?: string[]) => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

export function OpticalPrescriptionModal({
  visitId,
  eyeExam,
  onClose,
  onCreated,
  onNotify,
}: OpticalPrescriptionModalProps) {
  // Prefill from recommendedGlass -> fallback currentRefraction
  const sourceBlock = useMemo<EyeRefractionBlock | null>(() => {
    const rec = eyeExam.recommendedGlass;
    const cur = eyeExam.currentRefraction;
    if (rec && (rec.od?.sph || rec.os?.sph || rec.od?.cyl || rec.os?.cyl)) return rec;
    return cur || null;
  }, [eyeExam]);

  const [odSph, setOdSph] = useState(sourceBlock?.od?.sph || '');
  const [odCyl, setOdCyl] = useState(sourceBlock?.od?.cyl || '');
  const [odAxis, setOdAxis] = useState(sourceBlock?.od?.axis || '');
  const [odAdd, setOdAdd] = useState(sourceBlock?.od?.add || '');
  const [odVa, setOdVa] = useState(
    sourceBlock?.od?.vaCorrected || eyeExam.currentRefraction?.od?.vaCorrected || '',
  );

  const [osSph, setOsSph] = useState(sourceBlock?.os?.sph || '');
  const [osCyl, setOsCyl] = useState(sourceBlock?.os?.cyl || '');
  const [osAxis, setOsAxis] = useState(sourceBlock?.os?.axis || '');
  const [osAdd, setOsAdd] = useState(sourceBlock?.os?.add || '');
  const [osVa, setOsVa] = useState(
    sourceBlock?.os?.vaCorrected || eyeExam.currentRefraction?.os?.vaCorrected || '',
  );

  const [pdFar, setPdFar] = useState(
    sourceBlock?.pdFar || eyeExam.currentRefraction?.pdFar || '',
  );
  const [pdNear, setPdNear] = useState(
    sourceBlock?.pdNear || eyeExam.currentRefraction?.pdNear || '',
  );

  const [recommendedLensTypes, setRecommendedLensTypes] = useState<string[]>([]);
  const [renewalTargets, setRenewalTargets] = useState<string[]>([]);
  const [advice, setAdvice] = useState(eyeExam.refractionAdvice || '');
  const [labNotes, setLabNotes] = useState('');

  // Optional Lens & Frame Master Data selection for Clinic Optical Shop
  const [products, setProducts] = useState<OpticalProduct[]>([]);
  const [showShopPicker, setShowShopPicker] = useState(false);
  const [lensProductId, setLensProductId] = useState('');
  const [lensQuantity, setLensQuantity] = useState(1);
  const [frameProductId, setFrameProductId] = useState('');
  const [assemblyFee, setAssemblyFee] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function loadOpticalCatalog() {
      try {
        const { data } = await apiClient.get<OpticalProduct[]>('/optical/products', {
          params: { isActive: true },
        });
        setProducts(data);
      } catch {
        // optional
      }
    }
    void loadOpticalCatalog();
  }, []);

  const lenses = useMemo(
    () => products.filter((p) => p.category === 'LENS' || p.category === 'CONTACT_LENS'),
    [products],
  );
  const frames = useMemo(() => products.filter((p) => p.category === 'FRAME'), [products]);

  const selectedLens = lenses.find((l) => l.id === lensProductId) || null;
  const selectedFrame = frames.find((f) => f.id === frameProductId) || null;

  const estimatedTotal =
    (selectedLens ? Number(selectedLens.sellPrice) * lensQuantity : 0) +
    (selectedFrame ? Number(selectedFrame.sellPrice) : 0) +
    Number(assemblyFee || 0);

  const rangeWarnings = useMemo(() => {
    if (!selectedLens) return [];
    const warns: string[] = [];
    const minS = selectedLens.sphMin != null ? Number(selectedLens.sphMin) : null;
    const maxS = selectedLens.sphMax != null ? Number(selectedLens.sphMax) : null;
    const minC = selectedLens.cylMin != null ? Number(selectedLens.cylMin) : null;
    const maxC = selectedLens.cylMax != null ? Number(selectedLens.cylMax) : null;

    const check = (label: string, sRaw: string, cRaw: string) => {
      const s = parsePowerNum(sRaw);
      const c = parsePowerNum(cRaw);
      if (s !== null) {
        if (minS !== null && s < minS) warns.push(`${label} Cầu ${s} < giới hạn ${minS}`);
        if (maxS !== null && s > maxS) warns.push(`${label} Cầu +${s} > giới hạn +${maxS}`);
      }
      if (c !== null) {
        if (minC !== null && c < minC) warns.push(`${label} Trụ ${c} vượt giới hạn ${minC}`);
        if (maxC !== null && c > maxC) warns.push(`${label} Trụ ${c} > giới hạn ${maxC}`);
      }
    };
    check('MP', odSph, odCyl);
    check('MT', osSph, osCyl);
    return warns;
  }, [selectedLens, odSph, odCyl, osSph, osCyl]);

  function toggleItem(list: string[], code: string, setter: (v: string[]) => void) {
    setter(list.includes(code) ? list.filter((c) => c !== code) : [...list, code]);
  }

  async function handleSubmit(status: 'PRESCRIBED' | 'ORDERED') {
    setSubmitting(true);
    try {
      const { data } = await apiClient.post<
        OpticalPrescriptionItem & { compatibilityWarnings?: string[] }
      >('/optical/prescriptions', {
        visitId,
        odSph: odSph.trim() || undefined,
        odCyl: odCyl.trim() || undefined,
        odAxis: odAxis.trim() !== '' ? Number(odAxis) : null,
        odAdd: odAdd.trim() || undefined,
        odVa: odVa.trim() || undefined,
        osSph: osSph.trim() || undefined,
        osCyl: osCyl.trim() || undefined,
        osAxis: osAxis.trim() !== '' ? Number(osAxis) : null,
        osAdd: osAdd.trim() || undefined,
        osVa: osVa.trim() || undefined,
        pdFar: pdFar.trim() || undefined,
        pdNear: pdNear.trim() || undefined,
        recommendedLensTypes,
        renewalTargets,
        lensProductId: lensProductId || null,
        lensQuantity,
        frameProductId: frameProductId || null,
        assemblyFee: Number(assemblyFee || 0),
        advice: advice.trim() || undefined,
        labNotes: labNotes.trim() || undefined,
        status,
      });
      onCreated(data, data.compatibilityWarnings);
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
        ?.message;
      onNotify('err', Array.isArray(msg) ? msg.join(', ') : msg || 'Không thể tạo đơn kính');
    } finally {
      setSubmitting(false);
    }
  }

  function renderSummaryCell(block?: EyeRefractionBlock | null, side: 'od' | 'os' = 'od', includeVa = true) {
    const eye = block?.[side];
    return (
      <div className="space-y-0.5 rounded border border-slate-200 bg-white p-2 text-[11px] leading-relaxed">
        {includeVa && (
          <>
            <div>
              <span className="font-semibold text-[#0E7490]">Thị lực không kính:</span>{' '}
              <span className="text-slate-800">{eye?.vaUncorrected || ''}</span>
            </div>
            <div>
              <span className="font-semibold text-[#0E7490]">Thị lực kính lỗ:</span>{' '}
              <span className="text-slate-800">{eye?.vaPinhole || ''}</span>
            </div>
          </>
        )}
        <div>
          <span className="font-semibold text-[#0E7490]">Cầu:</span>{' '}
          <span className="font-mono font-semibold text-slate-900">{eye?.sph || ''}</span>
        </div>
        <div>
          <span className="font-semibold text-[#0E7490]">Trụ:</span>{' '}
          <span className="font-mono text-slate-900">{eye?.cyl || ''}</span>
        </div>
        <div>
          <span className="font-semibold text-[#0E7490]">Trục:</span>{' '}
          <span className="font-mono text-slate-900">{eye?.axis || ''}</span>
        </div>
        {includeVa && (
          <div>
            <span className="font-semibold text-[#0E7490]">Thị lực có kính:</span>{' '}
            <span className="text-slate-800">{eye?.vaCorrected || ''}</span>
          </div>
        )}
        <div>
          <span className="font-semibold text-[#0E7490]">ADD:</span>{' '}
          <span className="font-mono text-slate-900">{eye?.add || ''}</span>
        </div>
        {side === 'od' && (
          <>
            <div>
              <span className="font-semibold text-[#0E7490]">KCĐT_Xa:</span>{' '}
              <span className="font-mono text-slate-800">{block?.pdFar ? `${block.pdFar} mm` : 'mm'}</span>
            </div>
            <div>
              <span className="font-semibold text-[#0E7490]">KCĐT_Gần:</span>{' '}
              <span className="font-mono text-slate-800">{block?.pdNear ? `${block.pdNear} mm` : 'mm'}</span>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Top Teal Header matching đơn kính mắt.png */}
        <div className="flex items-center justify-between border-b-2 border-[#0E7490] px-5 py-3.5">
          <div className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
            <Glasses className="h-5 w-5 text-[#0E7490]" />
            Đơn kính mắt
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#0E7490] hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2-Column Body */}
        <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* LEFT COLUMN: Read-only Refraction Summary (Matches đơn kính mắt.png) */}
          <div className="rounded-xl border border-slate-200 bg-[#FAFCFD] p-3 lg:col-span-6">
            <div className="mb-2 text-xs font-bold text-slate-700">
              Tổng hợp Kết quả Đo Thị Lực / Khúc Xạ
            </div>
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 font-bold text-slate-700">
                  <th className="w-28 px-2 py-2">MẮT</th>
                  <th className="px-2 py-2 text-center">MẮT PHẢI</th>
                  <th className="px-2 py-2 text-center">MẮT TRÁI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="px-2 py-2 align-middle font-bold text-slate-700">KÍNH CŨ</td>
                  <td className="p-1.5 align-top">{renderSummaryCell(eyeExam.oldGlass, 'od', true)}</td>
                  <td className="p-1.5 align-top">{renderSummaryCell(eyeExam.oldGlass, 'os', true)}</td>
                </tr>
                <tr>
                  <td className="px-2 py-2 align-middle font-bold text-[#0E7490]">
                    KHÚC XẠ HIỆN TẠI
                  </td>
                  <td className="p-1.5 align-top">
                    {renderSummaryCell(eyeExam.currentRefraction, 'od', true)}
                  </td>
                  <td className="p-1.5 align-top">
                    {renderSummaryCell(eyeExam.currentRefraction, 'os', true)}
                  </td>
                </tr>
                <tr>
                  <td className="px-2 py-2 align-middle font-bold text-slate-700">SKIASCOPY</td>
                  <td className="p-1.5">
                    <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                      <span className="font-semibold text-[#0E7490]">Skiascopy:</span>{' '}
                      {eyeExam.skiascopyOd || ''}
                    </div>
                  </td>
                  <td className="p-1.5">
                    <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                      <span className="font-semibold text-[#0E7490]">Skiascopy:</span>{' '}
                      {eyeExam.skiascopyOs || ''}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="px-2 py-2 align-middle font-bold text-slate-700">
                    KHÚC XẠ SAU LIỆT ĐIỀU TIẾT
                  </td>
                  <td className="p-1.5 align-top">
                    {renderSummaryCell(eyeExam.cycloplegicRefraction, 'od', true)}
                  </td>
                  <td className="p-1.5 align-top">
                    {renderSummaryCell(eyeExam.cycloplegicRefraction, 'os', true)}
                  </td>
                </tr>
                <tr>
                  <td className="px-2 py-2 align-middle font-bold text-slate-800">
                    KÍNH ĐỀ NGHỊ - NHÌN XA
                  </td>
                  <td className="p-1.5 align-top">
                    {renderSummaryCell(eyeExam.recommendedGlass, 'od', false)}
                  </td>
                  <td className="p-1.5 align-top">
                    {renderSummaryCell(eyeExam.recommendedGlass, 'os', false)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* RIGHT COLUMN: Spectacle Prescription Form (Matches đơn kính mắt.png) */}
          <div className="space-y-4 lg:col-span-6">
            {/* OD & OS Power Inputs */}
            <div className="grid grid-cols-2 gap-4">
              {/* Mắt Phải */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 text-xs font-bold text-slate-800">
                  <span>Mắt Phải</span>
                  {calcSeLabel(odSph, odCyl) && (
                    <span className="rounded bg-cyan-50 px-1.5 py-0.5 font-mono text-[10px] text-[#0E7490]">
                      {calcSeLabel(odSph, odCyl)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">Cầu</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={odSph}
                      onChange={setOdSph}
                      options={SPH_OPTIONS}
                      mono
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">Trụ</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={odCyl}
                      onChange={setOdCyl}
                      options={CYL_OPTIONS}
                      mono
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">Trục</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={odAxis}
                      onChange={setOdAxis}
                      options={AXIS_OPTIONS}
                      mono
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">ADD</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={odAdd}
                      onChange={setOdAdd}
                      options={ADD_OPTIONS}
                      mono
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">KCĐT_Xa</label>
                  <div className="col-span-8 flex items-center gap-1.5">
                    <div className="flex-1">
                      <QuickPickInput
                        value={pdFar}
                        onChange={(val) => {
                          setPdFar(val);
                          const num = Number(val);
                          if (!pdNear && Number.isFinite(num) && num >= 50 && num <= 76) {
                            setPdNear(String(num - 2));
                          }
                        }}
                        options={PD_FAR_OPTIONS}
                        mono
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <span className="text-[11px] text-slate-400">mm</span>
                    <Calculator className="h-4 w-4 text-slate-400" />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">KCĐT_Gần</label>
                  <div className="col-span-8 flex items-center gap-1.5">
                    <div className="flex-1">
                      <QuickPickInput
                        value={pdNear}
                        onChange={setPdNear}
                        options={PD_NEAR_OPTIONS}
                        suggestedOptions={
                          Number.isFinite(Number(pdFar)) && Number(pdFar) >= 50
                            ? [String(Number(pdFar) - 2)]
                            : undefined
                        }
                        mono
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <span className="text-[11px] text-slate-400">mm</span>
                    <Calculator className="h-4 w-4 text-slate-400" />
                  </div>
                </div>
              </div>

              {/* Mắt Trái */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 text-xs font-bold text-slate-800">
                  <span>Mắt Trái</span>
                  {calcSeLabel(osSph, osCyl) && (
                    <span className="rounded bg-cyan-50 px-1.5 py-0.5 font-mono text-[10px] text-[#0E7490]">
                      {calcSeLabel(osSph, osCyl)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">Cầu</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={osSph}
                      onChange={setOsSph}
                      options={SPH_OPTIONS}
                      mono
                      alignRight
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">Trụ</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={osCyl}
                      onChange={setOsCyl}
                      options={CYL_OPTIONS}
                      mono
                      alignRight
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">Trục</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={osAxis}
                      onChange={setOsAxis}
                      options={AXIS_OPTIONS}
                      mono
                      alignRight
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-[#0E7490]">ADD</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={osAdd}
                      onChange={setOsAdd}
                      options={ADD_OPTIONS}
                      mono
                      alignRight
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-slate-600">TL MP</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={odVa}
                      onChange={setOdVa}
                      options={VA_OPTIONS}
                      alignRight
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-12 items-center gap-2">
                  <label className="col-span-4 text-xs font-semibold text-slate-600">TL MT</label>
                  <div className="col-span-8">
                    <QuickPickInput
                      value={osVa}
                      onChange={setOsVa}
                      options={VA_OPTIONS}
                      alignRight
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 2 Checkbox Groups matching đơn kính mắt.png */}
            <div className="grid gap-4 border-t border-slate-200 pt-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <div className="mb-2 text-xs font-bold text-slate-800">Loại tròng đề nghị:</div>
                <div className="space-y-1.5">
                  {RECOMMENDED_LENS_OPTIONS.map((opt) => (
                    <label
                      key={opt.code}
                      className="flex cursor-pointer items-start gap-2 text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={recommendedLensTypes.includes(opt.code)}
                        onChange={() =>
                          toggleItem(recommendedLensTypes, opt.code, setRecommendedLensTypes)
                        }
                        className="mt-0.5 h-3.5 w-3.5 accent-[#0E7490]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-5">
                <div className="mb-2 text-xs font-bold text-slate-800">
                  Đề nghị cấp mới / thay mới tròng kính:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {RENEWAL_TARGET_OPTIONS.map((opt) => (
                    <label
                      key={opt.code}
                      className="flex cursor-pointer items-center gap-2 text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={renewalTargets.includes(opt.code)}
                        onChange={() => toggleItem(renewalTargets, opt.code, setRenewalTargets)}
                        className="h-3.5 w-3.5 accent-[#0E7490]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>

                <div className="mt-4">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Lời dặn trên Đơn kính
                  </label>
                  <textarea
                    rows={3}
                    value={advice}
                    onChange={(e) => setAdvice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Optional Optical Shop Lens & Frame Selection */}
            <div className="rounded-xl border border-[#CBE4EC] bg-[#F4FAFC] p-3">
              <button
                type="button"
                onClick={() => setShowShopPicker((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-bold text-[#164E63]"
              >
                <span className="flex items-center gap-1.5">
                  <ShoppingBag className="h-3.5 w-3.5 text-[#0E7490]" />
                  Chọn Tròng kính &amp; Gọng kính từ Master Data (nếu cắt kính tại Phòng khám)
                </span>
                <span className="text-[11px] font-semibold text-[#0E7490]">
                  {showShopPicker ? 'Ẩn bớt' : 'Mở chọn Tròng/Gọng'}
                </span>
              </button>

              {showShopPicker && (
                <div className="mt-3 space-y-2.5 border-t border-[#DCEBF0] pt-3 text-xs">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Tròng kính (Master Data)
                    </label>
                    <select
                      value={lensProductId}
                      onChange={(e) => setLensProductId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="">-- Không chọn tròng --</option>
                      {lenses.map((l) => (
                        <option key={l.id} value={l.id}>
                          [{l.brand?.name}] {l.name} — {fmtVnd(l.sellPrice)} (Tồn: {l.stockQuantity})
                        </option>
                      ))}
                    </select>
                  </div>

                  {rangeWarnings.length > 0 && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900">
                      <div className="flex items-center gap-1 font-bold">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        Cảnh báo dải độ phôi tròng (cần đặt tròng đánh riêng Rx):
                      </div>
                      <ul className="mt-1 list-disc pl-4">
                        {rangeWarnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Gọng kính (Master Data)
                    </label>
                    <select
                      value={frameProductId}
                      onChange={(e) => setFrameProductId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="">-- Không chọn gọng (dùng gọng cũ của BN) --</option>
                      {frames.map((f) => (
                        <option key={f.id} value={f.id}>
                          [{f.brand?.name}] {f.name} ({f.frameSize || 'STD'}) — {fmtVnd(f.sellPrice)} (Tồn: {f.stockQuantity})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        SL cặp tròng
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        value={lensQuantity}
                        onChange={(e) => setLensQuantity(Math.max(1, Number(e.target.value)))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Công mài lắp (đ)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={10000}
                        value={assemblyFee}
                        onChange={(e) => setAssemblyFee(Math.max(0, Number(e.target.value)))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Tạm tính
                      </label>
                      <div className="rounded-lg border border-cyan-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#0E7490]">
                        {fmtVnd(estimatedTotal)}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Ghi chú KTV mài lắp kính
                    </label>
                    <input
                      value={labNotes}
                      onChange={(e) => setLabNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer matching đơn kính mắt.png */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-[#F8FCFD] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Đóng
          </button>
          {estimatedTotal > 0 && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit('ORDERED')}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              Tạo đơn &amp; Chuyển Thu ngân ({fmtVnd(estimatedTotal)})
            </button>
          )}
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit('PRESCRIBED')}
            className="rounded-xl bg-[#0D9488] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#0F766E] disabled:opacity-50"
          >
            {submitting ? 'Đang tạo...' : 'Tạo đơn kính'}
          </button>
        </div>
      </div>
    </div>
  );
}
