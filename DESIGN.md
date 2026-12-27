# DESIGN.md — Cloudflare-Inspired Design System

A warm-obsidian technical editorial design language modeled on **cloudflare.com** (2026 Astro/Kumo redesign across `/`, `/plans/`, and `/products/workers/`).

> **Note on Fonts:** Cloudflare uses proprietary faces (`STK Bureau Sans`, `FT Kunst Grotesk`, `Apercu Mono Pro`). For production builds without commercial licenses, pair a neo-grotesque display/body sans (`Geist`, `Inter`, or `Plus Jakarta Sans`) with a crisp technical monospace (`Geist Mono` or `JetBrains Mono`) using the exact scale and tight tracking below.

---

## 1. Visual Direction & Mood

- **Warm Obsidian, not Cold Slate:** Avoid `#000000`/`#FFFFFF` and cool blue-blacks. Dark mode anchors on warm charcoal (`#151414`) with warm bone text (`#f0e3de`). Light mode flips to crisp `#ffffff` / warm off-white (`#f9f7f6`) with `#262626` charcoal ink.
- **High-Contrast Editorial × Blueprint Technicality:** Massive, tightly tracked headlines (`-0.025em`, `0.99–1.0` line-height) sit inside **vertical dashed guide rails** (`1px dashed`) punctuated by small hollow square intersection nodes (`8–10px`) at section seams.
- **Orange as Focal Energy:** Vermilion-orange (`#ff5e1f`) is reserved for full-bleed hero/CTA banners, active tab pills, primary CTAs, left indicator bars on active items, and one high-impact accent card per bento grid. Never scatter orange everywhere.
- **Flat, Structured Surfaces:** Cards rely on hairline/dashed `1px` borders and surface shifts rather than heavy drop shadows. Depth comes from subtle halftone dot matrices, warm radial bottom glows on orange banners, and thin `backdrop-blur-md` secondary pills.

---

## 2. Color Tokens (CSS Custom Properties)

Use semantic tokens so **dark** and **light** themes swap cleanly via `.dark` / `[data-theme="dark"]` (and support a `System / Light / Dark` toggle in the footer).

### Brand & Accent
```css
:root {
  --accent-100: #ff5e1f;         /* Primary CTA fill, active pill, hero/banner base */
  --accent-200: #ff7038;         /* Hover / lighter accent */
  --accent-glow: oklch(81.5% 0.197 76); /* Warm amber radial glow inside orange banners */
  --light-foreground: #fffbf5;   /* Text on orange or dark-inverted surfaces */
}
```

### Dark Theme (Default)
```css
:root,
[data-theme="dark"] {
  --bg-100: #151414;             /* Primary page canvas */
  --bg-200: #191817;             /* Secondary section / alternate surface */
  --bg-300: #2a2927;             /* Elevated pill, toggle active, hover surface */
  --bg-content: #1a1a1a;         /* Code blocks & inner panels */

  --fg-100: #f0e3de;             /* Primary text (warm bone) */
  --fg-200: #f0e3de;             /* Headings & strong text */
  --fg-300: #a3a3a3;             /* Secondary / muted copy */

  --border-100: #f0e3de20;       /* Hairline & dashed structural rails (~12.5% alpha) */
  --border-200: #f0e3de;         /* High-contrast active border */
  --accent-muted: #ff5e1f;
}
```

### Light Theme
```css
[data-theme="light"] {
  --bg-100: #ffffff;             /* Primary page canvas */
  --bg-200: #fdfdfc;             /* Subtle alternate band */
  --bg-300: #f9f7f6;             /* Warm off-white hover / pill surface */
  --bg-content: #f9f7f6;

  --fg-100: #262626;             /* Primary text (charcoal) */
  --fg-200: #262626;
  --fg-300: #707070;             /* Secondary / muted copy */

  --border-100: #e5e5e5;         /* Hairline & dashed structural rails */
  --border-200: #cccccc;         /* Stronger active border */
  --accent-muted: #bf4c14;
}
```

### Semantic & Diagram Accents
Reserved for architecture diagrams, status indicators, logs, and bindings—never large UI fills:
- **Blue:** `oklch(62.3% 0.214 259.815)` (routing nodes, links, info states)
- **Emerald / Teal:** `oklch(59.6% 0.145 163.225)` (success, online, checks)
- **Purple:** `oklch(62.7% 0.265 303.9)` (secondary diagram paths)
- **Red / Danger:** `oklch(57.7% 0.245 27.325)` (errors, blocked states, destructive actions)

---

## 3. Typography

### Font Pairing
- **Display & Body Sans:** `"STK Bureau Sans"` → *recommended open alternative:* **`Geist`** or **`Inter`** (weights `400`, `500`, `600`).
- **UI Sans (compact controls/tables):** `"FT Kunst Grotesk"` → *alternative:* same primary sans with slightly looser readability.
- **Monospace:** `"Apercu Mono Pro"` → *recommended open alternative:* **`Geist Mono`** or **`JetBrains Mono`** (`400`, `500`) for code, eyebrows, telemetry, IDs, and pricing tables.

