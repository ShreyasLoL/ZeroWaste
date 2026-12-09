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
  - Google Colab GPU notebook (`ml/train_spoilage_risk_colab.ipynb`): **25,000** records (**17,500** train / **3,750** validation / **3,750** held-out test), positive uncollected-expiry rate **38.98%** (`0.3898`) — active weights exported to `frontend/src/lib/models/spoilageRiskWeights.json`.
  - Offline Node baseline (`ml/train_local_baseline.mjs`): **12,000** records (**8,400** / **1,800** / **1,800**) for zero-GPU local reproduction.
- **17 Input Features:**
  1. `remainingWindowHours`, `prepAgeHours`, `logServings` (`ln(1 + servings)`), `nearestNgoDistanceKm` (Haversine km to nearest open compatible NGO), `compatibleNgoCount` (within 8 km & cold-chain capable), `hasColdChainMatch` (`0`/`1`), cyclical dispatch time (`hourSin`, `hourCos`).
  2. One-hot category flags (`cooked_meals`, `bakery_pastry`, `fresh_produce`, `packaged_dry`, `dairy_chilled`).
  3. One-hot storage thermal regime (`hot_held_above_60c`, `refrigerated_below_5c`, `ambient_dry`, `frozen_below_minus18c`).
- **Leakage Prevention:** Standard z-score normalization (`mean`, `std`) is fitted strictly on the **8 continuous features (`indices 0..7`) of the training split** and serialized alongside model weights.

---

## 4. Machine Learning Model Architecture & Evaluation

### 4.1 Expiry-Risk Neural Network (`17 → 32 → 16 → 1`)
- **Architecture:** Feedforward Multi-Layer Perceptron (`Linear(17, 32) → ReLU → Linear(32, 16) → ReLU → Linear(16, 1) → Sigmoid`).
- **Optimization:** Trained on **Google Colab NVIDIA Tesla T4 GPU** using `PyTorch 2.14.1+cu130` (`AdamW`, `lr = 3e-3`, `weight_decay = 1e-4`, `CosineAnnealingLR` over 50 epochs, `batch_size = 128`, validation-loss early stopping).
- **Explainability:** At inference (`predictDonationExpiryRisk`), each semantic feature group (remaining window, elapsed age, serving count, nearest NGO distance, local NGO density, cold-chain coverage, thermal regime) is ablated back to the training baseline to compute real per-donation `% risk` attribution drivers shown in `ExpiryRiskCard.tsx`.

### 4.2 Held-Out Test Set Metrics (`testSamples = 3,750`) & Baseline Comparison
All metrics below were measured on the unseen 3,750-sample held-out test partition from the Google Colab T4 GPU run (`frontend/src/lib/models/spoilageRiskWeights.json`, `version: 2026.12.2-gpu`):

| Model | ROC-AUC | Brier Score | Notes |
|---|---|---|---|
| **Logistic Regression** (Linear Baseline) | `0.9483` | `0.0883` | `scikit-learn` baseline on standardized 17 features |
| **HistGradientBoostingClassifier** (Tree Ceiling) | `0.9569` | `0.0815` | Non-linear tree ensemble reference |
| **PyTorch `SpoilageRiskMLP` (T4 GPU)** | **`0.9566`** | **`0.0815`** | **Deployed in-browser (~15 kB JSON weights, zero runtime latency)** |

Detailed deployed `SpoilageRiskMLP` metrics:

| Metric | Value | Interpretation |
|---|---|---|
| **ROC-AUC** | **0.9566** | Matches boosted tree accuracy with fast in-browser inference |
| **PR-AUC** | **0.9391** | High precision across urgent positive batches |
| **Accuracy** | **88.61%** (`0.8861`) | Threshold `p ≥ 0.5` classification accuracy |
| **Precision / Recall** | **87.53% / 82.56%** | `tp=1207, fp=172, tn=2116, fn=255` |
| **F1 Score** | **0.8497** | Balanced urgency detection |
| **Brier Score** | **0.0815** | Low mean-squared probability calibration error |

![Spoilage Model Diagnostics](./figures/spoilage_model_diagnostics.png)

### 4.3 Reproducing on Google Colab GPU
1. Upload `ml/train_spoilage_risk_colab.ipynb` to Google Colab (or run via `colab-cli`) on a **T4 GPU** runtime.
2. Execute all cells to generate `bangalore_redistribution_25k.csv`, benchmark Logistic Regression and `HistGradientBoostingClassifier`, train the PyTorch GPU `SpoilageRiskMLP`, save `spoilage_model_diagnostics.png`, and export `spoilageRiskWeights.json`.

---

## 5. On-Device Dual-Head Food Vision CNN (`MobileNetV3-Small` ONNX)

To classify donor-uploaded surplus photos directly in the browser with zero API keys required (even in offline Demo Mode), we fine-tuned a multi-task **MobileNetV3-Small** computer vision network on **Google Colab NVIDIA L4 GPU** (`PyTorch 2.14.1+cu130`, `ml/train_food_vision_a100.py`).

