import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';

const KEY = 'unismiles-theme';
const listeners = new Set<() => void>();

// index.html sudah memasang atribut ini sebelum halaman tampil, jadi warnanya tidak berkedip
const current = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* penyimpanan browser diblokir: pilihan berlaku sampai halaman ditutup */
  }
  listeners.forEach(notify => notify());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    notify => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    current,
    () => 'dark'
  );
}
