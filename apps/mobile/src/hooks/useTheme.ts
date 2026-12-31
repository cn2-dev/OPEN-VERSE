import { useTheme as usePaperTheme, MD3Theme } from 'react-native-paper';
import uiStore from '@/store/UIStore';
import { Theme } from '@/utils/types';
import { darkTheme, lightTheme } from '@/utils/theme';
import { useThemeName } from '@/shared/theme-context';
import type { ThemeTokens } from '@/shared/theme';
import { BUILTIN_THEMES } from '@/shared/theme';

/**
 * OPEN-VERSE v2.0.6 theme: merges the Paper MD3 theme with the dark/light
 * base, then applies the Cosmic or Slate palette on top so both Desktop and
 * Mobile render the identical brand colors.
 *
 * Cosmic (#05070D bg, #FF3B4E crimson primary, #38BDF8 ring blue) and Slate
 * (#0D1117 bg, #38BDF8 sky-blue primary, frosted glass) are the only two
 * themes offered, matching the desktop `ThemeProvider` filter.
 */
export default function useTheme(): Theme {
  const paperTheme = usePaperTheme<MD3Theme>();
  const theme = uiStore.colorScheme === 'dark' ? darkTheme : lightTheme;
  const { themeName } = useThemeName();
  const tokens: ThemeTokens = BUILTIN_THEMES[themeName];

  return {
    ...paperTheme,
    ...theme,
    colors: {
      ...theme.colors,
      ...tokens,
      // Keep MD3 semantic keys usable by Paper components while branding them.
      background: tokens.background,
      surface: tokens.card,
      onBackground: tokens.foreground,
      onSurface: tokens.cardForeground,
      primary: tokens.primary,
      onPrimary: tokens.primaryForeground,
      secondary: tokens.secondary,
      onSecondary: tokens.secondaryForeground,
      border: tokens.border,
    },
  } as Theme;
}
