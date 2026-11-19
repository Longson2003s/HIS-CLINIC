'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Pill,
  Receipt,
  Settings,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import {
  getUserRoles,
  hasAnyRole,
  ROLE_BADGE_CLASSES,
  ROLE_LABELS,
  useAuthStore,
} from '@/store/auth.store';
import { UserRole } from '@/types/his.types';

interface NavItem {
  href: string;
  label: string;
  roles: UserRole[];
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/reports',
    label: 'Dashboard & Báo cáo',
    roles: ['ADMIN', 'CASHIER', 'DOCTOR'],
    icon: LayoutDashboard,
  },
  {
    href: '/reception',
    label: 'Tiếp nhận & Hàng đợi',
    roles: ['RECEPTIONIST', 'ADMIN'],
    icon: ClipboardList,
  },
  {
    href: '/doctor',
    label: 'Bàn khám Bác sĩ',
    roles: ['DOCTOR', 'ADMIN'],
    icon: Stethoscope,
  },
  {
    href: '/cls',
    label: 'Cận lâm sàng (CLS)',
    roles: ['DOCTOR', 'ADMIN'],
    icon: FlaskConical,
  },
  {
    href: '/cashier',
    label: 'Thu ngân / Viện phí',
    roles: ['CASHIER', 'ADMIN'],
    icon: Receipt,
  },
  {
    href: '/pharmacy',
    label: 'Nhà thuốc & Bán lẻ',
    roles: ['CASHIER', 'DOCTOR', 'ADMIN'],
    icon: Pill,
  },
  {
    href: '/admin',
    label: 'Quản trị & Danh mục',
    roles: ['ADMIN'],
    icon: Settings,
  },
];

interface AppShellProps {
  title: string;
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}

export function AppShell({ title, allowedRoles, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, hydrated, hydrate, logout } = useAuthStore();

  useEffect(() => {
    if (!hydrated) {
      void hydrate();
    }
  }, [hydrated, hydrate]);

  useEffect(() => {
    if (hydrated && !user) {
      router.replace('/login');
    }
  }, [hydrated, user, router]);

  if (!hydrated || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  const userRoles = getUserRoles(user);
  const isAuthorized = !allowedRoles || hasAnyRole(user, allowedRoles);
  const visibleNav = NAV_ITEMS.filter((item) => hasAnyRole(user, item.roles));

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">HIS Phòng Khám</div>
            <div className="text-[11px] font-medium text-teal-700">donthuocquocgia.vn</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 rounded-lg bg-slate-50 p-3">
            <div className="text-xs font-semibold text-slate-900">{user.fullName}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {userRoles.map((r) => (
                <span
                  key={r}
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ROLE_BADGE_CLASSES[r]}`}
                >
                  <ShieldCheck className="h-3 w-3" />
                  {ROLE_LABELS[r]}
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace('/login');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
          <h1 className="text-lg font-bold text-slate-900">{title}</h1>
          <div className="text-xs text-slate-500">
            Tài khoản: <span className="font-semibold text-slate-700">{user.username}</span>
          </div>
        </header>

        <main className="flex-1 p-6">
          {isAuthorized ? (
            children
          ) : (
            <div className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
              <h2 className="text-base font-bold text-rose-800">Không có quyền truy cập (RBAC)</h2>
              <p className="mt-2 text-sm text-rose-700">
                Vai trò <strong>{userRoles.map((r) => ROLE_LABELS[r]).join(', ')}</strong> không
                được phép truy cập phân hệ này.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
