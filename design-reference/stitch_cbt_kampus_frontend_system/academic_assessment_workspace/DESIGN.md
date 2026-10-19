---
name: Academic Assessment Workspace
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#434655'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#747686'
  outline-variant: '#c4c5d7'
  surface-tint: '#2151da'
  primary: '#0037b0'
  on-primary: '#ffffff'
  primary-container: '#1d4ed8'
  on-primary-container: '#cad3ff'
  inverse-primary: '#b7c4ff'
  secondary: '#006a63'
  on-secondary: '#ffffff'
  secondary-container: '#99efe5'
  on-secondary-container: '#006f67'
  tertiary: '#6b3700'
  on-tertiary: '#ffffff'
  tertiary-container: '#8d4b00'
  on-tertiary-container: '#ffcba3'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dce1ff'
  primary-fixed-dim: '#b7c4ff'
  on-primary-fixed: '#001551'
  on-primary-fixed-variant: '#0039b5'
  secondary-fixed: '#9cf2e8'
  secondary-fixed-dim: '#80d5cb'
  on-secondary-fixed: '#00201d'
  on-secondary-fixed-variant: '#00504a'
  tertiary-fixed: '#ffdcc3'
  tertiary-fixed-dim: '#ffb77d'
  on-tertiary-fixed: '#2f1500'
  on-tertiary-fixed-variant: '#6e3900'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 30px
    letterSpacing: 0em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.005em
  title-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: 0em
  title-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: 0em
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
    letterSpacing: 0em
  body-md:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: 0em
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.03em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-mobile: 1rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

The design system establishes a high-focus, low-distraction digital testing environment inspired by modern educational productivity suites like Google Workspace and Material Design 3. Built specifically for high-stakes higher education assessments, university computer-based tests (CBT), and institutional curriculum workflows, the interface prioritizes cognitive clarity, calmness under pressure, and systematic predictability.

### Brand Personality & Tone
- **Authoritative yet Approachable:** Feels institutional and dependable without feeling bureaucratic or punishing.
- **Cognitively Quiet:** Eliminates visual noise, excessive decoration, and high-intensity chromatic distractions so students can concentrate purely on assessment content.
- **Transparent & Reassuring:** System states, autosave timestamps, remaining durations, and submission flows are exposed with unequivocal precision.

### Design Movement
**Corporate / Academic Modernism with MD3 Ergonomics.** The system utilizes a stark contrast between a cool off-white canvas and pure white floating structural cards. Crisp border definitions, deliberate whitespace allocation, generous touch targets, and unambiguous focus rings drive an accessible, utilitarian aesthetic tailored for long-duration onscreen reading and test administration.

## Colors

The color palette centers on a disciplined academic blue paired with functional semantic anchors, built to comply strictly with WCAG 2.1 AA and AAA contrast standards across light mode surfaces.

### Functional Palette Architecture
- **Primary (`#1d4ed8`):** Academic Royal Blue. Used for critical forward actions, active navigation tabs, selected radio options, progress bars, and high-priority primary CTAs. Provides a 7.2:1 contrast ratio against pure white.
- **Secondary (`#0f766e`):** Academic Pine / Deep Teal. Applied to secondary workflows, verified integrity statuses, proctoring indicators, and rubric confirmations.
- **Tertiary / Warning (`#d97706`):** Amber ochre. Used for test timers in their final 10 minutes, unattempted question warnings, and flag-for-review markers.
- **Destructive / Error (`#dc2626`):** High-clarity red for submission deadlines passed, error validation states, and irreversible exam termination actions.
- **Canvas Neutral (`#f8fafc`):** Cool, glare-reducing desktop background canvas that relieves eye fatigue during 2–3 hour assessment sessions.
- **Surface Elevation (`#ffffff`):** Stark white card container background, establishing clear visual boundary separation against `#f8fafc`.
- **Text Hierarchies:**
  - High Emphasis (`#0f172a`): Body text, question stems, and data labels (Slate 900).
  - Medium Emphasis (`#475569`): Instructions, metadata, secondary table rows, and secondary labels (Slate 600).
  - Low Emphasis (`#94a3b8`): Placeholder text, passive icons, and keyboard shortcuts (Slate 400).
- **Structural Outlines (`#e2e8f0`):** Subtle border lines framing question blocks, section dividers, and table cells.

## Typography

The type system is driven entirely by **Inter**, maximizing neutral legibility across dense question stems, code snippets, mathematical expressions, and high-density test matrix grids.

### Typographic Implementation Rules
- **Assessment Stems (`body-lg`):** Main examination questions, long reading passages, and case studies default to `body-lg` (18px / 28px line-height) to prevent eye strain and maintain optimal saccadic scan lengths (60–75 characters per line).
- **Numbers and Timers:** Numeric indicators such as exam count-down clocks, question grid numbers, and points matrices require tabular figure styling (`font-feature-settings: "tnum"` / `font-variant-numeric: tabular-nums`) to avoid layout jitter during active countdowns.
- **Form Labels & Metadata (`label-lg`, `label-md`):** Form headers, input labels, and table metadata use medium or semibold weights to preserve legibility against light borders.

## Layout & Spacing

The layout architecture implements a structured, centered workspace canvas optimized for focused exam completion on desktop displays, scaling down cleanly to proctored mobile browser views.

