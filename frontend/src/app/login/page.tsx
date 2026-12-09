'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  Phone,
  User,
} from 'lucide-react';
import { PreferencesControls } from '@/components/ui/PreferencesControls';
import { apiClient } from '@/lib/api';
import { CLINIC_DEFAULTS } from '@/lib/clinic-defaults';
import { useT } from '@/lib/i18n';
import { getDefaultRouteForUser, useAuthStore } from '@/store/auth.store';
import { AuthUser } from '@/types/his.types';

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const { t } = useT();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

            <div className="mt-5 flex items-center gap-3.5">
              <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-white/25">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CLINIC_DEFAULTS.logoUrl}
                  alt={CLINIC_DEFAULTS.displayName}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold leading-snug tracking-tight text-white">
                  {CLINIC_DEFAULTS.name}
                </h1>
                <p className="mt-0.5 text-xs text-cyan-100/90">{t.brand.subtitle}</p>
              </div>
            </div>

            <div className="mt-5 space-y-2 rounded-xl bg-white/10 p-3.5 text-xs text-cyan-50 ring-1 ring-white/15">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-200" aria-hidden="true" />
                <span>{CLINIC_DEFAULTS.address}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-cyan-200" aria-hidden="true" />
                <span className="font-semibold">{CLINIC_DEFAULTS.phone}</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-200" aria-hidden="true" />
                <div>
                  <div>{CLINIC_DEFAULTS.workingHoursWeekday}</div>
                  <div className="text-cyan-100/80">{CLINIC_DEFAULTS.workingHoursHoliday}</div>
                </div>
              </div>
            </div>

            <ul className="mt-6 space-y-2.5 text-xs text-cyan-50/95">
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
        <div className="flex flex-col justify-center p-7 sm:p-9 lg:col-span-7">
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
        </div>
      </div>
    </div>
  );
}