### Type Scale
| Role | Mobile | Desktop (`md+`) | Line Height | Tracking | Weight |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **H1 (Hero)** | `2.5rem` (40px) | `3.5rem–4rem` (56–64px) | `0.99` | `-0.025em` | `500` (`600` mobile) |
| **H2 (Section)** | `2rem` (32px) | `3.5rem` (56px) | `1.0` | `-0.025em` | `500` |
| **H3 (Sub-section)** | `2rem` (32px) | `2.75rem–3rem` (44–48px) | `1.0` | `-0.025em` | `500` |
| **H4 (Quote / Card Headline)** | `1.5rem` (24px) | `2rem` (32px) | `1.0` | `-0.025em` | `500` |
| **H5 (Card Title)** | `1.3rem` (20.8px) | `1.2rem` (19.2px) | `1.2` | `-0.025em` | `400–500` |
| **H6 (Compact Heading)** | `1.125rem` (18px) | `1.125rem` (18px) | `1.2` | `-0.025em` | `500` |
| **Body (`p`)** | `1rem` (16px) | `1rem–1.125rem` (16–18px) | `1.45` (tight `1.2` hero) | `-0.0025em` | `400` |
| **Small / UI Base** | `0.875rem` (14px) | `0.875rem` (14px) | `1.25` | `-0.01em` | `400–500` |
| **Code / CLI** | `0.85em` | `0.85em` | `1.35` | `0` | `500` |

> **No Eyebrow / Kicker Subheadings:** Do **not** place ALL-CAPS monospace eyebrows, kicker labels, or decorative badge pills above headlines, hero titles, or section cards. Headlines must stand cleanly on their own without filler subheading tags above them.

---

## 4. Layout, Grid & Structural Framing

- **Max Content Width:** `~1265px` (practical Tailwind: `max-w-[1280px] mx-auto px-4 md:px-8`).
- **Hero Headline Width:** `max-w-[1080px] mx-auto`.
- **Centered CTA Copy Width:** `max-w-[672px] mx-auto`.
- **Guide Rails (Signature Motif):**
  - Wrap main page bands inside a container with `border-x border-dashed border-[var(--border-100)]`.
  - Add horizontal `border-t border-dashed border-[var(--border-100)]` between major sections.
  - Place tiny `8px × 8px` hollow square corner nodes (`bg-[var(--bg-100)] border border-[var(--border-100)]`) centered on rail intersections.
  - Optional subtle halftone dot-matrix separator bands between major vertical chapters.
- **Grid Archetypes:**
  - **3-column feature strip** (`grid-cols-1 md:grid-cols-3`) divided by `1px` vertical hairlines (not thick floating cards).
  - **4-column pricing matrix** (`grid-cols-1 md:grid-cols-2 lg:grid-cols-4`) inside dashed borders with vertical dividers.
  - **2×2 asymmetric bento grid:** Row 1 = `2/3 + 1/3`, Row 2 = `1/3 + 2/3` (`gap-4`, `rounded-sm`, `p-8`).
- **Radii Scale:**
  - Cards & structural panels: **`rounded-sm` (`4px`)** (sharp, technical feel).
  - Hero/final CTA banners: **`rounded-2xl` (`16px`)** or `rounded-3xl` (`24px`).
  - Interactive buttons, tabs, segmented controls, badges: **`rounded-full`**.
  - Micro-elements / corner nodes: **`rounded-xs` (`2px`)** or `0px`.

---

## 5. Core Components & Patterns

### A. Navbar & Sticky Collapse Behavior
- **Height:** `72px`.
- **At top (`y = 0`):** Brand logo left · 4 centered links (`Products`, `Solutions`, `Resources`, `Pricing`) · right utility cluster (language/region, `Login`, `Contact sales`, search).
- **Mega-menu dropdown:** Full-width dark panel with up to 6 columns separated by vertical `1px` hairlines; muted uppercase category headers, bold item titles + 1-line descriptions, bottom utility bar with orange `See all ->` link.
- **Scrolled sticky state:** Collapses center nav links into a minimal floating bar with just the brand mark (left) and a single pill CTA (right) whose fill adapts to the section underneath (translucent dark over hero → `#ff5e1f` over dark → white with `#262626` ink over bottom orange banner).

### B. Hero Variants
1. **Orange Gradient Banner Hero (Marketing Homepage):**
   - Full-width rounded card filled with `#ff5e1f`, faint halftone dot overlay, warm amber radial bottom glow.
   - Centered white H1 (`max-w-[1080px]`), 2-line subhead, centered `50px`-tall white pill CTA (`#262626` text).
