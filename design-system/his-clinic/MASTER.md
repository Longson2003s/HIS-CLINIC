# Design System: HIS Clinic (Outpatient Medical HIS)

Generated using `ui-ux-pro-max` Design Intelligence (`healthcare clinic medical dashboard`, `--density 8 --motion 2 --variance 3`).

## Design Dials
- **Variance:** 3/10 — Centered / Minimal (high consistency for clinical workflows)
- **Motion:** 2/10 — Subtle (150–200ms transitions, `prefers-reduced-motion` respected)
- **Density:** 8/10 — Dense / Dashboard (high-throughput outpatient clinical screens)

## Visual Style
- **Name:** Minimalism & Swiss Style (Clinical Edition)
- **Keywords:** Clean, sterile-calm, functional, structured grid, high contrast, scannable tabular numbers, keyboard-first
- **Anti-Patterns Avoided:** Bright neon colors, AI purple/pink/indigo gradients, emoji icons, raw database/enum jargon in clinician screens, motion-heavy animations

## Color System (Calm Cyan + Health Green)
| Role | Hex | Usage |
|------|-----|-------|
| Primary | `#0891B2` | Clinical cyan accent, active rings, brand icon |
| Primary Strong (WCAG AA on white >= 4.5:1) | `#0E7490` | Primary action buttons, active nav labels, clinical links |
| Primary Hover | `#155E75` | Button hover fill |
| Secondary | `#22D3EE` | Subtle highlight accents |
| Accent / Health Green | `#059669` (`#047857` text) | Verified status, completed visits, normal clinical states, BYT synced |
| Canvas Background | `#F3FAFC` (derived from `#ECFEFF`) | Calm, low-glare clinical background for 8-hour shifts |
| Surface Card | `#FFFFFF` | Primary clinical panels, EMR forms, tables |
| Muted Surface | `#E8F1F6` | Subtle panel headers, secondary pills, table headers |
| Foreground Ink | `#164E63` / `#0F172A` | Deep clinical teal headings & crisp dark clinical data |
| Muted Foreground | `#475569` | Secondary labels & metadata (>= 4.5:1 contrast) |
| Border | `#CBE4EC` / `#D6E7EE` | Clean medical hairline dividers |
| Clinical Alert / Destructive | `#DC2626` | Allergies, unpaid CLS locks, sync errors, abnormal vitals |
| Clinical Caution | `#D97706` (`#B45309` text) | Pediatric <72m alerts, waiting payment, pending queue |

## Typography
- **Heading Font:** `Figtree` (Google Fonts via `next/font/google`) — geometric, trustworthy, modern clinical clarity
- **Body Font:** `Noto Sans` (Google Fonts via `next/font/google`, Vietnamese subset) — native Vietnamese diacritic legibility at dense clinical sizes
- **Numeric Data:** `font-variant-numeric: tabular-nums` for vital signs, queue numbers, prices, and KPI counts

## Accessibility & Clinical UX Rules
- Minimum 4.5:1 contrast ratio for all body and label text
- Visible keyboard focus rings (`focus-visible:ring-2 focus-visible:ring-cyan-600/40`)
- `cursor-pointer` on all interactive buttons & selectable cards
- Live status announcements (`role="status"` / `aria-live="polite"`) for clinical toast notifications
- Responsive sidebar drawer for tablet/mobile viewports (375px / 768px / 1024px / 1440px)
- SVG icons exclusively from `lucide-react` (no emoji icons)
