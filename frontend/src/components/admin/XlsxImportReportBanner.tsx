'use client';

import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { XlsxImportReport } from '@/types/his.types';

interface Props {
  title: string;
  report: XlsxImportReport;
  onClose: () => void;
}

export function XlsxImportReportBanner({ title, report, onClose }: Props) {
  const hasErrors = report.errors.length > 0;
  return (
    <div
      className={`mb-4 rounded-xl border p-4 text-sm ${
        hasErrors
          ? 'border-amber-200 bg-amber-50/70 text-amber-950'
          : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {hasErrors ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          )}
          <div>
            <div className="font-bold">{title}</div>
            <div className="mt-1 flex flex-wrap gap-3 text-xs font-medium">
              <span>Tổng dòng: <strong>{report.totalRows}</strong></span>
              <span className="text-emerald-700">Tạo mới: <strong>{report.createdCount}</strong></span>
              <span className="text-sky-700">Cập nhật: <strong>{report.updatedCount}</strong></span>
              {typeof report.linkedStandardCount === 'number' && (
                <span className="text-teal-700">
                  Đã liên kết chuẩn BYT: <strong>{report.linkedStandardCount}</strong>
                </span>
              )}
              {report.skippedCount > 0 && (
                <span className="text-rose-700">Bỏ qua / Lỗi: <strong>{report.skippedCount}</strong></span>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-slate-500 hover:bg-white/70 hover:text-slate-800"
          aria-label="Đóng thông báo import"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {hasErrors && (
        <div className="mt-3 max-h-44 overflow-y-auto rounded-lg border border-amber-200 bg-white p-2.5 text-xs">
          <div className="mb-1.5 font-semibold text-rose-700">
            Chi tiết dòng lỗi ({report.errors.length}):
          </div>
          <ul className="space-y-1 text-slate-700">
            {report.errors.slice(0, 50).map((err, idx) => (
              <li key={`${err.row}-${idx}`}>
                <span className="font-mono font-semibold text-rose-700">Dòng {err.row}</span>
                {err.code ? <span className="font-mono"> [{err.code}]</span> : null}
                {err.name ? <span> ({err.name})</span> : null}: {err.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
