'use client';

import { Globe, Moon, Sun } from 'lucide-react';
import { usePreferencesStore } from '@/store/preferences.store';
import { useT } from '@/lib/i18n';

interface PreferencesControlsProps {
  compact?: boolean;
}

export function PreferencesControls({ compact = false }: PreferencesControlsProps) {
  const { theme, toggleTheme, locale, setLocale } = usePreferencesStore();
  const { t } = useT();
  const isDark = theme === 'dark';

  return (
    <div className="inline-flex items-center gap-1.5">
      {/* Language Switcher: VI / EN */}
      <div
        role="group"
        aria-label={t.controls.language}
        className="inline-flex items-center rounded-lg border border-[#DCEBF0] bg-[#F7FBFD] p-0.5 text-[11px] font-bold dark:border-[#243B4E] dark:bg-[#132230]"
      >
        <Globe
          className="mx-1.5 hidden h-3.5 w-3.5 text-[#0891B2] sm:block dark:text-cyan-400"
          aria-hidden="true"
        />
        <button
          type="button"
          onClick={() => setLocale('vi')}
          aria-pressed={locale === 'vi'}
          className={`rounded-md px-2 py-1 transition-colors ${
            locale === 'vi'
              ? 'bg-[#0E7490] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#164E63] dark:text-slate-300 dark:hover:text-cyan-200'
          }`}
        >
          VI
        </button>
        <button
          type="button"
          onClick={() => setLocale('en')}
          aria-pressed={locale === 'en'}
          className={`rounded-md px-2 py-1 transition-colors ${
            locale === 'en'
              ? 'bg-[#0E7490] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#164E63] dark:text-slate-300 dark:hover:text-cyan-200'
          }`}
        >
          EN
        </button>
      </div>

      {/* Light / Dark Mode Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? t.controls.switchToLight : t.controls.switchToDark}
        aria-label={isDark ? t.controls.switchToLight : t.controls.switchToDark}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DCEBF0] bg-[#F7FBFD] px-2.5 text-xs font-semibold text-[#164E63] transition-colors hover:border-[#0891B2] hover:bg-[#ECFEFF] dark:border-[#243B4E] dark:bg-[#132230] dark:text-cyan-200 dark:hover:border-cyan-500/60 dark:hover:bg-[#1A3142]"
      >
        {isDark ? (
          <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="h-3.5 w-3.5 text-[#0E7490]" aria-hidden="true" />
        )}
        {!compact && (
          <span className="hidden md:inline">
            {isDark ? t.controls.darkMode : t.controls.lightMode}
          </span>
        )}
      </button>
    </div>
  );
}
