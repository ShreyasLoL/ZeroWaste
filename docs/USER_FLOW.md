# ZeroWaste User Flow & State Architecture

This document maps every user journey currently implemented in ZeroWaste across authentication, role-scoped routing, donor operations, NGO food discovery and pickups, display status projection, and observed UX friction points.

---

## 1. Entry Points, Onboarding & Role Routing

Visitors arrive on the public landing page (`/`) and enter either through instant browser-local **Demo mode** or authenticated **Supabase onboarding** (`AuthDialog`). Route guards (`RequireRole` and `RoleRedirect` in `RouteGuard.tsx`) enforce strict role separation once a session exists.

```mermaid
flowchart TD
    Landing["Public Landing Page ('/')"] --> Hero["Hero 3D-to-2D map, storage windows, lifecycle & ledger"]
    Landing --> FooterIntel["Footer 'How it works' -> '/intelligence'"]
    Landing --> AuthModal["Open 'AuthDialog' ('Sign in' / 'Get started' / CTA)"]
    Landing --> DemoRole{"Click 'Try as restaurant' or 'Try as NGO'"}

    DemoRole -- "Restaurant" --> DemoDonor["Set demo donor profile + 'Demo mode' badge -> '/donor'"]
    DemoRole -- "NGO" --> DemoNgo["Set demo NGO profile + 'Demo mode' badge -> '/ngo'"]

    AuthModal --> AuthMode{"Account action"}
    AuthMode -- "Sign in" --> SignIn["Email & password -> Supabase 'signIn'"]
    SignIn --> HasProfile{"Profile row exists?"}
    HasProfile -- "Yes" --> RoleRedirect["'/app' RoleRedirect"]
    HasProfile -- "No (post-email confirmation)" --> Step1

    AuthMode -- "Sign up (3-step stepper)" --> Step1["Step 1: Role card ('I have surplus food' vs 'I distribute food')"]
    Step1 --> Step2["Step 2: Org details & Leaflet Bengaluru map pin picker"]
    Step2 --> Step3["Step 3: Display name, email & password -> 'signUpWithOrganization'"]
    Step3 --> ConfirmBranch{"Email confirmation required?"}
    ConfirmBranch -- "Yes" --> StashPending["Stash pending org payload; prompt user to confirm inbox & sign in"]
    StashPending --> SignIn
    ConfirmBranch -- "No (active session)" --> RpcRegister["Run 'register_organization' RPC (creates org + locked profile)"]
    RpcRegister --> RoleRedirect

    RoleRedirect -- "role = 'donor'" --> DonorPortal["Donor Workspace ('/donor')"]
    RoleRedirect -- "role = 'ngo'" --> NgoPortal["NGO Workspace ('/ngo')"]

    DirectUrl["Direct visit to '/donor' or '/ngo'"] --> Guard{"RequireRole check"}
    Guard -- "Not signed in" --> BounceLanding["Redirect to '/?auth=1&role=...'"]
    Guard -- "Wrong role" --> CrossRedirect["Redirect to user's own portal ('/donor' or '/ngo')"]
    Guard -- "Matching role" --> AllowedPortal["Render requested portal"]

    UnknownUrl["Unknown route ('*')"] --> NotFound["NotFoundPage -> Home or '/app'"]
```

---

## 2. Donor Journey (`/donor`)

Donors have role-scoped navigation in `AppShell`: **Post food** (`/donor?new=1`), **My listings** (`/donor?tab=active`), and **Impact** (`/donor?tab=impact`). Tabs inside the workspace expose `Active`, `Needs review`, `History`, `All`, and `Impact` (plus an optional `Show all network donors` toggle in Demo mode).

