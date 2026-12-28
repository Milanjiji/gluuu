<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# Design System & UI Specification (Core Baseline)

Whenever building, modifying, or reviewing UI components, layouts, or pages in this project, **STRICTLY ADHERE** to the following design system rules (the live UI template showcase is at `/design-template` in `apps/web/app/design-template/page.tsx`):

## 1. Color Palette

The project is built on three core signature brand colors, supplemented with subtle tints and dark/light neutrals:

| Token | Hex Code | Role & Usage |
| :--- | :--- | :--- |
| **Dusty Purple** | `#6B5B7B` | Primary brand accent, selected states, badges, link hover, focus outlines, secondary buttons (`#8E7D9F` hover, `#F4F0F7` light tint, `#2C2535` dark tint). |
| **Charcoal** | `#28282E` | Primary dark surface, text color in light theme, solid secondary buttons, header bar, card background in dark theme (`#1A1A1E` deepest, `#3D3D47` hover). |
| **Gold** | `#F2C14E` | High-impact call-to-action (CTA), highlight badges, active toggles, stars, warning states, primary button fill (`#DFAC37` hover, `#FEF9EC` subtle tint). |
| **Background / Neutral** | Light: `#F8F7F9` / `#FFFFFF`<br>Dark: `#19181D` / `#222127` | Clean page backgrounds, cards, and elevated surfaces. |
| **Borders** | Light: `#E3E0E8`<br>Dark: `#373440` | Crisp 1px borders with subtle contrast. |

## 2. Border Radius Rule (Strict 2px)

- **Rule**: NEVER use large rounded corners (avoid `rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-full`).
- **Standard**: Always use a crisp, sharp border-radius of **`2px`** (`rounded-[2px]` or `rounded-sharp`).
- **Exception**: Circular elements are strictly reserved for user avatars and circular status indicators when explicitly needed. All buttons, cards, text inputs, selects, toggles, badges, dropdowns, and dialogs must use `2px` border radius.

## 3. Component Standards

- **Buttons**:
  - Primary CTA: Gold background (`#F2C14E`), Charcoal text (`#28282E`), font-medium, `rounded-[2px]`, hover state `#DFAC37`, active scale `0.98`.
  - Brand Action: Dusty Purple (`#6B5B7B`), white text, `rounded-[2px]`, hover state `#8E7D9F`.
  - Secondary: Charcoal (`#28282E`), white text, `rounded-[2px]`, hover state `#3D3D47`.
  - Outline / Ghost: 1px border (`#E3E0E8`), subtle hover fill, `rounded-[2px]`.
- **Inputs & Textareas**:
  - 1px border (`#E3E0E8` in light mode, `#373440` in dark mode), `rounded-[2px]`.
  - Focus ring: `outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]` (or gold accent).
  - Clear label, helper text, and inline icon slots.
- **Dropdowns & Select Menus**:
  - AVOID native browser `<select>` popups which carry wide OS rounded curves.
  - Always use custom dropdown containers with `rounded-[2px]`, crisp 1px border (`border-[#E3E0E8]` / `border-[#373440]`), and tight `p-1` padding.
  - Dropdown items must have sharp `rounded-[2px]`, compact padding (`px-2.5 py-1.5 text-xs`), hover state (`hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B]`), and active checkmark.
  - For compound inputs (e.g. Input with Dropdown selector), seamlessly join the dropdown trigger button to the input field with tight 2px borders.
- **Toggles / Switches**:
  - Rectangular track with `rounded-[2px]` outer container and `2px` radius thumb (no pill shape).
  - Active background: Gold `#F2C14E` or Dusty Purple `#6B5B7B`.
- **Cards & Surfaces**:
  - Background surface with 1px border (`border-[#E3E0E8]`), `rounded-[2px]`, subtle box shadow.
- **Badges & Tags**:
  - Sharp `rounded-[2px]`, compact padding (`px-2 py-0.5 text-xs font-medium`).

## 4. Interaction Baseline & Secondary Design Reference

- **Quick Interaction Baseline**:
  - Snappy response: 100-150ms for hover and press.
  - Transitions: 150-250ms with `ease-out` (`cubic-bezier(0.16, 1, 0.3, 1)`).
  - Exits / Closing: 100-120ms (`ease-in`), 2x faster than opening.
  - Hierarchy: Exactly ONE high-emphasis element per view (Von Restorff Gold accent).

- **Secondary Reference — `DESIGN.md` (On-Demand Only)**:
  - `DESIGN.md` (and skill `/design`) is the **secondary reference** containing the complete 20 UX motion principles, drag physics formulas, anticipation wind-ups, spring damping ratios, stagger cascade rules, and review checklists.
  - **Directive**: Do NOT consult or load `DESIGN.md` for routine coding, backend APIs, data models, or non-motion tasks. **Only open and refer to `DESIGN.md` when explicitly working on complex animations, transitions, micro-interactions, or when the user invokes `/design` or asks for a motion review.**

## Remaining Roadmap Reference

- When looking for remaining finance/money tasks or pre-deployment reminders, read `REMAINING_MONEY_TASKS.md` at the repo root.
