import {useEffect, useState} from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'ivmcet26_theme_pref_v1';

function resolveEffectiveDark(pref: ThemePreference): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'system' || saved === 'light' || saved === 'dark') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'dark';
  });

  const [isDark, setIsDark] = useState<boolean>(() => resolveEffectiveDark(preference));

  useEffect(() => {
    const apply = () => {
      const dark = resolveEffectiveDark(preference);
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', dark ? '#10131A' : '#FAF7F2');
      }
    };

    apply();

    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Ignore storage errors
    }

    if (preference !== 'system') return;

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => apply();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  // Pause animated gradients when browser tab is hidden
  useEffect(() => {
    const syncVisibility = () => {
      document.documentElement.dataset.tabHidden = document.hidden ? 'true' : 'false';
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  const cycleTheme = () => {
    setPreference((prev) =>
      prev === 'dark' ? 'light' : prev === 'light' ? 'system' : 'dark',
    );
  };

  return {
    preference,
    setPreference,
    cycleTheme,
    isDark,
  };
}
