import { useEffect, useState } from 'react';
import { setAppleBarStyle } from './apple';

export type Theme = 'dark' | 'light';

/** Gleicher Schlüssel wie in index.html. Dunkel ist Standard. */
const THEME_KEY = 'keller_theme_v1';
const PAGE_COLOR: Record<Theme, string> = { dark: '#232426', light: '#f5f4f0' };

export function getSavedTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyTheme(theme: Theme) {
  if (theme === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_COLOR[theme]);
  setAppleBarStyle(theme);
}

/** Gilt nur für dieses Gerät und bleibt auch nach dem Abmelden gespeichert. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(getSavedTheme);

  useEffect(() => applyTheme(theme), [theme]);

  function toggle() {
    const next: Theme = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Browser-Speicher gesperrt oder voll: ohne ihn weiterarbeiten.
    }
  }

  return [theme, toggle];
}
