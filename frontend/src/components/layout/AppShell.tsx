'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CalendarDays,
  ClipboardList,
  FlaskConical,
  Glasses,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Receipt,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  X,
} from 'lucide-react';
import { create } from 'zustand';
import { PreferencesControls } from '@/components/ui/PreferencesControls';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';
import { useT } from '@/lib/i18n';
import {
  getUserRoles,
  hasAnyRole,
  ROLE_BADGE_CLASSES,
  useAuthStore,
} from '@/store/auth.store';
import { UserRole } from '@/types/his.types';

interface NavItem {
  href: string;
  labelKey:
    | 'reception'
    | 'doctor'
    | 'cls'
    | 'cashier'
    | 'optical'
    | 'pharmacy'
    | 'reports'
    | 'admin';
  group: 'clinical' | 'finance' | 'admin';
  roles: UserRole[];
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/reception',
    labelKey: 'reception',
    group: 'clinical',
    roles: ['RECEPTIONIST', 'ADMIN'],
    icon: ClipboardList,
  },
  {
    href: '/doctor',
    labelKey: 'doctor',
    group: 'clinical',
    roles: ['DOCTOR', 'ADMIN'],
    icon: Stethoscope,
  },
  {
    href: '/cls',
    labelKey: 'cls',
    group: 'clinical',
    roles: ['DOCTOR', 'ADMIN'],
    icon: FlaskConical,
  },
  {
    href: '/cashier',
    labelKey: 'cashier',
    group: 'finance',
    roles: ['CASHIER', 'ADMIN'],
    icon: Receipt,
  },
  {
    href: '/optical',
    labelKey: 'optical',
    group: 'finance',
    roles: ['CASHIER', 'DOCTOR', 'ADMIN'],
    icon: Glasses,
  },
  {
    href: '/pharmacy',
    labelKey: 'pharmacy',
    group: 'finance',
    roles: ['CASHIER', 'DOCTOR', 'ADMIN'],
    icon: Pill,
  },
  {
    href: '/reports',
    labelKey: 'reports',
    group: 'admin',
    roles: ['ADMIN', 'CASHIER', 'DOCTOR'],
    icon: LayoutDashboard,
  },
  {
    href: '/admin',
    labelKey: 'admin',
    group: 'admin',
    roles: ['ADMIN'],
    icon: Settings,
  },
];

const HIS_ROUTE_PREFIXES = NAV_ITEMS.map((item) => item.href);

function isHisRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return HIS_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

const NAV_GROUPS: Array<{
  key: NavItem['group'];
  labelKey: 'groupClinical' | 'groupFinance' | 'groupAdmin';
}> = [
  { key: 'clinical', labelKey: 'groupClinical' },
  { key: 'finance', labelKey: 'groupFinance' },
  { key: 'admin', labelKey: 'groupAdmin' },
];

interface ShellTitleState {
  routeTitles: Record<string, string>;
  setRouteTitle: (path: string, title: string) => void;
}