2. **Dark Dot-Matrix Technical Hero (Product / Feature Pages):**
   - Dark `#151414` canvas with subtle dot grid and a clean animated routing/workflow diagram in the background.
   - Centered H1 + H3 subhead + dual `50px` pill CTAs (Primary `#ff5e1f` + Secondary outlined glass pill).

### C. Buttons
- **Primary Accent:** `h-[50px]` (marketing) / `h-[42px]` (cards/forms), `rounded-full`, `bg-[var(--accent-100)] text-[var(--light-foreground)] px-6 font-medium`, hover brightness overlay, press `active:scale-[0.98] active:translate-y-[1px]`.
- **Hero Inverted:** `h-[50px] rounded-full bg-[#fffbf5] text-[#262626] px-6 font-medium`.
- **Secondary Outlined / Ghost:** `h-[42px]` or `h-[50px]`, `rounded-full border border-[var(--border-100)] bg-transparent backdrop-blur-md`, hover `border-[var(--accent-100)] bg-[#ff70380d] text-[var(--accent-100)]`.

### D. Interactive Category Pill Switcher (Pricing / Product Modes)
- Outer track: `inline-flex h-[50px] rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] p-1`.
- Inner tabs: `h-10 rounded-full px-4 text-sm font-medium tracking-[-0.01em]`.
- Active state: smooth animated `#ff5e1f` pill with `#fffbf5` ink.
- Sub-navigation (e.g., on `/plans/` under Compute & Storage): secondary row of smaller compact outline pills below the main switcher.

### E. Cards & Bento Blocks
- **Standard Feature Card:** Flat `bg-[var(--bg-100)] border border-[var(--border-100)] rounded-sm p-8` (no drop shadow).
- **Accent Bento Card:** `bg-[var(--accent-100)] text-[var(--light-foreground)] rounded-sm p-8` (use once per bento section).
- **Interactive Binding / Selector Stack:** List cards where the active item displays a crisp `3px` vertical `#ff5e1f` bar on the left edge.
- **Testimonial Browser Frame:** Framed browser chrome with subtle sweeping conic-gradient orange border beam (only for one centerpiece social-proof section).

### F. Pricing, Comparison & Add-Ons
- **Tier Columns:** 4-column grid separated by `1px` dashed/hairline borders. Each tier includes name, price (`tabular-nums`), concise descriptor, full-width `42px` pill CTA, and scannable feature bullets with subtle checkmark icons.
- **Comparison Matrix:** Collapsible accordion sections (`Compare all features` + `Expand all`), crisp tabular rows, alternating subtle row hover.
- **Add-Ons Grid:** Flat 3-column divider-separated grid; title + 1-line blurb top, price bottom-left, `Activate ↗` action link bottom-right.

### G. Code & Technical Showcases
- Left panel: Dark `#1a1a1a` editor card with file tabs, syntax-highlighted monospace lines (`0.85em`), line numbers, and copy button.
- Right panel: Stacked interactive feature/binding cards synced to the active code tab.
- CLI deploy pair: Side-by-side cards with package-manager pill tabs (`npx`, `pnpx`, `yarn`).

### H. Footer & Theme Switcher
- 4-column grouped link directory with muted category headers.
- Compact **`System / Light / Dark`** pill toggle (`bg-[var(--bg-300)]` active pill).
- Dashed horizontal bottom divider, copyright left, inline legal links (`Privacy`, `Terms`, `Security`, `Status`) right.

---

## 6. Motion & Interaction Guidelines

- **Subtle & Mechanical:** Favor crisp `150–220ms` `cubic-bezier(0.2, 0.8, 0.2, 1)` transitions over bouncy springs.
- **Signature Micro-Interactions:**
  - Sliding pill indicator inside segmented tab switchers.
  - Press feedback `active:scale-[0.98]`.
  - Hover border shift from `--border-100` to `--accent-100` on cards/buttons.
  - Single centerpiece conic-gradient beam on testimonial/featured frame (`4.5s linear infinite`).
- **Accessibility:** Honor `prefers-reduced-motion: reduce` by disabling beams, marquees, and parallax diagrams.

---

## 7. Quick Implementation Checklist (Next.js + Tailwind v4)

1. Define `--bg-*`, `--fg-*`, `--border-*`, and `--accent-*` in `globals.css` with both dark (default) and light theme blocks.
2. Load `Geist` (or `Inter`) + `Geist Mono` via `next/font/google` and attach CSS variables to `<html>`.
3. Build a reusable `<GuideRail>` wrapper for the dashed left/right edges and `8px` corner intersection nodes.
4. Build `<Button variant="primary" | "inverted" | "secondary">`, `<PillTabs>`, `<PricingTierGrid>`, and `<SiteHeader>` with scroll-collapse behavior.
5. Verify contrast in **both** dark (`#f0e3de` on `#151414`) and light (`#262626` on `#ffffff`) modes—especially muted labels (`>= 4.5:1`).
