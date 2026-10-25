# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (desktop-first; must degrade gracefully on phones, low-power GPUs, and when WebGL is unavailable)

## Users

[CONFIRM: edit this section if the assumption is wrong]
Primary: people who open the demo to judge it (reviewers, instructors, recruiters, teammates). They decide within about 30 seconds whether it is impressive and competent.
Secondary (the audience the product is designed for): ML researchers and data scientists doing exploratory data analysis, model evaluation, and asking questions of their data.

## Product Purpose

A showcase of an ML research workflow in one interface: upload a CSV, have it cleaned, explore it, evaluate a model, view a global compute roadmap, and ask a safe AI agent about the data.

Honest status: only CSV upload and cleaning, and the whitelist chat router, run on the real backend. Topic clusters, model metrics, confusion matrix, KPI cards, roadmap, and predictions are simulated demo data and must be labelled as such in the UI.

Success: a visitor understands what it does in 30 seconds and remembers one striking moment. The data never lies about being real.

## Positioning

An ML dashboard that feels spatial and alive instead of static. Most research tools are tables and charts. This one lets the user move through data (a globe to turn, clusters that open, panels that respond to the cursor) while keeping the numbers readable and the AI agent constrained to whitelisted, cited answers.

## Operating Context

- Opened in a desktop browser, often for a short first impression, sometimes on a phone or a laptop on battery.
- Workflow: ingest CSV -> automated cleaning -> topic exploration -> model inference test -> roadmap review.
- Local development: frontend on localhost:3000, backend on localhost:8000.

## Capabilities and Constraints

- Real: CSV upload with mandatory cleaning (null handling, text normalization); whitelist-routed chat agent returning `source` and `confidence`.
- Simulated (label as demo data): NMF topics, model accuracy/F1, confusion matrix, predictions, KPI cards, roadmap content.
- The agent never generates or runs arbitrary Python or SQL.
- Performance budget: 60 fps on a mid-range laptop, at most one active WebGL canvas, background effects pause when not visible.
- Every effect needs a fallback: prefers-reduced-motion, no WebGL, touch devices (no hover-only information).

## Brand Commitments

- Name: ML Research Lab (use this everywhere: title tag, nav, footer).
- Voice: precise, calm, evidence-based. Plain words. No invented jargon (no "Vortex Protocol", "Synchronize Data" for a button that only closes a dialog).
- Personality: "Antigravity". Weightless, spatial, responsive to the person's presence.
- Dark theme only.
- Typeface, color, surface treatment, and effects are NOT fixed here. They are decided per surface and recorded in DESIGN.md. Existing choices (Inter/Arial, indigo glow, glass panels) are the incumbent, not a commitment.

## Evidence on Hand

- frontend/components/Globe3D.tsx: interactive WebGL globe with markers and roadmap popups.
- frontend/components/InteractiveBackground.tsx: cursor-reactive particle field.
- frontend/components/ModelCompare.tsx and Dashboard.tsx: parallax metrics, exploding topic keywords.
- backend/utils.py: mandatory CSV cleaning and whitelist agent routing.

## Product Principles

- Spectacle where it is earned. Rich, expressive motion belongs to a few signature moments (first load, the globe, topic clusters, the background). Everyday interactions (tab switch, buttons, inputs, scrolling data) stay fast, under 200 ms, and quiet.
- Honest data. Simulated values are labelled. Status text ("Live", "Operational", "Verified") only appears when it is true.
- Safe agency. The AI answers only from whitelisted tools and always shows its source.
- Data integrity first. Every uploaded file passes through cleaning before any analysis.
- Spectacle is optional. The product is fully usable with reduced motion, with a keyboard, and without WebGL.

## Accessibility & Inclusion

- Honor prefers-reduced-motion with a static or calm alternative for the background, globe, tilt, and tab transitions.
- Body text at least 12px and meeting contrast on the dark background. Micro-labels are not the main way to carry information.
- Information revealed on hover must also be reachable by keyboard and touch.
- Tabs and controls are keyboard operable with visible focus.
- Tabular numerals for statistics so figures line up and compare.