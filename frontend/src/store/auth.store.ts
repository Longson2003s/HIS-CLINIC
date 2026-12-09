'use client';

import { create } from 'zustand';
import { AuthUser, UserRole } from '@/types/his.types';
import { apiClient } from '@/lib/api';
import { invalidateCache } from '@/lib/client-cache';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  hydrated: boolean;
  setSession: (token: string, user: AuthUser) => void;
  logout: () => void;
  hydrate: () => Promise<void>;
}

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'RECEPTIONIST':
      return '/reception';
    case 'DOCTOR':
      return '/doctor';
    case 'CASHIER':
      return '/cashier';
    case 'ADMIN':
      return '/admin';
    default:
      return '/login';
  }
}

export function getUserRoles(user: AuthUser | null | undefined): UserRole[] {
  if (!user) return [];
  if (Array.isArray(user.roles) && user.roles.length > 0) {
    return Array.from(new Set(user.roles));
  }
  return user.role ? [user.role] : [];
}

export function hasRole(user: AuthUser | null | undefined, role: UserRole): boolean {
  return getUserRoles(user).includes(role);
}

export function hasAnyRole(user: AuthUser | null | undefined, allowedRoles: UserRole[]): boolean {
  const roles = getUserRoles(user);
  return allowedRoles.some((r) => roles.includes(r));
}

export function getDefaultRouteForUser(user: AuthUser): string {
  const roles = getUserRoles(user);
  if (roles.includes('ADMIN')) return '/admin';
  if (roles.includes('DOCTOR')) return '/doctor';
  if (roles.includes('CASHIER')) return '/cashier';
  if (roles.includes('RECEPTIONIST')) return '/reception';
  return getDefaultRouteForRole(user.role);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  RECEPTIONIST: 'Lễ tân / Tiếp nhận',
  DOCTOR: 'Bác sĩ khám bệnh',
  CASHIER: 'Thu ngân / Nhà thuốc',
  ADMIN: 'Quản trị viên (ADMIN)',
};

export const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  RECEPTIONIST: 'bg-sky-50 text-sky-800 border-sky-200',
  DOCTOR: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  CASHIER: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  ADMIN: 'bg-slate-100 text-[#164E63] border-[#CBE4EC]',
};

export const ALL_USER_ROLES: Array<{
  value: UserRole;
  code: string;
  label: string;
  description: string;
}> = [
  {
    value: 'RECEPTIONIST',
    code: 'RECEPTIONIST',
    label: 'Lễ tân / Tiếp nhận',
    description: 'Tiếp nhận bệnh nhân, tạo lượt khám & quản lý hàng đợi',
  },
  {
    value: 'DOCTOR',
    code: 'DOCTOR',
    label: 'Bác sĩ khám & kê đơn',
    description: 'Khám lâm sàng, chỉ định & trả kết quả CLS, kê đơn thuốc QG, xem nhà thuốc',
  },
  {
    value: 'CASHIER',
    code: 'CASHIER',
    label: 'Thu ngân / Nhà thuốc',
    description: 'Thu viện phí, in phiếu thu, bán lẻ nhà thuốc & xem báo cáo doanh thu',
  },
  {
    value: 'ADMIN',
    code: 'ADMIN',
    label: 'Quản trị hệ thống (ADMIN)',
    description: 'Toàn quyền cấu hình CSKCB, danh mục, phân quyền RBAC & báo cáo tổng hợp',
  },
];

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  hydrated: false,

  setSession: (token, user) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('his_access_token', token);
      localStorage.setItem('his_user', JSON.stringify(user));
    }
    set({ token, user, hydrated: true });
  },

  logout: () => {
    invalidateCache();
    if (typeof window !== 'undefined') {
      localStorage.removeItem('his_access_token');
      localStorage.removeItem('his_user');
    }
    set({ token: null, user: null, hydrated: true });
  },

  hydrate: async () => {
    if (typeof window === 'undefined') return;
    const savedToken = localStorage.getItem('his_access_token');
    const savedUser = localStorage.getItem('his_user');

    if (!savedToken) {
      set({ token: null, user: null, hydrated: true });
      return;
    }

    if (savedUser) {
      try {
        set({ token: savedToken, user: JSON.parse(savedUser) as AuthUser, hydrated: true });
      } catch {
        // Fallback to /auth/me below
      }
    }

    try {
      const { data } = await apiClient.get<AuthUser>('/auth/me');
      localStorage.setItem('his_user', JSON.stringify(data));
      set({ token: savedToken, user: data, hydrated: true });
    } catch {
      localStorage.removeItem('his_access_token');
      localStorage.removeItem('his_user');
      set({ token: null, user: null, hydrated: true });
    }
  },
}));
