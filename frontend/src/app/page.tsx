'use client';

import Link from 'next/link';
import {
  ArrowRight,
  ClipboardList,
  Clock,
  FlaskConical,
  Glasses,
  LayoutDashboard,
  MapPin,
  Phone,
  Pill,
  Receipt,
  Settings,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { PreferencesControls } from '@/components/ui/PreferencesControls';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';
import { useT } from '@/lib/i18n';
import { hasAnyRole, useAuthStore } from '@/store/auth.store';
import { UserRole } from '@/types/his.types';

export default function HomePage() {
  const { t } = useT();
  const { user, hydrated } = useAuthStore();

  const modules: Array<{
    title: string;
    role: string;
    href: string;
    roles: UserRole[];
    icon: React.ComponentType<{ className?: string }>;
    desc: string;
  }> = [
    {
      title: t.home.modules.receptionTitle,
      role: t.home.modules.receptionRole,
      href: '/reception',
      roles: ['RECEPTIONIST', 'ADMIN'],
      icon: ClipboardList,
      desc: t.home.modules.receptionDesc,
    },
    {
      title: t.home.modules.doctorTitle,
      role: t.home.modules.doctorRole,
      href: '/doctor',
      roles: ['DOCTOR', 'ADMIN'],
      icon: Stethoscope,
      desc: t.home.modules.doctorDesc,
    },
    {
      title: t.home.modules.clsTitle,
      role: t.home.modules.clsRole,
      href: '/cls',
      roles: ['DOCTOR', 'ADMIN'],
      icon: FlaskConical,
      desc: t.home.modules.clsDesc,
    },
    {
      title: t.home.modules.cashierTitle,
      role: t.home.modules.cashierRole,
      href: '/cashier',
      roles: ['CASHIER', 'ADMIN'],
      icon: Receipt,
      desc: t.home.modules.cashierDesc,
    },
    {
      title: t.home.modules.opticalTitle,
      role: t.home.modules.opticalRole,
      href: '/optical',
      roles: ['CASHIER', 'DOCTOR', 'ADMIN'],
      icon: Glasses,
      desc: t.home.modules.opticalDesc,
    },
    {
      title: t.home.modules.pharmacyTitle,
      role: t.home.modules.pharmacyRole,
      href: '/pharmacy',
      roles: ['CASHIER', 'DOCTOR', 'ADMIN'],
      icon: Pill,
      desc: t.home.modules.pharmacyDesc,
    },
    {
      title: t.home.modules.reportsTitle,
      role: t.home.modules.reportsRole,
      href: '/reports',
      roles: ['ADMIN'],
      icon: LayoutDashboard,
      desc: t.home.modules.reportsDesc,
    },
    {
      title: t.home.modules.adminTitle,
      role: t.home.modules.adminRole,
      href: '/admin',
      roles: ['ADMIN'],
      icon: Settings,
      desc: t.home.modules.adminDesc,
    },
  ];

  const visibleModules =
    hydrated && user ? modules.filter((item) => hasAnyRole(user, item.roles)) : modules;

  return (
    <div className="min-h-screen bg-[#F3FAFC]">
      {/* Top Clinical Navigation Strip */}
      <header className="border-b border-[#DCEBF0] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-[#DCEBF0] bg-white p-1 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={CLINIC_DEFAULTS.logoUrl}
                alt={CLINIC_DEFAULTS.displayName}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-[#164E63]">{t.brand.fullTitle}</div>
              <div className="text-[11px] font-medium text-emerald-700">{t.brand.bytPortal}</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <PreferencesControls />
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7490] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
            >
              {t.home.signInCta}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {/* Clinical Hero Panel */}
        <section className="mb-10 overflow-hidden rounded-2xl border border-[#CBE4EC] bg-white shadow-xs">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0E7490] via-[#0891B2] to-[#059669]" />
          <div className="flex flex-wrap items-center justify-between gap-6 p-7 sm:p-9">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                {t.home.heroBadge}
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#164E63] sm:text-3xl">
                {t.home.heroTitle}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                {t.home.heroDescPrefix}{' '}
                <span className="font-mono font-semibold text-[#0E7490]">donthuocquocgia.vn</span>.
              </p>

              <div className="mt-4 grid gap-2 rounded-xl border border-[#DCEBF0] bg-[#F7FBFD] p-3.5 text-xs text-slate-700 sm:grid-cols-2">
                <div className="flex items-start gap-2 sm:col-span-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E7490]" aria-hidden="true" />
                  <span>
                    <strong className="text-[#164E63]">Đ/c:</strong> {CLINIC_DEFAULTS.address}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-[#0E7490]" aria-hidden="true" />
                  <span>
                    <strong className="text-[#164E63]">ĐT:</strong> {CLINIC_DEFAULTS.phone}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E7490]" aria-hidden="true" />
                  <div>
                    <div>
                      <strong className="text-[#164E63]">Giờ làm việc:</strong>{' '}
                      {CLINIC_DEFAULTS.workingHoursWeekday}
                    </div>
                    <div className="text-slate-500">{CLINIC_DEFAULTS.workingHoursHoliday}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-3 sm:items-end">
              <div className="flex h-24 w-32 items-center justify-center rounded-2xl border border-[#DCEBF0] bg-white p-2 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CLINIC_DEFAULTS.logoUrl}
                  alt={CLINIC_DEFAULTS.displayName}
                  className="h-full w-full object-contain"
                />
              </div>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0E7490] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#155E75]"
              >
                {t.home.enterPortal}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <span className="text-[11px] text-slate-500">{t.home.autoRouteHint}</span>
            </div>
          </div>
        </section>

        {/* Department Modules Grid */}
        <section aria-labelledby="modules-heading">
          <div className="mb-4 flex items-center justify-between">
            <h2
              id="modules-heading"
              className="text-sm font-bold tracking-wide text-[#164E63] uppercase"
            >
              {t.home.modulesHeading}
            </h2>
            <span className="text-xs text-slate-500">{t.home.modulesHint}</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleModules.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex flex-col justify-between rounded-2xl border border-[#DCEBF0] bg-white p-5 shadow-xs transition-all duration-150 hover:border-[#0891B2] hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFEFF] text-[#0E7490] ring-1 ring-[#CBE4EC] transition-colors group-hover:bg-[#0E7490] group-hover:text-white dark:ring-cyan-800/60">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <span className="rounded-full border border-[#DCEBF0] bg-[#F7FBFD] px-2.5 py-0.5 text-[11px] font-semibold text-[#164E63]">
                        {item.role}
                      </span>
                    </div>

                    <h3 className="mt-4 text-base font-bold text-[#0F172A] transition-colors group-hover:text-[#0E7490]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                  </div>

                  <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-[#0E7490]">
                    <span>{t.home.openModule}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
