'use client';

import { HeartPulse } from 'lucide-react';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';

interface ClinicLogoProps {
  logoUrl?: string | null;
  badgeTop?: string;
  badgeBottom?: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  pulse?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; icon: string; top: string; bottom: string }> = {
  sm: {
    box: 'h-10 w-12 rounded-xl p-1',
    icon: 'h-4 w-4',
    top: 'text-[7px]',
    bottom: 'text-[6px]',
  },
  md: {
    box: 'h-16 w-20 rounded-xl p-1.5',
    icon: 'h-6 w-6',
    top: 'text-[9px]',
    bottom: 'text-[8px]',
  },
  lg: {
    box: 'h-24 w-32 rounded-2xl p-2',
    icon: 'h-8 w-8',
    top: 'text-[11px]',
    bottom: 'text-[10px]',
  },
};

export function ClinicLogo({
  logoUrl,
  badgeTop = CLINIC_DEFAULTS.logoBadgeTop,
  badgeBottom = CLINIC_DEFAULTS.logoBadgeBottom,
  alt = CLINIC_DEFAULTS.displayName,
  size = 'sm',
  pulse = false,
  className = '',
}: ClinicLogoProps) {
  const effectiveUrl = (logoUrl ?? CLINIC_DEFAULTS.logoUrl ?? '').trim();
  const s = SIZE_CLASSES[size];

  if (effectiveUrl) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center border border-[#DCEBF0] bg-white shadow-xs ${s.box} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={effectiveUrl}
          alt={alt}
          className={`h-full w-full object-contain ${pulse ? 'animate-pulse' : ''}`}
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 flex-col items-center justify-center border border-[#BAE6FD] bg-gradient-to-br from-[#0E7490] to-[#164E63] text-white shadow-xs ${s.box} ${pulse ? 'animate-pulse' : ''} ${className}`}
      aria-label={alt}
    >
      <HeartPulse className={`${s.icon} text-emerald-300`} aria-hidden="true" />
      <span className={`mt-0.5 leading-none font-extrabold tracking-tight ${s.top}`}>
        {badgeTop}
      </span>
      <span className={`leading-tight font-semibold tracking-wider text-cyan-100 ${s.bottom}`}>
        {badgeBottom}
      </span>
    </div>
  );
}
