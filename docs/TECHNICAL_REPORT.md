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

## 5. On-Device Triple-Head 20-Dish Food Vision CNN (`MobileNetV3-Large` ONNX)

To identify specific surplus dishes and visual freshness directly in the browser with zero API keys required (even in offline Demo Mode), we trained a multi-task **MobileNetV3-Large** network on **Google Colab NVIDIA L4 GPU** (`PyTorch 2.14.1+cu130`, `ml/train_food_vision_a100.py`) across `10,880` training photographs and `2,536` held-out evaluation photographs.

### 5.1 Real Public Hugging Face Datasets
1. **Indian Dishes (`rajistics/indian_food_images` + `bharat-raghunathan/indian-foods-dataset`):** `5,837` training and `1,317` held-out test photos spanning *Biryani, Dal/Curry, Paneer, Chole Bhature, Masala Dosa, Idli, Roti/Naan, Samosa & Pakora, Pav Bhaji, Dhokla, Kathi Rolls & Momos, Jalebi,* and *Kulfi*.
2. **Global Bakery, Salads, Produce & Dairy (`ethz/food101`):** `2,193` training and `609` held-out validation photos expanding coverage across *Fried Rice, Pizza/Sandwiches, Cakes, Donuts/Buns, Fresh Salads,* and *Chilled Dairy Desserts*.
3. **Visual Freshness & Spoilage Triage (`Genius-Society/fruit_quality`):** `2,400` balanced training photographs (`1,200` fresh, `1,200` rotten across seven produce varieties) and `500` held-out test photographs (`250` fresh, `250` rotten), paired with `fresh_fruits` dish labels plus weighted soft-fresh regularization (`weight = 0.35`) on plated culinary dishes.

### 5.2 Multi-Task Architecture & ONNX Deployment (`frontend/public/models/food_vision_v1.onnx`)
- **Backbone:** `MobileNetV3-Large` (ImageNet-1K pretraining) → `960`-dim pooled embedding → shared `Linear(960, 256) + Hardswish + Dropout(0.25)` adapter → three simultaneous heads:
  - `dish_head`: `Linear(256, 20)` predicting 20 ZeroWaste dishes (`CrossEntropyLoss`, `label_smoothing = 0.05`)
  - `category_head`: `Linear(256, 4)` predicting `cooked_meals`, `bakery_pastry`, `fresh_produce`, `dairy_chilled`
  - `freshness_head`: `Linear(256, 1)` binary visual freshness logit (`BCEWithLogitsLoss`)
- **Browser Export:** Single self-contained ONNX opset-17 graph (**`12.29 MB`**), verified at **`1.43e-6`** max numerical discrepancy against PyTorch across all three heads (`foodVisionMeta.json`, `version: 2026.12.2-dish20`), executed client-side via `onnxruntime-web/wasm` (fetching `/ort/ort-wasm-simd-threaded.wasm` directly via `wasmBinary`).

### 5.3 Held-Out Evaluation Metrics (Google Colab NVIDIA L4 GPU)

| Task / Dataset | Metric | Measured Result |
|---|---|---|
| **20-Dish Identification (`n=2,036`)** | **Top-1 / Top-3 Accuracy** | **91.16% / 96.95%** (`Macro-F1 0.9116`) |
| **Sample Per-Dish Accuracy** | **Held-Out Splits** | Masala Dosa **97.5%**, Biryani **95.7%**, Salad **96.4%**, Cakes **95.5%**, Dal **93.6%**, Chole Bhature **93.6%**, Dhokla **93.2%**, Paneer **92.7%** |
| **4-Category Classification (`n=2,036`)** | **Accuracy / Macro-F1** | **96.32% / 0.9459** (`Cooked 98%, Bakery 93%, Produce 98%, Dairy 88%`) |
| **Visual Freshness (`fruit_quality`, n=500)** | **Accuracy / ROC-AUC** | **99.20% / 0.9985** |
| **Visual Freshness (`fruit_quality`, n=500)** | **Precision / Recall / F1** | **98.81% / 99.60% / 0.9920** (`tp=249, fp=3, tn=247, fn=1`) |

![Food Vision CNN Diagnostics](./figures/food_vision_diagnostics.png)

---

## 6. Cloud Multimodal Gemini & Offline NLP Pipeline
- **Cloud Path (`supabase/functions/ai-intake/index.ts`):** Calls Google **Gemini 2.5 Flash** (`responseMimeType: 'application/json'`, `temperature: 0.1`) for rich text extraction when `GEMINI_API_KEY` is configured.
- **Photo-First On-Device Vision + NLP (`frontend/src/lib/aiIntakeAssistant.ts`):** Whenever a tray photo is uploaded, ZeroWaste executes the **on-device 20-dish `MobileNetV3-Large` ONNX model (`onnxruntime-web`)** first with zero network image upload—naming the dish, picking storage/allergen/dietary defaults, and surfacing a visual freshness score—while deterministic kitchen NLP extraction (`extractSurplusFromTextLocal`) parses quantities, prep age, and free-text allergens (`paneer`/`curd`/`ghee` → `dairy`, `roti`/`naan`/`maida` → `gluten`, `cashew`/`kaju`/`korma` → `nuts`).

---

## 7. Ethical Compliance, Limitations & Responsible AI
1. **Strict Scope Boundaries:** Neither the 20-dish Vision CNN (`food_vision_v1.onnx`), Gemini intake assistant, nor the MLP expiry predictor certifies microbiological safety. Hard threshold eligibility (`evaluatePreliminaryScreening`), human donor review, and courier physical sign-off always override probabilistic hints.
2. **Dataset Transparency:** Image classification and spoilage triage use real public datasets (`rajistics/indian_food_images`, `bharat-raghunathan/indian-foods-dataset`, `ethz/food101`, `Genius-Society/fruit_quality`), while expiry-risk probabilities use domain-calibrated Bengaluru network distributions (`25,000` Colab T4 GPU run). Produce freshness cues catch visible rot/mold/bruising and do not measure temperature, pH, or internal bacterial spoilage.
3. **Privacy & Security:** Personal coordinates, contacts, and roles are guarded by Postgres RLS and server-side RPCs; tray images are processed locally inside the browser's ONNX WebAssembly runtime without uploading raw donor photos.

---

## 8. Open-Source & Dataset Citations
- **Public Vision Datasets:** `rajistics/indian_food_images` & `bharat-raghunathan/indian-foods-dataset` (Hugging Face Indian cuisine benchmarks); Bossard et al., *Food-101* (`ethz/food101` on Hugging Face); `Genius-Society/fruit_quality` (Hugging Face agricultural fresh/rotten quality benchmark).
- **Frontend UI & Motion:** React 19, Vite 6, TypeScript, Tailwind CSS v4, `@base-ui/react`, `motion`, `@number-flow/react`, `lucide-react`, `sonner`, `zustand`.
- **Geospatial Maps & Data:** OpenStreetMap tile contributors (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`), Leaflet (`1.9.4`), `react-leaflet`, PostGIS (`Geography(Point, 4326)`).
- **Backend & AI/ML:** Supabase (Postgres, Auth, Realtime, Edge Functions / Deno), PyTorch & `torchvision` (`MobileNetV3-Large`, `SpoilageRiskMLP`), ONNX & `onnxruntime-web`, Scikit-learn, Google Gemini 2.5 Flash API, Vitest & Testing Library.
