# Gluuu React Native CLI — Design System Reference

This file documents the design system for the React Native CLI app at
`/Volumes/Personal/gluuu/gluuu`. It is the **single source of truth** for
any AI agent or developer working on this app.

## Project Scope

- **Target:** React Native CLI (not Expo, not managed workflow).
- **Location:** `/Volumes/Personal/gluuu/gluuu`
- **Entry point:** `index.js` (AppRegistry) → `src/App.js` → `src/screens/DesignTemplateScreen.js`
- **Web side (read-only):** `/Volumes/Personal/gluuu/apps/web` — Never modify.
- **Design reference:** `apps/web/app/page.tsx` (DesignSystemShowcasePage)

## Design Tokens (`src/design/`)

Import from here — **never hardcode colors, radius, or spacing**:

```js
import { COLORS, RADIUS, SPACING, TYPOGRAPHY, SHADOW, MOTION } from "@/design";
import { lightTheme, darkTheme, themes } from "@/design/theme";
```

### Palette (exact hex values from web `globals.css`)

| Token | Hex | Role |
|-------|-----|------|
| `dustyPurple` | `#6B5B7B` | Primary brand accent |
| `dustyPurpleLight` | `#8E7D9F` | Hover state |
| `dustyPurpleDark` | `#4D3F5C` | Dark tint |
| `dustyPurpleSubtle` | `#F4F0F7` | Light tint |
| `charcoal` | `#28282E` | Primary dark surface / text |
| `charcoalLight` | `#3D3D47` | Hover state |
| `charcoalDark` | `#1A1A1E` | Deepest dark |
| `charcoalSubtle` | `#F0EFF2` | Light tint |
| `gold` | `#F2C14E` | High-impact CTA (Von Restorff) |
| `goldHover` | `#DFAC37` | Hover state |
| `goldDark` | `#B8891B` | Dark tint |
| `goldSubtle` | `#FEF9EC` | Light tint |

### Radius

**`RADIUS = 2`** — Strict 2px border radius on ALL surfaces (buttons, cards, inputs, badges, dropdowns, toggles). No pill shapes except avatars.

## Components (`src/components/`)

Import from here:

```js
import {
  DesignButton, DesignCard, DesignBadge, DesignInput,
  DesignToggle, DesignDropdown, DesignSidebar, BottomFloatingBar,
  DesignHeader, DesignModal, DesignToast,
} from "@/components";
```

### Component summary

| Component | Purpose |
|-----------|---------|
| `DesignButton` | Primary (gold), Brand (purple), Secondary (charcoal), Outline |
| `DesignCard` | 2px radius surface with subtle shadow |
| `DesignBadge` | Compact tag/chip, 2px radius |
| `DesignInput` | Text input with focus ring (Dusty Purple on focus) |
| `DesignToggle` | Rectangular switch, 2px thumb, Gold/Purple active |
| `DesignDropdown` | Custom dropdown (avoids native OS picker) |
| `DesignSidebar` | Collapsible nav drawer, mirrors web `app-sidebar` |
| `BottomFloatingBar` | Bottom tab nav + optional FAB (mobile-only) |
| `DesignHeader` | Top bar with logo, theme toggle, notifications, profile |
| `DesignModal` | Origin-aware dialog, 2px radius |
| `DesignToast` | Slide-in toast notification |

## Design Template Screen (`src/screens/DesignTemplateScreen.js`)

This is the **visible design template page**. It showcases:

1. Color palette swatches (all 3 brands + variants)
2. Buttons (all 4 variants)
3. Cards & badges
4. Inputs (email, password, disabled)
5. Toggles (Gold & Purple active)
6. Custom dropdown
7. Role selection (custom menu)
8. Segmented control
9. Radio selection cards (with gold "Recommended" Von Restorff badge)
10. Range slider
11. Modal dialog trigger
12. Toast notification trigger
13. Bottom floating bar (with FAB)
14. Theme toggle (light/dark)

Any AI agent working on this app should open this screen first to understand the design system.

## Rules for AI Agents

1. **Import tokens from `src/design/`** — never hardcode hex colors.
2. **Use `RADIUS = 2`** on every surface — no `rounded-lg`, `rounded-xl`, `rounded-full` (except avatars).
3. **Use components from `src/components/`** — don't reinvent UI primitives.
4. **One high-emphasis element per view** (Von Restorff — Gold accent).
5. **Light + dark themes** are both supported via `theme` prop.
6. **Do not modify `apps/web/`** — it is analysis-only reference.
7. **Do not reorganize the folder structure** — the nested layout is intentional.

## File Structure

```
gluuu/
├── index.js              # RN CLI AppRegistry entry
├── package.json          # React Native CLI dependencies
├── README_DESIGN.md      # This file
└── src/
    ├── App.js            # Root app component
    ├── design/
    │   ├── index.js      # Barrel export
    │   ├── tokens.js     # Colors, radius, spacing, typography, shadows, motion
    │   └── theme.js      # lightTheme / darkTheme
    ├── components/
    │   ├── index.js      # Barrel export
    │   ├── DesignButton.js
    │   ├── DesignCard.js
    │   ├── DesignBadge.js
    │   ├── DesignInput.js
    │   ├── DesignToggle.js
    │   ├── DesignDropdown.js
    │   ├── DesignSidebar.js
    │   ├── BottomFloatingBar.js
    │   ├── DesignHeader.js
    │   ├── DesignModal.js
    │   └── DesignToast.js
    └── screens/
        └── DesignTemplateScreen.js  # The visible design template page
```

## Web Side Reference (do not modify)

- `/Volumes/Personal/gluuu/apps/web/app/page.tsx` — DesignSystemShowcasePage (1,792 lines)
- `/Volumes/Personal/gluuu/apps/web/app/globals.css` — CSS custom properties & design tokens
- `/Volumes/Personal/gluuu/apps/web/components/app-sidebar.tsx` — Sidebar reference
- `/Volumes/Personal/gluuu/apps/web/components/header.tsx` — Header reference
- `/Volumes/Personal/gluuu/DESIGN.md` — 20 UX motion principles