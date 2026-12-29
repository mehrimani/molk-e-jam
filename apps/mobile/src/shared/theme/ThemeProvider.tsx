import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { getTheme, type ThemeId, type ThemePalette } from '@molk/theme';
import { resolveFontFamily, type FontWeightToken, type VazirmatnFontFamily } from './fonts';

interface ThemeContextValue {
  themeId: ThemeId;
  palette: ThemePalette;
  fontsLoaded: boolean;
  fontFamily: (weight?: FontWeightToken) => VazirmatnFontFamily | undefined;
  setThemeId: (next: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  initialThemeId?: ThemeId;
  fontsLoaded?: boolean;
  children: React.ReactNode;
}

export function ThemeProvider({
  initialThemeId = 'lapis',
  fontsLoaded = false,
  children
}: ThemeProviderProps) {
  const [themeId, setThemeId] = useState<ThemeId>(initialThemeId);

  const fontFamily = useCallback(
    (weight?: FontWeightToken) => resolveFontFamily(weight, fontsLoaded),
    [fontsLoaded]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      palette: getTheme(themeId),
      fontsLoaded,
      fontFamily,
      setThemeId
    }),
    [themeId, fontsLoaded, fontFamily]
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
