---
name: "Luminous Calm Knowledge Workspace"
description: "Soft-humanist, frosted-bento design system for an Obsidian-class Markdown knowledge workspace on Windows Desktop (1440x900), balancing airy long-form prose with luminous gradient telemetry cards."
---

## Overview

Luminous Calm Knowledge Workspace transforms a deep, Obsidian-class Markdown knowledge graph and MCP agent workspace into a serene, tactile, and effortless environment. Inspired by soft-humanist health dashboards and frosted bento aesthetics, it replaces clinical IDE gridlines and dark heavy sidebars with warm alabaster canvas depth, floating white editor sheets, and generous whitespace.

The system serves knowledge workers, researchers, and writers who move fluidly between three core modes: **long-form Markdown writing with backlinks**, **daily focus review (streaks, tasks, and recent notes)**, and **quick capture with live local MCP/AI agent sync**. Long-form reading and writing always live on pure, distraction-free white sheets (`#FFFFFF`), while functional gradient meshes are reserved strictly for status, pulse, and quick-capture bento cards.

## Colors

The palette pairs a warm, matte alabaster canvas (`#EFEEEC`) with crisp white floating editor sheets (`#FFFFFF`) and recessed soft tiles (`#F6F5F3`) to establish hierarchy through tonal depth rather than 1px borders. In Dark Mode, surfaces shift to deep obsidian-slate (`#0D0E11`, `#16171B`, `#1E2025`) with softly atmospheric gradient glows.

- **Primary & Ink:** Crisp charcoal (`#18181A`) anchors long-form Markdown readability and primary actions in Light Mode, shifting to `#F2F2F4` in Dark Mode.
- **Signature Functional Gradient Cards (Status, Pulse, Hero, Action ONLY — NEVER behind long-form prose):**
  - **Emerald Vitality:** Organic mesh blending `#2FB858` -> `#62D46E` -> `#B8D98C` into soft mist `#D8E2D8` for Synced, Progress, Completed, and On Track states.
  - **Solar Amber Mist:** Warm radial glow `#FF7614` -> `#FFAC52` into cool pearl-blue mist `#C7D4DF` -> `#E8E6E3` for Daily Focus, Energy, Streak, and Pending Review cards.
  - **Rose-Magenta Pulse:** Luminous radial `#FF2E78` -> `#FF70A2` -> `#FFC2D6` with subtle concentric circular ripple rings and an acid-volt center dot for Local MCP Live Bridge, Active AI Agents, and Voice & Quick Capture.
- **Micro Volt Highlight:** `#E2F51B` is used ultra-sparingly for live pulse dots, active stepper nodes, and "New"/"Live" status pills, paired with `#1A1D00` dark ink for contrast.

```yaml
colors:
  emerald-vitality: "#2FB858"
  emerald-mid: "#62D46E"
  emerald-sage: "#B8D98C"
  emerald-mist: "#D8E2D8"
  emerald-deep: "#005320"
  solar-amber: "#FF7614"
  solar-glow: "#FFAC52"
  pearl-blue-mist: "#C7D4DF"
  pearl-warm-mist: "#E8E6E3"
  solar-deep: "#783200"
  rose-magenta: "#FF2E78"
  rose-mid: "#FF70A2"
  rose-mist: "#FFC2D6"
  rose-deep: "#90003D"
  volt: "#E2F51B"
  on-volt: "#1A1D00"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  light:
    canvas: "#EFEEEC"
    surface: "#FFFFFF"
    surface-recessed: "#F6F5F3"
    on-surface: "#18181A"
    on-surface-secondary: "#6C6C72"
    on-surface-muted: "#9A9AA1"
    primary: "#18181A"
    on-primary: "#FFFFFF"
    primary-container: "#E4E2E4"
    on-primary-container: "#18181A"
    secondary: "#006E2C"
    on-secondary: "#FFFFFF"
    secondary-container: "#D8E2D8"
    on-secondary-container: "#003914"
    tertiary: "#9D4400"
    on-tertiary: "#FFFFFF"
    outline: "#9A9AA1"
    outline-variant: "#E4E2E4"
  dark:
    canvas: "#0D0E11"
    surface: "#16171B"
    surface-recessed: "#1E2025"
    on-surface: "#F2F2F4"
    on-surface-secondary: "#9B9CA3"
    on-surface-muted: "#65666D"
    primary: "#F2F2F4"
    on-primary: "#0D0E11"
    primary-container: "#303032"
    on-primary-container: "#F2F2F4"
    secondary: "#5DDF7A"
    on-secondary: "#002108"
    secondary-container: "#003914"
    on-secondary-container: "#C6FFC7"
    tertiary: "#FFB690"
    on-tertiary: "#331100"
    outline: "#65666D"
    outline-variant: "#303032"
```

## Typography

A three-family typographic system balances humanist warmth with technical precision:

