import React, { createContext, useContext, useMemo, useState } from 'react';
import { getTheme, type ThemeId, type ThemePalette } from '@molk/theme';

interface ThemeContextValue {
  themeId: ThemeId;
  palette: ThemePalette;
  setThemeId: (next: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  initialThemeId?: ThemeId;
  children: React.ReactNode;
}

export function ThemeProvider({ initialThemeId = 'lapis', children }: ThemeProviderProps) {
  const [themeId, setThemeId] = useState<ThemeId>(initialThemeId);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      palette: getTheme(themeId),
      setThemeId
    }),
    [themeId]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside ThemeProvider');
  }
  return ctx;
}
