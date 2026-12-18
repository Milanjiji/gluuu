# Gluuu RN — Compact Context (read this, skip chat history)

## Project
- RN app: `/Volumes/Personal/gluuu/gluuu` (RN 0.89.0, React 19.3.0, Hermes, New Arch/Fabric)
- Web (READ-ONLY reference, never edit): `/Volumes/Personal/gluuu/apps/web`
- Server (READ-ONLY): `apps/server` — do not touch
- Entry: `index.js` → `src/App.js` → `src/screens/DesignTemplateScreen.js`

## Fixed bugs (do not regress)
1. Xcode 27 sandbox broke `[CP] Copy XCFrameworks` rsync → `ios/Podfile` post_install sets `ENABLE_USER_SCRIPT_SANDBOXING=NO` on Pods + app. Never remove.
2. `babel.config.js` preset must be `module:@react-native/babel-preset` (old `metro-react-native-babel-preset` removed in RN 0.89).
3. `DesignSidebar.js` `getIconEmoji`was truncated/duplicated — fixed.
4. No web tags in RN JSX: `<span>` → nested `<Text>` (pricing `/mo`). No raw text in `<View>`: badge "Recommended" + avatar initials wrapped in `<Text>`.
5. Build: `cd ios && xcodebuild -workspace gluuu.xcworkspace -scheme gluuu -configuration Debug -destination "generic/platform=iOS" CODE_SIGNING_ALLOWED=NO build` → BUILD SUCCEEDED.

## Design truth — WEB (`apps/web/app/globals.css` + `app/page.tsx`, read-only)
- Brand: Dusty `#6B5B7B` / light `#8E7D9F` / dark `#4D3F5C` / subtle `#F4F0F7`; Charcoal `#28282E` / `#3D3D47` / `#1A1A1E` / subtle `#F0EFF2`; Gold `#F2C14E` / hover `#DFAC37` / dark `#B8891B` / subtle `#FEF9EC`
- Light: page `#F8F7F9`, surface `#FFFFFF`, elevated `#F3F1F6`, text `#28282E`, muted `#6C6877`, faint `#9B97A6`, border `#E3E0E8`, strong `#CEC9D5`
- Dark: page `#19181D`, surface `#222127`, elevated `#2B2A33`, text `#F4F3F7`, muted `#B2ADC0`, faint `#7A7587`, border `#373440`, strong `#4B4756`; subtle tints → `#2C2535` / `#2A2930` / `#332B18`
- Radius: **2px everywhere** (avatars = 2px, only notification dot is circular)
- Font: Geist Sans → RN system Sans (SF Pro iOS / Roboto Android). Geist Mono → `Menlo` iOS / `monospace` Android — ONLY for 10–11px micro-labels, counters, prices, badges. Body/labels never mono.
- Motion: 100ms press, 150ms color, 180–250ms enter, ~120ms exit; `cubic-bezier(0.16,1,0.3,1)`; press `scale-0.98`, hover `scale-1.01` (RN: press feedback only)

## RN rules
- Never hardcode hex/radius/spacing — import from `src/design/tokens.js` (COLORS, RADIUS=2, SPACING, TYPOGRAPHY, FONTS, TEXT_STYLES, SHADOW, MOTION, EASING)
- No emoji icons — text glyphs/unicode only (＋ ↓ ✓ × ☰ ● ▶ ◀ !) or simple vector Views
- Buttons: min visual 36px height, `hitSlop` to 44px touch target; Pressable + Animated scale 0.98 @100ms; disabled = 50% opacity logic per web
- Every string inside `<Text>`; no `<span>/<div>`; nested text only inside `<Text>`
- User language: English. Keep answers concise.

## Web component specs (exact, for RN parity)
- Button primary gold: `px16 py8 text14 semibold #28282E bg#F2C14E hover#DFAC37 shadow-xs`; brand purple text14 medium white hover#8E7D9F; secondary charcoal text14 medium hover#3D3D47; outline: 1px subtle, transparent, text main; ghost: text muted. Small: `px12 py6 text12 medium`. Modal footer: Cancel `px14 py6 text12`, Confirm gold `px16 py6 text12 semibold`.
- Input: label 12 medium main; field `px12 py8 text14`; helper 11 muted; focus border `#6B5B7B` (+ring); placeholder faint; bg surface; border subtle.
- Badge: `px8 py2 text12 medium` variants gold/charcoal/purple/subtle. Micro-badge (header): `px6 py2 text10 mono uppercase tracking-wider gold`.
- Dropdown: trigger `px12 py8 text14` + chevron; menu `p4`; item `px10 py6 text12`, hover/selected bg `#6B5B7B`@10% + 3px left bar + check; label 12 medium; helper 11 muted.
- Toggle: track 44×24 r2; thumb 20×20 r2 white shadow, off translate 2px, on 22px; off bg border-subtle; on gold or purple; disabled 50%.
- Card: `p20–24`, 1px subtle, surface, shadow-xs.
- Modal: backdrop black/60; card maxW448 `p24`; header icon 24×24 purple white bold 12 "!" + title 14 bold + X; body 12 muted relaxed; footer `pt8` border-t; buttons right-aligned gap8.
- Header: h64 surface border-b; logo 32×32 purple white bold14 "G" ring charcoal/10; title 14 semibold tracking-tight; micro-badge; subtitle 11 muted; icon btn 32×32 border subtle; avatar 28×28 charcoal **gold** bold12 initials ring subtle; name 12 medium truncate; sign-in gold `px12 py6 text12 medium`.
- Sidebar: w224/56, brand 11 mono uppercase muted, item `px12 py8 text12-14`, active purple bg white text, badge gold/charcoalSubtle.
- Toast: charcoal card r2, 1.5px gold drain border, icon 16 (gold/ purple-light `#8E7D9F` / rose `#F43F5E`), title 12 semibold white, body 11 `#C9C5D4`, close X muted.
- Bottom bar (RN-only): h56, top border, surface; tab icon 20 + label 11; active gold tint bg `#F2C14E`@8% + purple label; FAB 44 gold circle* charcoal + (exception to 2px rule, keep).
- Segmented: container elevated border subtle p2; inactive muted 12 medium; active purple white semibold.
- Plan card: `p16` border subtle r2; active gold border2 + gold@4% bg; name 12 bold; price 20 mono bold; desc 12 muted; radio 14×14 r2.
- Slider: track h4 elevated/default, fill purple, thumb 16 white border subtle shadow.

## Files
- Tokens: `src/design/tokens.js` · Themes: `src/design/theme.js`
- Components: `src/components/{DesignButton,DesignBadge,DesignCard,DesignInput,DesignToggle,DesignDropdown,DesignSidebar,DesignHeader,DesignModal,DesignToast,BottomFloatingBar}.js`
- Screen: `src/screens/DesignTemplateScreen.js` · App: `src/App.js`
- Leftover web files in `src/` (index.js, App.css, logo.svg…) are unused by RN entry — ignore.