- **Primary UI & Markdown Prose (`Inter`):** Light/regular weights (300-400) for large airy greetings and note titles with tight tracking (`-0.025em`); regular/medium (400-500) at `15.5px` (`lineHeight: 1.72`) for effortless long-form Markdown reading.
- **Metric & Counter Accent (`Doto`):** Dot-matrix pixel display font used exclusively for big KPI numbers (note counts, word streak, tasks due, pending edits, countdowns). Never use `Doto` for prose or body labels.
- **Code / YAML / MCP Config / Diffs (`JetBrains Mono`):** Clean `13px` monospace for frontmatter, inline code, and MCP bridge payloads.

Icons: Lucide

```yaml
typography:
  display-lg:
    fontFamily: "Inter"
    fontSize: 40px
    fontWeight: 300
    lineHeight: 46px
    letterSpacing: -1px
  display-lg-mobile:
    fontFamily: "Inter"
    fontSize: 30px
    fontWeight: 300
    lineHeight: 36px
    letterSpacing: -0.75px
  kpi-xl:
    fontFamily: "Doto"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 52px
    letterSpacing: -0.5px
  kpi-xl-mobile:
    fontFamily: "Doto"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  kpi-md:
    fontFamily: "Doto"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: 0px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.7px
  headline-md:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 500
    lineHeight: 26px
    letterSpacing: -0.4px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 22px
    letterSpacing: -0.2px
  body-prose:
    fontFamily: "Inter"
    fontSize: 15.5px
    fontWeight: 400
    lineHeight: 26.6px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  code-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

Designed for a `1440x900` Windows Desktop viewport using a **fluid bento workspace** with generous `16px-20px` outer gaps between floating rounded panes on the `#EFEEEC` canvas. No sharp rectangular toolbars, no heavy dark sidebars in Light Mode, and no 1px structural gridlines. Internal pane padding is `24px-28px` to let long-form Markdown and bento telemetry breathe.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  bento-gap: 16px
  bento-gap-lg: 20px
  card-pad: 24px
  sheet-pad: 32px
  section-gap: 40px
```

## Elevation & Depth

Hierarchy is communicated through **tonal depth, frosted glassmorphism, and ultra-soft ambient shadows** rather than borders:

- **Primary Floating Pane / Editor Sheet:** `#FFFFFF` (Dark: `#16171B`) with an inner specular highlight `1px solid rgba(255,255,255,0.8)` (Dark: `rgba(255,255,255,0.06)`) and an ultra-soft shadow `0 10px 32px rgba(18,18,20,0.04)`.
- **Frosted Glass Floating Pill / Modal:** `rgba(255,255,255,0.76)` (Dark: `rgba(28,30,36,0.72)`) with `backdrop-filter: blur(22px)`, `1px solid rgba(255,255,255,0.85)`, and soft ambient shadow.
- **Secondary Recessed Tile:** `#F6F5F3` (Dark: `#1E2025`) with zero shadow, sitting flush inside primary panes.
- **Hairline Dividers (Rare):** `rgba(24,24,26,0.06)` used only when subtle horizontal separation is essential inside long-form lists or backlink drawers.

## Shapes

The geometry uses generous squircle-like radii that soften every surface:

- **Major Panes & Bento Cards:** `28px` (`rounded-pane`)
- **Nested Sub-Cards & Recessed Tiles:** `16px` (`rounded-tile`)
- **Buttons, Tabs, Badges, Search Bars, Sync Pill, Corner Action Circles:** `999px` (`rounded-pill`)

Iconography uses ultra-clean thin-stroke rounded icons (`1.5px` stroke, Lucide style). Major cards feature a signature circular ghost or white `+`, `×`, or arrow button tucked in the top-right corner.

```yaml
rounded:
  xs: 8px
  tile: 16px
  tile-lg: 18px
  pane: 26px
  pane-lg: 28px
  pill: 999px
```

## Motion & Micro-interaction

Motion feels calm, fluid, and tactile—never snappy or mechanical. Interactive pills and corner action buttons respond within `140ms`, while floating frosted modals and bento panes enter with a soft deceleration curve. Live MCP bridge indicators use a gentle, slow concentric pulse (`2400ms`) that respects `prefers-reduced-motion`.

```yaml
motion:
  pill-hover:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  pane-enter:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
  modal-exit:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.4, 0, 1, 1)
  mcp-pulse:
    duration: 2400ms
    delay: 0ms
    timingFunction: cubic-bezier(0.4, 0, 0.6, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Calm, lucid, encouraging, and unhurried—like a thoughtful studio assistant rather than a developer terminal.
- **Capitalisation:** Sentence case for all headings, bento card titles, pill buttons, and status labels.
- **Terminology:** Use *Vault* (not repository), *Note* (not file), *Backlinks* (not references), *Live Bridge* (for MCP sync), and *Quick Capture* (for voice/inbox entry).
- **Action Labels:** Concise verb-object phrases ("New note", "Sync vault", "Capture thought") rather than generic "Submit" or "OK".
- **Empty & Error States:** Gentle, actionable guidance ("No backlinks yet — mention `[[Note]]` to connect ideas") without harsh red banners.
- **Numbers & Telemetry:** Large KPIs render in `Doto` with crisp unit micro-labels (`notes`, `day streak`, `words today`, `pending`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
