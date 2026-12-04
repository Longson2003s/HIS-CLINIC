'use client';

import { useMemo, useState } from 'react';
import { FlaskConical, PanelLeftClose, Search, Stethoscope } from 'lucide-react';
import { VisitStatusBadge } from '@/components/ui';
import { useT } from '@/lib/i18n';
import { PatientItem, VisitStatus } from '@/types/his.types';

export interface DoctorQueueRow {
  id: string;
  visitCode: string;
  queueNumber: number;
  status: VisitStatus;
  patient: PatientItem;
  room: { id: string; code: string; name: string };
  clsStats: { total: number; paid: number; completed: number; allCompleted: boolean };
}

type QueueFilter = 'ALL' | 'WAITING' | 'CLS' | 'DONE';

interface DoctorQueuePanelProps {
  queue: DoctorQueueRow[];
  activeVisitId?: string;
  onSelectVisit: (row: DoctorQueueRow) => void;
  onCollapse: () => void;
}

export function DoctorQueuePanel({
  queue,
  activeVisitId,
  onSelectVisit,
  onCollapse,
}: DoctorQueuePanelProps) {
  const { t } = useT();
  const [filter, setFilter] = useState<QueueFilter>('ALL');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    let waiting = 0;
    let cls = 0;
    let done = 0;
    for (const item of queue) {
      if (item.status === 'WAITING_FOR_DOCTOR' || item.status === 'IN_CONSULTATION') waiting += 1;
      else if (item.status === 'WAITING_FOR_CLS') cls += 1;
      else if (item.status === 'COMPLETED') done += 1;
    }
    return { all: queue.length, waiting, cls, done };
  }, [queue]);

  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queue.filter((item) => {
      if (
        filter === 'WAITING' &&
        item.status !== 'WAITING_FOR_DOCTOR' &&
        item.status !== 'IN_CONSULTATION'
      ) {
        return false;
      }
      if (filter === 'CLS' && item.status !== 'WAITING_FOR_CLS') return false;
      if (filter === 'DONE' && item.status !== 'COMPLETED') return false;
      if (!q) return true;
      return (
        item.patient.fullName.toLowerCase().includes(q) ||
        item.visitCode.toLowerCase().includes(q) ||
        String(item.queueNumber).includes(q)
      );
    });
  }, [queue, filter, search]);

  const filterTabs: Array<{ key: QueueFilter; label: string; count: number }> = [
    { key: 'ALL', label: t.doctor.queueFilterAll, count: counts.all },
    { key: 'WAITING', label: t.doctor.queueFilterWaiting, count: counts.waiting },
    { key: 'CLS', label: t.doctor.queueFilterCls, count: counts.cls },
    { key: 'DONE', label: t.doctor.queueFilterDone, count: counts.done },
  ];

  return (
    <aside
      aria-label={t.doctor.roomQueue}
      className="flex flex-col rounded-2xl border border-[#DCEBF0] bg-white p-3.5 shadow-xs"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#164E63]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ECFEFF] text-[#0E7490]">
            <Stethoscope className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>{t.doctor.roomQueue}</span>
          <span className="rounded-full bg-[#ECFEFF] px-2 py-0.5 text-xs font-bold text-[#0E7490] tabular-nums">
            {queue.length}
          </span>
        </h2>

        <button
          type="button"
          onClick={onCollapse}
          title={t.doctor.hideQueue}
          aria-label={t.doctor.hideQueue}
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-[#ECFEFF] hover:text-[#0E7490]"
        >
          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Compact Filter Tabs */}
      <div className="mb-2.5 grid grid-cols-4 gap-1 rounded-xl bg-[#F7FBFD] p-1 border border-[#E2EEF2]">
        {filterTabs.map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-lg px-1.5 py-1 text-[11px] font-semibold transition tabular-nums ${
                active
                  ? 'bg-[#0E7490] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-[#164E63]'
              }`}
            >
              <span className="block truncate">{tab.label}</span>
              <span className={`text-[10px] ${active ? 'text-cyan-100' : 'text-slate-400'}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Quick Filter Input */}
      <div className="relative mb-2.5">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.doctor.queueSearchPlaceholder}
          aria-label={t.doctor.queueSearchPlaceholder}
          className="w-full rounded-lg border border-[#CBE4EC] bg-[#FBFDFE] py-1.5 pr-2.5 pl-8 text-xs"
        />
      </div>

      <div className="max-h-[70vh] space-y-1.5 overflow-y-auto pr-0.5">
        {queue.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBE4EC] bg-[#F7FBFD] px-3 py-8 text-center text-xs text-slate-500">
            {t.doctor.emptyQueue}
          </div>
        ) : filteredQueue.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBE4EC] bg-[#F7FBFD] px-3 py-6 text-center text-xs text-slate-500">
            {t.doctor.emptyFilteredQueue}
          </div>
        ) : (
          filteredQueue.map((item) => {
            const active = activeVisitId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectVisit(item)}
                className={`w-full rounded-xl border p-2.5 text-left transition-all ${
                  active
                    ? 'border-[#0891B2] bg-[#ECFEFF]/85 shadow-xs ring-1 ring-[#0891B2]/20'
                    : 'border-[#DCEBF0] bg-white hover:border-[#0891B2]/60 hover:bg-[#F7FBFD]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="rounded-md bg-[#0E7490] px-1.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                    #{String(item.queueNumber).padStart(2, '0')}
                  </span>
                  <VisitStatusBadge status={item.status} />
                </div>
                <div className="mt-1.5 truncate text-sm font-bold text-[#0F172A]">
                  {item.patient.fullName}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {item.patient.ageYears} {t.common.yearsOld} •{' '}
                  <span className="font-mono">{item.visitCode}</span>
                </div>
                {item.clsStats.total > 0 && (
                  <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-[#DCEBF0] bg-[#F8FCFD] px-2 py-1 text-[11px] font-semibold">
                    <FlaskConical
                      className={`h-3 w-3 shrink-0 ${
                        item.clsStats.allCompleted ? 'text-emerald-600' : 'text-[#0E7490]'
                      }`}
                      aria-hidden="true"
                    />
                    {item.clsStats.allCompleted ? (
                      <span className="text-emerald-700">
                        Đủ KQ CLS ({item.clsStats.completed}/{item.clsStats.total})
                      </span>
                    ) : (
                      <span className="text-[#164E63] tabular-nums">
                        CLS: {item.clsStats.completed}/{item.clsStats.total} xong (Thu:{' '}
                        {item.clsStats.paid})
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
