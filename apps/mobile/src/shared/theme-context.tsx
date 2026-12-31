/**
 * OPEN-VERSE v2.0.6 — theme name (Cosmic / Slate) persisted in AsyncStorage,
 * exposed through React context so every screen reads the same palette.
 *
 * Mirrors the desktop `ThemeProvider` contract (cosmic = default, slate =
 * dark glassmorphism) without any Electron/DOM imports so it runs identically
 * on Android and iOS.
 */

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ThemeName } from '@/shared/theme';
import { DEFAULT_THEME_NAME, resolveThemeName } from '@/shared/theme';

const THEME_KEY = 'openverse-mobile-theme-v1';

interface ThemeContextValue {
  themeName: ThemeName;
  setTheme: (name: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeName: DEFAULT_THEME_NAME,
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeName, setThemeNameState] = useState<ThemeName>(DEFAULT_THEME_NAME);

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY).then(value => {
      const parsed = value ?? null;
      setThemeNameState(resolveThemeName(parsed));
    });
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(THEME_KEY, themeName);
  }, [themeName]);

  const setTheme = useCallback((name: ThemeName) => {
    setThemeNameState(name);
  }, []);

  return (
    <ThemeContext.Provider value={{ themeName, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeName(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    // Used outside a provider (e.g. in a test): fall back to the default.
    return { themeName: DEFAULT_THEME_NAME, setTheme: () => {} };
  }
  return ctx;
}

export default ThemeContext;
