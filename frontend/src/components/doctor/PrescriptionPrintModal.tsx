'use client';

import { useEffect, useState } from 'react';
import { Printer, QrCode, X } from 'lucide-react';
import { PrintModalPortal } from '@/components/ui/PrintModalPortal';
import { apiClient } from '@/lib/api';
import { GuardianInfo, Icd10Entry, NationalSyncStatus } from '@/types/his.types';

interface PrintablePrescription {
  id: string;
  nationalPrescriptionCode: string;
  prescriptionType: string;
  icd10Codes: Icd10Entry[];
  guardianInfo?: GuardianInfo | null;
  patientWeightKg?: number | string | null;
  advice?: string | null;
  followUpDate?: string | null;
  status: string;
  syncStatus: NationalSyncStatus;
  createdAt: string;
  totalAmount: number;
  qrImageUrl: string;
  qrVerifyUrl: string;
  clinic?: {
    maCskcb: string;
    clinicName: string;
    address: string;
    phone?: string | null;
  } | null;
  patient: {
    patientCode: string;
    fullName: string;
    dob: string;
    gender: string;
    phone: string;
    address?: string | null;
  };
  doctor: {
    fullName: string;
    specialty?: string | null;
    licenseNumber?: string | null;
    maLienThongBacSi: string;
  };
  items: {
    id: string;
    nationalDrugCode: string;
    medicineName: string;
    unit: string;
    quantity: number | string;
    usageInstruction: string;
  }[];
}

export function PrescriptionPrintModal({
  prescriptionId,
  onClose,
}: {
  prescriptionId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<PrintablePrescription | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiClient.get<PrintablePrescription>(
          `/prescriptions/${prescriptionId}`,
        );
        setData(res.data);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [prescriptionId]);

  return (
    <PrintModalPortal className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4">
      <div className="his-print-paper max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:p-0 print:shadow-none">
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <QrCode className="h-4 w-4 text-teal-600" />
            Đơn Thuốc Điện Tử Quốc Gia (Chuẩn TT 27/2021/TT-BYT)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || !data}
              className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" /> In đơn thuốc
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="py-12 text-center text-xs text-slate-500">Đang tải thông tin đơn thuốc...</div>
        ) : (
          <div className="his-print-doc space-y-4 text-[14px] leading-snug text-black">
            {/* Header + National QR */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="text-base font-bold uppercase text-teal-900">
                  {data.clinic?.clinicName || 'PHÒNG KHÁM ĐA KHOA HIS'}
                </div>
                <div className="text-xs text-slate-600">{data.clinic?.address}</div>
                <div className="mt-1 text-xs text-slate-600">
                  Mã CSKCB: <strong className="font-mono">{data.clinic?.maCskcb}</strong> • ĐT:{' '}
                  <span className="tabular-nums">{data.clinic?.phone}</span>
                </div>
              </div>
              <div className="text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={data.qrImageUrl}
                  alt={data.nationalPrescriptionCode}
                  className="mx-auto h-24 w-24 rounded border border-slate-200"
                />
                <div className="mt-1 font-mono text-xs font-bold text-teal-800">
                  {data.nationalPrescriptionCode}
                </div>
                <div className="text-[10px] text-slate-500">Sync BYT: {data.syncStatus}</div>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-lg font-bold tracking-wide uppercase">
                ĐƠN THUỐC{' '}
                {data.prescriptionType === 'n'
                  ? 'GÂY NGHIỆN (N)'
                  : data.prescriptionType === 'h'
                    ? 'HƯỚNG THẦN (H)'
                    : ''}
              </h2>
            </div>

            {/* Patient Info */}
            <div className="his-print-avoid-break grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                Họ tên BN: <strong>{data.patient.fullName}</strong> ({data.patient.patientCode})
              </div>
              <div>
                Ngày sinh: <strong>{data.patient.dob.slice(0, 10)}</strong> • Giới tính:{' '}
                <strong>{data.patient.gender === 'MALE' ? 'Nam' : 'Nữ'}</strong>
              </div>
              <div>SĐT: {data.patient.phone}</div>
              <div>
                Cân nặng:{' '}
                <strong>{data.patientWeightKg ? `${data.patientWeightKg} kg` : '—'}</strong>
              </div>
              <div className="col-span-2">Địa chỉ: {data.patient.address || '—'}</div>
              {data.guardianInfo && (
                <div className="col-span-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-amber-900">
                  Người giám hộ: <strong>{data.guardianInfo.full_name}</strong> • CCCD:{' '}
                  <strong>{data.guardianInfo.cccd}</strong> • SĐT:{' '}
                  <strong>{data.guardianInfo.phone}</strong>
                </div>
              )}
            </div>

            {/* ICD-10 */}
            <div className="text-xs">
              <strong>Chẩn đoán (ICD-10):</strong>{' '}
              {(data.icd10Codes || []).map((c) => `${c.code} - ${c.name}`).join('; ')}
            </div>

            {/* Medicine Items */}
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {data.items.map((item, idx) => (
                <div key={item.id} className="his-print-avoid-break p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-bold">
                      {idx + 1}. {item.medicineName}{' '}
                      <span className="font-mono text-[11px] font-normal text-slate-500">
                        [{item.nationalDrugCode}]
                      </span>
                    </div>
                    <div className="font-bold text-teal-800">
                      SL: {Number(item.quantity)} {item.unit}
                    </div>
                  </div>
                  <div className="mt-1 pl-4 text-xs text-slate-700 italic">
                    Cách dùng: {item.usageInstruction}
                  </div>
                </div>
              ))}
            </div>

            {/* Advice & Doctor Signature */}
            <div className="his-print-avoid-break flex items-end justify-between pt-2 text-xs">
              <div className="max-w-sm space-y-1">
                {data.advice && (
                  <div>
                    <strong>Lời dặn:</strong> {data.advice}
                  </div>
                )}
                {data.followUpDate && (
                  <div>
                    <strong>Hẹn tái khám:</strong> {data.followUpDate.slice(0, 10)}
                  </div>
                )}
                <div className="text-[11px] text-slate-500">
                  Tra cứu đơn thuốc quốc gia tại <strong>donthuocquocgia.vn</strong> bằng mã{' '}
                  <span className="font-mono font-bold">{data.nationalPrescriptionCode}</span>
                </div>
              </div>
              <div className="text-center">
                <div className="text-[11px] text-slate-500">
                  Ngày {new Date(data.createdAt).toLocaleDateString('vi-VN')}
                </div>
                <div className="font-bold">Bác sĩ khám bệnh</div>
                <div className="mt-8 font-bold">{data.doctor.fullName}</div>
                <div className="text-[10px] text-slate-500">
                  Mã LT: <span className="font-mono">{data.doctor.maLienThongBacSi}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </PrintModalPortal>
  );
}