### 5.1 Real Public Hugging Face Datasets
1. **Food Category Recognition (`ethz/food101`):** Streamed `2,400` balanced training photographs (`600` per class across `cooked_meals`, `bakery_pastry`, `fresh_produce`, `dairy_chilled`) and `600` held-out validation photographs (`150` per class).
2. **Visual Freshness & Spoilage Triage (`Genius-Society/fruit_quality`):** Streamed `2,400` balanced training photographs (`1,200` fresh, `1,200` rotten across apples, bananas, cucumbers, okra, oranges, potatoes, tomatoes) and `500` held-out test photographs (`250` fresh, `250` rotten). Food-101 clean plated dishes contribute weighted soft-fresh regularization (`weight = 0.35`) so cooked/bakery items are not misclassified as rotten.

### 5.2 Multi-Task Architecture & ONNX Deployment (`frontend/public/models/food_vision_v1.onnx`)
- **Backbone:** `MobileNetV3-Small` (ImageNet-1K pretraining) → `576`-dim pooled embedding → shared `Linear(576, 128) + Hardswish + Dropout(0.20)` adapter → two heads:
  - `category_head`: `Linear(128, 4)` trained with Cross-Entropy (`label_smoothing = 0.05`)
  - `freshness_head`: `Linear(128, 1)` trained with BCEWithLogitsLoss
- **Browser Export:** Single self-contained ONNX opset-17 graph (**`3.83 MB`**), verified at **`7.2e-7`** max numerical discrepancy against PyTorch (`foodVisionMeta.json`, `version: 2026.12.1-a100`), executed client-side via `onnxruntime-web/wasm`.

### 5.3 Held-Out Evaluation Metrics (Google Colab NVIDIA L4 GPU)

| Task / Dataset | Metric | Measured Result |
|---|---|---|
| **Food Category (`ethz/food101`, n=600)** | **Top-1 Accuracy** | **95.83%** (`Cooked 97%, Bakery 95%, Produce 99%, Dairy 92%`) |
| **Food Category (`ethz/food101`, n=600)** | **Macro-F1** | **0.9583** |
| **Visual Freshness (`fruit_quality`, n=500)** | **Accuracy / ROC-AUC** | **99.0% / 0.9984** |
| **Visual Freshness (`fruit_quality`, n=500)** | **Precision / Recall / F1** | **98.42% / 99.60% / 0.9901** (`tp=249, fp=4, tn=246, fn=1`) |

![Food Vision CNN Diagnostics](./figures/food_vision_diagnostics.png)

---

## 6. Cloud Multimodal Gemini & Offline NLP Pipeline
- **Cloud Path (`supabase/functions/ai-intake/index.ts`):** Calls Google **Gemini 2.5 Flash** (`responseMimeType: 'application/json'`, `temperature: 0.1`) with kitchen notes and tray photos when deployed with `GEMINI_API_KEY`.
- **On-Device Vision + NLP Fallback (`frontend/src/lib/aiIntakeAssistant.ts`):** When no cloud API key is active, uploaded photos run live through **`MobileNetV3-Small` ONNX (`onnxruntime-web`)** for category identification + freshness triage, while free-text notes run through deterministic kitchen NLP extraction (`extractSurplusFromTextLocal`) for quantities, prep age, and Indian cuisine allergens (`paneer`/`curd`/`ghee` → `dairy`, `roti`/`naan`/`maida` → `gluten`, `cashew`/`kaju`/`korma` → `nuts`).

---

## 7. Ethical Compliance, Limitations & Responsible AI
1. **Strict Scope Boundaries:** Neither the Vision CNN (`food_vision_v1.onnx`), Gemini intake assistant, nor the MLP expiry predictor certifies microbiological safety. Hard threshold eligibility (`evaluatePreliminaryScreening`), human donor review, and courier physical sign-off always override probabilistic hints.
2. **Dataset Transparency:** Image classification and spoilage triage use real public datasets (`ethz/food101` + `Genius-Society/fruit_quality`), while expiry-risk probabilities use domain-calibrated Bengaluru network distributions (`25,000` Colab T4 GPU run). Produce freshness cues catch visible rot/mold/bruising and do not measure temperature, pH, or internal bacterial spoilage.
3. **Privacy & Security:** Personal coordinates, contacts, and roles are guarded by Postgres RLS and server-side RPCs; image uploads are preprocessed in-browser or handled ephemerally without persisting tray photos in public storage buckets.

---

## 8. Open-Source & Dataset Citations
- **Public Vision Datasets:** Bossard et al., *Food-101* (`ethz/food101` on Hugging Face); `Genius-Society/fruit_quality` (Hugging Face agricultural fresh/rotten quality benchmark).
- **Frontend UI & Motion:** React 19, Vite 6, TypeScript, Tailwind CSS v4, `@base-ui/react`, `motion`, `@number-flow/react`, `lucide-react`, `sonner`, `zustand`.
- **Geospatial Maps & Data:** OpenStreetMap tile contributors (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`), Leaflet (`1.9.4`), `react-leaflet`, PostGIS (`Geography(Point, 4326)`).
- **Backend & AI/ML:** Supabase (Postgres, Auth, Realtime, Edge Functions / Deno), PyTorch & `torchvision` (`MobileNetV3-Small`), ONNX & `onnxruntime-web`, Scikit-learn, Google Gemini 2.5 Flash API, Vitest & Testing Library.
