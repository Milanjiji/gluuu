/**
 * Gluuu Design System Tokens (React Native CLI)
 * =============================================
 * Single source of truth for all design values used across the app.
 * Derived from the web design system at apps/web/app/page.tsx and
 * apps/web/app/globals.css.
 *
 * Any AI agent working on this app MUST import from this file and
 * must NOT hardcode colors, border-radius, or spacing values.
 *
 * Rules:
 * - Border radius is strictly 2px on every surface (buttons, cards, inputs, badges, dropdowns).
 * - Palette: Dusty Purple (#6B5B7B), Charcoal (#28282E), Gold (#F2C14E).
 * - Light and dark themes are both supported.
 */

// ---------------------------------------------------------------------------
// Brand palette (exact hex values from web globals.css)
// ---------------------------------------------------------------------------
export const COLORS = {
  // Dusty Purple
  dustyPurple: "#6B5B7B",
  dustyPurpleLight: "#8E7D9F",
  dustyPurpleDark: "#4D3F5C",
  dustyPurpleSubtle: "#F4F0F7",

  // Charcoal
  charcoal: "#28282E",
  charcoalLight: "#3D3D47",
  charcoalDark: "#1A1A1E",
  charcoalSubtle: "#F0EFF2",

  // Gold
  gold: "#F2C14E",
  goldHover: "#DFAC37",
  goldDark: "#B8891B",
  goldSubtle: "#FEF9EC",

  // Semantic light theme
  bgPageLight: "#F8F7F9",
  bgSurfaceLight: "#FFFFFF",
  bgElevatedLight: "#F3F1F6",
  textMainLight: "#28282E",
  textMutedLight: "#6C6877",
  textFaintLight: "#9B97A6",
  borderSubtleLight: "#E3E0E8",
  borderStrongLight: "#CEC9D5",

  // Semantic dark theme
  bgPageDark: "#19181D",
  bgSurfaceDark: "#222127",
  bgElevatedDark: "#2B2A33",
  textMainDark: "#F4F3F7",
  textMutedDark: "#B2ADC0",
  textFaintDark: "#7A7587",
  borderSubtleDark: "#373440",
  borderStrongDark: "#4B4756",

  // Semantic (theme-agnostic aliases resolved by theme layer)
  dustyPurpleSubtleDark: "#2C2535",
  charcoalSubtleDark: "#2A2930",
  goldSubtleDark: "#332B18",
};

// ---------------------------------------------------------------------------
// Strict 2px border radius (applied to ALL surfaces)
// ---------------------------------------------------------------------------
export const RADIUS = 2;

// ---------------------------------------------------------------------------
// Spacing scale
// ---------------------------------------------------------------------------
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};

// ---------------------------------------------------------------------------
// Typography scale
// ---------------------------------------------------------------------------
export const TYPOGRAPHY = {
  caption: 10,
  xs: 11,
  sm: 12,
  md: 14,
  lg: 16,
  xl: 18,
  xxl: 24,
};

// ---------------------------------------------------------------------------
// Shadow elevation (crisp, subtle)
// ---------------------------------------------------------------------------
export const SHADOW = {
  xs: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  sm: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  lg: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
};

// ---------------------------------------------------------------------------
// Animation durations (from DESIGN.md UX motion principles)
// ---------------------------------------------------------------------------
export const MOTION = {
  fast: 100,      // hover / press
  normal: 150,    // most UI transitions
  slow: 250,      // panels / full-screen
  exit: 100,      // closing (faster than opening)
};