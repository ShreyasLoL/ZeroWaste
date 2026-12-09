# ZeroWaste — Technical Report

**Track:** Social Impact — Food Surplus Redistribution (S4)  
**Repository Architecture:** React 19 + TypeScript + Vite 6 frontend (`frontend/`), Supabase Postgres + PostGIS + Edge Functions backend (`supabase/`), standalone ML training pipeline & Colab GPU notebook (`ml/`).

---

## 1. System Architecture

ZeroWaste separates client state, persistence, spatial search, deterministic food-safety rules, and advisory AI/ML inference cleanly across boundaries:

```text
Donor Browser (CreateDonationDialog)
  ├── [Optional] Kitchen Note / Tray Photo ──▶ aiIntakeAssistant.ts
  │      ├── Supabase Edge Function (`supabase/functions/ai-intake`) ──▶ Gemini 2.5 Flash (JSON Vision+NLP)
  │      └── Offline fallback (`extractSurplusFromTextLocal`) for zero-env Demo Mode
  ├── Donor Review & Edit ──▶ evaluatePreliminaryScreening() [Deterministic Rules Engine]
  └── PlatformServiceContract ──▶ Postgres + PostGIS (`register_organization`, RLS + Realtime)

NGO Browser (NgoDashboardPage)
  ├── Real-Time List & OpenStreetMap Pins (`DonationMapView`, Haversine distance)
  ├── Explainable 7-Factor Matcher (`evaluateRecommendation` in `lib/matching.ts`)
  ├── In-Browser ML Risk Inference (`predictDonationExpiryRisk` in `lib/spoilageRiskModel.ts`)
  └── Atomic Partial Allocation + Pickup Scheduling + 3-Point Courier Verification
```

Detailed auth flows, database RPCs, and routing guards are documented in [ARCHITECTURE.md](./ARCHITECTURE.md) and [USER_FLOW.md](./USER_FLOW.md).

---

## 2. Database & Spatial Infrastructure
- **PostGIS Spatial Indexing (`supabase/migrations/20261210000003_bangalore_postgis_scale.sql`):** Stores `public.organizations.location` as `extensions.geography(Point, 4326)` automatically synced from `lat`/`lng` via trigger, indexed with `idx_organizations_location_gist` (GiST), and queried via `public.find_nearest_ngos(...)`.
- **Role-Locked Onboarding (`supabase/migrations/20261210000001_role_onboarding.sql`):** Transactional `SECURITY DEFINER` RPC `register_organization(...)` creates organizations and profiles atomically, while `trg_guard_profile_immutable_columns` rejects client updates to `role`, `organization_id`, or `email` (`SQLSTATE 42501`).

---

## 3. Dataset Design (Bengaluru Urban Network)

Because open real-time institutional kitchen spoilage logs are unavailable without proprietary partner agreements, we constructed a reproducible domain-grounded Bengaluru simulation derived from our spatial schema (`scripts/generate-bangalore-dataset.mjs` and `ml/train_local_baseline.mjs`):

- **Geography:** 12 seeded Bengaluru donor clusters (Indiranagar, Koramangala, MG Road & CBD, Jayanagar, Whitefield, Electronic City, HSR Layout, Malleswaram, Hebbal & Manyata, Marathahalli, JP Nagar, Banashankari) and 10 NGO service clusters (Shivajinagar, Tannery Road, KR Puram, Bommanahalli, Peenya & Yeshwanthpur, Chamrajpet, Ejipura, BTM & Wilson Garden, Yelahanka, Panathur & Varthur).
- **Scale & Splits:**
  - Local baseline dataset (`ml/train_local_baseline.mjs`): **12,000** records (**8,400** train / **1,800** validation / **1,800** held-out test), positive uncollected-expiry rate **38.83%** (`0.3883`).
  - Google Colab GPU notebook (`ml/train_spoilage_risk_colab.ipynb`): scales the identical generator to **25,000** records with Logistic Regression & `HistGradientBoostingClassifier` baselines and PyTorch GPU training.
- **17 Input Features:**
  1. `remainingWindowHours`, `prepAgeHours`, `logServings` (`ln(1 + servings)`), `nearestNgoDistanceKm` (Haversine km to nearest open compatible NGO), `compatibleNgoCount` (within 8 km & cold-chain capable), `hasColdChainMatch` (`0`/`1`), cyclical dispatch time (`hourSin`, `hourCos`).
  2. One-hot category flags (`cooked_meals`, `bakery_pastry`, `fresh_produce`, `packaged_dry`, `dairy_chilled`).
  3. One-hot storage thermal regime (`hot_held_above_60c`, `refrigerated_below_5c`, `ambient_dry`, `frozen_below_minus18c`).
- **Leakage Prevention:** Standard z-score normalization (`mean`, `std`) is fitted strictly on the **8 continuous features (`indices 0..7`) of the training split** and serialized alongside model weights.

---

## 4. Machine Learning Model Architecture & Evaluation

