/**
 * Gluuu Design System Tokens (React Native CLI)
 * =============================================
 * Single source of truth. Mirrors the WEB design system exactly:
 *   apps/web/app/globals.css  (palette, themes, radius, motion)
 *   apps/web/app/page.tsx     (component specs)
 *   apps/web/components/header.tsx
 *   apps/web/components/ui/toast-provider.tsx
 * Web is READ-ONLY. Never hardcode hex / radius / spacing in components.
 *
 * Font: web uses Geist Sans (fallback -apple-system / Roboto) and Geist Mono
 * ONLY for 10-11px micro-labels, counters, prices. RN maps Sans -> system
 * font (SF Pro / Roboto, no fontFamily override) and Mono -> FONTS.mono.
 * NEVER use monospace for body text, labels, inputs or buttons.
 */

import { Platform } from "react-native";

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

  // Toast (web toast-provider): body text on charcoal card, variant drains
  toastBody: "#C9C5D4",
  toastSuccess: "#F2C14E",
  toastInfo: "#8E7D9F",
  toastError: "#F43F5E",
};

// ---------------------------------------------------------------------------
// Strict 2px radius — every surface. Exceptions mirrored from web/product:
// notification dot (circular) and bottom-bar FAB.
// ---------------------------------------------------------------------------
export const RADIUS = 2;

// ---------------------------------------------------------------------------
// Spacing — Tailwind scale used by web (px-3=12, py-2=8, p-5=20, p-6=24...)
// ---------------------------------------------------------------------------
export const SPACING = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

// ---------------------------------------------------------------------------
// Fonts — web: Geist Sans (system fallback) / Geist Mono.
// ---------------------------------------------------------------------------
export const FONTS = {
  // Sans: deliberately undefined -> iOS SF Pro / Android Roboto (web fallback stack)
  sans: undefined,
  // Mono: web uses it ONLY for micro-labels (10px), counters, prices, values.
  mono: Platform.OS === "ios" ? "Menlo" : "monospace",
};

// ---------------------------------------------------------------------------
// Typography sizes (web Tailwind: text-[10px] .. text-xl)
// ---------------------------------------------------------------------------
export const TYPOGRAPHY = {
  caption: 10, // micro-labels (mono, uppercase)
  xs: 11,      // helpers, subtitles
  sm: 12,      // text-xs — labels, badges, items
  md: 14,      // text-sm — buttons, inputs, titles
  lg: 16,      // text-base — section titles
  xl: 20,      // text-xl — prices
  xxl: 24,     // text-2xl
};

// ---------------------------------------------------------------------------
// Text styles — EXACT web specs: size / lineHeight (~1.35-1.5) / weight.
// Spread into <Text style={...}>; color is applied by components/theme.
// fontFamily is OMITTED for sans (system font) — set only for mono styles.
// ---------------------------------------------------------------------------
const lh = (size, ratio = 1.35) => Math.round(size * ratio);

export const TEXT_STYLES = {
  sectionTitle: { fontSize: TYPOGRAPHY.lg, lineHeight: lh(TYPOGRAPHY.lg, 1.5), fontWeight: "600", letterSpacing: -0.4 },
  sectionDesc: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "400" },
  groupTitle: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "700", letterSpacing: 0.6, fontFamily: FONTS.mono },
  label: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "500" },
  helper: { fontSize: TYPOGRAPHY.xs, lineHeight: lh(TYPOGRAPHY.xs), fontWeight: "400" },
  input: { fontSize: TYPOGRAPHY.md, lineHeight: lh(TYPOGRAPHY.md), fontWeight: "400" },
  button: { fontSize: TYPOGRAPHY.md, lineHeight: lh(TYPOGRAPHY.md, 1.43), fontWeight: "500" },
  buttonSemibold: { fontSize: TYPOGRAPHY.md, lineHeight: lh(TYPOGRAPHY.md, 1.43), fontWeight: "600" },
  buttonSm: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "500" },
  buttonSmSemibold: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "600" },
  badge: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "500" },
  brandTitle: { fontSize: TYPOGRAPHY.md, lineHeight: lh(TYPOGRAPHY.md, 1.43), fontWeight: "600", letterSpacing: -0.35 },
  brandSub: { fontSize: TYPOGRAPHY.xs, lineHeight: lh(TYPOGRAPHY.xs), fontWeight: "400" },
  microBadge: { fontSize: TYPOGRAPHY.caption, lineHeight: lh(TYPOGRAPHY.caption), fontWeight: "500", letterSpacing: 0.8, fontFamily: FONTS.mono },
  monoMicro: { fontSize: TYPOGRAPHY.caption, lineHeight: lh(TYPOGRAPHY.caption), fontWeight: "400", fontFamily: FONTS.mono },
  monoXs: { fontSize: TYPOGRAPHY.xs, lineHeight: lh(TYPOGRAPHY.xs), fontWeight: "400", fontFamily: FONTS.mono },
  price: { fontSize: TYPOGRAPHY.xl, lineHeight: lh(TYPOGRAPHY.xl, 1.4), fontWeight: "700", fontFamily: FONTS.mono },
  priceSuffix: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "400", fontFamily: FONTS.mono },
  modalTitle: { fontSize: TYPOGRAPHY.md, lineHeight: lh(TYPOGRAPHY.md, 1.43), fontWeight: "700" },
  modalBody: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm, 1.67), fontWeight: "400" },
  toastTitle: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "600" },
  toastBody: { fontSize: TYPOGRAPHY.xs, lineHeight: lh(TYPOGRAPHY.xs), fontWeight: "400" },
  sidebarBrand: { fontSize: TYPOGRAPHY.xs, lineHeight: lh(TYPOGRAPHY.xs), fontWeight: "700", letterSpacing: 0.8, fontFamily: FONTS.mono },
  bodySm: { fontSize: TYPOGRAPHY.sm, lineHeight: lh(TYPOGRAPHY.sm), fontWeight: "400" },
  bodyXs: { fontSize: TYPOGRAPHY.xs, lineHeight: lh(TYPOGRAPHY.xs), fontWeight: "400" },
};

// ---------------------------------------------------------------------------
// Shadows — web: shadow-xs (buttons/cards), shadow-sm (logo/thumb), shadow-2xl (modal)
// ---------------------------------------------------------------------------
export const SHADOW = {
  xs: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  sm: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  lg: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
};

// ---------------------------------------------------------------------------
// Motion — web: duration-100 press, duration-150 color, popIn 180ms,
// slideDown 200ms, toast enter 280 / exit 220. Easing cubic-bezier(.16,1,.3,1).
// ---------------------------------------------------------------------------
export const MOTION = {
  press: 100,
  color: 150,
  enter: 180,
  exit: 120,
  normal: 150,
  slow: 250,
  fast: 100,
};

export const EASING = {
  // RN Animated easing approximating cubic-bezier(0.16, 1, 0.3, 1)
  out: { useNativeDriver: true },
};