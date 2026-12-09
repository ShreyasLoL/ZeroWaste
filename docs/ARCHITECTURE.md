# ZeroWaste — Architecture Overview

ZeroWaste is a real-time surplus food redistribution web application connecting institutional food donors (restaurants, hostels, event caterers, institutional kitchens) with nearby partner NGOs and shelters, backed by preliminary food-safety screening, pickup scheduling, and delivery tracking.

---

## 1. Repository Structure

```text
zerowaste/
├── frontend/                  # React 19 + TypeScript + Vite 6 + Tailwind v4 SPA
│   ├── src/
│   │   ├── components/
│   │   │   ├── graphics/      # Landing 3D-to-2D canvas hero animation
│   │   │   ├── layout/        # AppShell, SiteHeader, AuthDialog, RouteGuard, Wordmark
│   │   │   ├── map/           # Lazy Leaflet / OpenStreetMap LocationPicker & DonationMapView
│   │   │   ├── ui/            # Design-token UI primitives (Button, Panel, Badge, Dialog, Tabs, LifecycleTimeline)
│   │   │   └── visualization/ # Network allocation graph
│   │   ├── features/          # Donation intake, safety screening breakdown, compatibility inspector, pickup verification
│   │   ├── hooks/             # Zustand store (usePlatformStore) + live expiry clock
│   │   ├── lib/               # Screening rules, lifecycle state machine + 4-stage display mapper, Haversine matching
│   │   ├── mocks/             # Seeded Bengaluru organizations, donations, allocations, pickups
│   │   ├── services/          # PlatformServiceContract boundary (MockPlatformService & SupabasePlatformService)
│   │   └── styles/tokens.css  # Parchment & Oxblood visual design tokens
├── supabase/
│   └── migrations/            # Postgres schema, RLS policies, atomic RPCs, role onboarding migration
└── docs/
    └── ARCHITECTURE.md
```

---

## 2. Service Boundary (`PlatformServiceContract`)

All business mutations and queries flow through `PlatformServiceContract` (`frontend/src/services/contracts.ts`), implemented identically in:

- **`MockPlatformService` (`frontend/src/services/mockPlatformService.ts`)**: Deterministic in-browser implementation backed by `seedData.ts` + `localStorage` persistence for demo mode and automated tests without requiring Supabase credentials.
- **`SupabasePlatformService` (`frontend/src/services/supabasePlatformService.ts`)**: Live Postgres + Auth + Realtime adapter using `@supabase/supabase-js`.

`usePlatformStore` (`frontend/src/hooks/usePlatformStore.ts`) delegates writes to `supabaseService` when authenticated with a non-demo profile (`profile && !profile.isDemo`) and routes unauthenticated demo sessions (`profile.isDemo === true`) to `mockService`.

---

## 3. Role-Based Onboarding & Privilege-Escalation Controls

### Database Schema & RPC (`supabase/migrations/20261210000001_role_onboarding.sql`)

- **Organization coordinates:** `public.organizations` includes nullable `lat double precision` (`[-90, 90]`) and `lng double precision` (`[-180, 180]`) columns backfilled across the seeded Bengaluru organizations.
- **`public.register_organization(...)` RPC:** `SECURITY DEFINER` (`set search_path = ''`) executed as `authenticated`. Validates `auth.uid()` is present, confirms the user has no existing profile row, enforces role-specific requirements (`ngo` requires positive `daily_capacity_servings` and valid `operating_start_hour` / `operating_end_hour`), generates a unique server-side organization ID, inserts both `public.organizations` and `public.profiles` in a single transaction, and returns the created organization row.
- **`profiles` Privilege-Escalation Fix:**
  - `profiles_insert_own` RLS policy enforces `WITH CHECK (false)` so clients cannot self-insert profiles outside `register_organization(...)`.
  - `profiles_update_own` RLS policy restricts updates to `auth.uid() = id` (avoiding self-referential policy recursion).
  - `trg_guard_profile_immutable_columns` (`BEFORE UPDATE` trigger calling `guard_profile_immutable_columns()`) raises SQLSTATE `42501` if an authenticated caller attempts to alter `role`, `organization_id`, or `email`, leaving only `display_name` and `updated_at` updatable.

### Frontend Multi-Step Auth (`components/layout/AuthDialog.tsx` & `usePlatformStore.ts`)

1. **Step 1 — Role Selection:** Keyboard-accessible `radiogroup` ("I have surplus food" -> `'donor'`, "I distribute food" -> `'ngo'`).
2. **Step 2 — Organization Details:** Role-specific organization fields + lazy `LocationPicker` pin placement (or geolocation fallback).
3. **Step 3 — Account Credentials:** Calls `supabase.auth.signUp`. If an active session returns immediately, calls `register_organization` RPC; if email confirmation is enabled and no session exists yet, pending organization details are saved in `localStorage` (`zerowaste_pending_org_v1`) and `completePendingRegistration()` finishes RPC provisioning automatically on first sign-in.

---

## 4. Role-Scoped Routing, Demo Mode & Simplified Display Status

- **Route Guards (`components/layout/RouteGuard.tsx` & `App.tsx`):**
  - `/app` (`RoleRedirect`) redirects authenticated/demo users to `/donor` or `/ngo` based on `profile.role` (or `/?auth=1` if unauthenticated).
  - `/donor` and `/ngo` are wrapped in `<RequireRole />`: unauthenticated visitors redirect to `/?auth=1&role=...`, and wrong-role visits redirect back to the user's own workspace.
