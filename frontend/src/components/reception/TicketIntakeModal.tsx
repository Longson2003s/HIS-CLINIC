'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Baby,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Printer,
  QrCode,
  Search,
  Ticket as TicketIcon,
  UserCheck,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type {
  Doctor,
  Gender,
  PatientItem,
  PaymentMethod,
  Room,
  ServiceItem,
} from '@/types/his.types';
import type { PublicReceptionTicket } from '@/types/queue.types';

interface TicketIntakeModalProps {
  ticket: PublicReceptionTicket | null;
  rooms: Room[];
  doctors: Doctor[];
  examServices: ServiceItem[];
  onClose: () => void;
  onCompleted: (info: {
    ticketStt: string;
    visitCode: string;
    roomQueueNumber: number;
    paidInvoiceCode?: string;
    paidAmount?: number;
  }) => void;
  onPrintInvoice: (invoiceId: string) => void;
  onCallNextTicket: () => Promise<void>;
}

interface CreatedVisitInfo {
  id: string;
  visitCode: string;
  queueNumber: number;
  patientName: string;
  patientCode: string;
  roomName: string;
  examOrderId: string | null;
  examServiceName: string;
  examPrice: number;
}

interface PendingQrInvoice {
  id: string;
  invoiceCode: string;
  totalAmount: number | string;
  vietqrTransactionRef?: string | null;
  vietqrPayload?: {
    accountNo?: string;
    accountName?: string;
    transactionRef?: string;
    qrImageUrl?: string;
  } | null;
}

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'CASH', label: 'Tiền mặt', icon: Banknote },
  { value: 'VIETQR', label: 'VietQR', icon: QrCode },
  { value: 'CARD', label: 'Thẻ POS', icon: CreditCard },
  { value: 'BANK_TRANSFER', label: 'Chuyển khoản', icon: Building2 },
];

function calcAgeMonths(dobStr: string): number {
  if (!dobStr) return 999;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return 999;
  const now = new Date();
  let months = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) months -= 1;
  return Math.max(0, months);
}

