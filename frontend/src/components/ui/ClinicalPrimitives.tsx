'use client';

import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { ServiceOrderStatus, VisitStatus } from '@/types/his.types';

export const VISIT_STATUS_UI: Record<
  VisitStatus,
  { label: string; badge: string; dot: string }
> = {
  WAITING_PAYMENT_EXAM: {
    label: 'Chờ thu phí khám',
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
    dot: 'bg-amber-500',
  },
  WAITING_FOR_DOCTOR: {
    label: 'Chờ bác sĩ gọi',
    badge: 'bg-sky-50 text-sky-800 border-sky-200/80',
    dot: 'bg-sky-500',
  },
  IN_CONSULTATION: {
    label: 'Đang khám',
    badge: 'bg-cyan-50 text-cyan-800 border-cyan-200/90',
    dot: 'bg-cyan-600',
  },
  WAITING_FOR_CLS: {
    label: 'Chờ cận lâm sàng',
    badge: 'bg-teal-50 text-teal-800 border-teal-200/90',
    dot: 'bg-teal-600',
  },
  COMPLETED: {
    label: 'Hoàn tất khám',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
    dot: 'bg-emerald-600',
  },
  CANCELLED: {
    label: 'Đã hủy lượt',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
  },
};

export const SERVICE_ORDER_STATUS_UI: Record<
  ServiceOrderStatus,
  { label: string; badge: string; dot: string }
> = {
  ORDERED: {
    label: 'Chờ thực hiện',
    badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
    dot: 'bg-amber-500',
  },
  IN_PROGRESS: {
    label: 'Đang thực hiện',
    badge: 'bg-cyan-50 text-cyan-800 border-cyan-200/90',
    dot: 'bg-cyan-600',
  },
  COMPLETED: {
    label: 'Đã trả kết quả',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
    dot: 'bg-emerald-600',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
  },
};

export function VisitStatusBadge({ status }: { status: VisitStatus }) {
  const { visitStatusLabel } = useT();
  const meta = VISIT_STATUS_UI[status] || {
    label: status,
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${meta.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
      {visitStatusLabel(status)}
    </span>
  );
}

export function ServiceOrderStatusBadge({ status }: { status: ServiceOrderStatus }) {
  const { serviceOrderStatusLabel } = useT();
  const meta = SERVICE_ORDER_STATUS_UI[status] || {
    label: status,
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${meta.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
      {serviceOrderStatusLabel(status)}
    </span>
  );
}

export function ClinicalNotice({
  notice,
}: {
  notice: { type: 'ok' | 'err'; text: string } | null;
}) {
  if (!notice) return null;
  const isOk = notice.type === 'ok';
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`mb-4 flex items-center gap-2.5 rounded-xl border border-l-4 px-4 py-3 text-sm font-medium shadow-xs ${
        isOk
          ? 'border-emerald-200 border-l-emerald-600 bg-emerald-50/90 text-emerald-900'
          : 'border-rose-200 border-l-rose-600 bg-rose-50/95 text-rose-900'
      }`}
    >
      {isOk ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
      ) : (
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
      )}
      <span>{notice.text}</span>
    </div>
  );
}

export function KbdKey({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex items-center rounded-md border border-[#CBE4EC] bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#164E63] shadow-[0_1px_0_0_#CBE4EC]">
      {children}
    </kbd>
  );
}

export function ClinicalEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBE4EC] bg-[#F7FBFD] px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200/70">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="text-sm font-semibold text-[#164E63]">{title}</div>
      {description && <div className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">{description}</div>}
    </div>
  );
}
