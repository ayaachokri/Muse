# Phase 2 · M2.1 — Design system, app shell & aesthetic gallery preview

> Status: **Implemented and verified** (25/25 smoke checks, 68 unit tests, lint/typecheck clean; visually reviewed on every screen).
> Delivers roadmap items for M2.1 (tokens + primitives) and the visual part of M2.2 (shell + routing).

## What exists now

| Screen     | Route          | State                                                                                                            |
| ---------- | -------------- | ---------------------------------------------------------------------------------------------------------------- |
| Home       | `#/`           | Implemented: greeting, aesthetic fan, principles, honest roadmap status                                          |
| Notebooks  | `#/notebooks`  | **Empty state only** — labelled "Not implemented yet" (notes arrive in Phase 3)                                  |
| Favorites  | `#/favorites`  | **Empty state only** — labelled "Not implemented yet"                                                            |
| Aesthetics | `#/aesthetics` | Implemented as a **visual preview gallery** of 6 aesthetics; every card is labelled "Preview only"               |
| Settings   | `#/settings`   | **Live diagnostics** (app/Electron versions, DB health via IPC, renderer isolation). No preference controls yet. |

Nothing in the UI pretends to apply a theme, create a note or save a favorite.

## Design system (`src/renderer/src/design-system/`)

- `tokens.css` — chrome tokens in the `--ui-*` namespace: surfaces, text, accent, status, typography, spacing (4px base), radii, shadows, motion, layout, paper-grain texture.
- `base.css` — reset, typography, focus ring, selection, scrollbars, `prefers-reduced-motion`.
- `fonts.css` — hand-declared **Latin-only** `@font-face` rules (OFL fonts via @fontsource). Chrome: Fraunces, Figtree, JetBrains Mono. Gallery-only: Press Start 2P, Pixelify Sans, Shippori Mincho, Fredoka, Cormorant Garamond, DM Serif Display, Caveat (~430 kB total).
- Primitives: `Button`, `ButtonLink` (real router navigation), `Card`, `Badge`, `PageHeader`, `EmptyState`.

Rule: components use only `--ui-*` variables — no raw colors, sizes or durations.

## App shell (`src/renderer/src/app/`)

`AppShell` = `Sidebar` + scrolling `<main>` with `<Outlet/>`. Routes (HashRouter, required for `file://`) live in `App.tsx`; the nav is data in `navigation.ts`. The sidebar shows the live app version from the existing `app:info` IPC call. The Windows menu bar is hidden (Alt reveals it); a custom title bar comes in M2.3.

## Aesthetic gallery preview (`src/renderer/src/features/aesthetics/`)

- `presets.ts` — six entries as **token data** using the real token paths from `DATA_MODEL.md §5` (`color.page-bg`, `font.h1.family`, `decor.frame`, …). Two tokens were added to the catalog: `object.sticky.text`, `object.sticky.shadow`.
- `themes/toCssVars.ts` — flattens tokens into `--muse-*` CSS variables (first small piece of the Phase 6 theme engine).
- `MiniPage.tsx` — ONE generic component renders every aesthetic. Patterns, frames and dividers are small reusable CSS implementations selected by `data-pattern` / `data-frame` / `data-divider`; bullets come from a token. Sizes use container-query units (`cqw`) so a page scales with its card.
- `Stickers.tsx` — six original SVG stickers.
- `AestheticCard.tsx`, `AestheticsPage.tsx` — cards with palette swatches taken from each preset's own tokens.

## Tests

- `tests/unit/aesthetics.test.ts` — six aesthetics, unique ids, all required tokens present, **WCAG contrast** (body ≥ 4.5:1, headings ≥ 3:1, sticky notes ≥ 4.5:1), palettes match tokens. (This caught a swatch that disagreed with its heading color.)
- `scripts/smoke.mjs` (25 checks) now also clicks through every screen via the sidebar, checks 6 gallery cards and the "Preview only" labels, `aria-current` on the active link, bundled fonts, and **no console errors/warnings** while loading and navigating.

## Dependencies added (all `devDependencies`, bundled by Vite)

`react-router` 8.4.0 (routing, approved in ARCHITECTURE D6) · `lucide-react` 1.55.0 (icons, D13) · 10 `@fontsource*` font packages.

## Known limitations

- Gallery cards are not interactive (no apply, no favorite) by design.
- No dark/light app-theme switch or persisted settings yet (needs a settings IPC channel — M2.2).
- Default Windows title bar; real app icon not yet designed (M2.3).
- Keyboard navigation and a11y automation pass are M2.3; focus rings and `aria-current` are in place.
- The hero fan overlaps pages heavily on narrow windows.
