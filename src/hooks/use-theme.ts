'use client';

import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'kashef-theme';

/**
 * The initial theme is applied before paint by the inline script in app/layout.tsx;
 * this hook only reads the current state and handles toggling.
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  }, []);

  const applyTheme = (next: Theme) => {
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable (private mode); the toggle still works for this page view.
    }
  };

  return { theme, setTheme: applyTheme, toggle: () => applyTheme(theme === 'dark' ? 'light' : 'dark') };
}
