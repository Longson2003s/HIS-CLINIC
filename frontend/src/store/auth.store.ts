'use client';

import { create } from 'zustand';
import { AuthUser, UserRole } from '@/types/his.types';
import { apiClient } from '@/lib/api';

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

export const ROLE_LABELS: Record<UserRole, string> = {
  RECEPTIONIST: 'Lễ tân / Tiếp nhận',
  DOCTOR: 'Bác sĩ khám bệnh',
  CASHIER: 'Thu ngân / Nhà thuốc',
  ADMIN: 'Quản trị viên (ADMIN)',
};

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
