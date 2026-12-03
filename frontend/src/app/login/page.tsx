'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Lock,
  Receipt,
  ShieldCheck,
  Stethoscope,
  User,
} from 'lucide-react';
import { PreferencesControls } from '@/components/ui/PreferencesControls';
import { apiClient } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { getDefaultRouteForUser, useAuthStore } from '@/store/auth.store';
import { AuthUser } from '@/types/his.types';

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const { t } = useT();

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('HisClinic@123');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const demoAccounts = [
    {
      label: t.login.demoAdmin,
      username: 'admin',
      desc: t.login.demoAdminDesc,
      icon: ShieldCheck,
    },
    {
      label: t.login.demoReception,
      username: 'reception01',
      desc: t.login.demoReceptionDesc,
      icon: ClipboardList,
    },
    {
      label: t.login.demoDoctor,
      username: 'bs.quan',
      desc: t.login.demoDoctorDesc,
      icon: Stethoscope,
    },
    {
      label: t.login.demoCashier,
      username: 'cashier01',
      desc: t.login.demoCashierDesc,
      icon: Receipt,
    },
  ];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { data } = await apiClient.post<{ accessToken: string; user: AuthUser }>(
        '/auth/login',
        { username, password },
      );
      setSession(data.accessToken, data.user);
      router.replace(getDefaultRouteForUser(data.user));
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
          ?.message || t.login.errorFallback;
      setError(Array.isArray(message) ? message.join(', ') : message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F3FAFC] px-4 py-8">
      <div className="mb-4 flex w-full max-w-4xl justify-end">
        <PreferencesControls />
      </div>

      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#CBE4EC] bg-white shadow-sm lg:grid-cols-12">
        {/* Left Clinical Identity Panel */}
        <div className="relative flex flex-col justify-between bg-[#164E63] p-8 text-white lg:col-span-5 dark:bg-[#0D2E3D]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-10"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, #ECFEFF 1px, transparent 0)',
              backgroundSize: '20px 20px',
            }}
          />

          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-cyan-100 ring-1 ring-white/15">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              {t.login.badge}
            </div>

            <div className="mt-6 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0891B2] text-white shadow-sm ring-1 ring-white/20">
                <Activity className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white">{t.brand.title}</h1>
                <p className="text-xs text-cyan-100/90">{t.brand.subtitle}</p>
              </div>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-cyan-50/90">{t.login.panelDesc}</p>

            <ul className="mt-7 space-y-3 text-xs text-cyan-50/95">
              <li className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span>{t.login.bullet1}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span>{t.login.bullet2}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span>{t.login.bullet3}</span>
              </li>
            </ul>
          </div>

          <div className="relative mt-8 border-t border-white/15 pt-4 text-[11px] text-cyan-100/80">
            {t.login.footerNote}
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="p-7 sm:p-9 lg:col-span-7">
          <div>
            <h2 className="text-xl font-bold text-[#164E63]">{t.login.formTitle}</h2>
            <p className="mt-1 text-xs text-slate-600">{t.login.formSubtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block text-xs font-semibold text-[#164E63]"
              >
                {t.login.usernameLabel}
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-2.5 pr-3 pl-9.5 text-sm text-slate-900 placeholder:text-slate-400"
                  placeholder={t.login.usernamePlaceholder}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold text-[#164E63]"
              >
                {t.login.passwordLabel}
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#CBE4EC] bg-[#FBFDFE] py-2.5 pr-10 pl-9.5 text-sm text-slate-900 placeholder:text-slate-400"
                  placeholder={t.login.passwordPlaceholder}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-[#164E63]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0E7490] py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#155E75] disabled:opacity-60"
            >
              <span>{loading ? t.login.submitLoading : t.login.submitIdle}</span>
              {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </form>

          <div className="mt-6 border-t border-[#E2EEF2] pt-5">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[#164E63]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
                {t.login.quickRoleTitle}
              </span>
              <span className="font-mono text-[11px] text-slate-500">HisClinic@123</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {demoAccounts.map((acc) => {
                const Icon = acc.icon;
                const active = username === acc.username;
                return (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword('HisClinic@123');
                    }}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? 'border-[#0891B2] bg-[#ECFEFF]/80 ring-1 ring-[#0891B2]/20'
                        : 'border-[#DCEBF0] bg-[#FBFDFE] hover:border-[#0891B2]/60 hover:bg-[#F3FAFC]'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        active ? 'bg-[#0E7490] text-white' : 'bg-[#E8F1F6] text-[#0E7490]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#0F172A]">{acc.label}</div>
                      <div className="truncate text-[11px] text-slate-500">{acc.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
