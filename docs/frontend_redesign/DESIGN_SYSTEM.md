# Design System — Fast Decisions, Slow Thoughts (FYP)

## Status

**Phase**: Design reference for the new React frontend  
**Date**: 2026-11-29  
**Source**: Updated with actual implemented token values in Session 02 (2026-11-29)

## Design Philosophy

The new dashboard should feel like a **premium AI observability platform**, not a research notebook.

- **Clarity over decoration**: Metrics must be instantly understandable
- **Trust through honesty**: N/A for missing data, never fabricated values
- **Research integrity**: Three verification outcomes always shown distinctly
- **Professional polish**: SaaS-grade UI, not academic prototype

## Color Palette

### Dark Theme (Primary Target) — IMPLEMENTED

| Token | Value | Usage |
|-------|-------|-------|
| Background | `#0a0a20` | Deep navy base (`bg-navy-900`) |
| Surface | `#1a1a2e` | Card backgrounds (`bg-surface-light`) |
| Surface Alt | `#16213e` | Elevated surfaces (`bg-surface-lightAlt` / `#16213e`) |
| Primary | `#8b5cf6` | Violet accent (`bg-violet-500`) |
| Secondary | `#8b5cf6` | Purple accent |
| Accent | `#22d3ee` | Cyan accent |
| Text Primary | `#f1f5f9` | Headings |
| Text Secondary | `#cbd5e1` | Body text |
| Text Muted | `#64748b` | Labels |

### Tailwind Token Groups (fixed in `tailwind.config.ts`)

The following nested colour groups are defined so Tailwind generates kebab-case
utilities used throughout the JSX and `@layer components` in `src/index.css`:

| Group | Tokens | CSS variables |
|-------|--------|---------------|
| navy | `navy.900` → `bg-navy-900`, `bg-navy-800`, `bg-navy-700`, `bg-navy-600` | — |
| surface | `surface.light` → `bg-surface-light`, `bg-surface-lightAlt`; `surface.700` → `bg-surface-700`; `surface.800` → `bg-surface-800` | — |
| border | `border.primary` → `border-border-primary` | `--border-primary` |
| text | `text.primary` → `text-text-primary`; `text.secondary` → `text-text-secondary`; `text.muted` → `text-text-muted` | — |

### Verification Status Colors

| Status | Color | Hex | Usage |
|--------|-------|-----|-------|
| Verified | Green | `#10b981` | Positive outcomes (`bg-verified`, `text-verified`) |
| Failed | Red | `#ef4444` | Negative outcomes (`bg-failed`, `text-failed`) |
| Unverifiable | Gray | `#94a3b8` | Indeterminate |

### Mode Colors

| Mode | Name | Color | Hex |
|------|------|-------|-----|
| A | LLM-only | Blue | `#3b82f6` |
| B | LLM + Jev hybrid | Orange | `#f97316` |
| C | Hybrid + escalation | Aqua | `#06b6d4` |

---

## Typography

- **Font Family**: Inter (system fallbacks: -apple-system, BlinkMacSystemFont, sans-serif)
- **Headings**: 700 weight, tight letter-spacing (-0.02em)
- **Body**: 400 weight, 1.5 line-height
- **Mono**: JetBrains Mono / ui-monospace for run IDs, metrics values

## Spacing Scale

Base unit: 4px

- 4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px, 48px, 64px

## Border Radius

- Cards: 12px (`rounded-card`)
- Buttons: 8px (`rounded-button`)
- Inputs: 8px (`rounded-input`)

## Component Guidelines

### KPI Cards

- Large numeric value (32px, 700 weight)
- Label above or below (12px, uppercase, letter-spacing)
- Trend indicator optional
- N/A handling: render "N/A" in muted text, not zero

### Charts

- Dark theme backgrounds
- Accessible colors (contrast ratio ≥ 4.5:1)
- Color not sole means of information (patterns, labels)
- Hover tooltips for exact values
- Legends clearly labeled

### Data Tables

- Sticky header
- Row hover state
- Mono for run IDs
- N/A rendering: muted italic text, not blank

### Filters

- Consistent across all pages
- Mode, execution_type, task_id, verification_outcome
- Mocked/live always separately selectable
- Clear filters action

### Loading & Error States

- Skeleton loaders while fetching
- Empty states: "No records match selected filters"
- Error boundaries with retry
- Toast notifications for errors

### Responsive

| Breakpoint | Layout |
|------------|--------|
| 1280px+ | Full sidebar (200px) |
| 768px-1279px | Collapsed sidebar (icon-only) |
| <768px | Bottom sheet navigation |

---

## Session 02 Implementation Notes

The following tokens were confirmed working via `npm run build` and `npm run dev` after
fixing the Tailwind `@apply` token generation issue and the TypeScript configuration.

- `border-border-primary`, `bg-surface-light`, `bg-navy-900`, `text-text-primary`,
  `bg-verified`, `bg-failed`, `bg-unverifiable` all generate correctly.
- Glass surface: `.glass-surface { @apply bg-surface-light/60 backdrop-blur-xl border border-border-primary; }`
- Rounded tokens: `rounded-card` (12px), `rounded-button` (8px), `rounded-input` (8px).
- Spacing scale: 4px base units through 64px (`p-4`, `p-6`, `p-8`, etc. used in layout).

### Known Limitations (Session 02)

- Recharts not yet wired — chart colours must use the token hex values above.
- Framer Motion used minimally (fade-in / slide-up on layout transitions).

---

*Design system updated: 2026-11-29 (Session 02)*