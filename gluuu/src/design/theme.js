/**
 * Gluuu Design System Theme (React Native CLI)
 * ============================================
 * Resolves semantic color aliases to light or dark values based on the
 * active theme. Components consume these via useTheme() or direct import.
 */

import { COLORS } from "./tokens";

export const lightTheme = {
  bgPage: COLORS.bgPageLight,
  bgSurface: COLORS.bgSurfaceLight,
  bgElevated: COLORS.bgElevatedLight,
  textMain: COLORS.textMainLight,
  textMuted: COLORS.textMutedLight,
  textFaint: COLORS.textFaintLight,
  borderSubtle: COLORS.borderSubtleLight,
  borderStrong: COLORS.borderStrongLight,
  dustyPurpleSubtle: COLORS.dustyPurpleSubtle,
  charcoalSubtle: COLORS.charcoalSubtle,
  goldSubtle: COLORS.goldSubtle,
  brand: COLORS.dustyPurple,
  brandLight: COLORS.dustyPurpleLight,
  brandDark: COLORS.dustyPurpleDark,
  charcoal: COLORS.charcoal,
  charcoalLight: COLORS.charcoalLight,
  gold: COLORS.gold,
  goldHover: COLORS.goldHover,
  goldDark: COLORS.goldDark,
};

export const darkTheme = {
  bgPage: COLORS.bgPageDark,
  bgSurface: COLORS.bgSurfaceDark,
  bgElevated: COLORS.bgElevatedDark,
  textMain: COLORS.textMainDark,
  textMuted: COLORS.textMutedDark,
  textFaint: COLORS.textFaintDark,
  borderSubtle: COLORS.borderSubtleDark,
  borderStrong: COLORS.borderStrongDark,
  dustyPurpleSubtle: COLORS.dustyPurpleSubtleDark,
  charcoalSubtle: COLORS.charcoalSubtleDark,
  goldSubtle: COLORS.goldSubtleDark,
  brand: COLORS.dustyPurple,
  brandLight: COLORS.dustyPurpleLight,
  brandDark: COLORS.dustyPurpleDark,
  charcoal: COLORS.charcoal,
  charcoalLight: COLORS.charcoalLight,
  gold: COLORS.gold,
  goldHover: COLORS.goldHover,
  goldDark: COLORS.goldDark,
};

export const themes = {
  light: lightTheme,
  dark: darkTheme,
};

export default themes;