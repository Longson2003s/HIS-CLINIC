'use client';

import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark';
export type Locale = 'vi' | 'en';

const THEME_STORAGE_KEY = 'his_theme';
const LOCALE_STORAGE_KEY = 'his_locale';

interface PreferencesState {
  theme: ThemeMode;
  locale: Locale;
  hydrated: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  hydratePreferences: () => void;
}

function applyThemeToDom(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}

function applyLocaleToDom(locale: Locale) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  theme: 'light',
  locale: 'vi',
  hydrated: false,

  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
    applyThemeToDom(theme);
    set({ theme, hydrated: true });
  },

  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  setLocale: (locale) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    }
    applyLocaleToDom(locale);
    set({ locale, hydrated: true });
  },

  toggleLocale: () => {
    const next: Locale = get().locale === 'vi' ? 'en' : 'vi';
    get().setLocale(next);
  },

  hydratePreferences: () => {
    if (typeof window === 'undefined') return;

    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    let resolvedTheme: ThemeMode = 'light';
    if (savedTheme === 'dark' || savedTheme === 'light') {
      resolvedTheme = savedTheme;
    } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      resolvedTheme = 'dark';
    }

    const savedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
    const resolvedLocale: Locale = savedLocale === 'en' ? 'en' : 'vi';

    applyThemeToDom(resolvedTheme);
    applyLocaleToDom(resolvedLocale);
    set({ theme: resolvedTheme, locale: resolvedLocale, hydrated: true });
  },
}));
