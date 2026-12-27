import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light';
export type AccentColor = 'indigo' | 'ocean' | 'emerald' | 'rose' | 'amber';

export interface AccentOption {
  id: AccentColor;
  label: string;
  swatch: string;
}

export const ACCENT_OPTIONS: AccentOption[] = [
  { id: 'indigo', label: 'Indigo', swatch: 'linear-gradient(135deg, #6366f1, #8b5cf6)' },
  { id: 'ocean', label: 'Ocean', swatch: 'linear-gradient(135deg, #0ea5e9, #2563eb)' },
  { id: 'emerald', label: 'Emerald', swatch: 'linear-gradient(135deg, #10b981, #0d9488)' },
  { id: 'rose', label: 'Rose', swatch: 'linear-gradient(135deg, #f43f5e, #ec4899)' },
  { id: 'amber', label: 'Amber', swatch: 'linear-gradient(135deg, #f59e0b, #ea580c)' },
];

const VALID_ACCENTS = new Set<AccentColor>(['indigo', 'ocean', 'emerald', 'rose', 'amber']);

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
  accent: AccentColor;
  setAccent: (a: AccentColor) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = localStorage.getItem('studymate_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [accent, setAccentState] = useState<AccentColor>(() => {
    const saved = localStorage.getItem('studymate_accent') as AccentColor | null;
    return saved && VALID_ACCENTS.has(saved) ? saved : 'indigo';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    localStorage.setItem('studymate_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
    localStorage.setItem('studymate_accent', accent);
  }, [accent]);

  const toggleTheme = () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  const setTheme = (t: Theme) => setThemeState(t);
  const setAccent = (a: AccentColor) => setAccentState(a);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, accent, setAccent }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
