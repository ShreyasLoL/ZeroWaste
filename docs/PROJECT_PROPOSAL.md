# ZeroWaste — Project Proposal (Contest Submission)

**Category:** Social Impact — **S4: Food Surplus Redistribution**  
**Date:** December 10, 2026

---

## 1. Problem Statement & Justification
Institutional kitchens—restaurants, university hostels, hotels, and catering venues—frequently end service shifts with safe, excess prepared food (hot-held trays, baked goods, refrigerated dairy, and pantry items). Meanwhile, nearby NGOs, shelter kitchens, and community relief centres lack live visibility into what surplus is available nearby, whether it meets food-safety holding windows, whether cold-chain transport is required, and how quickly a volunteer courier can arrive before spoilage.

Coordination over ad-hoc phone calls and messaging groups breaks down on three critical dimensions:
1. **Spoilage under time pressure:** Cooked meals often have only a 1–4 hour safe pickup horizon.
2. **Allergen & thermal mismatches:** Unstructured messages miss critical allergens (`dairy`, `gluten`, `nuts`, `soy`, `eggs`, `sesame`, `shellfish`) or refrigerated/frozen handling needs.
3. **Inefficient routing & capacity waste:** Large batches fail when one small NGO is asked to take 150 servings alone, or when donors and NGOs are poorly matched across urban traffic.

ZeroWaste solves this with a real-time donor-to-NGO web platform combining **AI-assisted multimodal intake**, **calibrated ML uncollected-expiry forecasting**, **auditable deterministic safety rules**, **spatial OpenStreetMap coordination**, and **constrained multi-recipient allocation**.

---

## 2. Project Objectives
1. **Zero-Friction Donor Logging (`CreateDonationDialog`):** Allow kitchen staff to type an informal note (e.g., *"15 kg paneer biryani, 40 rotis, kept warm 45 mins ago"*) or attach a tray photo and auto-populate category, quantity, estimated servings, storage condition, and likely allergens in seconds.
2. **Real-Time Geospatial Discovery (`NgoDashboardPage` + Leaflet / OSM):** Provide NGOs with prioritized list and interactive Bengaluru OpenStreetMap views filtered by capacity, dietary requirements, avoided allergens, and urgency.
3. **Proactive ML Expiry-Risk Forecasting (`spoilageRiskModel.ts`):** Predict the probability that an open batch will expire uncollected given storage temperature regime, preparation age, remaining pickup window, cold-chain coverage, and Haversine proximity to compatible NGOs—highlighting at-risk batches early so coordinators prioritize dispatch.
4. **Hard Separation of Safety & AI:** Enforce strict separation between advisory AI/ML outputs and non-negotiable deterministic food-safety thresholds (`screening.ts`), courier physical verification (`CollectionVerificationDialog.tsx`), and human donor confirmation.
5. **Production-Grade Access Control & Offline Resilience:** Lock donor/NGO roles in PostgreSQL via RLS triggers and transactional RPCs while preserving a full zero-configuration Demo Mode for immediate evaluation.

---

## 3. AI / ML Tools & Techniques Used

| Component | AI / ML Technique | Role in Platform |
|---|---|---|
| **On-Device 20-Dish Food Vision CNN** (`ml/train_food_vision_a100.py`, `frontend/src/lib/foodVisionModel.ts`) | **Triple-Head MobileNetV3-Large (`12.29 MB` ONNX via `onnxruntime-web/wasm`)** trained on **NVIDIA L4 GPU** over 10,880 photos (`rajistics/indian_food_images`, `bharat-raghunathan/indian-foods-dataset`, `ethz/food101`, `Genius-Society/fruit_quality`) | Identifies 20 Indian & surplus dishes (**91.2% Top-1 / 97.0% Top-3**), classifies food categories (**96.3% acc**), pre-fills dietary/allergen tags, and runs freshness triage (**99.2% acc, 0.9985 ROC-AUC**) directly in-browser with zero API keys. |
| **Multimodal Cloud + Offline Intake Extractor** (`supabase/functions/ai-intake/index.ts`, `frontend/src/lib/aiIntakeAssistant.ts`) | **Gemini 2.5 Flash (Vision + Structured JSON NLP)** with **Deterministic Kitchen-Note NLP Fallback** | Combines vision detections and kitchen notes (`"15 kg paneer biryani, 40 rotis"`) into typed servings, holding temperatures, and Indian-cuisine allergen flags. |
| **Expiry-Risk Neural Network** (`ml/train_local_baseline.mjs`, `ml/train_spoilage_risk_colab.ipynb`, `frontend/src/lib/spoilageRiskModel.ts`) | **2-Hidden-Layer MLP (`17 → 32 → 16 → 1`, ReLU + Sigmoid)** trained with AdamW | Predicts calibrated probability (`0–100%`) of a donation expiring uncollected, and computes per-feature ablation drivers (`+X%` / `−X%` risk) directly inside the browser. |
| **Multi-Recipient Solver & Explainable Ranker** (`frontend/src/lib/matching.ts`, `frontend/src/lib/optimizer.ts`) | **Spatial Hash Grid k-NN + 7-Factor Explainable Scorer + Min-Cost Max-Flow / Gale-Shapley** | Ranks compatible matches transparently and supports splitting large surplus batches across multiple NGOs subject to capacity, expiry, and cold-chain constraints. |

---

## 4. Ethical Compliance & Responsible AI Principles
- **Human-in-the-Loop Food Safety:** AI intake pre-fills form controls and never auto-publishes a listing. Deterministic threshold rules (`screening.ts`), explicit disclaimers, and physical three-point courier verification at pickup remain mandatory before distribution.
- **No Unverifiable Physical-Safety Claims:** Both the ML expiry forecast and screening panel explicitly clarify that software models estimate operational collection risk and holding windows—never microbial or laboratory food safety.
- **Role Isolation & Minimal Data Exposure:** Postgres row-level security (`guard_profile_immutable_columns`) prevents clients from switching organizations or escalating privileges, and location pin pickers default to pickup entrances rather than personal residential addresses.