const useShellTitleStore = create<ShellTitleState>((set) => ({
  routeTitles: {},
  setRouteTitle: (path, title) =>
    set((state) =>
      state.routeTitles[path] === title
        ? state
        : { routeTitles: { ...state.routeTitles, [path]: title } },
    ),
}));

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PersistentAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const inHis = isHisRoute(pathname);
  const { user, hydrated, hydrate, logout } = useAuthStore();
  const { locale, t, roleLabel } = useT();
  const routeTitles = useShellTitleStore((s) => s.routeTitles);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  const todayLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'vi-VN', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return '';
    }
  }, [locale]);

  useEffect(() => {
    if (inHis && !hydrated) {
      void hydrate();
    }
  }, [inHis, hydrated, hydrate]);

  useEffect(() => {
    if (inHis && hydrated && !user) {
      router.replace('/login');
    }
  }, [inHis, hydrated, user, router]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setPendingHref(null);
  }, [pathname]);

  if (!inHis) {
    return <>{children}</>;
  }

  if (!hydrated || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F3FAFC] text-sm text-[#164E63] print:min-h-0 print:bg-white">
        <div className="flex h-16 w-20 items-center justify-center rounded-xl border border-[#DCEBF0] bg-white p-1.5 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={CLINIC_DEFAULTS.logoUrl}
            alt={CLINIC_DEFAULTS.displayName}
            className="h-full w-full animate-pulse object-contain"
          />
        </div>
        <div className="font-medium">{t.nav.verifyingSession}</div>
      </div>
    );
  }

  const userRoles = getUserRoles(user);
  const visibleNav = NAV_ITEMS.filter((item) => hasAnyRole(user, item.roles));
  const activeHref = pendingHref || pathname;
  const isNavigating = Boolean(pendingHref && pendingHref !== pathname);

  const fallbackNavItem = NAV_ITEMS.find((i) => i.href === activeHref);
  const headerTitle =
    (activeHref && routeTitles[activeHref]) ||
    (fallbackNavItem ? t.nav[fallbackNavItem.labelKey] : t.brand.title);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Clinic Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#DCEBF0] px-3.5">
        <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none">
          <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-[#DCEBF0] bg-white p-1 shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={CLINIC_DEFAULTS.logoUrl}
              alt={CLINIC_DEFAULTS.displayName}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-bold tracking-tight text-[#164E63]">
              {t.brand.title}
            </div>
            <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="truncate">{t.brand.bytBadge}</span>
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label={t.controls.closeNav}
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-[#E8F1F6] hover:text-[#164E63] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Categorized Medical Navigation */}
      <nav
        aria-label={t.brand.title}
        className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-4"
      >
        {NAV_GROUPS.map((group) => {
          const items = visibleNav.filter((i) => i.group === group.key);
          if (items.length === 0) return null;
          return (
            <div key={group.key}>
              <div className="mb-1.5 px-3 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                {t.nav[group.labelKey]}
              </div>
              <div className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeHref === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={true}
                      onMouseEnter={() => router.prefetch(item.href)}
                      onFocus={() => router.prefetch(item.href)}
                      onClick={(e) => {
                        if (
                          !e.metaKey &&
                          !e.ctrlKey &&
                          !e.shiftKey &&
                          !e.altKey &&
                          e.button === 0 &&
                          pathname !== item.href
                        ) {
                          setPendingHref(item.href);
                        }
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`group relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors duration-150 ${
                        active
                          ? 'bg-[#ECFEFF] font-semibold text-[#164E63] ring-1 ring-[#BAE6FD]/80 dark:ring-cyan-700/60'
                          : 'text-slate-600 hover:bg-[#F3FAFC] hover:text-[#164E63]'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-[#0891B2] dark:bg-cyan-400"
                        />
                      )}
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          active
                            ? 'text-[#0E7490]'
                            : 'text-slate-400 group-hover:text-[#0891B2]'
                        }`}
                      />
                      <span className="truncate">{t.nav[item.labelKey]}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Clinician Profile & Sign Out */}
      <div className="shrink-0 border-t border-[#DCEBF0] bg-[#F8FCFD] p-3.5">
        <div className="mb-2.5 flex items-start gap-2.5 rounded-xl border border-[#DCEBF0] bg-white p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ECFEFF] text-xs font-bold text-[#0E7490] ring-1 ring-[#CBE4EC] dark:ring-cyan-800/70">
            {getInitials(user.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-[#0F172A]">{user.fullName}</div>
            <div className="truncate text-[11px] text-slate-500">@{user.username}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {userRoles.map((r) => (
                <span
                  key={r}
                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${ROLE_BADGE_CLASSES[r]}`}
                >
                  <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                  {roleLabel(r)}
                </span>
              ))}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            logout();
            router.replace('/login');
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCEBF0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          {t.nav.logout}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F3FAFC] print:block print:min-h-0 print:bg-white">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] lg:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Responsive Fixed Sidebar (persists across route transitions) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 shrink-0 border-r border-[#DCEBF0] bg-white transition-transform duration-200 lg:z-30 lg:translate-x-0 lg:shadow-none print:hidden ${
          mobileMenuOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Main Clinical Workspace */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64 print:block print:pl-0">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#DCEBF0] bg-white/95 px-4 backdrop-blur-xs lg:px-6 print:hidden">
          {isNavigating && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 overflow-hidden bg-cyan-100"
            >
              <div className="h-full w-1/2 animate-pulse rounded-r-full bg-[#0891B2]" />
            </div>
          )}

          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t.controls.openNav}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DCEBF0] text-[#164E63] transition hover:bg-[#ECFEFF] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-[#164E63] sm:text-lg">
                {headerTitle}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-xs">
            {todayLabel && (
              <div className="hidden items-center gap-1.5 rounded-lg border border-[#DCEBF0] bg-[#F7FBFD] px-2.5 py-1.5 font-medium text-slate-600 xl:flex">
                <CalendarDays className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
                <span className="tabular-nums">{todayLabel}</span>
              </div>
            )}
            <div className="hidden items-center gap-1.5 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1.5 font-semibold text-emerald-800 lg:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              donthuocquocgia.vn
            </div>
            <PreferencesControls compact />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}

interface AppShellProps {
  title: string;
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}

export function AppShell({ title, allowedRoles, children }: AppShellProps) {
  const pathname = usePathname();
  const setRouteTitle = useShellTitleStore((s) => s.setRouteTitle);
  const { user, hydrated } = useAuthStore();
  const { t, roleLabel } = useT();

  useEffect(() => {
    if (pathname && title) {
      setRouteTitle(pathname, title);
    }
  }, [pathname, title, setRouteTitle]);

  if (!hydrated || !user) {
    return null;
  }

  const userRoles = getUserRoles(user);
  const isAuthorized = !allowedRoles || hasAnyRole(user, allowedRoles);

  if (!isAuthorized) {
    return (
      <div className="mx-auto mt-8 max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-200">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-base font-bold text-rose-900">{t.nav.rbacTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {t.nav.rbacDescPrefix}{' '}
          <strong className="text-[#164E63]">
            {userRoles.map((r) => roleLabel(r)).join(', ')}
          </strong>{' '}
          {t.nav.rbacDescSuffix}
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