```mermaid
flowchart TD
    DonorDash["Donor Dashboard ('/donor')"] --> OpenPost["Click 'Post surplus food' -> CreateDonationDialog"]
    OpenPost --> D1["Step 1: Food & quantity (title, category, kg/trays, servings, dietary tags)"]
    D1 --> D2["Step 2: Storage & allergens (prepared time, holding mode, allergens, notes)"]
    D2 --> D3["Step 3: Pickup window & live preliminary screening preview"]
    D3 --> SubmitLot["Publish donation listing"]

    SubmitLot --> ScreenResult{"Deterministic screening outcome"}
    ScreenResult -- "eligible_for_consideration" --> LiveAvailable["Status: 'available' -> published to NGO feed"]
    ScreenResult -- "requires_review" --> ReviewTab["Status: 'requires_review' -> flagged in attention strip & 'Needs review' tab"]
    ScreenResult -- "ineligible" --> BlockedLot["Status: 'ineligible' -> moved to 'History' (blocked from feed)"]

    ReviewTab --> ManualDecision{"Reviewer sign-off with audit notes"}
    ManualDecision -- "Approve" --> LiveAvailable
    ManualDecision -- "Reject" --> BlockedLot

    LiveAvailable --> WaitClaim["NGO reserves servings ('allocated') & schedules pickup ('pickup_scheduled')"]
    LiveAvailable --> CancelLot["Donor cancels open listing with reason -> 'cancelled'"]

    WaitClaim --> DockArrival["Courier arrives at kitchen dock"]
    DockArrival --> VerifyDialog["'Confirm collected' -> CollectionVerificationDialog (3 safety checks + verifier name)"]
    VerifyDialog --> Collected["Status advances to 'collected' (stage: 'Picked up')"]
    Collected --> DonorWait["NGO distributes & completes -> 'distributed' / 'completed' ('Delivered')"]
    DonorWait --> DonorImpact["Aggregated in 'Impact' tab & History"]
```

---

## 3. NGO Journey (`/ngo`)

Recipient NGOs have role-scoped navigation in `AppShell`: **Find food** (`/ngo?tab=feed`), **My pickups** (`/ngo?tab=pickups`), and **History** (`/ngo?tab=history`).

```mermaid
flowchart TD
    NgoDash["NGO Dashboard ('/ngo')"] --> FeedTab["Tab 1: Recommended feed ('?tab=feed')"]
    FeedTab --> ViewToggle{"List or Map toggle"}
    ViewToggle -- "List view" --> FilterFeed["Search, category filter & 'hide avoided allergens' toggle"]
    ViewToggle -- "Map view" --> LeafletMap["Lazy Leaflet OSM map: urgency pins ('< 2h', '2-4h', '> 4h') + NGO pin"]

    FilterFeed --> SelectLot["Select a surplus batch (shared selection state)"]
    LeafletMap --> SelectLot

    SelectLot --> InspectMatch["Inspect 7-factor compatibility breakdown & preliminary screening panel"]
    InspectMatch --> ReserveInput["Enter servings to reserve -> 'validateAllocationRequest'"]
    ReserveInput --> CapCheck{"Within remaining batch & NGO daily capacity?"}
    CapCheck -- "No" --> InlineAlert["Show inline error alert; block over-allocation"]
    CapCheck -- "Yes" --> CreatedAlloc["Atomic reservation -> Allocation 'reserved' (batch 'remainingServings' decremented)"]

    CreatedAlloc --> PickupsTab["Tab 2: My allocations & pickups ('?tab=pickups')"]
    PickupsTab --> ScheduleBtn["Click 'Schedule pickup' -> slot time, courier name, vehicle & containers"]
    ScheduleBtn --> Scheduled["Allocation -> 'pickup_scheduled'"]

    Scheduled --> DockOutcome{"At donor pickup dock"}
    DockOutcome -- "Handoff passes inspection" --> NgoVerify["CollectionVerificationDialog (temp, packaging, allergens, verifier)"]
    NgoVerify --> NgoCollected["Allocation -> 'collected'"]
    NgoCollected --> RecordDist["Click 'Record distribution' (servings distributed to beneficiaries)"]
    RecordDist --> MarkDone["Mark 'completed' -> moves to Tab 3: 'Distribution history'"]

    DockOutcome -- "No-show / temp variance / issue" --> Unsuccessful["Mark 'pickup_unsuccessful' with reason -> servings return if rescheduled or cancelled"]
```

