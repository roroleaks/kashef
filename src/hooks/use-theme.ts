'use client';

import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'kashef-theme';

/**
 * Inline script run in <head> before first paint, so dark-mode users never see a light flash.
 * Kept as a string because it must execute before React hydrates.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}if(t==='dark')document.documentElement.classList.add('dark')}catch(e){}})();`;

function readStoredTheme(): Theme | null {
  try {
    const v = window.localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null; // storage disabled (private mode, blocked cookies)
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    // The init script has already applied the class; just sync React state with it
    const initial: Theme =
      readStoredTheme() ??
      (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    setTheme(initial);
  }, []);

  const applyTheme = (next: Theme) => {
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore: theme still applies for this page view
    }
  };

  return {
    theme,
    setTheme: applyTheme,
    toggle: () => applyTheme(theme === 'dark' ? 'light' : 'dark'),
  };
}
