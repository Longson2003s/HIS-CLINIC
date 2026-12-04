'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Baby,
  CheckCircle2,
  Pill,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  EyeSide,
  GuardianInfo,
  Icd10Entry,
  MedicineItem,
  NationalSyncStatus,
  PatientItem,
} from '@/types/his.types';
import { PrescriptionPrintModal } from './PrescriptionPrintModal';

export interface ExistingPrescription {
  id: string;
  nationalPrescriptionCode: string;
  prescriptionType: string;
  status: string;
  syncStatus: NationalSyncStatus;
  isPaid: boolean;
  isDispensed: boolean;
  advice?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  items: {
    id: string;
    medicineId: string;
    nationalDrugCode: string;
    medicineName: string;
    unit: string;
    quantity: number | string;
    dosageMorning?: string | null;
    dosageNoon?: string | null;
    dosageAfternoon?: string | null;
    dosageEvening?: string | null;
    eyeSide?: string | null;
    usageInstruction: string;
    days?: number | null;
  }[];
  syncLogs?: {
    id: string;
    action: string;
    syncStatus: NationalSyncStatus;
    retryCount: number;
    errorMessage?: string | null;
    lastSyncedAt?: string | null;
    nextRetryAt?: string | null;
  }[];
}

interface DraftRxItem {
  medicineId: string;
  medicineName: string;
  nationalDrugCode: string;
  unit: string;
  route?: string | null;
  dosageForm?: string | null;
  eyeSide: EyeSide;
  unitPrice: number;
  dosageMorning: string;
  dosageNoon: string;
  dosageAfternoon: string;
  dosageEvening: string;
  days: number;
  quantity: number;
  usageInstruction: string;
}

const SYNC_BADGE: Record<NationalSyncStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  SUCCESS: 'bg-emerald-100 text-emerald-800',
  FAILED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-200 text-slate-600',
};

const EYE_SIDE_LABEL: Record<EyeSide, string> = {
  OU: '2 mắt (MP & MT)',
  OD: 'Mắt phải (MP)',
  OS: 'Mắt trái (MT)',
  ORAL: 'Uống',
  OTHER: 'Dùng ngoài',
};

const EYE_RX_ADVICE_CHIPS = [
  'Nhỏ cách nhau 5–10 phút giữa các loại thuốc nhỏ mắt',
  'Không để đầu lọ thuốc chạm vào mắt, đậy kín nắp sau khi nhỏ',
  'Không dụi mắt, tránh khói bụi và nước bẩn vào mắt',
  'Tái khám ngay nếu mắt đỏ tăng, đau nhức hoặc nhìn mờ đột ngột',
];

function isOphthalmicTopical(unit?: string | null, route?: string | null, dosageForm?: string | null): boolean {
  const combined = `${unit || ''} ${route || ''} ${dosageForm || ''}`.toLowerCase();
  return (
    combined.includes('nhỏ mắt') ||
    combined.includes('tra mắt') ||
    combined.includes('lọ') ||
    combined.includes('tuýp') ||
    combined.includes('ống')
  );
}

function isOintment(unit?: string | null, route?: string | null, dosageForm?: string | null): boolean {
  const combined = `${unit || ''} ${route || ''} ${dosageForm || ''}`.toLowerCase();
  return combined.includes('mỡ') || combined.includes('tra mắt') || combined.includes('tuýp');
}

function buildUsageText(
  m: string,
  n: string,
  a: string,
  e: string,
  unit: string,
  days: number,
  eyeSide: EyeSide = 'ORAL',
  route?: string | null,
  dosageForm?: string | null,
): string {
  const parts: string[] = [];
  if (Number(m) > 0) parts.push(`Sáng ${m}`);
  if (Number(n) > 0) parts.push(`Trưa ${n}`);
  if (Number(a) > 0) parts.push(`Chiều ${a}`);
  if (Number(e) > 0) parts.push(`Tối ${e}`);

  if (eyeSide === 'OD' || eyeSide === 'OS' || eyeSide === 'OU') {
    const target = EYE_SIDE_LABEL[eyeSide];
    const timesPerDay = [m, n, a, e].filter((x) => Number(x) > 0).length;
    if (isOintment(unit, route, dosageForm)) {
      if (parts.length === 0) return `Tra mỡ ${target} theo chỉ dẫn bác sĩ (${days} ngày)`;
      return `Tra mỡ ${target}: ${parts.join(', ')} lần (${days} ngày)`;
    }
    if (parts.length === 0) return `Nhỏ ${target} theo chỉ dẫn bác sĩ (${days} ngày)`;
    return `Nhỏ ${target}: ${parts.join(', ')} giọt (ngày ${timesPerDay} lần, ${days} ngày)`;
  }

  if (parts.length === 0) return `Dùng theo chỉ dẫn bác sĩ (${days} ngày)`;
  return `Uống sau ăn: ${parts.join(', ')} ${unit} (${days} ngày)`;
}

