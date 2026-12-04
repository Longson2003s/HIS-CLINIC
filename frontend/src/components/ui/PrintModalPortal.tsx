'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

const emptySubscribe = () => () => {};
let activePrintPortalCount = 0;

function acquirePrintPortal() {
  activePrintPortalCount += 1;
  if (typeof document !== 'undefined') {
    document.body.classList.add('his-printing');
  }
}

function releasePrintPortal() {
  activePrintPortalCount = Math.max(0, activePrintPortalCount - 1);
  if (activePrintPortalCount === 0 && typeof document !== 'undefined') {
    document.body.classList.remove('his-printing');
  }
}

interface PrintModalPortalProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Renders a printable modal directly under `document.body` so `@media print`
 * can hide all background app siblings via `display: none !important`
 * (avoiding layout-height leakage and blank trailing pages), even when the
 * modal is opened from inside another modal or AppShell.
 */
export function PrintModalPortal({
  children,
  className = 'fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4',
}: PrintModalPortalProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!isClient) return;
    acquirePrintPortal();
    return () => {
      releasePrintPortal();
    };
  }, [isClient]);

  if (!isClient) return null;

  return createPortal(
    <div
      className={`his-print-portal ${className}`}
      data-his-print-portal="true"
      role="dialog"
      aria-modal="true"
    >
      {children}
    </div>,
    document.body,
  );
}
