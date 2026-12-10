# Lumora — *The Private Screening* Design Context

## Brand & Art Direction
- **Identity**: Lumora (`Cinema, illuminated.`)
- **Theme**: Obsidian luxury velvet cinema (`#07060C` canvas, `#0F0D18` surface, `#171424` elevated) paired with Champagne Gold (`#E8C27A` → `#F6E2B3`) primary actions and Electric Violet (`#7C5CFF` → `#D946EF`) active glows.
- **Typography**: `Playfair Display` (Display Serif Hero), `Sora` (UI Headings), `Inter` (Body Copy), bundled via `@fontsource/*`.

## Motion Choreography Rules (Grounded in `ui-ux-pro-max` `motion.csv`)
1. **Hero Showcase Carousel (`motion.csv` #17)**: Accessible prev/next + play/pause controls; auto-pauses on pointer hover, focus-within, hidden document visibility, and `prefers-reduced-motion`.
2. **Stagger & Hover Cards (`motion.csv` #2, #7)**: GPU-only `transform` / `opacity` hover elevation and tilt; never trigger synchronous `layoutId` reflow across dense movie grids.
3. **Transition Safety**: Never wrap dynamic Next.js App Router pages in `AnimatePresence mode="wait"` starting at `opacity: 0`.
4. **Adaptive WebGL & Smooth Scroll**: Defer `ogl` aurora + `lenis` + `gsap` off mobile/touch viewports and reduced-motion preferences to keep mobile CLS at `0` and fast FCP.

## Accessibility & Verification Invariants
- WCAG AAA body contrast & AA+ interactive contrast enforced by `npm run check:contrast` (`14/14` token pairs).
- Color-blind-safe seat states (`Crown`, `Check`, `Lock`, `X` icons alongside colors & outlines).
- Zero horizontal overflow at `390x844`; mobile FAB actions offset cleanly (`bottom-20`) above mobile bottom nav.