### 4.1 Expiry-Risk Neural Network (`17 → 32 → 16 → 1`)
- **Architecture:** Feedforward Multi-Layer Perceptron (`Linear(17, 32) → ReLU → Linear(32, 16) → ReLU → Linear(16, 1) → Sigmoid`).
- **Optimization:** He normal weight initialization, mini-batch **AdamW** (`lr = 0.004`, `weight_decay = 1e-4`, `batch_size = 128`), binary cross-entropy loss, and validation-loss early stopping (patience 7, up to 45 epochs).
- **Explainability:** At inference (`predictDonationExpiryRisk`), each semantic feature group (remaining window, elapsed age, serving count, nearest NGO distance, local NGO density, cold-chain coverage, thermal regime) is ablated back to the training baseline to compute real per-donation `% risk` attribution drivers shown in `ExpiryRiskCard.tsx`.

### 4.2 Held-Out Test Set Metrics (`testSamples = 1,800`)
All metrics below were measured directly on the unseen held-out test partition and persisted inside `frontend/src/lib/models/spoilageRiskWeights.json` (`version: 2026.12.1`):

| Metric | Value | Interpretation |
|---|---|---|
| **ROC-AUC** | **0.9575** | Strong rank separation between timely collections and uncollected expiries |
| **PR-AUC** | **0.9362** | High precision across urgent positive batches |
| **Accuracy** | **88.72%** (`0.8872`) | Threshold `p ≥ 0.5` classification accuracy |
| **Precision / Recall** | **86.80% / 82.57%** | `tp=559, fp=85, tn=1038, fn=118` |
| **F1 Score** | **0.8463** | Balanced urgency detection |
| **Brier Score** | **0.0788** | Low mean-squared probability calibration error |

### 4.3 Reproducing & Upgrading on Google Colab GPU
1. Upload `ml/train_spoilage_risk_colab.ipynb` to Google Colab and select **Runtime → Change runtime type → T4 GPU**.
2. Run all cells to generate `bangalore_redistribution_25k.csv`, benchmark Logistic Regression and `HistGradientBoostingClassifier` baselines, train the PyTorch GPU `SpoilageRiskMLP` with `CosineAnnealingLR`, and plot ROC, Precision-Recall, and Calibration curves.
3. Replace `frontend/src/lib/models/spoilageRiskWeights.json` with the downloaded artifact.

---

## 5. Multimodal Vision & Kitchen-Note AI Pipeline
- **Cloud Path (`supabase/functions/ai-intake/index.ts`):** Calls Google **Gemini 2.5 Flash** (`responseMimeType: 'application/json'`, `temperature: 0.1`) with either kitchen text notes, attached food tray images (`image/jpeg`, `image/png`, `image/webp` up to 4 MB), or both. Strictly validates all returned enum values (`category`, `quantityUnit`, `storageCondition`, `allergens`, `dietaryTags`) server-side before returning to the donor form.
- **Offline / Zero-Key Path (`extractSurplusFromTextLocal`):** Provides immediate rule-augmented extraction of weights (`kg`, `trays`, `boxes`, `portions`), estimated servings, holding durations, and common Indian cuisine allergens (`paneer`/`curd`/`ghee` → `dairy`, `roti`/`naan`/`maida` → `gluten`, `cashew`/`kaju`/`badam`/`korma` → `nuts`) whenever no API key is present, transparently warning if a photo requires a configured Vision key.

---

## 6. Ethical Compliance, Limitations & Responsible AI
1. **Strict Scope Boundaries:** Neither the Gemini intake assistant nor the MLP expiry predictor certifies microbiological safety. Hard threshold eligibility (`evaluatePreliminaryScreening`), human donor review, and courier physical sign-off always override probabilistic hints.
2. **Dataset Transparency:** Both `PROJECT_PROPOSAL.md` and `TECHNICAL_REPORT.md` explicitly note that current training weights originate from domain-calibrated synthetic Bengaluru hub distributions (`12,000` local / `25,000` Colab) rather than private municipal inspection logs. Live production deployment allows logging anonymized outcome rows (`delivered` vs `expired`) to fine-tune calibration on real partner operations.
3. **Privacy & Security:** Personal coordinates, contacts, and roles are guarded by Postgres RLS and server-side RPCs; image uploads are sized-capped and processed ephemerally without persisting tray photos in public storage buckets.

---

## 7. Open-Source & Technology Citations
- **Frontend UI & Motion:** React 19, Vite 6, TypeScript, Tailwind CSS v4, `@base-ui/react`, `motion`, `@number-flow/react`, `lucide-react`, `sonner`, `zustand`.
- **Geospatial Maps & Data:** OpenStreetMap tile contributors (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`), Leaflet (`1.9.4`), `react-leaflet`, PostGIS (`Geography(Point, 4326)`).
- **Backend & AI/ML:** Supabase (Postgres, Auth, Realtime, Edge Functions / Deno), Google Gemini 2.5 Flash API (`generativelanguage.googleapis.com`), PyTorch & Scikit-learn (Colab GPU pipeline), Vitest & Testing Library.