---

## 4. Lifecycle State Machine & 4-Stage Display Projection

The UI presents four simple stages (`DISPLAY_STAGE_STEPS` in `frontend/src/lib/lifecycle.ts`) while keeping the underlying 14-state `DonationStatus` and 7-state `AllocationStatus` audit trail intact.

```mermaid
stateDiagram-v2
    [*] --> created
    created --> screening
    screening --> available: "Eligible"
    screening --> requires_review: "Borderline window or temp"
    screening --> ineligible: "Failed rules"

    requires_review --> available: "Manual approval"
    requires_review --> ineligible: "Manual rejection"
    requires_review --> cancelled: "Donor withdrew"

    available --> allocated: "NGO reserves share"
    available --> expired: "Deadline passed"
    available --> cancelled: "Donor cancelled"

    allocated --> pickup_scheduled: "Courier & slot booked"
    allocated --> available: "Reservation cancelled"
    allocated --> expired: "Deadline passed"

    pickup_scheduled --> collected: "3-step dock verification passed"
    pickup_scheduled --> pickup_unsuccessful: "Dock issue reported"

    pickup_unsuccessful --> available: "Released back to pool"
    pickup_unsuccessful --> expired: "Deadline passed"

    collected --> distributed: "Beneficiary service logged"
    distributed --> completed: "All servings closed"
```

| User-facing display stage | Mapped `DonationStatus` values | Mapped `AllocationStatus` values |
|---|---|---|
| **Posted** | `created`, `screening`, `available` | — |
| **Posted · Needs review** *(amber indicator)* | `requires_review` | — |
| **Claimed** | `matched`, `allocated`, `pickup_scheduled` | `reserved`, `pickup_scheduled` |
| **Picked up** | `collected` | `collected` |
| **Delivered** | `distributed`, `completed` | `distributed`, `completed` |
| **Expired** | `expired` | — |
| **Cancelled** | `cancelled`, `ineligible`, `pickup_unsuccessful` | `cancelled`, `pickup_unsuccessful` |

---

## 5. UX & Flow Analysis

### What works cleanly right now
- **Zero-friction evaluation:** `"Try as restaurant"` and `"Try as NGO"` on `/` load an immediately usable portal with pre-seeded data, while reserving the org switcher strictly for Demo mode (`profile.isDemo`).
- **Role safety by construction:** Signed-in accounts cannot self-escalate or switch organizations (`profiles` trigger + `register_organization` RPC + `RequireRole` cross-role redirects).
- **Shared List ⇄ Map selection:** Switching between List and Map inside NGO `Find food` keeps the exact same selected donation open in the compatibility/reserve inspector.
- **Explicit safety boundaries:** Both intake (`CreateDonationDialog` Step 3) and physical collection (`CollectionVerificationDialog`) force human inspection checkboxes rather than presenting rule checks as food-safety guarantees.

### Potential friction points & gaps to watch
1. **Cross-device email confirmation:** Pending organization details during signup are stashed locally in the browser; if a user signs up on desktop and clicks the email confirmation link on their phone, signing in shows `"Email confirmed! Finish setting up your organization details"` and restarts the 3-step `AuthDialog` rather than pre-filling Step 2.
2. **Single-click `"Confirm collected"` ownership:** Both donor (`DonorDashboardPage`) and NGO (`NgoDashboardPage`) expose a `CollectionVerificationDialog` action on `pickup_scheduled` allocations without a dual-signature lock or clear indication of which side is expected to tap it at the dock.
3. **Top-level `/intelligence` discoverability:** Because workspace navigation is strictly scoped to donor or NGO tabs, `/intelligence` is only reachable via the footer (`"How it works"` link).
4. **Demo vs. live indicator copy on `/intelligence`:** `/intelligence` renders `DemoBanner` noting deterministic client heuristics (`POST /v1/matching/recommend` contract preview), which can look like a mockup if accessed from a live Supabase session.