### Desktop Assessment Grid
- **Main Exam Runner:** A disciplined 12-column layout with a fixed max-width container of `1280px`. 
  - **Left / Center Stage (8 columns):** Contains active question cards, contextual material, passage blocks, and option radios.
  - **Right Sidebar (4 columns or fixed 320px):** Sticky utility drawer housing the live timer, candidate ID badge, question status matrix grid (answered, flagged, unvisited), and "Submit Exam" triggers.
- **Form Builder & Question Authoring Mode:** Centered single-column document canvas maxed at `840px` with floating contextual tool palettes inspired by Google Forms.

### Breakpoint Strategy
- **Desktop (1024px and above):** 12-column fluid grid, 2rem margins, 1.5rem gutters. Dual-pane view active (Question + Matrix drawer side by side).
- **Tablet (768px – 1023px):** 8-column layout, 1.5rem margins, 1rem gutters. Sticky right drawer collapses into an anchored collapsible bottom drawer or persistent top banner.
- **Mobile (below 768px):** Single-column stacked layout, 1rem margins, 1rem gutters. Question grid accessible via an off-canvas slide-over drawer triggered from a persistent top header.

## Elevation & Depth

Visual hierarchy uses a refined hybrid approach: low-contrast borders (`#e2e8f0`) establish spatial bounds, while ultra-subtle ambient drop shadows lift interactive cards off the `#f8fafc` canvas.

### Depth Levels
- **Level 0 (Flat / Canvas):** Surface color `#f8fafc`. Background canvas for dashboards, workspace shell, and split reading panes. No shadow.
- **Level 1 (Card / Question Container):** Surface color `#ffffff`. 1px solid border `#e2e8f0`. Shadow: `0 1px 3px 0 rgba(15, 23, 42, 0.05), 0 1px 2px -1px rgba(15, 23, 42, 0.04)`. Used for resting question blocks, table containers, and filter toolbars.
- **Level 2 (Active Question / Hover State):** Surface color `#ffffff`. 1px solid border `#cbd5e1`. Shadow: `0 4px 6px -1px rgba(15, 23, 42, 0.07), 0 2px 4px -2px rgba(15, 23, 42, 0.05)`. Applied to the currently focused question block in forms and hovered exam cards.
- **Level 3 (Overlay / Menus / Drawers):** Surface color `#ffffff`. 1px solid border `#e2e8f0`. Shadow: `0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.04)`. Applied to calculator overlays, student honor-code modals, formula sheets, and question navigation drawers.

## Shapes

The geometric personality features soft, approachable modern corners, balancing institutional rigor with the calm fluidity of modern cloud document suites.

### Token Application
- **Base Rounding (`rounded`, 0.5rem / 8px):** Primary buttons, text input fields, dropdown triggers, alert bars, table edge corners, and multiple-choice selectable answer row items.
- **Container Rounding (`rounded-lg`, 1rem / 16px):** Exam cards, question containers, floating tool palettes, and modal dialogue surfaces.
- **Pill Geometry (`rounded-full`):** Question palette status bubbles (numbers 1–50), status tags, timer pill indicators, and floating action markers.

## Components

### Buttons
- **Primary:** Solid `#1d4ed8` fill, `#ffffff` text, 0.5rem radius, medium weight text, padding `0.625rem 1.25rem`. Hover state transitions to `#1e40af`. Focus state displays `ring-2 ring-offset-2 ring-blue-600`.
- **Secondary / Outlined:** 1px solid `#cbd5e1` border, `#ffffff` background, `#0f172a` text. Hover state switches to `#f8fafc` background with `#94a3b8` border.
- **Danger (e.g., End Exam):** Outlined `#fecaca` border with `#dc2626` text; on hover, shifts to solid `#dc2626` background with `#ffffff` text.

### Multiple-Choice Options & Question Rows
- **Idle Option Box:** Bordered container with 1px solid `#e2e8f0`, background `#ffffff`, radius 0.5rem, padding `1rem 1.25rem`. Left-aligned option letter (A, B, C, D) inside a circular border badge.
- **Hover Option Box:** Border shifts to `#94a3b8`, background shifts to `#f8fafc`.
- **Selected Option Box:** Border 2px solid `#1d4ed8`, background tinted to `#eff6ff`. Radio indicator fills solid blue with a centered white pip.

### Inputs & Assessment Field Items
- **Text Inputs:** Height 44px, 1px solid `#cbd5e1`, background `#ffffff`, radius 0.5rem, text `#0f172a`. Focus state triggers `outline-none border-blue-600 ring-2 ring-blue-500/20`.
- **Essay / Long Answer Boxes:** Auto-expanding text area, min-height 180px, monospace or clear sans-serif with a persistent character and word counter pinned in the bottom right corner.

### Question Navigation Palette (Matrix Component)
- **Compact 5-to-10 column numeric grid** representing test items.
- **Answered Item:** Solid `#1d4ed8` background, `#ffffff` bold text.
- **Flagged for Review:** `#fef3c7` background, 1.5px solid `#d97706` border, `#b45309` text, top-right indicator dot.
- **Unanswered / Visited:** `#f1f5f9` background, `#475569` text, 1px solid `#cbd5e1`.
- **Current Active Question:** Bounded by a high-contrast double outline (`ring-2 ring-offset-2 ring-blue-600`).

### Sticky Assessment Banner (Header Component)
- Persistent 64px top bar anchored above the viewport.
- Contains institution seal, active course/module title, autosave indicator ("All answers saved"), and an amber-accented digital countdown timer accompanied by an accessible pause/resume trigger for proctored accommodations.