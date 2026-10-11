# MUSE — Design System Specification

> Status: **Phase 0 draft — awaiting approval** · Implemented in Phase 2 (chrome) and Phases 6–7 (page tokens)
> All hex values are _starting proposals_; contrast ratios are verified by an automated test in Phase 2, and any failing pair is adjusted before merge.

---

## 1. Principles

1. **Two worlds, two namespaces.**
   - `--ui-*` tokens style the **application chrome** (sidebar, toolbars, dialogs). Stable, always readable.
   - `--muse-*` tokens style the **page** (the user's creative surface). Fully customizable.
     A page theme can never break the interface.
2. **The interface is the first demo.** The chrome should feel like a stationery shop, not an admin dashboard: warm paper neutrals, a confident accent, a characterful display face, generous spacing, tactile details (soft shadows, subtle paper grain).
3. **Quiet by default, expressive on demand.** Chrome stays calm so that the page can be loud. Decoration density is a user choice.
4. **Tokens, not hardcoding.** No raw color, size, radius, shadow, or duration in component CSS — only variables.
5. **Every state is designed.** Default, hover, focus-visible, active, disabled, selected, loading, error, empty.
6. **Accessible by construction.** AA contrast, visible focus, keyboard parity, reduced-motion support.

## 2. App identity

| Element              | Proposal                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------- |
| **Name / mark**      | "MUSE" in the display typeface, small ✦-style spark glyph as logomark                       |
| **Display typeface** | _Fraunces_ (variable serif, OFL) — warm, editorial, soft "wonk"                             |
| **UI typeface**      | _Figtree_ (OFL) — friendly geometric sans, excellent legibility at 12–14 px                 |
| **Mono**             | _JetBrains Mono_ (OFL) for code in chrome and code blocks                                   |
| **Icons**            | Lucide, 1.5 px stroke, 20 px default; filled variants only for "active" states              |
| **Personality**      | Warm, playful, tidy. Microcopy is friendly but short ("Nothing here yet — start a page ✦"). |

_Typeface choices are confirmed (or swapped) in a short visual spike at the start of Phase 2._

## 3. App themes (chrome)

Three shipped themes, selectable in Settings → Appearance, plus user accent color.

| Token                                           | **Paper** (light)                 | **Ink** (dark)                    | **Contrast** (high-contrast)      |
| ----------------------------------------------- | --------------------------------- | --------------------------------- | --------------------------------- |
| `--ui-bg` (window)                              | `#F6F1E7`                         | `#17141A`                         | `#000000`                         |
| `--ui-surface` (sidebar/panels)                 | `#FBF8F2`                         | `#1F1B24`                         | `#0A0A0A`                         |
| `--ui-surface-raised` (menus/dialogs)           | `#FFFFFF`                         | `#282330`                         | `#141414`                         |
| `--ui-surface-sunken` (inputs/wells)            | `#EFE8DA`                         | `#120F15`                         | `#000000`                         |
| `--ui-border`                                   | `#E2D9C7`                         | `#3A3345`                         | `#FFFFFF`                         |
| `--ui-text`                                     | `#2B2622`                         | `#EFE9E1`                         | `#FFFFFF`                         |
| `--ui-text-muted`                               | `#6B6258`                         | `#A79FAE`                         | `#E6E6E6`                         |
| `--ui-accent` (default; user-changeable)        | `#C23B14`                         | `#FF8A5C`                         | `#FFD400`                         |
| `--ui-accent-contrast` (text on accent)         | `#FFFFFF`                         | `#1A0F0A`                         | `#000000`                         |
| `--ui-accent-soft` (tints/selection)            | `#F9DED3`                         | `#3B2520`                         | `#333300`                         |
| `--ui-success` / `--ui-warning` / `--ui-danger` | `#2F7D4F` / `#B7791F` / `#B42318` | `#5BC489` / `#F0B454` / `#FF7A70` | `#00FF7F` / `#FFD400` / `#FF5C5C` |
| `--ui-focus-ring`                               | `#2457D6`                         | `#8AB4FF`                         | `#00FFFF`                         |

Paper accent `#C23B14` on white ≈ 5.4:1 (AA ✔ for text). Focus ring is always a 2 px outline with 2 px offset, independent of accent.

## 4. Typography scale (chrome)

| Role          | Font           | Size / line | Weight                       | Use                         |
| ------------- | -------------- | ----------- | ---------------------------- | --------------------------- |
| `display`     | Fraunces       | 32 / 40     | 600                          | Home headline, empty states |
| `title-lg`    | Fraunces       | 24 / 32     | 600                          | Screen titles               |
| `title`       | Figtree        | 18 / 26     | 600                          | Panel titles, dialogs       |
| `body`        | Figtree        | 14 / 22     | 400                          | Default UI text             |
| `body-strong` | Figtree        | 14 / 22     | 600                          | Labels, active nav          |
| `small`       | Figtree        | 12 / 18     | 500                          | Metadata, status bar        |
| `micro`       | Figtree        | 11 / 16     | 600, +2% tracking, uppercase | Section labels              |
| `mono`        | JetBrains Mono | 13 / 20     | 400                          | Code, values                |

UI scale (Settings): 90% / 100% / 110% / 125% via root `font-size`; all sizes in `rem`.

## 5. Spacing, radii, elevation, motion, layering

```css
/* Space: 4 px base */
--ui-space-0: 0;
--ui-space-1: 4px;
--ui-space-2: 8px;
--ui-space-3: 12px;
--ui-space-4: 16px;
--ui-space-5: 24px;
--ui-space-6: 32px;
--ui-space-7: 48px;
--ui-space-8: 64px;

/* Radii */
--ui-radius-xs: 4px;
--ui-radius-sm: 8px;
--ui-radius-md: 12px;
--ui-radius-lg: 20px;
--ui-radius-pill: 999px;

/* Elevation (soft, warm shadows; Ink uses lighter border + darker shadow) */
--ui-shadow-1: 0 1px 2px rgb(60 40 20 / 0.08);
--ui-shadow-2: 0 4px 12px rgb(60 40 20 / 0.12);
--ui-shadow-3: 0 12px 32px rgb(60 40 20 / 0.18);

/* Motion */
--ui-dur-fast: 120ms;
--ui-dur-base: 200ms;
--ui-dur-slow: 360ms;
--ui-ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
--ui-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
/* prefers-reduced-motion or Settings toggle → durations ≈ 0, no parallax/spring */

/* Z-index scale */
--ui-z-base: 0;
--ui-z-sticky: 10;
--ui-z-panel: 20;
--ui-z-menu: 40;
--ui-z-dialog: 50;
--ui-z-toast: 60;
--ui-z-tooltip: 70;
```

**Layout metrics:** rail 56 px · sidebar 260 px (200–420, collapsible to 0) · inspector 320 px (280–420, collapsible) · title bar 40 px · status bar 28 px · editor desk padding 48 px · minimum window 960 × 640.

## 6. Component inventory

| Component                            | Variants                                                   | States                                          |
| ------------------------------------ | ---------------------------------------------------------- | ----------------------------------------------- |
| **Button**                           | primary, secondary, ghost, danger; sm/md/lg; icon-leading  | hover, focus-visible, active, disabled, loading |
| **IconButton**                       | plain, toggle (pressed)                                    | + tooltip required                              |
| **Input / TextArea**                 | default, with prefix/suffix                                | focus, error, disabled, readOnly                |
| **Select / Combobox**                | native-like, searchable (font picker)                      | open, option-hover, empty                       |
| **Slider / NumberStepper**           | with unit, with reset ↺                                    | dragging, out-of-range clamp                    |
| **Switch / Checkbox / Radio**        | —                                                          | all                                             |
| **Tabs / SegmentedControl**          | line, pill                                                 | selected, overflow                              |
| **Popover / Dropdown / ContextMenu** | —                                                          | keyboard nav, submenu                           |
| **Dialog / Drawer**                  | modal, confirm, destructive                                | focus trap, Esc to close                        |
| **Toast**                            | info, success, error, **undo action**                      | auto-dismiss, pause on hover                    |
| **Tooltip**                          | —                                                          | delay 400 ms                                    |
| **ColorPicker**                      | swatches (theme refs), custom (HSV), recent, eyedropper    | contrast badge                                  |
| **TokenControl**                     | auto-generated from catalog: color/length/enum/font/number | customized dot, ↺ reset                         |
| **ScrollArea**                       | auto-hide scrollbars                                       | —                                               |
| **Tree** (collections)               | nested, drag-reorder                                       | expanded, selected, drop-target                 |
| **Card**                             | note card, preset card, notebook cover                     | hover lift, selected                            |
| **SavePill**                         | Saved · Saving… · Unsaved · Error (Retry)                  | animated dot                                    |
| **EmptyState / Skeleton**            | illustrated                                                | —                                               |
| **Badge / Chip / TagPill**           | color from tag                                             | removable                                       |

## 7. Interaction & accessibility rules

- Min hit target **32 × 32 px** (28 in compact density); object handles **12 × 12 px** visible with a 24 px hit area.
- **Focus-visible** on everything interactive; custom focus ring never removed.
- Keyboard map (initial): `Ctrl+N` new note · `Ctrl+K` search/palette · `Ctrl+S` force save · `Ctrl+B/I/U` · `Ctrl+Z / Ctrl+Y` · `Ctrl+D` duplicate object · `Delete` delete selection · arrows nudge object · `Esc` toggle Arrange mode / close panel · `Ctrl+\` toggle sidebar · `Ctrl+Alt+0` safe mode.
- Contrast: chrome ≥ 4.5:1 (text) and ≥ 3:1 (UI boundaries/icons).
- Every drag interaction has a keyboard and/or numeric-input alternative (inspector X/Y/W/H/rotation fields).
- Status changes (save state, undo toasts) are announced via `aria-live="polite"`.
- Respect `prefers-reduced-motion`, `prefers-color-scheme` (initial app theme), Windows high-contrast (`forced-colors`) mapped to the Contrast theme.

## 8. Page design system (the `--muse-*` layer)

Defined in `DATA_MODEL.md §5`. Summary of how it is rendered:

- The page element receives all resolved tokens as inline CSS variables; **nothing inside the page hardcodes appearance**.
- **Page background composition (back → front):** `color.desk-bg` (outside the page) → page shadow → `color.page-bg` → `page.bg-image` → `page.pattern` (SVG/CSS) → content.
- **Decoration registry:** each `decor.*` value maps to a small implementation (CSS gradients, `mask`, inline SVG sprite) living in `themes/decor/`. A preset merely _chooses_ names; users can mix, e.g. "pixel" bullets with "ornament" dividers.
- **Patterns** are procedural CSS/SVG (lines, grid, dots, graph, lattice, dither, noise via SVG `feTurbulence`) so they recolor and scale through tokens and need no image files.
- **Typography roles** map to semantic nodes: `body→p`, `h1–h3→h1–h3`, `quote→blockquote`, `code→pre/code`, `caption→figcaption/.caption`.
- **Section blocks** simply redefine a subset of variables on their own element.
- **Object visuals** use `object.*` tokens plus per-object overrides: sticky = soft paper with slight rotation & shadow; sticker = drop-shadow outline optional; shape = fill/stroke tokens; image frames = none / rounded / polaroid / tape.

### Guardrails

| Guardrail          | Rule                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contrast           | Inspector flags `color.text` vs `color.page-bg` < 4.5:1 and offers "Fix automatically" (picks nearest passing color). Warning only; never blocks. |
| Clamps             | font-size 8–96 px · line-height 1.0–3.0 · margins 0–200 px · radius 0–64 px · pattern scale 0.5–4×.                                               |
| Decoration density | Global **"Calm mode"** toggle hides ornaments (corners, frames, patterns) while keeping colors/fonts.                                             |
| Safe mode          | `Ctrl+Alt+0` → default app theme + minimal page rendering, stored data untouched.                                                                 |
| Chrome isolation   | Presets cannot modify `--ui-*`.                                                                                                                   |

## 9. Built-in presets — starter specification (10)

All are token data (`themes/presets/*.ts`). Fonts are bundled OFL families unless noted. Names are working titles.

| #   | Preset (`id`)                                                                            | Page / text / accent palette                                                                                | Fonts (heading · body)                                  | Pattern · frame · decor                                                                             | Object defaults                                                                                            |
| --- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | **Pixel Arcade** (`pixel-arcade`) — retro gaming                                         | page `#1B1C33`, text `#F2F0E6`, accents `#FFCD75` `#41A6F6` `#B13E53` `#38B764`                             | Press Start 2P · Pixelify Sans                          | `dither` pattern · `pixel` frame & corners · pixel bullets/checkbox · stepped divider               | square corners, hard 3 px offset shadow, pixel-art stickers (hearts, coins, swords, stars)                 |
| 2   | **Trainer Quest** (`trainer-quest`) — Pokémon-style fan aesthetic (original assets only) | page `#FFFDF5`, text `#1E2230`, accents `#E3350D` `#3B4CCA` `#FFDE00`                                       | Pixelify Sans · Nunito                                  | none/`dots` · thick 3 px dark border, 16 px radius · capsule-split divider · round checkbox         | rounded badges, circle-split shapes, "gym badge" stickers (generic). Supports the user's own imported art. |
| 3   | **Washi & Kyoto** (`japanese-stationery`)                                                | page `#F7F3EA`, text `#2A2A2E`, accents `#C8372D` (vermilion) `#E8A7B4` (sakura) `#264653` (indigo)         | Shippori Mincho / Zen Maru Gothic · Noto Serif JP       | `lines` ruled (or _genkō-yōshi_ grid option) · hairline frame · washi-tape corners · sakura bullets | washi-tape shapes, hanko-stamp stickers, torii/wave line art, pale paper stickies                          |
| 4   | **Imperial Ink** (`chinese-traditional`)                                                 | page `#F3EAD7` (rice paper), text `#1C1C1C`, accents `#B5322B` (cinnabar) `#3C7A6B` (jade) `#C9A227` (gold) | Ma Shan Zheng · Noto Serif SC                           | `lattice` pattern · double frame with lattice corners · cloud-scroll divider                        | red seal stamps, lattice windows, cloud/mountain motifs, lantern shapes                                    |
| 5   | **Cotton Dream** (`pastel-dream`) — soft, cute, dreamy                                   | page `#FFF5FA`, text `#5A4A6A`, accents `#FFB3D1` `#CDB4F6` `#B8F2E6` `#AEE4FF`                             | Fredoka · Quicksand                                     | `dots` · 24 px radius dashed frame · sparkle/star bullets · heart checkbox                          | cloud, star, heart, sparkle stickers; pastel stickies with soft glow                                       |
| 6   | **Quiet Paper** (`minimal-elegant`)                                                      | page `#FFFFFF`, desk `#F2F2EF`, text `#1F1F1F`, accent `#3D4A5C`                                            | Newsreader · Inter                                      | no pattern · no frame · hairline dividers · wide margins                                            | thin outlines, neutral stickies                                                                            |
| 7   | **Dark Academia** (`dark-academia`)                                                      | page `#E9DFC7` (parchment), desk `#1C1510`, text `#2A2118`, accents `#7A2E2E` `#B08D57` `#2F4A3A`           | Cormorant Garamond · EB Garamond                        | `paper-noise` · deckle frame · ornate corners · diamond bullets                                     | wax-seal stickers, ink stains, brass-tone shapes, aged sticky notes                                        |
| 8   | **Atelier** (`art-journal`)                                                              | page `#FBF8F1`, text `#2D2A32`, accents `#E4572E` `#17BEBB` `#FFC914` `#76B041`                             | DM Serif Display · Caveat                               | watercolor-blob background · brush divider · tape corners                                           | masking-tape shapes, paint-swatch stickies, brush-stroke shapes, polaroid image frames                     |
| 9   | **Vinyl & Scrapbook** (`music-scrapbook`)                                                | page `#14121A`, text `#F4EFE6`, accents `#FF4D8D` `#FFD166` `#06D6A0`                                       | Bebas Neue · Space Grotesk (Special Elite for captions) | `grid` subtle · ticket frame · tracklist-numbered lists                                             | vinyl-disc & cassette shapes, square album-art image frame, setlist stickies, tape                         |
| 10  | **Terminal Notes** (`cs-technical`)                                                      | page `#0D1117`, text `#C9D1D9`, accents `#58A6FF` `#3FB950` `#F78166`                                       | JetBrains Mono · Inter                                  | `graph`/dots · none frame · `//` comment-style quote · line-numbered code blocks                    | monospace stickies, "TODO/FIXME" tag stickers, bracket & arrow shapes                                      |

Each preset also ships a **gallery sample page** (standard, code, or scrapbook layout) so previews show what that aesthetic is good at — e.g. Terminal Notes shows code and a table; Atelier shows a scrapbook layout.

**Licensing:** all fonts above are SIL OFL (verified per file in Phase 11 and recorded in `resources/licenses/`). All stickers/patterns are original MUSE artwork.

## 10. Gallery & customization UI patterns

- **Gallery card:** live-rendered mini page (scaled with CSS `transform`), preset name, category chip, ★ favorite, "Preview" (non-destructive on current note) and "Apply…" (opens _Keep my tweaks / Start fresh_ choice).
- **Inspector sections** are collapsible groups generated from the token catalog: _Page · Background · Typography (by role) · Colors · Decoration · Objects_. Each token row: label, control, ↺ reset, customized dot.
- **Typography specimen:** live sample (heading, paragraph, quote, code) rendered with the current tokens; shows font fallback warnings.
- **Theme Studio** (full-screen): left = token groups; center = sample page; right = contrast report; footer = _Save as preset_.

## 11. Implementation order of the design system

1. **Phase 2:** `--ui-*` tokens, three app themes, primitives, shell, showcase page.
2. **Phase 6:** token catalog, resolver, `muse-page` renderer, decor registry (subset), gallery card.
3. **Phase 7:** TokenControl, ColorPicker, typography specimen, contrast tooling, Theme Studio.
4. **Phase 11:** decor completion, all 10 presets, sticker set, Home screen artwork.
