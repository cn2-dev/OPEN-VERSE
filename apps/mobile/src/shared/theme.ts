/**
 * OPEN-VERSE v2.0.6 — shared theme tokens, ported from the desktop
 * `hermes-agent/apps/desktop/src/themes/presets.ts`.
 *
 * Only two themes are offered: Cosmic (default) and Slate. These are the
 * canonical OPEN-VERSE palettes; every surface on Desktop and Mobile reads
 * from the same token set so both apps look identical.
 *
 * Cosmic — deep cosmic black/navy (#05070D) + crimson (#FF3B4E) / electric-blue
 * (#38BDF8) neon glows, red→blue gradient CTAs.
 *
 * Slate — #0D1117 → #12151C, frosted rgba(255,255,255,0.06) cards,
 * rgba(255,255,255,0.12) borders, #94A3B8 secondary, #38BDF8 accents.
 */

export type ThemeName = 'cosmic' | 'slate';

export interface ThemeTokens {
  name: ThemeName;
  label: string;
  description: string;
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  muted: string;
  mutedForeground: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  accent: string;
  accentForeground: string;
  border: string;
  input: string;
  ring: string;
  destructive: string;
  destructiveForeground: string;
  sidebarBackground: string;
  sidebarBorder: string;
  userBubble: string;
  userBubbleBorder: string;
  // Ambient radial-gradient wallpaper (NativeWind inline style on root).
  ambient: string;
  // Frosted-glass card fill + border for Slate.
  glassSurface: string;
  glassBorder: string;
}

/** Cosmic: deep cosmic navy + crimson / electric-blue neon. Default. */
export const cosmicTheme: ThemeTokens = {
  name: 'cosmic',
  label: 'Cosmic',
  description: 'Deep cosmic navy with crimson red and electric blue neon',
  background: '#05070D',
  foreground: '#F3F6FF',
  card: '#0B1121',
  cardForeground: '#F3F6FF',
  muted: '#121A2E',
  mutedForeground: '#98A4C2',
  popover: '#090D18',
  popoverForeground: '#F3F6FF',
  primary: '#FF3B4E',
  primaryForeground: '#FFFFFF',
  secondary: '#1A2440',
  secondaryForeground: '#DCE6FF',
  accent: '#16233F',
  accentForeground: '#D7EEFF',
  border: '#1B2744',
  input: '#243252',
  ring: '#38BDF8',
  destructive: '#FF5B5B',
  destructiveForeground: '#FFFFFF',
  sidebarBackground: '#070B16',
  sidebarBorder: '#141E36',
  userBubble: '#101A32',
  userBubbleBorder: '#1E2E52',
  ambient:
    'radial-gradient(1100px 620px at 12% 4%, rgba(37, 99, 235, 0.24), transparent 62%), ' +
    'radial-gradient(1000px 620px at 92% 92%, rgba(255, 45, 85, 0.18), transparent 62%), ' +
    'radial-gradient(760px 480px at 50% 44%, rgba(124, 58, 237, 0.10), transparent 70%)',
  glassSurface: 'rgba(255, 255, 255, 0.04)',
  glassBorder: 'rgba(255, 255, 255, 0.08)',
};

/** Slate: dark slate glassmorphism with muted steel/teal glow and sky-blue accents. */
export const slateTheme: ThemeTokens = {
  name: 'slate',
  label: 'Slate',
  description: 'Dark slate glassmorphism with sky-blue accents',
  background: '#0D1117',
  foreground: '#F1F5F9',
  card: '#12151C',
  cardForeground: '#F1F5F9',
  muted: '#161B24',
  mutedForeground: '#94A3B8',
  popover: '#11151D',
  popoverForeground: '#F1F5F9',
  primary: '#38BDF8',
  primaryForeground: '#08121D',
  secondary: '#1B212C',
  secondaryForeground: '#E2E8F0',
  accent: '#18202C',
  accentForeground: '#BAE6FD',
  border: '#242C3A',
  input: '#2A3444',
  ring: '#38BDF8',
  destructive: '#F87171',
  destructiveForeground: '#160A0A',
  sidebarBackground: '#0B0F15',
  sidebarBorder: '#1C232E',
  userBubble: '#151B25',
  userBubbleBorder: '#253041',
  ambient:
    'radial-gradient(1000px 600px at 12% 0%, rgba(56, 189, 248, 0.12), transparent 62%), ' +
    'radial-gradient(900px 560px at 90% 100%, rgba(45, 212, 191, 0.10), transparent 62%)',
  glassSurface: 'rgba(255, 255, 255, 0.06)',
  glassBorder: 'rgba(255, 255, 255, 0.12)',
};

export const BUILTIN_THEMES: Record<ThemeName, ThemeTokens> = {
  cosmic: cosmicTheme,
  slate: slateTheme,
};

export const BUILTIN_THEME_LIST = Object.values(BUILTIN_THEMES);

/** Default theme when nothing is persisted. */
export const DEFAULT_THEME_NAME: ThemeName = 'cosmic';

/** Only Cosmic and Slate belong to OPEN-VERSE. */
export function isBuiltinTheme(name: string): name is ThemeName {
  return name === 'cosmic' || name === 'slate';
}

export function resolveThemeName(name: string | null): ThemeName {
  if (name === null || !isBuiltinTheme(name)) return DEFAULT_THEME_NAME;
  return name;
}
