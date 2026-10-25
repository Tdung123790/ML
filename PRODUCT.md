# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Machine Learning researchers, data scientists, and AI engineers who need to perform exploratory data analysis, evaluate model performance, and interact with global infrastructure roadmaps.

## Product Purpose

The ML Research Lab is an advanced analytics platform designed to streamline the research lifecycle. It enables users to upload datasets for automated cleaning and EDA, benchmark ML models against temporal drift, visualize global compute/node deployments in 3D, and interact with a safe, grounded AI agent for data-driven insights. Success means reducing the friction between raw data and actionable research conclusions through a highly interactive and immersive interface.

## Positioning

The platform distinguishes itself through its "Antigravity" immersive UI, which integrates high-fidelity WebGL 3D visualizations directly into the functional research workflow. Unlike static dashboards, it provides a tactile, spatial relationship with data (e.g., exploding topic clusters, parallax model metrics) and ensures AI safety through a whitelist-based, source-grounded agent router.

## Operating Context

- **Workflows:** Data ingestion -> automated cleaning -> topic modeling -> model inference testing -> infrastructure planning.
- **Environments:** High-performance research labs, dedicated workstation browsers.
- **Rituals:** Daily model benchmarking, quarterly infrastructure node reviews via the 3D globe.

## Capabilities and Constraints

- **Capabilities:**
  - Automated CSV cleaning (null handling, text normalization).
  - NMF-based topic modeling visualization with "exploding" interactivity.
  - 3D WebGL globe for geographic node tracking.
  - Safe AI Chat with evidence citation.
- **Technical Constraints:**
  - Backend must enforce non-raw SQL/Python execution for the AI agent.
  - Frontend must maintain high FPS for WebGL particles and 3D transforms.
  - Restricted to `localhost:3000` (frontend) and `localhost:8000` (backend) connection.

## Brand Commitments

- **Name:** Neural ML Research Lab / ML Research Lab v2.
- **Voice:** Professional, precise, futuristic, and evidence-based.
- **Personality:** "Antigravity" - weightless, immersive, transparent, and high-tech.
- **Identity Constraints:** Dark mode exclusive, glassmorphism-heavy, minimalist typography (Inter).

## Evidence on Hand

- `frontend/components/Globe3D.tsx`: Interactive WebGL hologram globe.
- `frontend/components/InteractiveBackground.tsx`: Antigravity particle system.
- `backend/utils.py`: Safe AI routing and cleaning logic.

## Product Principles

- **Immersion as Function:** 3D and motion are not just decoration; they provide spatial depth to complex metrics.
- **Safe Agency:** AI must never execute arbitrary code; it must be grounded in whitelist tools and citations.
- **Data Integrity First:** All user data must pass through a mandatory cleaning pipeline before analysis.
- **Antigravity Aesthetic:** Interfaces should feel light, floating, and responsive to user presence (mouse parallax).

## Accessibility & Inclusion

- Dark mode optimization for long research sessions (reduced eye strain).
- Tabular-nums for all statistical data to ensure readability in comparison tables.
