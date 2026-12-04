'use client';

import React, { useId } from 'react';
import { ChevronDown } from 'lucide-react';

export type BarAccent = 'cyan' | 'emerald' | 'amber' | 'rose';

interface CollapsibleFunctionBarProps {
  stepNumber: number;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  isOpen: boolean;
  onToggle: () => void;
  shortcut?: string;
  summary?: React.ReactNode;
  accent?: BarAccent;
  children: React.ReactNode;
}

const ACCENT_STYLES: Record<
  BarAccent,
  {
    openBorder: string;
    closedBorder: string;
    iconBg: string;
    stepBadge: string;
    leftBar: string;
  }
> = {
  cyan: {
    openBorder: 'border-[#0891B2]/60 ring-1 ring-[#0891B2]/15',
    closedBorder: 'border-[#DCEBF0] hover:border-[#0891B2]/50',
    iconBg: 'bg-[#ECFEFF] text-[#0E7490]',
    stepBadge: 'bg-[#0E7490] text-white',
    leftBar: 'bg-[#0891B2]',
  },
  emerald: {
    openBorder: 'border-emerald-400/70 ring-1 ring-emerald-500/15',
    closedBorder: 'border-[#DCEBF0] hover:border-emerald-400/60',
    iconBg: 'bg-emerald-50 text-emerald-700',
    stepBadge: 'bg-emerald-600 text-white',
    leftBar: 'bg-emerald-600',
  },
  amber: {
    openBorder: 'border-amber-400/80 ring-1 ring-amber-500/20',
    closedBorder: 'border-amber-300/80 hover:border-amber-400',
    iconBg: 'bg-amber-50 text-amber-700',
    stepBadge: 'bg-amber-600 text-white',
    leftBar: 'bg-amber-500',
  },
  rose: {
    openBorder: 'border-rose-400/80 ring-1 ring-rose-500/20',
    closedBorder: 'border-rose-300/90 hover:border-rose-400',
    iconBg: 'bg-rose-50 text-rose-700',
    stepBadge: 'bg-rose-600 text-white',
    leftBar: 'bg-rose-500',
  },
};

export function CollapsibleFunctionBar({
  stepNumber,
  title,
  icon: Icon,
  isOpen,
  onToggle,
  shortcut,
  summary,
  accent = 'cyan',
  children,
}: CollapsibleFunctionBarProps) {
  const panelId = useId();
  const headerId = useId();
  const styles = ACCENT_STYLES[accent];

  return (
    <section
      aria-labelledby={headerId}
      className={`relative overflow-hidden rounded-xl border bg-white shadow-xs transition-colors duration-150 ${
        isOpen ? styles.openBorder : styles.closedBorder
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-0 bottom-0 left-0 w-1 transition-opacity duration-150 ${styles.leftBar} ${
          isOpen ? 'opacity-100' : 'opacity-45'
        }`}
      />

      <h3 id={headerId} className="m-0">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={onToggle}
          className={`flex w-full items-center justify-between gap-3 py-2.5 pr-3.5 pl-4 text-left transition-colors duration-150 ${
            isOpen ? 'bg-[#F7FBFD]' : 'bg-white hover:bg-[#F7FBFD]'
          }`}
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold tabular-nums ${styles.stepBadge}`}
            >
              {stepNumber}
            </span>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${styles.iconBg}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-bold text-[#164E63]">{title}</span>
            {shortcut && (
              <kbd className="hidden rounded border border-[#CBE4EC] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 sm:inline-block">
                {shortcut}
              </kbd>
            )}
            {summary && (
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:ml-1">
                {summary}
              </div>
            )}
          </div>

          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-500 transition-transform duration-150 ${
              isOpen ? 'rotate-180 bg-[#ECFEFF] text-[#0E7490]' : ''
            }`}
            aria-hidden="true"
          >
            <ChevronDown className="h-4 w-4" />
          </span>
        </button>
      </h3>

      <div
        id={panelId}
        role="region"
        aria-labelledby={headerId}
        hidden={!isOpen}
        className="border-t border-[#E8F1F6] p-4"
      >
        {children}
      </div>
    </section>
  );
}
