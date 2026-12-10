# ZeroWaste

**ZeroWaste** is a real-time surplus food redistribution web platform connecting institutional food donors (restaurants, hostel dining halls, event caterers, bakeries/cafes, and institutional kitchens) with nearby partner NGOs and shelters through time-sensitive coordination, deterministic preliminary food-safety screening, pickup scheduling, and explainable allocation matching.

---

## Table of Contents

- [Problem Statement & Objectives](#problem-statement--objectives)
- [Implemented Features](#implemented-features)
- [Technology Stack](#technology-stack)
- [Project Folder Structure](#project-folder-structure)
- [Installation & Setup](#installation--setup)
- [Environment Configuration](#environment-configuration)
- [Running & Verification](#running--verification)
- [Additional Documentation & Scripts](#additional-documentation--scripts)
- [Contributing](#contributing)

---

## Problem Statement & Objectives

### Problem Statement
Institutional kitchens, restaurants, hostels, and event caterers frequently generate edible surplus food at the end of meal services, while nearby shelters and community kitchens face unmet demand. Manual coordination via calls or ad-hoc messages introduces critical delays: perishable meals lose safe holding windows, temperature and allergen requirements go unverified, and food spoils before a compatible recipient with remaining daily capacity can collect it.

### Objectives
- **Time-Sensitive Safety Screening:** Evaluate holding conditions, preparation age, and pickup deadlines upfront with deterministic preliminary screening rules and mandatory human dock verification.
- **Explainable Geospatial Matching:** Pair surplus food lots with nearby NGOs using distance, urgency, category/dietary fit, allergen exclusions, cold-chain compatibility, and NGO daily capacity.
- **End-to-End Redistribution Tracking:** Maintain an auditable lifecycle from lot creation and reservation through courier scheduling, physical handoff verification, and beneficiary distribution.
- **Zero-Friction Evaluation & Production Persistence:** Run out of the box in browser-local **Demo mode** with seeded Bengaluru network data, or connect to **Supabase** (Postgres, PostGIS, Auth, and Realtime).

---

## Implemented Features

### Public Landing & Network Overview (`/`)
- **Interactive Redistribution Map (`HeroMapRedistribution`):** Custom 3D-to-2D architectural map animation illustrating live surplus dispatch corridors across Bengaluru.
- **Storage Window & Lifecycle Reference:** Interactive holding-window thresholds (`hot_held_above_60c`, `refrigerated_below_5c`, `ambient_dry`, `frozen_below_minus18c`) and 4-stage lifecycle walkthrough.
- **Instant Demo Entry:** `"Try as restaurant"` and `"Try as NGO"` actions launch role-scoped demo workspaces without requiring credentials.

### Role-Based Onboarding & Access Control (`/app`, `/donor`, `/ngo`)
- **3-Step Organization Registration (`AuthDialog`):** Role selection (`donor` or `ngo`), organization profile with lazy OpenStreetMap pin placement (`LocationPicker`), and Supabase authentication.
- **Privilege-Escalation Protections:** Server-side `public.register_organization(...)` `SECURITY DEFINER` RPC, restrictive `profiles` RLS policies, immutable column triggers (`trg_guard_profile_immutable_columns`), and client route guards (`RequireRole`, `RoleRedirect`).

### Donor Workspace (`/donor`)
- **3-Step Surplus Intake (`CreateDonationDialog`):** Captures dish metadata, servings/weight, dietary tags, allergens, preparation timestamp, holding mode, pickup window, and live preliminary screening preview (`ScreeningPanel`).
- **Needs-Review Sign-Off:** Borderline lots (`requires_review`) surface in an attention strip and dedicated tab for manual reviewer approval or rejection with audit notes.
- **Lifecycle & Impact Tracking:** Manage active listings, cancel open lots with reason, complete 3-check dock collection verification (`CollectionVerificationDialog`), and inspect aggregated metrics in the `Impact` tab.

### NGO Workspace (`/ngo`)
- **Recommended Feed with List / Map Toggle (`NgoDashboardPage`, `DonationMapView`):** Filter open lots by search, food category, and avoided allergens; switch seamlessly between the sortable list and a lazy Leaflet/OpenStreetMap view with urgency-coded donor pins (`< 2h`, `2–4h`, `> 4h`) and shared inspector selection.
- **7-Factor Compatibility & Capacity-Safe Reservation (`CompatibilityPanel`):** Inspect factor-by-factor match scoring and reserve servings guarded by `validateAllocationRequest` against remaining lot servings and NGO daily capacity.
- **Pickup Scheduling & Distribution Closure:** Schedule courier, vehicle, and container details (`pickup_scheduled`), verify collection at the dock (`collected`), report unsuccessful pickups (`pickup_unsuccessful`), and log beneficiary distribution (`distributed` / `completed`).

### Network Intelligence & Allocation Modeling (`/intelligence`)
- **Allocation Network Visualization (`AllocationNetworkViz`):** Visualizes donor-to-NGO matching topology and `POST /v1/matching/recommend` recommendation payloads.
- **On-Device Spoilage Risk Scoring (`spoilageRiskModel.ts`):** 17-feature MLP classifier (`spoilageRiskWeights.json`) scoring `low`, `elevated`, and `critical` expiry risk tiers.
- **Food Vision Intake Support (`foodVisionModel.ts`):** Triple-head MobileNetV3-Large ONNX specification (`foodVisionMeta.json`) and `onnxruntime-web` integration for dish/category/freshness assistance.
- **Multi-Strategy Allocation Optimizer (`optimizer.ts`):** Pure-TypeScript spatial hash grid k-NN candidate pruning (`pruneCandidatesKnn`) paired with Greedy, Capacity-Aware Gale-Shapley Deferred Acceptance, and Piecewise-Convex Min-Cost Max-Flow solvers.

### Design System & Accessibility
- **Dual Theme Support (`tokens.css`, `useThemeStore.ts`):** Light (*Oxblood & Parchment*) and Dark (*Obsidian Espresso & Rosegold*) modes with an adaptive SVG brand mark (`Wordmark.tsx`) and `prefers-color-scheme`-aware `favicon.svg`.
- **4-Stage Display Mapping (`lifecycle.ts`):** Projects the underlying 14-state `DonationStatus` and 7-state `AllocationStatus` audit state machines into clear user-facing stages (`Posted`, `Claimed`, `Picked up`, `Delivered`, plus `Cancelled`, `Expired`, and `Posted · Needs review`).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend Framework** | React 19 (`^19.1.0`), TypeScript (`^5.8.3`), Vite 6 (`^6.3.5`), React Router (`^7.18.7`) |
| **Styling & UI** | Tailwind CSS v4 (`@tailwindcss/vite`), CSS Design Tokens, `@base-ui/react`, `lucide-react`, `sonner`, `@number-flow/react`, `motion`, `class-variance-authority`, `clsx` |
| **State Management** | Zustand (`^5.1.0`) with `PlatformServiceContract` abstraction (`MockPlatformService` & `SupabasePlatformService`) |
| **Maps & Geospatial** | Leaflet (`^1.9.4`), `react-leaflet` (`^5.0.0`), OpenStreetMap tiles, Haversine distance & spatial hash grid k-NN |
| **On-Device ML** | `onnxruntime-web` (`^1.31.1`), pure-TypeScript MLP spoilage risk scorer |
| **Backend & Database** | Supabase (`@supabase/supabase-js` `^2.120.0`), PostgreSQL, Row-Level Security (RLS), atomic RPCs, PostGIS (`geography(Point, 4326)` + GiST index) |
| **Testing** | Vitest (`^3.2.4`), `@testing-library/react`, `@testing-library/jest-dom`, `jsdom` |
| **Hosting** | Vercel SPA routing configuration (`frontend/vercel.json`) |

---

## Project Folder Structure

```text
ZeroWaste/
├── AGENTS.md                        # Frontend quality bar and skill routing rules
├── README.md                        # Project overview and setup guide
├── docs/
│   ├── ARCHITECTURE.md              # Service contracts, security, PostGIS & optimizer design
│   └── USER_FLOW.md                 # End-to-end user journeys and state machine diagrams
├── scripts/
│   └── generate-bangalore-dataset.mjs  # Deterministic 10k+ Bengaluru SQL/JSON seed generator
├── supabase/
│   └── migrations/
│       ├── 20261209000001_initial_schema.sql
│       ├── 20261209000002_seed_demo_data.sql
│       ├── 20261209000003_index_remaining_fkeys.sql
│       ├── 20261210000001_role_onboarding.sql
│       ├── 20261210000002_fix_profiles_update_rls.sql
│       └── 20261210000003_bangalore_postgis_scale.sql
└── frontend/
    ├── index.html                   # App entry HTML, theme bootstrap, and favicon link
    ├── package.json                 # Frontend scripts and dependencies
    ├── vite.config.ts               # Vite + Tailwind v4 + Vitest configuration
    ├── vercel.json                  # SPA fallback rewrite rules
    ├── .env.example                 # Environment variable template
    ├── public/
    │   └── favicon.svg              # Adaptive light/dark Option A SVG favicon
    └── src/
        ├── App.tsx                  # Route definitions, lazy pages, and toaster setup
        ├── main.tsx                 # React root mount
        ├── assets/                  # Hero city map WebP/JPG assets
        ├── components/
        │   ├── graphics/            # Landing 3D-to-2D canvas hero map engine
        │   ├── layout/              # AppShell, SiteHeader, SiteFooter, AuthDialog, RouteGuard, Wordmark
        │   ├── map/                 # Lazy Leaflet LocationPicker & DonationMapView
        │   ├── ui/                  # Token-based UI primitives (Button, Panel, Badge, Dialog, Tabs, etc.)
        │   └── visualization/       # Network allocation visualization
        ├── data/                    # Bengaluru network dataset
        ├── features/                # Donation intake, safety screening, compatibility & pickup verification
        ├── hooks/                   # Zustand platform store, theme store & live expiry clock
        ├── lib/                     # Lifecycle, matching, screening, optimizer, ML models & tests
        ├── mocks/                   # Seeded demo organizations, donations, allocations & pickups
        ├── pages/                   # LandingPage, DonorDashboardPage, NgoDashboardPage, IntelligencePage & tests
        ├── services/                # PlatformServiceContract, MockPlatformService & SupabasePlatformService
        ├── styles/                  # tokens.css & index.css
        └── types/                   # Domain TypeScript types
```

---

## Installation & Setup

### Prerequisites
- **Node.js** (v18+ recommended for Vite 6 and React 19)
- **npm** (comes with Node.js; lockfile is `frontend/package-lock.json`)
- *(Optional)* A **Supabase** project if running against live Postgres + Auth + Realtime instead of browser-local Demo mode

### 1. Clone and Install Frontend Dependencies

```bash
git clone https://github.com/ShreyasLoL/ZeroWaste.git
cd ZeroWaste/frontend
npm install
```

---

## Environment Configuration

Copy `frontend/.env.example` to `frontend/.env`:

```bash
cp .env.example .env
```

Configure the variables in `frontend/.env`:

```dotenv
# Mode: "demo" uses local browser seed state; "supabase" connects to live Postgres + Auth + Realtime
VITE_API_MODE=demo

# Required only when VITE_API_MODE=supabase (never place service_role keys in frontend env)
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

### Database Setup (Only for `VITE_API_MODE=supabase`)
Apply the SQL migrations in `supabase/migrations/` in chronological order against your Supabase Postgres database to provision tables, RLS policies, `register_organization` RPC, profile immutability triggers, PostGIS spatial columns/indexes, and Bengaluru seed data.

---

## Running & Verification

Run all frontend commands from `frontend/`:

```bash
# Start the Vite development server
npm run dev

# Type-check with TypeScript
npm run typecheck

# Run the Vitest unit and integration test suite
npm run test

# Create a production build
npm run build

# Preview the production build locally
npm run preview
```

---

## Additional Documentation & Scripts

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md):** Detailed breakdown of `PlatformServiceContract`, role onboarding security, geospatial matching, PostGIS schema, and optimizer solvers.
- **[docs/USER_FLOW.md](docs/USER_FLOW.md):** Mermaid flowcharts for onboarding, donor/NGO journeys, and the 14-state / 7-state lifecycle projections.
- **`scripts/generate-bangalore-dataset.mjs`:** Generate large-scale SQL or JSON test datasets (up to 10,000+ organizations and donations):
  ```bash
  node scripts/generate-bangalore-dataset.mjs --donors=6000 --ngos=4000 --donations=10000 --format=sql --out=supabase/seed_10k.sql
  ```

---

## Contributing

1. **Branch from `main`:** Create a focused feature or fix branch for your changes.
2. **Follow Project Guidelines:**
   - Adhere to the visual identity tokens in `frontend/src/styles/tokens.css` and the quality rules in [AGENTS.md](AGENTS.md).
   - Keep business logic behind `PlatformServiceContract` (`frontend/src/services/contracts.ts`) so `MockPlatformService` and `SupabasePlatformService` remain consistent.
   - Preserve audit trail state machines (`frontend/src/lib/lifecycle.ts`) and safety-screening transparency.
3. **Verify Before Opening a PR:** Run `npm run typecheck`, `npm run test`, and `npm run build` inside `frontend/` and ensure all checks pass.
4. **Open a Pull Request:** Summarize your changes, affected routes/migrations, and verification results clearly.
