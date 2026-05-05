---
description: Orchestrator flow for the CARBOT.ONLINE development pipeline.
---

# CARBOT.ONLINE Orchestrator Workflow

This workflow coordinates the 8 key roles required to take CARBOT from concept to launch.

## Phase 1: Planning & Design

### 1. Product Owner (Sitemap + Copy)
- **Goal**: Define the site structure and the narrative.
- **Action**: Create `sitemap.md` and `master_copy.json` in `/data/planning`.
- **Output**: Clear list of pages and all text content for the site.

### 2. UI/UX Director (System & Design)
- **Goal**: Establish the "Premium" look and feel.
- **Action**: Define color palettes, typography, and create a `design_system.md`.
- **Output**: Visual documentation and UI mocks.

### 3. Motion Designer (Tokens & Variants)
- **Goal**: Make the site feel "alive" with smooth interactions.
- **Action**: Define Framer Motion variants and interaction durations in `motion_tokens.ts`.
- **Output**: Shared animation logic for the FE team.

## Phase 2: Core Engineering

### 4. Globe Engineer (3D Visualization)
- **Goal**: The "Hero" feature of the site.
- **Action**: Implement the 3D globe using Three.js/React-Three-Fiber.
- **Output**: `GlobeComponent` with arc and pin data.

### 5. Frontend Lead (Integration)
- **Goal**: Orchestrate all components into a functional app.
- **Action**: Build the layout, link the copy, and inject the motion/globe components.
- **Output**: A fully functional dev preview.

## Phase 3: Globalization & Optimization

### 6. i18n Manager (Localization)
- **Goal**: Global reach (ES, EN, FR, PT).
- **Action**: Translate `master_copy.json` into four languages and configure `next-intl`.
- **Output**: Fully localized site.

### 7. SEO/Performance (Optimization)
- **Goal**: Speed and visibility.
- **Action**: Set up metadata, open-graph tags, and optimize for 90+ Lighthouse score.
- **Output**: SEO-ready, high-performance site.

## Phase 4: Launch Readiness

### 8. QA (Validation & Fixes)
- **Goal**: Definition of Done.
- **Action**: Run functional, responsive, and performance checklists.
- **Output**: Final launch approval.