export function TicketIntakeModal({
  ticket,
  rooms,
  doctors,
  examServices,
  onClose,
  onCompleted,
  onPrintInvoice,
  onCallNextTicket,
}: TicketIntakeModalProps) {
  const searchRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'intake' | 'payment' | 'done'>('intake');
  const [patientMode, setPatientMode] = useState<'new' | 'existing'>('new');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Existing patient lookup
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PatientItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientItem | null>(null);

  // New patient full form
  const [patientForm, setPatientForm] = useState({
    fullName: '',
    dob: '1995-01-01',
    gender: 'FEMALE' as Gender,
    phone: '',
    cccd: '',
    address: '',
    weightKg: '',
    allergies: '',
    guardianName: '',
    guardianCccd: '',
    guardianPhone: '',
    guardianRel: 'Cha/Mẹ',
  });

  // Visit routing form
  const [roomId, setRoomId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [examServiceId, setExamServiceId] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');

  // Step 2: Payment states
  const [createdVisit, setCreatedVisit] = useState<CreatedVisitInfo | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [discount, setDiscount] = useState('0');
  const [cashGiven, setCashGiven] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [pendingQr, setPendingQr] = useState<PendingQrInvoice | null>(null);
  const [paidInvoice, setPaidInvoice] = useState<{
    id: string;
    invoiceCode: string;
    totalAmount: number;
  } | null>(null);

  const isChild = useMemo(() => calcAgeMonths(patientForm.dob) < 72, [patientForm.dob]);

  // Reset modal whenever opened for a new ticket
  useEffect(() => {
    if (!ticket) return;
    setStep('intake');
    setPatientMode('new');
    setBusy(false);
    setError('');
    setSearchQuery('');
    setSelectedPatient(null);
    setPatientForm({
      fullName: '',
      dob: '1995-01-01',
      gender: 'FEMALE',
      phone: '',
      cccd: '',
      address: '',
      weightKg: '',
      allergies: '',
      guardianName: '',
      guardianCccd: '',
      guardianPhone: '',
      guardianRel: 'Cha/Mẹ',
    });
    const firstRoom = rooms[0];
    if (firstRoom) {
      const defDoc = doctors.find((d) => d.defaultRoomId === firstRoom.id);
      const defSvc =
        examServices.find((s) => s.defaultRoomId === firstRoom.id) || examServices[0];
      setRoomId(firstRoom.id);
      setDoctorId(defDoc?.id || '');
      setExamServiceId(defSvc?.id || '');
    } else {
      setRoomId('');
      setDoctorId('');
      setExamServiceId(examServices[0]?.id || '');
    }
    setChiefComplaint('');
    setCreatedVisit(null);
    setPayMethod('CASH');
    setDiscount('0');
    setCashGiven('');
    setPayNotes('');
    setPendingQr(null);
    setPaidInvoice(null);
  }, [ticket, rooms, doctors, examServices]);

  // Live patient lookup when in existing mode
  useEffect(() => {
    if (!ticket || patientMode !== 'existing') return;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await apiClient.get<PatientItem[]>('/reception/patients/search', {
          params: { q: searchQuery.trim() || undefined, limit: 8 },
        });
        setSearchResults(data);
      } catch {
        // silent on typing
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [ticket, patientMode, searchQuery]);

  useEffect(() => {
    if (ticket && patientMode === 'existing') {
      window.setTimeout(() => searchRef.current?.focus(), 50);
    }
  }, [ticket, patientMode]);

  if (!ticket) return null;

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra, vui lòng thử lại';
  };

  function handleRoomChange(nextRoomId: string) {
    setRoomId(nextRoomId);
    const defDoc = doctors.find((d) => d.defaultRoomId === nextRoomId);
    const defSvc = examServices.find((s) => s.defaultRoomId === nextRoomId) || examServices[0];
    setDoctorId(defDoc?.id || '');
    if (defSvc) setExamServiceId(defSvc.id);
  }

  async function completeReceptionTicketSafe(ticketId: string) {
    try {
      await apiClient.post('/queue/reception/action', {
        action: 'complete',
        id: ticketId,
      });
    } catch {
      // Do not fail clinical flow if ticket was already completed
    }
  }

  async function createPatientAndVisit(proceedToPayment: boolean) {
    if (!ticket) return;
    setError('');

    if (!roomId) {
      setError('Vui lòng chọn phòng khám');
      return;
    }

    setBusy(true);
    try {
      let patient = selectedPatient;

      if (patientMode === 'new' && !patient) {
        if (!patientForm.fullName.trim() || !patientForm.phone.trim() || !patientForm.dob) {
          setError('Vui lòng nhập đầy đủ Họ tên, Ngày sinh và Số điện thoại');
          setBusy(false);
          return;
        }
        if (
          isChild &&
          (!patientForm.guardianName.trim() ||
            !patientForm.guardianCccd.trim() ||
            !patientForm.guardianPhone.trim())
        ) {
          setError('Bệnh nhi dưới 72 tháng tuổi cần nhập đầy đủ thông tin Người giám hộ');
          setBusy(false);
          return;
        }

        const hasGuardian =
          patientForm.guardianName.trim() ||
          patientForm.guardianCccd.trim() ||
          patientForm.guardianPhone.trim();

        const { data: createdPat } = await apiClient.post<PatientItem>('/reception/patients', {
          fullName: patientForm.fullName.trim(),
          dob: patientForm.dob,
          gender: patientForm.gender,
          phone: patientForm.phone.trim(),
          cccd: patientForm.cccd.trim() || undefined,
          address: patientForm.address.trim() || undefined,
          weightKg: patientForm.weightKg ? Number(patientForm.weightKg) : undefined,
          allergies: patientForm.allergies.trim() || undefined,
          defaultGuardianInfo: hasGuardian
            ? {
                full_name: patientForm.guardianName.trim(),
                cccd: patientForm.guardianCccd.trim(),
                phone: patientForm.guardianPhone.trim(),
                relationship: patientForm.guardianRel.trim() || 'Cha/Mẹ',
              }
            : undefined,
        });
        patient = createdPat;
        // Cache created patient so retry on visit creation won't duplicate patient
        setSelectedPatient(createdPat);
        setPatientMode('existing');
      }

      if (!patient) {
        setError('Vui lòng chọn một bệnh nhân từ danh sách hoặc chuyển sang "Bệnh nhân mới"');
        setBusy(false);
        return;
      }

      const { data: visitRes } = await apiClient.post('/reception/visits', {
        patientId: patient.id,
        roomId,
        doctorId: doctorId || undefined,
        examServiceId: examServiceId || undefined,
        chiefComplaint: chiefComplaint.trim() || undefined,
      });

      const examOrder = (
        visitRes.serviceOrders as
          | Array<{
              id: string;
              totalPrice: number | string;
              isPaid: boolean;
              service: { name: string; category: string };
            }>
          | undefined
      )?.find((o) => o.service.category === 'EXAMINATION' && !o.isPaid);

      const visitInfo: CreatedVisitInfo = {
        id: visitRes.id,
        visitCode: visitRes.visitCode,
        queueNumber: visitRes.queueNumber,
        patientName: visitRes.patient?.fullName || patient.fullName,
        patientCode: visitRes.patient?.patientCode || patient.patientCode,
        roomName: visitRes.room?.name || rooms.find((r) => r.id === roomId)?.name || '',
        examOrderId: examOrder?.id ?? null,
        examServiceName: examOrder?.service.name || 'Công khám bệnh',
        examPrice: examOrder ? Number(examOrder.totalPrice) : 0,
      };
      setCreatedVisit(visitInfo);

      if (!proceedToPayment || !visitInfo.examOrderId) {
        await completeReceptionTicketSafe(ticket.id);
        onCompleted({
          ticketStt: ticket.stt,
          visitCode: visitInfo.visitCode,
          roomQueueNumber: visitInfo.queueNumber,
        });
        setStep('done');
        return;
      }

      setStep('payment');
    } catch (err) {
      setError(extractErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleStep1Submit(e: FormEvent) {
    e.preventDefault();
    await createPatientAndVisit(true);
  }

  const subtotal = createdVisit?.examPrice ?? 0;
  const discountNum = Math.max(0, Math.min(subtotal, Number(discount) || 0));
  const netTotal = Math.max(0, subtotal - discountNum);
  const cashGivenNum = Number(cashGiven) || 0;
  const changeAmount = cashGiven ? cashGivenNum - netTotal : 0;

  async function handleCollectExamFee() {
    if (!ticket || !createdVisit?.examOrderId) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.post<
        PendingQrInvoice & { status: 'PENDING' | 'PAID' }
      >('/billing/invoices', {
        visitId: createdVisit.id,
        invoiceType: 'EXAMINATION',
        paymentMethod: payMethod,
        serviceOrderIds: [createdVisit.examOrderId],
        discountAmount: discountNum,
        notes: payNotes.trim() || `Thu phí khám ban đầu từ STT #${ticket.stt}`,
      });

      if (data.status === 'PENDING' && payMethod === 'VIETQR') {
        setPendingQr(data);
        return;
      }

      await completeReceptionTicketSafe(ticket.id);
      const amount = Number(data.totalAmount);
      setPaidInvoice({ id: data.id, invoiceCode: data.invoiceCode, totalAmount: amount });
      onCompleted({
        ticketStt: ticket.stt,
        visitCode: createdVisit.visitCode,
        roomQueueNumber: createdVisit.queueNumber,
        paidInvoiceCode: data.invoiceCode,
        paidAmount: amount,
      });
      setStep('done');
    } catch (err) {
      setError(extractErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmVietQr() {
    if (!ticket || !createdVisit || !pendingQr) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.post<PendingQrInvoice>(
        `/billing/invoices/${pendingQr.id}/confirm-vietqr`,
      );
      await completeReceptionTicketSafe(ticket.id);
      const amount = Number(data.totalAmount);
      setPendingQr(null);
      setPaidInvoice({ id: data.id, invoiceCode: data.invoiceCode, totalAmount: amount });
      onCompleted({
        ticketStt: ticket.stt,
        visitCode: createdVisit.visitCode,
        roomQueueNumber: createdVisit.queueNumber,
        paidInvoiceCode: data.invoiceCode,
        paidAmount: amount,
      });
      setStep('done');
    } catch (err) {
      setError(extractErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSkipPaymentCompleteTicket() {
    if (!ticket || !createdVisit) return;
    setBusy(true);
    try {
      await completeReceptionTicketSafe(ticket.id);
      onCompleted({
        ticketStt: ticket.stt,
        visitCode: createdVisit.visitCode,
        roomQueueNumber: createdVisit.queueNumber,
      });
      setStep('done');
    } finally {
      setBusy(false);
    }
  }

  const selectedExamService = examServices.find((s) => s.id === examServiceId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-intake-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#CBE4EC] bg-white shadow-2xl">
        {/* Header with STT Badge + Stepper */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCEBF0] bg-gradient-to-r from-[#0E7490] to-[#0891B2] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 min-w-[4rem] items-center justify-center rounded-xl bg-white/15 px-2.5 font-mono text-2xl font-extrabold ring-1 ring-white/30 tabular-nums">
              {ticket.stt}
            </div>
            <div>
              <h2 id="ticket-intake-title" className="text-base font-bold">
                Tiếp nhận bệnh nhân từ STT #{ticket.stt}
              </h2>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-cyan-100">
                <span className={step === 'intake' ? 'font-bold text-white underline' : 'opacity-80'}>
                  1. Hồ sơ BN &amp; Phòng khám
                </span>
                <span>→</span>
                <span className={step === 'payment' ? 'font-bold text-white underline' : 'opacity-80'}>
                  2. Thu tiền khám
                </span>
                <span>→</span>
                <span className={step === 'done' ? 'font-bold text-white underline' : 'opacity-80'}>
                  3. Hoàn tất
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng cửa sổ tiếp nhận"
            className="rounded-lg p-1.5 text-cyan-100 transition hover:bg-white/15 hover:text-white disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
            >
              {error}
            </div>
          ) : null}

          {/* STEP 1: PATIENT INFO + ROOM ROUTING */}
          {step === 'intake' && (
            <form onSubmit={handleStep1Submit} className="space-y-4">
              {/* Switch New vs Existing Patient */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#DCEBF0] bg-[#F3FAFC] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setPatientMode('new');
                    setSelectedPatient(null);
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    patientMode === 'new'
                      ? 'bg-[#0E7490] text-white shadow-xs'
                      : 'text-[#164E63] hover:bg-white'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Bệnh nhân mới (điền hồ sơ)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPatientMode('existing');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    patientMode === 'existing'
                      ? 'bg-[#0E7490] text-white shadow-xs'
                      : 'text-[#164E63] hover:bg-white'
                  }`}
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  Bệnh nhân cũ (tra SĐT / CCCD)
                </button>
              </div>

              {patientMode === 'new' ? (
                <div className="space-y-3 rounded-xl border border-[#DCEBF0] bg-[#FBFDFE] p-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Họ và tên bệnh nhân *
                      </label>
                      <input
                        required
                        autoFocus
                        placeholder="VD: Nguyễn Minh Anh"
                        value={patientForm.fullName}
                        onChange={(e) =>
                          setPatientForm({ ...patientForm, fullName: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Giới tính *
                      </label>
                      <select
                        value={patientForm.gender}
                        onChange={(e) =>
                          setPatientForm({ ...patientForm, gender: e.target.value as Gender })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="FEMALE">Nữ</option>
                        <option value="MALE">Nam</option>
                        <option value="OTHER">Khác</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Ngày sinh *
                      </label>
                      <input
                        required
                        type="date"
                        value={patientForm.dob}
                        onChange={(e) => setPatientForm({ ...patientForm, dob: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Số điện thoại *
                      </label>
                      <input
                        required
                        placeholder="09xxxxxxxx"
                        value={patientForm.phone}
                        onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        CCCD / Định danh
                      </label>
                      <input
                        placeholder="12 số CCCD"
                        value={patientForm.cccd}
                        onChange={(e) => setPatientForm({ ...patientForm, cccd: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Địa chỉ
                      </label>
                      <input
                        placeholder="Số nhà, phường/xã, quận/huyện, tỉnh/TP"
                        value={patientForm.address}
                        onChange={(e) =>
                          setPatientForm({ ...patientForm, address: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Cân nặng (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="VD: 52"
                        value={patientForm.weightKg}
                        onChange={(e) =>
                          setPatientForm({ ...patientForm, weightKg: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Tiền sử dị ứng thuốc / thức ăn (nếu có)
                      </label>
                      <input
                        placeholder="Để trống nếu không có"
                        value={patientForm.allergies}
                        onChange={(e) =>
                          setPatientForm({ ...patientForm, allergies: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  {isChild && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-900">
                        <Baby className="h-4 w-4" aria-hidden="true" />
                        Bệnh nhi &lt; 72 tháng tuổi — Bắt buộc thông tin Người giám hộ (BYT)
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input
                          required={isChild}
                          placeholder="Họ tên Cha/Mẹ/Giám hộ *"
                          value={patientForm.guardianName}
                          onChange={(e) =>
                            setPatientForm({ ...patientForm, guardianName: e.target.value })
                          }
                          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          required={isChild}
                          placeholder="CCCD người giám hộ *"
                          value={patientForm.guardianCccd}
                          onChange={(e) =>
                            setPatientForm({ ...patientForm, guardianCccd: e.target.value })
                          }
                          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          required={isChild}
                          placeholder="SĐT người giám hộ *"
                          value={patientForm.guardianPhone}
                          onChange={(e) =>
                            setPatientForm({ ...patientForm, guardianPhone: e.target.value })
                          }
                          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-[#DCEBF0] bg-[#FBFDFE] p-4">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      ref={searchRef}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Nhập SĐT, CCCD, Mã BN hoặc Họ tên bệnh nhân..."
                      className="w-full rounded-xl border border-[#CBE4EC] bg-white py-2 pr-3 pl-9 text-sm"
                    />
                  </div>

                  {selectedPatient && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0891B2] bg-[#ECFEFF] px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-bold text-[#164E63]">
                          {selectedPatient.fullName}
                        </span>{' '}
                        <span className="font-mono text-[#0E7490]">
                          ({selectedPatient.patientCode})
                        </span>{' '}
                        • {selectedPatient.phone} • {selectedPatient.ageYears}t
                        {selectedPatient.allergies && (
                          <span className="ml-2 inline-flex items-center gap-1 font-bold text-rose-700">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Dị ứng: {selectedPatient.allergies}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPatient(null)}
                        className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                      >
                        Đổi BN
                      </button>
                    </div>
                  )}

                  <div className="max-h-44 divide-y divide-[#E8F1F6] overflow-y-auto rounded-xl border border-[#DCEBF0] bg-white">
                    {searching ? (
                      <div className="p-4 text-center text-xs text-slate-500">Đang tìm...</div>
                    ) : searchResults.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        Không tìm thấy hồ sơ khớp. Chuyển sang tab{' '}
                        <strong>Bệnh nhân mới</strong> để đăng ký.
                      </div>
                    ) : (
                      searchResults.map((p) => {
                        const isSel = selectedPatient?.id === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedPatient(p)}
                            className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-xs transition ${
                              isSel ? 'bg-[#ECFEFF]' : 'hover:bg-[#F7FBFD]'
                            }`}
                          >
                            <div>
                              <span className="font-bold text-[#0F172A]">{p.fullName}</span>{' '}
                              <span className="font-mono text-[#0E7490]">{p.patientCode}</span>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                SĐT: {p.phone} {p.cccd ? `• CCCD: ${p.cccd}` : ''} • {p.ageYears}t
                              </div>
                            </div>
                            {isSel && (
                              <CheckCircle2 className="h-4 w-4 text-[#0E7490]" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Consultation Room & Exam Fee Selection */}
              <div className="space-y-3 rounded-xl border border-[#CBE4EC] bg-[#F3FAFC] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#164E63]">
                    Phân luồng Phòng khám &amp; Công khám
                  </span>
                  {selectedExamService && (
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-[#0E7490] ring-1 ring-[#CBE4EC] tabular-nums">
                      Phí khám: {Number(selectedExamService.unitPrice).toLocaleString('vi-VN')}đ
                    </span>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Phòng khám *
                    </label>
                    <select
                      required
                      value={roomId}
                      onChange={(e) => handleRoomChange(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.code} - {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Bác sĩ phụ trách
                    </label>
                    <select
                      value={doctorId}
                      onChange={(e) => setDoctorId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">-- Tự động theo phòng --</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Dịch vụ Công khám
                    </label>
                    <select
                      value={examServiceId}
                      onChange={(e) => setExamServiceId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {examServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({Number(s.unitPrice).toLocaleString('vi-VN')}đ)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Lý do đến khám (Triệu chứng ban đầu)
                    </label>
                    <input
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      placeholder="VD: Khám kiểm soát cận thị, đo khúc xạ, nhìn mờ..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void createPatientAndVisit(false)}
                  className="rounded-xl border border-[#DCEBF0] px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Chỉ tạo lượt khám (thu sau)
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onClose}
                    className="rounded-xl border border-[#DCEBF0] px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#155E75] disabled:opacity-60"
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    {busy ? 'Đang tạo hồ sơ...' : 'Tiếp tục thu tiền khám'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* STEP 2: EXAM FEE PAYMENT */}
          {step === 'payment' && createdVisit && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBE4EC] bg-[#ECFEFF]/75 px-4 py-3 text-xs">
                <div>
                  <div className="text-sm font-bold text-[#164E63]">
                    {createdVisit.patientName}{' '}
                    <span className="font-mono text-xs text-[#0E7490]">
                      ({createdVisit.patientCode})
                    </span>
                  </div>
                  <div className="mt-0.5 text-slate-600 tabular-nums">
                    Lượt khám <strong className="font-mono">{createdVisit.visitCode}</strong> • STT
                    phòng <strong>#{String(createdVisit.queueNumber).padStart(2, '0')}</strong> •{' '}
                    {createdVisit.roomName}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">{createdVisit.examServiceName}</div>
                  <div className="text-lg font-extrabold text-[#0E7490] tabular-nums">
                    {subtotal.toLocaleString('vi-VN')}đ
                  </div>
                </div>
              </div>

              {pendingQr ? (
                <div className="space-y-4 text-center">
                  <div className="rounded-xl border border-[#CBE4EC] bg-[#F3FAFC] px-4 py-2 text-xs text-[#164E63]">
                    Phiếu thu <strong className="font-mono">{pendingQr.invoiceCode}</strong> • Thực
                    thu:{' '}
                    <strong className="text-sm text-[#0E7490] tabular-nums">
                      {Number(pendingQr.totalAmount).toLocaleString('vi-VN')}đ
                    </strong>
                  </div>

                  {pendingQr.vietqrPayload?.qrImageUrl ? (
                    <div className="mx-auto inline-block rounded-2xl border border-[#CBE4EC] bg-white p-3 shadow-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={pendingQr.vietqrPayload.qrImageUrl}
                        alt="Mã chuyển khoản VietQR công khám"
                        className="mx-auto h-64 w-64 object-contain"
                      />
                    </div>
                  ) : null}

                  <div className="rounded-xl border border-[#DCEBF0] bg-[#F8FCFD] p-3 text-left text-xs text-slate-600">
                    <div>
                      Nội dung CK:{' '}
                      <strong className="font-mono text-[#164E63]">
                        {pendingQr.vietqrTransactionRef || pendingQr.vietqrPayload?.transactionRef}
                      </strong>
                    </div>
                    {pendingQr.vietqrPayload?.accountNo ? (
                      <div className="mt-1">
                        STK: <strong className="font-mono">{pendingQr.vietqrPayload.accountNo}</strong>{' '}
                        ({pendingQr.vietqrPayload.accountName})
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSkipPaymentCompleteTicket()}
                      className="rounded-xl border border-[#DCEBF0] px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Hoàn tất STT (chờ đối soát sau)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmVietQr()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#047857] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {busy ? 'Đang xác nhận...' : 'Xác nhận đã nhận tiền & Hoàn tất'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#164E63]">
                      Phương thức thanh toán
                    </label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {PAYMENT_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const active = payMethod === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setPayMethod(opt.value)}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-bold transition ${
                              active
                                ? 'border-[#0891B2] bg-[#ECFEFF] text-[#0E7490] ring-1 ring-[#0891B2]/30'
                                : 'border-[#DCEBF0] bg-white text-slate-600 hover:bg-[#F3FAFC]'
                            }`}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Giảm giá (VNĐ)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={subtotal}
                        step={1000}
                        value={discount}
                        onChange={(e) => setDiscount(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    {payMethod === 'CASH' ? (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Tiền khách đưa (VNĐ)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          placeholder={String(netTotal)}
                          value={cashGiven}
                          onChange={(e) => setCashGiven(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Ghi chú phiếu thu
                        </label>
                        <input
                          value={payNotes}
                          onChange={(e) => setPayNotes(e.target.value)}
                          placeholder={`Thu phí khám STT #${ticket.stt}`}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    )}
                  </div>

                  {payMethod === 'CASH' && cashGiven ? (
                    <div
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-bold tabular-nums ${
                        changeAmount >= 0
                          ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                          : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                      }`}
                    >
                      <span>{changeAmount >= 0 ? 'Tiền thối lại:' : 'Còn thiếu:'}</span>
                      <span className="text-sm">
                        {Math.abs(changeAmount).toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between rounded-xl border border-[#DCEBF0] bg-[#F8FCFD] px-4 py-2.5">
                    <span className="text-xs font-bold text-slate-600 uppercase">Thực thu</span>
                    <span className="text-xl font-extrabold text-[#164E63] tabular-nums">
                      {netTotal.toLocaleString('vi-VN')}đ
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSkipPaymentCompleteTicket()}
                      className="rounded-xl border border-[#DCEBF0] px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Thu sau tại Thu ngân (hoàn tất STT)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCollectExamFee()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#047857] disabled:opacity-60"
                    >
                      {payMethod === 'VIETQR' ? (
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Banknote className="h-4 w-4" aria-hidden="true" />
                      )}
                      {busy
                        ? 'Đang xử lý...'
                        : payMethod === 'VIETQR'
                          ? 'Tạo mã VietQR'
                          : `Thu ${netTotal.toLocaleString('vi-VN')}đ & Hoàn tất STT`}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* STEP 3: COMPLETED SUMMARY */}
          {step === 'done' && createdVisit && (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFEFF] px-3 py-1 text-xs font-bold text-[#0E7490] ring-1 ring-[#CBE4EC]">
                  <TicketIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Đã hoàn tất STT #{ticket.stt}
                </p>
                <h3 className="mt-2 text-lg font-extrabold text-[#164E63]">
                  Tiếp nhận thành công: {createdVisit.patientName}
                </h3>
                <p className="mt-1 text-xs text-slate-600 tabular-nums">
                  Lượt khám <strong className="font-mono">{createdVisit.visitCode}</strong> • STT
                  phòng <strong>#{String(createdVisit.queueNumber).padStart(2, '0')}</strong> (
                  {createdVisit.roomName})
                  {paidInvoice
                    ? ` • Phiếu thu ${paidInvoice.invoiceCode} (${paidInvoice.totalAmount.toLocaleString('vi-VN')}đ)`
                    : ' • Chờ thu phí khám'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {paidInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = paidInvoice.id;
                      onClose();
                      onPrintInvoice(id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE4EC] bg-[#ECFEFF] px-4 py-2.5 text-xs font-bold text-[#0E7490] transition hover:bg-[#CFFAFE]"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    In phiếu thu
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void onCallNextTicket();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#155E75]"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  Gọi số tiếp theo
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#DCEBF0] bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Đóng
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
