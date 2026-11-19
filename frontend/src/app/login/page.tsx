'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, Lock, ShieldCheck, User } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { getDefaultRouteForRole, useAuthStore } from '@/store/auth.store';
import { AuthUser } from '@/types/his.types';

const DEMO_ACCOUNTS = [
  { label: 'ADMIN', username: 'admin', desc: 'Cấu hình & Danh mục' },
  { label: 'Lễ tân', username: 'reception01', desc: 'Tiếp nhận & Hàng đợi' },
  { label: 'Bác sĩ', username: 'bs.quan', desc: 'Khám & Kê đơn' },
  { label: 'Thu ngân', username: 'cashier01', desc: 'Viện phí & Nhà thuốc' },
];

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('HisClinic@123');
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
      router.replace(getDefaultRouteForRole(data.user.role));
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
          ?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra tài khoản hoặc kết nối server.';
      setError(Array.isArray(message) ? message.join(', ') : message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-slate-50 to-cyan-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">HIS Phòng Khám Ngoại Trú</h1>
            <p className="text-xs text-slate-500">
              Đăng nhập phân quyền RBAC • Liên thông donthuocquocgia.vn
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Tên đăng nhập
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                placeholder="Nhập tên đăng nhập"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mật khẩu</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                placeholder="••••••••"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-teal-600 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
          >
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập hệ thống'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
            Tài khoản mẫu (mật khẩu: HisClinic@123)
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                onClick={() => {
                  setUsername(acc.username);
                  setPassword('HisClinic@123');
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-left transition hover:border-teal-400 hover:bg-teal-50/50"
              >
                <div className="text-xs font-bold text-slate-800">{acc.label}</div>
                <div className="text-[11px] text-slate-500">{acc.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
