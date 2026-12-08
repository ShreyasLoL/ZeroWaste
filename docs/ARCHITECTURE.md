# ZeroWaste Frontend Architecture & Integration Guide

## 1. Module Boundaries

The frontend lives in `frontend/src/` and separates presentation from domain rules, simulated state, and replaceable backend adapters:

- `styles/`: Design tokens (`tokens.css`) and Tailwind v4 theme/accessibility defaults (`index.css`) strictly aligned with `DESIGN.md` (Oxblood & Parchment light-first palette, Source Serif 4 + Manrope + JetBrains Mono).
- `types/domain.ts`: Strict TypeScript contracts for organizations, donations, screening assessments, recommendations, allocations, pickups, status events, and notifications.
- `lib/`: Pure, side-effect-free domain engines:
  - `screening.ts`: Deterministic preliminary screening threshold checks with mandatory non-safety-guarantee disclaimer.
  - `lifecycle.ts`: Explicit state transition guards (`DONATION_TRANSITIONS`, `ALLOCATION_TRANSITIONS`), allocation quantity bounds, and multi-recipient status aggregation.
  - `matching.ts`: Deterministic 7-factor explainable compatibility scoring (`distance`, `time_urgency`, `collection_capacity`, `servings_fit`, `demand_alignment`, `dietary_compatibility`, `pickup_availability`).
  - `format.ts`: `Intl.DateTimeFormat` and `Intl.NumberFormat` formatters.
- `services/`: `contracts.ts` defines `PlatformServiceContract`; `mockPlatformService.ts` implements it in-memory with `localStorage` persistence via `hooks/usePlatformStore.ts`.
- `components/graphics/`: Decoupled Canvas 2D engine (`networkEngine.ts`), React lifecycle host (`LivingRedistributionNetwork.tsx`), and static reduced-motion SVG fallback (`LivingRedistributionStaticSvg.tsx`).
- `components/visualization/`: Interactive schematic donor-to-NGO graph (`AllocationNetworkViz.tsx`) wired to live session state.
- `components/ui/` & `components/layout/`: Accessible Base UI primitives (`Dialog`, `Popover`, `Tabs`), `Button`, semantic `Badge`s, `LifecycleTimeline`, `SiteHeader`, and `AppShell`.
- `pages/` & `features/`: Editorial landing page (`/`), Donor Portal (`/donor`), NGO Feed (`/ngo`), Intelligence View (`/intelligence`), and Network Lab (`/network-lab`).

## 2. Signature Visual — Living Redistribution Network

Implemented in `frontend/src/components/graphics/networkEngine.ts` using Canvas 2D:

- **Visual Grammar**: Seeded Mulberry32 topology creates donor source clusters, intermediate convergence hubs, recipient NGO clusters, and layered limestone/dusty-rose topographic contour basins.
- **Directed Flow**: Bounded particle pool (`24–110` particles scaled by density and quality tier) travels frame-rate-independently along 2-segment cubic Bézier splines with Dusty Rose trails (`#C4A4AA`) and Oxblood heads (`#702D3D`), softening and triggering a radial cluster pulse upon recipient arrival.
- **Resource & Accessibility Governance**:
  - Device pixel ratio capped at `2.0`.
  - Adaptive quality tier (`high` / `medium` / `low`) based on EMA frame duration.
  - Automatically pauses when scrolled off-screen (`IntersectionObserver`) or when the browser tab is hidden (`visibilitychange`).
  - Renders `LivingRedistributionStaticSvg` automatically when `prefers-reduced-motion: reduce` is active, and exposes an explicit pause/resume toggle in the hero and `/network-lab`.
  - Canvas carries `aria-hidden="true"` and `pointer-events-none`.

## 3. Planned Backend & Intelligence Integration Contracts

To transition from the demonstration layer to production without rewriting React UI components, replace `MockPlatformService` behind `PlatformServiceContract`:

### Supabase (PostgreSQL, Auth, RLS, Realtime)

- **Tables**: `organizations`, `donations`, `screening_assessments`, `allocations`, `pickups`, `status_events`, `notifications`.
- **Transactional Integrity**: `reserveAllocation` should invoke a Postgres RPC (`reserve_donation_allocation`) using `SELECT ... FOR UPDATE` on `donations.remaining_servings` to prevent race-condition over-allocation across concurrent NGOs.
- **Authorization & RLS**: Donors can only insert/cancel their own donations; NGOs can only insert/update allocations & pickups belonging to their authenticated `organization_id`; preliminary screening cannot be bypassed client-side.
- **Realtime**: Subscribe to `donations` and `allocations` Postgres changes to push new surplus and pickup updates to connected dashboards.

### FastAPI Intelligence Service

- `POST /v1/matching/recommend`: Accepts `{ ngo_id, open_donation_ids, constraints }` and returns ranked `DonationRecommendation[]` with structured 7-factor explanations (`methodology: 'fastapi_hybrid_ranker'`).
- `POST /v1/allocations/optimize`: Constrained multi-recipient allocation solver respecting remaining servings, NGO capacities, cold-chain flags, and expiry windows.
- `GET /v1/forecasting/surplus`: Optional historical surplus forecasting once real institutional donation logs accumulate.