function calcQty(
  m: string,
  n: string,
  a: string,
  e: string,
  days: number,
  unit?: string | null,
  route?: string | null,
  dosageForm?: string | null,
): number {
  if (isOphthalmicTopical(unit, route, dosageForm)) {
    return 1;
  }
  const daily = (Number(m) || 0) + (Number(n) || 0) + (Number(a) || 0) + (Number(e) || 0);
  return Math.max(1, Math.ceil(daily * Math.max(1, days)));
}

interface PrescriptionPanelProps {
  visitId: string;
  patient: PatientItem;
  icd10Codes: Icd10Entry[];
  vitalWeight?: number;
  existingPrescriptions: ExistingPrescription[];
  onCompleted: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
  embedded?: boolean;
  autoFocusTrigger?: number;
}

export function PrescriptionPanel({
  visitId,
  patient,
  icd10Codes,
  vitalWeight,
  existingPrescriptions,
  onCompleted,
  onNotify,
  embedded = false,
  autoFocusTrigger,
}: PrescriptionPanelProps) {
  const medSearchRef = useRef<HTMLInputElement>(null);

  const [medQuery, setMedQuery] = useState('');
  const [medResults, setMedResults] = useState<MedicineItem[]>([]);
  const [draftItems, setDraftItems] = useState<DraftRxItem[]>([]);
  const [treatmentDays, setTreatmentDays] = useState(5);
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [patientWeightKg, setPatientWeightKg] = useState<string>(
    vitalWeight ? String(vitalWeight) : patient.weightKg ? String(patient.weightKg) : '',
  );
  const [guardian, setGuardian] = useState<GuardianInfo>({
    full_name: patient.defaultGuardianInfo?.full_name || '',
    cccd: patient.defaultGuardianInfo?.cccd || '',
    phone: patient.defaultGuardianInfo?.phone || '',
    relationship: patient.defaultGuardianInfo?.relationship || 'Cha/Mẹ',
  });

  // Cancel & Recreate mode (for modifying a synced prescription without overwriting!)
  const [recreateTarget, setRecreateTarget] = useState<ExistingPrescription | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [printRxId, setPrintRxId] = useState<string | null>(null);

  // Sync patient weight & guardian when switching visits
  useEffect(() => {
    setPatientWeightKg(
      vitalWeight ? String(vitalWeight) : patient.weightKg ? String(patient.weightKg) : '',
    );
    setGuardian({
      full_name: patient.defaultGuardianInfo?.full_name || '',
      cccd: patient.defaultGuardianInfo?.cccd || '',
      phone: patient.defaultGuardianInfo?.phone || '',
      relationship: patient.defaultGuardianInfo?.relationship || 'Cha/Mẹ',
    });
    setDraftItems([]);
    setRecreateTarget(null);
    setCancelReason('');
  }, [visitId, patient, vitalWeight]);

  // Focus medicine search when triggered externally (e.g. F4 expands section)
  useEffect(() => {
    if (autoFocusTrigger && autoFocusTrigger > 0) {
      medSearchRef.current?.focus();
    }
  }, [autoFocusTrigger]);

  // Keyboard shortcut F4 -> focus medicine search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F4') {
        e.preventDefault();
        medSearchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Fast medicine autocomplete
  useEffect(() => {
    if (!medQuery.trim()) {
      setMedResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await apiClient.get<MedicineItem[]>('/catalogs/medicines', {
          params: { search: medQuery.trim(), isActive: true, limit: 12 },
        });
        setMedResults(data);
      } catch {
        // ignore
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [medQuery]);

  function addMedicineToDraft(med: MedicineItem) {
    if (draftItems.some((d) => d.medicineId === med.id)) return;
    const topical = isOphthalmicTopical(med.unit, med.route, med.dosageForm);
    const ointment = isOintment(med.unit, med.route, med.dosageForm);
    const eyeSide: EyeSide = topical ? 'OU' : 'ORAL';
    const m = ointment ? '0' : '1';
    const n = topical && !ointment ? '1' : '0';
    const a = ointment ? '0' : '1';
    const e = topical ? '1' : '0';
    const defaultDays = topical ? 7 : treatmentDays;
    const qty = calcQty(m, n, a, e, defaultDays, med.unit, med.route, med.dosageForm);
    setDraftItems((prev) => [
      ...prev,
      {
        medicineId: med.id,
        medicineName: med.name,
        nationalDrugCode: med.nationalDrugCode,
        unit: med.unit,
        route: med.route,
        dosageForm: med.dosageForm,
        eyeSide,
        unitPrice: Number(med.unitPrice),
        dosageMorning: m,
        dosageNoon: n,
        dosageAfternoon: a,
        dosageEvening: e,
        days: defaultDays,
        quantity: qty,
        usageInstruction: buildUsageText(
          m,
          n,
          a,
          e,
          med.unit,
          defaultDays,
          eyeSide,
          med.route,
          med.dosageForm,
        ),
      },
    ]);
    setMedQuery('');
    setMedResults([]);
  }

  function updateDraftItem(idx: number, patch: Partial<DraftRxItem>) {
    setDraftItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (
          patch.dosageMorning !== undefined ||
          patch.dosageNoon !== undefined ||
          patch.dosageAfternoon !== undefined ||
          patch.dosageEvening !== undefined ||
          patch.days !== undefined ||
          patch.eyeSide !== undefined
        ) {
          if (patch.quantity === undefined && !isOphthalmicTopical(next.unit, next.route, next.dosageForm)) {
            next.quantity = calcQty(
              next.dosageMorning,
              next.dosageNoon,
              next.dosageAfternoon,
              next.dosageEvening,
              next.days,
              next.unit,
              next.route,
              next.dosageForm,
            );
          }
          next.usageInstruction = buildUsageText(
            next.dosageMorning,
            next.dosageNoon,
            next.dosageAfternoon,
            next.dosageEvening,
            next.unit,
            next.days,
            next.eyeSide,
            next.route,
            next.dosageForm,
          );
        }
        return next;
      }),
    );
  }

  // STRICT UI PRE-VALIDATION
  const validationErrors = useMemo(() => {
    const errors: string[] = [];
    if (icd10Codes.length === 0) {
      errors.push('Thiếu mã chẩn đoán ICD-10 (vui lòng chọn ở mục 1 phía trên)');
    }
    if (draftItems.length === 0) {
      errors.push('Chưa chọn thuốc nào trong đơn');
    }
    const missingDrugCode = draftItems.find((i) => !i.nationalDrugCode?.trim());
    if (missingDrugCode) {
      errors.push(`Thuốc "${missingDrugCode.medicineName}" thiếu mã dược quốc gia`);
    }
    if (patient.isUnder72Months) {
      if (!guardian.full_name.trim() || !guardian.cccd.trim() || !guardian.phone.trim()) {
        errors.push(
          `Bệnh nhi ${patient.ageMonths} tháng (< 72 tháng) bắt buộc nhập đầy đủ Tên, CCCD & SĐT Người giám hộ`,
        );
      }
      if (!patientWeightKg || Number(patientWeightKg) <= 0) {
        errors.push('Bệnh nhi < 72 tháng bắt buộc nhập Cân nặng (kg)');
      }
    }
    if (recreateTarget && !cancelReason.trim()) {
      errors.push('Bắt buộc nhập lý do hủy đơn cũ để kê lại đơn mới');
    }
    return errors;
  }, [icd10Codes, draftItems, patient, guardian, patientWeightKg, recreateTarget, cancelReason]);

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  async function handleSubmitPrescription() {
    if (validationErrors.length > 0) {
      onNotify('err', validationErrors[0]);
      return;
    }

    setSubmitting(true);
    try {
      const hasGuardian =
        guardian.full_name.trim() && guardian.cccd.trim() && guardian.phone.trim();

      const commonPayload = {
        icd10Codes,
        items: draftItems.map((i) => ({
          medicineId: i.medicineId,
          quantity: Number(i.quantity),
          dosageMorning: i.dosageMorning,
          dosageNoon: i.dosageNoon,
          dosageAfternoon: i.dosageAfternoon,
          dosageEvening: i.dosageEvening,
          eyeSide: i.eyeSide,
          usageInstruction: i.usageInstruction,
          days: Number(i.days),
        })),
        guardianInfo: hasGuardian ? guardian : undefined,
        patientWeightKg: patientWeightKg ? Number(patientWeightKg) : undefined,
        treatmentDays,
        advice: advice.trim() || undefined,
        followUpDate: followUpDate || undefined,
      };

      if (recreateTarget) {
        const { data } = await apiClient.post(
          `/prescriptions/${recreateTarget.id}/cancel-and-recreate`,
          {
            cancelReason: cancelReason.trim(),
            ...commonPayload,
          },
        );
        onNotify(
          'ok',
          `Đã hủy đơn cũ ${data.cancelledCode} trên cổng BYT & sinh đơn mới ${data.newPrescription.nationalPrescriptionCode}!`,
        );
        setRecreateTarget(null);
        setCancelReason('');
      } else {
        const { data } = await apiClient.post('/prescriptions', {
          visitId,
          ...commonPayload,
        });
        onNotify(
          'ok',
          `Hoàn tất & Kê đơn thành công! Mã đơn quốc gia: ${data.nationalPrescriptionCode} (đang đẩy ngầm lên donthuocquocgia.vn)`,
        );
      }

      setDraftItems([]);
      onCompleted();
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetrySync(rxId: string) {
    try {
      await apiClient.post(`/prescriptions/${rxId}/retry-sync`);
      onNotify('ok', 'Đã đưa đơn thuốc vào hàng đợi BullMQ để đẩy lại lên donthuocquocgia.vn');
      onCompleted();
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  async function handleCancelOnly(rx: ExistingPrescription) {
    const reason = window.prompt(
      `Nhập lý do hủy đơn ${rx.nationalPrescriptionCode} (sẽ gọi API hủy trên cổng BYT nếu đã SUCCESS):`,
    );
    if (!reason?.trim()) return;
    try {
      await apiClient.post(`/prescriptions/${rx.id}/cancel`, { reason: reason.trim() });
      onNotify('ok', `Đã hủy đơn ${rx.nationalPrescriptionCode} thành công`);
      onCompleted();
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  function startRecreateFlow(rx: ExistingPrescription) {
    setRecreateTarget(rx);
    setCancelReason('');
    setAdvice(rx.advice || '');
    setDraftItems(
      rx.items.map((item) => ({
        medicineId: item.medicineId,
        medicineName: item.medicineName,
        nationalDrugCode: item.nationalDrugCode,
        unit: item.unit,
        eyeSide: (item.eyeSide as EyeSide) || (isOphthalmicTopical(item.unit) ? 'OU' : 'ORAL'),
        unitPrice: 0,
        dosageMorning: item.dosageMorning || '1',
        dosageNoon: item.dosageNoon || '0',
        dosageAfternoon: item.dosageAfternoon || '1',
        dosageEvening: item.dosageEvening || '0',
        days: item.days || 5,
        quantity: Number(item.quantity),
        usageInstruction: item.usageInstruction,
      })),
    );
  }

  return (
    <div
      className={
        embedded
          ? 'space-y-4'
          : 'space-y-4 rounded-xl border border-teal-200 bg-white p-5 shadow-xs'
      }
    >
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Pill className="h-4 w-4 text-teal-600" />
            3. Kê đơn Thuốc & Liên thông Cổng Đơn thuốc Quốc gia (donthuocquocgia.vn)
          </h3>
          <span className="text-[11px] text-slate-500">
            Phím tắt <kbd className="rounded bg-slate-200 px-1.5 py-0.5 font-mono">F4</kbd> tìm thuốc
            nhanh
          </span>
        </div>
      )}

      {/* Cancel & Recreate Banner */}
      {recreateTarget && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs">
          <div className="flex items-center justify-between font-bold text-amber-900">
            <span>
              Chế độ HỦY & KÊ LẠI ĐƠN MỚI (Thay thế đơn {recreateTarget.nationalPrescriptionCode})
            </span>
            <button
              type="button"
              onClick={() => {
                setRecreateTarget(null);
                setDraftItems([]);
              }}
              className="text-amber-800 underline"
            >
              Thoát chế độ kê lại
            </button>
          </div>
          <p className="mt-1 text-amber-800">
            Hệ thống sẽ gọi API hủy đơn cũ trên cổng BYT, cập nhật log <code>CANCELLED</code>, sau
            đó sinh mã 14 ký tự mới và đẩy đơn mới (không sửa đè đơn đã liên thông).
          </p>
          <input
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Nhập lý do hủy đơn cũ (BẮT BUỘC)..."
            className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
          />
        </div>
      )}

      {/* Mandatory Guardian Block for Children < 72 months */}
      {patient.isUnder72Months && (
        <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-900">
            <Baby className="h-4 w-4" />
            Bắt buộc theo BYT (Bệnh nhi {patient.ageMonths} tháng &lt; 72 tháng): Thông tin Người
            giám hộ & Cân nặng
          </div>
          <div className="grid gap-2 md:grid-cols-4">
            <input
              placeholder="Họ tên người giám hộ *"
              value={guardian.full_name}
              onChange={(e) => setGuardian({ ...guardian, full_name: e.target.value })}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              placeholder="Số CCCD giám hộ *"
              value={guardian.cccd}
              onChange={(e) => setGuardian({ ...guardian, cccd: e.target.value })}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              placeholder="SĐT người giám hộ *"
              value={guardian.phone}
              onChange={(e) => setGuardian({ ...guardian, phone: e.target.value })}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Cân nặng (kg) *"
              value={patientWeightKg}
              onChange={(e) => setPatientWeightKg(e.target.value)}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
      )}

      {/* Fast Medicine Search (< 30s UX) */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
        <input
          ref={medSearchRef}
          value={medQuery}
          onChange={(e) => setMedQuery(e.target.value)}
          placeholder="Gõ tên thuốc, hoạt chất hoặc số ĐKLH để thêm nhanh vào đơn (F4)..."
          className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
        />
        {medResults.length > 0 && (
          <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
            {medResults.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => addMedicineToDraft(m)}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-teal-50"
              >
                <div>
                  <span className="font-bold text-slate-900">{m.name}</span>{' '}
                  <span className="text-slate-500">({m.activeIngredient})</span>
                  <div className="font-mono text-[10px] text-teal-700">
                    Mã dược QG: {m.nationalDrugCode} • Loại: {m.drugType}
                  </div>
                </div>
                <div className="text-right font-semibold text-slate-700">
                  {Number(m.unitPrice).toLocaleString('vi-VN')}đ/{m.unit}
                  <div className="text-[10px] font-normal text-slate-500">Tồn: {m.stockQuantity}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Draft Items Table */}
      {draftItems.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600 uppercase">
              <tr>
                <th className="px-3 py-2">Thuốc / Mã dược QG</th>
                <th className="w-28 px-2 py-2 text-center">Vị trí mắt</th>
                <th className="w-12 px-1 py-2 text-center">Sáng</th>
                <th className="w-12 px-1 py-2 text-center">Trưa</th>
                <th className="w-12 px-1 py-2 text-center">Chiều</th>
                <th className="w-12 px-1 py-2 text-center">Tối</th>
                <th className="w-14 px-1 py-2 text-center">Ngày</th>
                <th className="w-16 px-1 py-2 text-center">Tổng SL</th>
                <th className="px-3 py-2">Cách dùng (gửi BYT)</th>
                <th className="w-9 px-1 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {draftItems.map((item, idx) => (
                <tr key={item.medicineId}>
                  <td className="px-3 py-2">
                    <div className="font-bold text-slate-900">{item.medicineName}</div>
                    <div className="font-mono text-[10px] text-teal-700">
                      {item.nationalDrugCode} • {item.unit}
                    </div>
                  </td>
                  <td className="px-1 py-2">
                    <select
                      value={item.eyeSide}
                      onChange={(e) =>
                        updateDraftItem(idx, { eyeSide: e.target.value as EyeSide })
                      }
                      className="w-full rounded border border-cyan-300 bg-[#F7FBFD] px-1.5 py-1 text-[11px] font-semibold text-[#164E63]"
                    >
                      <option value="OU">2 mắt (OU)</option>
                      <option value="OD">MP (OD)</option>
                      <option value="OS">MT (OS)</option>
                      <option value="ORAL">Uống</option>
                      <option value="OTHER">Khác</option>
                    </select>
                  </td>
                  {(['dosageMorning', 'dosageNoon', 'dosageAfternoon', 'dosageEvening'] as const).map(
                    (field) => (
                      <td key={field} className="px-1 py-2">
                        <input
                          value={item[field]}
                          onChange={(e) => updateDraftItem(idx, { [field]: e.target.value })}
                          className="w-full rounded border border-slate-300 px-1.5 py-1 text-center"
                        />
                      </td>
                    ),
                  )}
                  <td className="px-1 py-2">
                    <input
                      type="number"
                      min={1}
                      value={item.days}
                      onChange={(e) => updateDraftItem(idx, { days: Number(e.target.value) })}
                      className="w-full rounded border border-slate-300 px-1.5 py-1 text-center"
                    />
                  </td>
                  <td className="px-1 py-2">
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => updateDraftItem(idx, { quantity: Number(e.target.value) })}
                      className="w-full rounded border border-teal-400 bg-teal-50/40 px-1.5 py-1 text-center font-bold"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={item.usageInstruction}
                      onChange={(e) =>
                        updateDraftItem(idx, { usageInstruction: e.target.value })
                      }
                      className="w-full rounded border border-slate-300 px-2 py-1"
                    />
                  </td>
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-rose-600 hover:text-rose-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Advice & Follow-up */}
      <div className="space-y-2">
        <div className="grid gap-3 md:grid-cols-3">
          <input
            value={advice}
            onChange={(e) => setAdvice(e.target.value)}
            placeholder="Lời dặn bác sĩ mắt (VD: Nhỏ cách nhau 5–10 phút giữa các lọ, không dụi mắt...)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs md:col-span-2"
          />
          <input
            type="date"
            value={followUpDate}
            onChange={(e) => setFollowUpDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {EYE_RX_ADVICE_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() =>
                setAdvice((prev) =>
                  prev.includes(chip) ? prev : prev.trim() ? `${prev.trim()}; ${chip}` : chip,
                )
              }
              className="rounded-full border border-[#CBE4EC] bg-[#F4FAFC] px-2.5 py-0.5 text-[10px] font-medium text-[#164E63] hover:bg-[#ECFEFF]"
            >
              + {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Pre-Validation Checklist */}
      {validationErrors.length > 0 ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertCircle className="h-3.5 w-3.5" /> Kiểm tra Pre-Validation trước khi lưu đơn:
          </div>
          <ul className="mt-1 list-disc pl-5">
            {validationErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> Đạt 100% tiêu chuẩn Pre-Validation BYT — Sẵn sàng
          sinh mã 14 ký tự & đẩy cổng donthuocquocgia.vn!
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          disabled={submitting || validationErrors.length > 0}
          onClick={() => void handleSubmitPrescription()}
          className="flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {submitting
            ? 'Đang xử lý...'
            : recreateTarget
              ? 'Hủy đơn cũ trên BYT & Kê đơn mới'
              : 'Hoàn tất & Kê đơn (Đẩy ngầm BYT)'}
        </button>
      </div>

      {/* Existing Prescriptions List */}
      {existingPrescriptions.length > 0 && (
        <div className="border-t border-slate-200 pt-4">
          <div className="mb-2 text-xs font-bold text-slate-700">
            Đơn thuốc đã kê trong lượt khám ({existingPrescriptions.length})
          </div>
          <div className="space-y-2.5">
            {existingPrescriptions.map((rx) => (
              <div
                key={rx.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-teal-800">
                      {rx.nationalPrescriptionCode}
                    </span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase">
                      Loại {rx.prescriptionType}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {rx.status}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${SYNC_BADGE[rx.syncStatus]}`}
                    >
                      BYT: {rx.syncStatus}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPrintRxId(rx.id)}
                      className="inline-flex items-center gap-1 rounded border border-teal-600 bg-white px-2.5 py-1 font-semibold text-teal-700 hover:bg-teal-50"
                    >
                      <Printer className="h-3 w-3" /> In đơn QR
                    </button>

                    {rx.status === 'ACTIVE' && rx.syncStatus === 'FAILED' && (
                      <button
                        type="button"
                        onClick={() => void handleRetrySync(rx.id)}
                        className="inline-flex items-center gap-1 rounded bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
                      >
                        <RefreshCw className="h-3 w-3" /> Retry BYT
                      </button>
                    )}

                    {rx.status === 'ACTIVE' && !rx.isDispensed && (
                      <>
                        <button
                          type="button"
                          onClick={() => startRecreateFlow(rx)}
                          className="inline-flex items-center gap-1 rounded border border-amber-500 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <RotateCcw className="h-3 w-3" /> Hủy & Kê lại đơn mới
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCancelOnly(rx)}
                          className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <XCircle className="h-3 w-3" /> Hủy đơn
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {rx.cancelReason && (
                  <div className="mt-1.5 text-[11px] text-rose-700">
                    Lý do hủy: {rx.cancelReason}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {printRxId && (
        <PrescriptionPrintModal
          prescriptionId={printRxId}
          onClose={() => setPrintRxId(null)}
        />
      )}
    </div>
  );
}
