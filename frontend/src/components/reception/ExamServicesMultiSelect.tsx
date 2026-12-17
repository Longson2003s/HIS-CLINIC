'use client';

import { ServiceItem } from '@/types/his.types';

interface ExamServicesMultiSelectProps {
  services: ServiceItem[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  compact?: boolean;
}

export function ExamServicesMultiSelect({
  services,
  selectedIds,
  onChange,
  compact = false,
}: ExamServicesMultiSelectProps) {
  const selectedSet = new Set(selectedIds);
  const selectedServices = services.filter((s) => selectedSet.has(s.id));
  const totalAmount = selectedServices.reduce((sum, s) => sum + Number(s.unitPrice || 0), 0);
  const allSelected = services.length > 0 && selectedServices.length === services.length;

  function toggleService(id: string) {
    if (selectedSet.has(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  }

  function handleSelectAllToggle() {
    if (allSelected) {
      onChange(services[0] ? [services[0].id] : []);
    } else {
      onChange(services.map((s) => s.id));
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span
          className={
            compact
              ? 'text-[11px] font-medium text-slate-600'
              : 'text-xs font-semibold text-slate-700'
          }
        >
          Dịch vụ tiếp nhận ban đầu *{' '}
          <span className="font-normal text-slate-500">(chọn 1 hoặc nhiều)</span>
        </span>
        {services.length > 0 && (
          <div className="flex items-center gap-2 text-[11px] tabular-nums">
            <span className="font-semibold text-[#0E7490]">
              Đã chọn {selectedServices.length}/{services.length} •{' '}
              {totalAmount.toLocaleString('vi-VN')}đ
            </span>
            {services.length > 1 && (
              <button
                type="button"
                onClick={handleSelectAllToggle}
                className="font-semibold text-[#164E63] underline-offset-2 hover:underline"
              >
                {allSelected ? 'Chọn mặc định' : 'Chọn tất cả'}
              </button>
            )}
          </div>
        )}
      </div>

      {services.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-500">
          Chưa có dịch vụ công khám nào đang hoạt động.
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          {services.map((svc) => {
            const checked = selectedSet.has(svc.id);
            return (
              <label
                key={svc.id}
                className={`flex cursor-pointer items-start gap-2 rounded-lg border transition ${
                  compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
                } ${
                  checked
                    ? 'border-[#0E7490] bg-[#ECFEFF]/85 ring-1 ring-[#0E7490]/20'
                    : 'border-slate-200 bg-white hover:border-[#0891B2]/60 hover:bg-[#F7FBFD]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleService(svc.id)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0E7490]"
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`block leading-snug font-semibold text-slate-900 ${
                      compact ? 'text-xs' : 'text-[13px]'
                    }`}
                  >
                    {svc.name}
                  </span>
                  <span className="mt-0.5 block font-mono text-[11px] font-bold text-[#0E7490] tabular-nums">
                    {Number(svc.unitPrice).toLocaleString('vi-VN')}đ
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      )}

      {services.length > 0 && selectedServices.length === 0 && (
        <p className="mt-1 text-[11px] font-medium text-amber-700">
          Vui lòng chọn ít nhất 1 dịch vụ tiếp nhận ban đầu.
        </p>
      )}
    </div>
  );
}
