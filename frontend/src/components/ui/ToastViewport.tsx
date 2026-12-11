'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import { usePreferencesStore } from '@/store/preferences.store';
import { ToastItem, ToastType, useToastStore } from '@/store/toast.store';

const TOAST_STYLE: Record<
  ToastType,
  {
    icon: React.ComponentType<{ className?: string }>;
    defaultTitleVi: string;
    defaultTitleEn: string;
    cardClass: string;
    iconWrapClass: string;
    titleClass: string;
    barClass: string;
  }
> = {
  ok: {
    icon: CheckCircle2,
    defaultTitleVi: 'Thành công',
    defaultTitleEn: 'Success',
    cardClass:
      'border-emerald-200/90 border-l-emerald-600 bg-white/98 text-slate-800 dark:border-emerald-500/35 dark:border-l-emerald-400 dark:bg-[#10202D]/98 dark:text-slate-100',
    iconWrapClass:
      'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/30',
    titleClass: 'text-emerald-800 dark:text-emerald-300',
    barClass: 'bg-emerald-500 dark:bg-emerald-400',
  },
  err: {
    icon: AlertCircle,
    defaultTitleVi: 'Thất bại',
    defaultTitleEn: 'Error',
    cardClass:
      'border-rose-200/90 border-l-rose-600 bg-white/98 text-slate-800 dark:border-rose-500/35 dark:border-l-rose-400 dark:bg-[#1D1520]/98 dark:text-slate-100',
    iconWrapClass:
      'bg-rose-50 text-rose-600 ring-1 ring-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/30',
    titleClass: 'text-rose-800 dark:text-rose-300',
    barClass: 'bg-rose-500 dark:bg-rose-400',
  },
  warn: {
    icon: AlertTriangle,
    defaultTitleVi: 'Cảnh báo',
    defaultTitleEn: 'Warning',
    cardClass:
      'border-amber-200/90 border-l-amber-500 bg-white/98 text-slate-800 dark:border-amber-500/35 dark:border-l-amber-400 dark:bg-[#1D1C14]/98 dark:text-slate-100',
    iconWrapClass:
      'bg-amber-50 text-amber-600 ring-1 ring-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/30',
    titleClass: 'text-amber-800 dark:text-amber-300',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
  info: {
    icon: Info,
    defaultTitleVi: 'Thông báo',
    defaultTitleEn: 'Notice',
    cardClass:
      'border-cyan-200/90 border-l-[#0891B2] bg-white/98 text-slate-800 dark:border-cyan-500/35 dark:border-l-cyan-400 dark:bg-[#0F202E]/98 dark:text-slate-100',
    iconWrapClass:
      'bg-cyan-50 text-[#0E7490] ring-1 ring-cyan-200/80 dark:bg-cyan-500/15 dark:text-cyan-300 dark:ring-cyan-400/30',
    titleClass: 'text-[#164E63] dark:text-cyan-300',
    barClass: 'bg-[#0891B2] dark:bg-cyan-400',
  },
};

function ToastCard({
  item,
  locale,
  onDismiss,
}: {
  item: ToastItem;
  locale: 'vi' | 'en';
  onDismiss: (id: string) => void;
}) {
  const [exiting, setExiting] = useState(false);
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(item.duration);
  const startedAtRef = useRef(Date.now());
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerExit = useCallback(() => {
    setExiting((prev) => {
      if (prev) return prev;
      exitTimerRef.current = setTimeout(() => onDismiss(item.id), 180);
      return true;
    });
  }, [item.id, onDismiss]);

  useEffect(() => {
    if (exiting || item.duration <= 0) return;

    if (paused) {
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      return;
    }

    startedAtRef.current = Date.now();
    dismissTimerRef.current = setTimeout(() => {
      triggerExit();
    }, remainingRef.current);

    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [paused, exiting, item.duration, triggerExit]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

  const meta = TOAST_STYLE[item.type];
  const Icon = meta.icon;
  const heading =
    item.title || (locale === 'en' ? meta.defaultTitleEn : meta.defaultTitleVi);

  return (
    <div
      role={item.type === 'err' ? 'alert' : 'status'}
      aria-live={item.type === 'err' ? 'assertive' : 'polite'}
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`pointer-events-auto relative overflow-hidden rounded-xl border border-l-4 shadow-lg shadow-slate-900/12 backdrop-blur-md transition-all dark:shadow-black/45 ${
        meta.cardClass
      } ${exiting ? 'his-toast-exit' : 'his-toast-enter'}`}
    >
      <div className="flex items-start gap-3 px-3.5 py-3 pr-9">
        <div
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.iconWrapClass}`}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className={`text-xs font-bold tracking-tight ${meta.titleClass}`}>
            {heading}
          </div>
          <p className="mt-0.5 text-[13px] leading-snug font-medium break-words text-slate-700 dark:text-slate-200">
            {item.text}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={triggerExit}
        aria-label={locale === 'en' ? 'Close notification' : 'Đóng thông báo'}
        className="absolute top-2.5 right-2.5 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {item.duration > 0 && (
        <div className="h-[3px] w-full bg-slate-100/80 dark:bg-white/10">
          <div
            className={`his-toast-progress h-full origin-left ${meta.barClass}`}
            style={{
              animationDuration: `${item.duration}ms`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </div>
  );
}

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);
  const locale = usePreferencesStore((s) => s.locale);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-label={locale === 'en' ? 'Notifications' : 'Thông báo hệ thống'}
      className="pointer-events-none fixed right-4 bottom-4 z-[120] flex w-[calc(100vw-2rem)] max-w-[390px] flex-col gap-2.5 print:hidden"
    >
      {toasts.map((item) => (
        <ToastCard
          key={item.id}
          item={item}
          locale={locale}
          onDismiss={dismissToast}
        />
      ))}
    </div>
  );
}
