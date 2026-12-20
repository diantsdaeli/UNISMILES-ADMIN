import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { setTheme, useTheme } from '../lib/theme';

export const ThemeToggle: React.FC = () => {
  const dark = useTheme() === 'dark';
  const label = dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className="w-10 h-10 grid place-items-center rounded-full border border-line bg-card text-foreground hover:bg-baby/50 transition-colors cursor-pointer"
    >
      {dark ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
    </button>
  );
};
