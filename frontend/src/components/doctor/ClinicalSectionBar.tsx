'use client';

import { ReactNode, useId } from 'react';
import { ChevronDown, LucideIcon } from 'lucide-react';

interface ClinicalSectionBarProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  summary?: ReactNode;
  headerActions?: ReactNode;
  open: boolean;
  onToggle: () => void;
  tone?: 'cyan' | 'teal' | 'amber' | 'rose';
  children: ReactNode;
}

const TONE_STYLES = {
  cyan: {
    containerOpen: 'border-[#0891B2]/50 ring-1 ring-[#0891B2]/15',
    containerClosed: 'border-[#DCEBF0] hover:border-[#0891B2]/50',
    iconBg: 'bg-[#ECFEFF] text-[#0E7490]',
    chevronOpen: 'bg-[#ECFEFF] text-[#0E7490]',
  },
  teal: {
    containerOpen: 'border-teal-400/70 ring-1 ring-teal-500/15',
    containerClosed: 'border-teal-200/90 hover:border-teal-400/70',
    iconBg: 'bg-teal-50 text-teal-700',
    chevronOpen: 'bg-teal-50 text-teal-700',
  },
  amber: {
    containerOpen: 'border-amber-400/80 ring-1 ring-amber-500/15',
    containerClosed: 'border-amber-200 hover:border-amber-400/80',
    iconBg: 'bg-amber-50 text-amber-700',
    chevronOpen: 'bg-amber-50 text-amber-700',
  },
  rose: {
    containerOpen: 'border-rose-400/80 ring-1 ring-rose-500/15',
    containerClosed: 'border-rose-200 hover:border-rose-400/80',
    iconBg: 'bg-rose-50 text-rose-700',
    chevronOpen: 'bg-rose-50 text-rose-700',
  },
};

export function ClinicalSectionBar({
  icon: Icon,
  title,
  subtitle,
  summary,
  headerActions,
  open,
  onToggle,
  tone = 'cyan',
  children,
}: ClinicalSectionBarProps) {
  const reactId = useId();
  const headerId = `clinical-bar-header-${reactId}`;
  const panelId = `clinical-bar-panel-${reactId}`;
  const styles = TONE_STYLES[tone];

  return (
    <section
      className={`rounded-xl border bg-white shadow-xs transition-colors ${
        open ? styles.containerOpen : styles.containerClosed
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 transition-colors ${
          open ? 'rounded-t-xl border-b border-[#E8F1F6] bg-[#F8FCFD]' : 'rounded-xl bg-white'
        }`}
      >
        <button
          id={headerId}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className="group flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:rounded-lg"
        >
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${styles.iconBg}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>

          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-sm font-bold text-[#164E63] group-hover:text-[#0E7490]">
                {title}
              </span>
              {summary && <span className="flex flex-wrap items-center gap-1.5">{summary}</span>}
            </span>
            {subtitle && (
              <span className="mt-0.5 block truncate text-[11px] text-slate-500">{subtitle}</span>
            )}
          </span>

          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all ${
              open
                ? styles.chevronOpen
                : 'bg-[#F3FAFC] text-slate-500 group-hover:bg-[#ECFEFF] group-hover:text-[#0E7490]'
            }`}
            aria-hidden="true"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        {headerActions && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">{headerActions}</div>
        )}
      </div>

      {open && (
        <div id={panelId} role="region" aria-labelledby={headerId} className="p-4 sm:p-5">
          {children}
        </div>
      )}
    </section>
  );
}
