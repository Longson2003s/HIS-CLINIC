'use client';

import { useEffect } from 'react';
import { usePreferencesStore } from '@/store/preferences.store';

export function PreferencesHydrator() {
  const hydratePreferences = usePreferencesStore((s) => s.hydratePreferences);

  useEffect(() => {
    hydratePreferences();
  }, [hydratePreferences]);

  return null;
}