- **Role-Scoped Navigation (`components/layout/AppShell.tsx`):**
  - **Donor navigation:** `Post food` (`/donor?new=1`), `My listings` (`/donor?tab=active`), `Impact` (`/donor?tab=impact`).
  - **NGO navigation:** `Find food` (`/ngo?tab=feed`), `My pickups` (`/ngo?tab=pickups`), `History` (`/ngo?tab=history`).
  - `/intelligence` and `/network-lab` are linked via `How it works` and `Network lab` in the workspace footer rather than the primary nav.
  - Signed-in accounts show a fixed organization badge with no switcher; the organization `<select>` switcher renders only when `profile.isDemo === true`, alongside a `Demo mode` badge.
- **Demo Mode (`LandingPage.tsx`):** Visitors without accounts can click `"Try as restaurant"` or `"Try as NGO"`, calling `enterDemoRole(role)` to inspect `/donor` or `/ngo` against seeded local data.
- **4-Stage Display Mapping (`lib/lifecycle.ts`, `Badge.tsx`, `LifecycleTimeline.tsx`):**
  - Underlying 14-state `DonationStatus` and 7-state `AllocationStatus` state machines remain unchanged for auditability and database transitions.
  - `mapDonationStatusToDisplay` and `mapAllocationStatusToDisplay` project all statuses into 4 primary user-facing stages (`Posted` -> `Claimed` -> `Picked up` -> `Delivered`) plus `Cancelled` and `Expired`, surfacing a distinct `Posted · Needs review` amber indicator when preliminary safety rules flag `requires_review`.

---

## 5. Geospatial Matching & Lazy OpenStreetMap Views

- **Distance Matching (`lib/matching.ts`):** `haversineDistanceKm(lat1, lng1, lat2, lng2)` calculates great-circle distance when both donor and NGO have numeric `lat`/`lng` coordinates, falling back cleanly to `schematicDistanceKm(donor, ngo)` for legacy records missing coordinates.
- **Lazy Map Architecture (`components/map/`):**
  - Shared constants (`BENGALURU_CENTER`, `OSM_TILE_URL`, `OSM_ATTRIBUTION`) live in `mapConstants.ts` with zero Leaflet imports so `leaflet`, `react-leaflet`, and Leaflet CSS stay isolated inside lazy Vite chunks (`LocationPickerInner` and `DonationMapInner`).
  - `LocationPicker` provides a click/drag OpenStreetMap pin selector and geolocation helper with graceful error handling.
  - `DonationMapView` in `NgoDashboardPage.tsx` renders an accessible List / Map toggle inside the `Find food` workspace, fixed-height map container (preventing layout shift), urgency-coded donor pins (`< 2h` error, `2–4h` review, `> 4h` oxblood), Forest Green NGO marker, shared selection state with the compatibility/reserve inspector, keyboard-reachable pin selector pills, and `animate: false` viewport updates respecting `prefers-reduced-motion`.
  - **`HeroMapRedistribution` (`components/graphics/HeroMapRedistribution.tsx`):** Custom 3D-to-2D architectural parchment street-map narrative shown on `LandingPage`.
  - **`BangaloreHeroMap` (`components/map/BangaloreHeroMap.tsx` & `BangaloreHeroMapInner.tsx`):** Lazy-loaded MapLibre GL + OpenFreeMap keyless vector styles (`positron` / `dark`) map hosted inside `NetworkLabPage` (`#bangalore-map`), locked to Bengaluru clusters (`BANGALORE_BOUNDS`), animating spatial k-NN pruning (`k = 6`), algorithm selection (`Greedy`, `Gale-Shapley Stable`, `Min-Cost Max-Flow`), and simultaneous fleet delivery across 60 Bengaluru donors and 40 partner NGOs with a static SVG fallback when WebGL is unavailable.

---

## 6. PostGIS Spatial Scaling, Allocation Optimizer & Web Worker Benchmark

- **PostGIS & Bengaluru Seed (`supabase/migrations/20261210000003_bangalore_postgis_scale.sql`):**
  - Enables the `postgis` extension in the `extensions` schema, adds `public.organizations.location extensions.geography(Point, 4326)` synced from `lat`/`lng` via trigger `trg_sync_organization_location`, indexes `location` with a GiST index (`idx_organizations_location_gist`), exposes spatial k-NN lookup RPC `public.find_nearest_ngos(p_lat, p_lng, p_limit)`, and seeds 60 realistic Bengaluru donors and 40 partner NGOs clustered across city hubs.
- **10k+ Dataset Generator (`scripts/generate-bangalore-dataset.mjs`):** Deterministic CLI generator creating clustered Bengaluru SQL/JSON datasets scaling to 10,000+ organizations and donations.
- **Pure-TS Multi-Strategy Optimizer (`frontend/src/lib/optimizer.ts`):**
  - **Spatial Hash Grid k-NN Pruning (`pruneCandidatesKnn`):** Indexes NGOs in `0.025°` spatial cells and expands concentric rings per donation to retain only top-k feasible NGOs satisfying cold chain, accepted category, allergen exclusion, and Haversine transit-lead-time vs expiry constraints, weighted by distance (`0.45`), urgency (`0.35`), and diet fit (`0.20`).
  - **Solvers:** Compares **Greedy (First-Come)**, **Capacity-Aware Gale-Shapley Deferred Acceptance**, and **Piecewise-Convex Min-Cost Max-Flow** (Successive Shortest Augmenting Path with Johnson potentials + binary-heap Dijkstra and 2-tier fairness capacity penalties, using rolling urgency batches above 2,500 donations).
- **Web Worker Benchmark (`frontend/src/workers/optimizerBenchmark.worker.ts` & `OptimizerBenchmarkPanel.tsx`):** Offloads 100-to-100,000 donation scale sweeps off the main UI thread in `NetworkLabPage`, charting solve runtime (log ms), servings rescued vs expired, average distance, and Gini fairness per strategy.
