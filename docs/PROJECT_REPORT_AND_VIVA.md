# Taste of Home 2.0 — Academic Project Report & Technical Viva Guide

**Project Title:** Taste of Home 2.0 (*Ghar Se Door, Ghar Jaisa Swaad*)  
**Domain:** AI/ML, End-to-End MLOps, Food Technology & Women Entrepreneurship  
**Initial Target Market:** Indore, Madhya Pradesh, India  

---

## 1. Abstract

**Taste of Home 2.0** is an AI-powered women-led homemade food marketplace built to connect students, hostel/PG residents, and working professionals in Indore with verified home chefs preparing regional Indian dishes. Unlike conventional food delivery apps that stop at order placement, Taste of Home embeds a **15-stage Machine Learning Operations (MLOps) pipeline** inside its core operations (**Taste Intelligence Engine**). The primary production ML module forecasts dish-level meal-slot demand using Gradient Boosted Regression Trees (`test RMSE = 1.7669`, `R² = 0.9725` on a chronological held-out split, outperforming the `5.5438` RMSE slot-mean baseline) and pairs predictions with empirical 90% intervals to guide zero-waste kitchen prep. Complementary modules provide content-based meal recommendations and transparent rule-based chef matching for custom requests. All experiments, model versions, inference logs, PSI/KS-test drift reports, champion-challenger retraining jobs, marketplace orders, and unit economics are persisted in a relational SQLite WAL database and governed through a 19-module RBAC Admin & MLOps Intelligence Center.

---

## 2. Introduction

Rapid educational and IT migration into Tier-2 Indian cities such as Indore has created a large population living away from home who rely on commercial restaurants or low-consistency mess facilities. Simultaneously, skilled home cooks—predominantly women—possess culinary expertise and kitchen infrastructure but lack structured demand visibility, food-waste planning tools, and hyperlocal logistics. Taste of Home 2.0 bridges both sides by pairing a regional tiffin marketplace with production ML engineering: demand forecasting, statistical drift detection, automated champion-challenger retraining, and human-governed model promotion and rollback.

---

## 3. Problem Statement

1. **Unpredictable Kitchen Demand & Food Waste**: Home chefs operating with 25–60 portion daily capacities suffer either stockouts or perishable waste when festival spikes, weekend dips, or hostel meal-slot shifts occur.
2. **Cold-Start & Hyperlocal Discovery Gaps**: Students from Maharashtra, Bihar, Gujarat, Punjab, Rajasthan, South India, and Bengal struggle to find authentic, Jain-compatible or budget-friendly homestyle meals nearby.
3. **Lack of MLOps Lifecycle Discipline in Student Food-Tech Prototypes**: Most academic ML apps embed static `.pkl` files without chronological splits, data leakage checks, experiment tracking, drift detection, quality-gated promotion, or rollback mechanisms.

---

## 4. Objectives

- Build a full-stack marketplace supporting regional dishes, Veg/Jain subscriptions, custom *Make My Craving* quotes (with strict post-approval payment), Hostel Group Ordering, and limited-batch Festival Boxes.
- Engineer a leakage-free **Food Demand Forecasting** pipeline evaluated via MAE, RMSE, and R² on a chronological held-out test set against a baseline.
- Implement all **15 required MLOps stages**—from data ingestion and validation to PSI/KS-test drift monitoring, delayed ground-truth labeling, automated retraining, and rollback.
- Enforce **strict scientific honesty** and **financial transparency**: never fabricate customer ratings, never claim rule-based matching is trained ML, omit live ML accuracy when actual labels are missing, and compute P&L directly from database ledger rows.

---

## 5. Literature Review & Market Gap

| System / Category | Strengths | Identified Gap Addressed by Taste of Home 2.0 |
| --- | --- | --- |
| Commercial Aggregators (Swiggy / Zomato) | Fast logistics, large restaurant catalogs | High commission burden, commercial oil/spice profiles, no small-batch home-chef waste planner |
| Unorganized Tiffin Networks | Home-style pricing | Zero digital menu/dietary (Jain) transparency, manual WhatsApp ordering, no demand forecasting |
| Academic ML Prototypes | Offline notebook accuracy | Static models without chronological validation, registry states, drift detection, or rollback |

---

## 6. System Architecture

```
+-------------------------------------------------------------------+
|               React 19 + Vite SPA (src/App.tsx)                   |
|  Marketplace | Subscriptions | Cravings | Chef Portal | Admin/ML |
+----------------------------------+--------------------------------+
                                   | REST + Bearer HMAC Auth
                                   v
+-------------------------------------------------------------------+
|          Express API & RBAC Layer (server.ts, src/routes/)        |
|  Auth/RBAC | Marketplace & Finance | ML Serving & MLOps Control   |
+-----------------+----------------------------------+--------------+
                  |                                  |
                  v                                  v
+---------------------------------+   +-----------------------------+
|    Taste Intelligence Engine    |   |    SQLite WAL Database      |
|  - Forecasting (RF / GBDT)      |   |  (data/taste_of_home.db)    |
|  - Recommender (Content-Based)  |   |  - Marketplace & Finance    |
|  - Chef Matcher (Rule-Based)    |   |  - ml_experiments / ml_runs |
|  - Drift (PSI + KS-Test)        |   |  - ml_models / logs / drift |
|  - Retraining Orchestrator      |   |  - ml_retraining_jobs/audit |
+---------------------------------+   +-----------------------------+
```

---

## 7. Technology Stack & Environment Adaptation

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons.
- **Backend:** Node.js (`v22.23+`), Express 4, `tsx`, custom `scrypt` + HMAC-SHA256 RBAC authentication.
- **Database:** Built-in `node:sqlite` (`DatabaseSync`) configured with `PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 5000`, `PRAGMA synchronous = NORMAL`, `PRAGMA foreign_keys = ON`, and 14 relational/MLOps indexes.
- **ML & MLOps Runtime Adaptation:** A Phase 1 feasibility audit of the target runtime container verified that Python `pip`, `scikit-learn`, `mlflow`, `evidently`, `fastapi`, and `streamlit` were absent, whereas Node.js 22 with native SQLite and TypeScript were natively available. Rather than faking ML behind mock JSON, all ML algorithms (CART regression trees, Random Forest, Gradient Boosted Trees, standardizers, PSI/KS-test drift detectors, registry state machine, and serving APIs) were implemented natively in TypeScript (`src/ml/*`) with persistent JSON model artifacts (`artifacts/models/`) and SQLite telemetry.

---

## 8. Data Engineering & Leakage Prevention

- **Corpus (`src/ml/dataset.ts`):** `3,720` deterministic seeded rows (`120` days from `2026-08-01` to `2026-11-28` across `15` dishes and `7` regional cuisines in Indore), flagged explicitly as `synthetic_indore_v1`.
- **Validation (`src/ml/validation.ts`):** Enforces valid ISO dates, meal slots, cuisines, positive prices/capacities, and **bans target leakage fields** (`actual_demand`, `same_day_orders`, `future_7d_avg`).
- **Chronological Split (`src/ml/preprocessing.ts`):** Strict temporal split at `2026-11-04` (`2,976` training rows, `744` held-out test rows). Standard scalers (`mean`, `std`) are fit **strictly on training rows** and applied to test/inference inputs.

---

## 9. Machine Learning Modules

### A. Food Demand Forecasting & Waste Reduction (`src/ml/models.ts`, `src/ml/forecasting.ts`)
- **Models:** Random Forest (`24` trees, depth `8`, `55%` feature subsampling) and Gradient Boosted Regression Trees (`45` estimators, learning rate `0.12`, depth `4`, `85%` subsample).
- **Waste Reduction Logic:** Combines point prediction, empirical 90% residual interval `[lower, upper]`, confirmed orders, and chef kitchen capacity (`recommended_prep_quantity = clamp(targetPrep, confirmedOrders, chefCapacity)`) with explicit `overproduction_risk` classification.

### B. Personalized Recommender (`src/ml/recommender.ts`)
- Uses `content_based_metadata_filtering` over live dish metadata (cuisine, category, price vs. budget, meal slot, vegetarian/Jain compatibility, chef availability).

### C. Smart Chef Matcher (`src/ml/chefMatcher.ts`)
- Uses `deterministic_weighted_scoring` across Indore locality distance vs. delivery radius, regional cuisine match, signature dish keyword match, slot support, and capacity—transparently documented as a weighted formula, **not** a trained ML model.

---

## 10. End-to-End 15-Stage MLOps Pipeline

1. **Ingestion** (`generateSyntheticIndoreDataset` + `data/indore_synthetic_demand.json`)
2. **Validation** (`validateDataset` schema & leakage guard)
3. **Preprocessing** (`chronologicalTrainTestSplit` + `fitPreprocessor` / `transformDataset`)
4. **Training** (`trainDemandModel` for RF & GBDT)
5. **Evaluation** (`evaluateRegression`: MAE, RMSE, R², MAPE vs. `HistoricalSlotMeanBaseline_v1`)
6. **Experiment Tracking** (`ml_experiments`, `ml_runs` storing hyperparams, dataset fingerprint, metrics, artifact path)
7. **Model Registry** (`ml_models` enforcing `Candidate -> Validated -> Production -> Archived` or `Rejected`)
8. **Serving API** (`POST /api/ml/predict`, `POST /api/ml/predict/batch` with active version caching)
9. **Production Logging** (`ml_prediction_logs` recording inputs, prediction, status, and millisecond latency)
10. **Data Drift Monitoring** (`src/ml/drift.ts`: 10-bin PSI + two-sample KS-test + Jeffreys-smoothed categorical PSI; thresholds `PSI >= 0.25` or `KS p < 0.01`)
11. **Model Performance Monitoring** (`src/ml/monitoring.ts`: reports `labels_unavailable` when unlabeled; computes live MAE/RMSE/R² once delayed actuals arrive via `POST /api/ml/actuals`)
12. **Automated Retraining** (`src/ml/retraining.ts`: triggers on `max_psi >= 0.25` or labeled rows threshold)
13. **Champion vs. Challenger Comparison** (evaluates both models on the **exact same chronological holdout set**)
14. **Controlled Promotion** (quality gate blocks `Rejected` or degraded models; atomic promotion archives prior production version)
15. **Rollback** (`POST /api/ml/models/rollback` restores prior version and invalidates serving cache immediately)

---

## 11. Marketplace, Group Ordering & Financial Ledger

- **Marketplace Entities:** Users, Chefs, Dishes, Orders, Verified Reviews (foreign-keyed to delivered orders), Subscriptions, Craving Requests + Proposals, Hostel Group Orders + Items, Festival Boxes + Pre-orders, Category Commission Config (`finance_config`), and Chef Payouts (`chef_payouts`).
- **Financial Unit Economics:** For each paid order, the backend computes gross amount, category commission (default `20%`, editable `5%–40%`), net chef payout, delivery cost, packaging cost, `2%` payment gateway fee, discounts, and refunds—deriving Contribution Margin and Operating Profit directly from SQLite rows.

---

## 12. Security, RBAC & Data Transparency

- Passwords hashed with per-user 16-byte random salts via `crypto.scryptSync` and verified via `crypto.timingSafeEqual`.
- Session tokens signed with `HMAC-SHA256` and kept **strictly in JavaScript memory** (immune to `localStorage` XSS exfiltration).
- All `/api/admin/*`, `/api/chef/*`, `/api/customer/*`, and mutating `/api/ml/*` routes enforce `requireRole(...)`.
- Demo seed rows (`is_demo_seed = 1`) and synthetic ML training data (`synthetic_indore_v1`) are explicitly flagged across both database schemas and UI footers.

---

## 13. Experimental Results & Evaluation

| Model | Dataset Split | MAE | RMSE | R² | Duration | Registry State |
| --- | --- | --- | --- | --- | --- | --- |
| `HistoricalSlotMeanBaseline_v1` | Holdout (`n=744`) | `3.9478` | `5.5438` | `0.7292` | — | Reference Baseline |
| `DemandRandomForestRegressor` (`v1`) | Train (`n=2976`) | `1.2976` | `1.6616` | `0.9760` | `1,889 ms` | `Archived` |
| `DemandRandomForestRegressor` (`v1`) | Holdout (`n=744`) | `1.8082` | `2.4798` | `0.9458` | `1,889 ms` | `Archived` |
| `DemandGradientBoostingRegressor` (`v2`) | Train (`n=2976`) | `1.1172` | `1.4241` | `0.9824` | `2,852 ms` | **`Production`** |
| `DemandGradientBoostingRegressor` (`v2`) | Holdout (`n=744`) | **`1.3751`** | **`1.7669`** | **`0.9725`** | `2,852 ms` | **`Production`** |

- **Drift Verification:** Matching-distribution batches yield `no_drift`; controlled festival/price-shift batches yield `drift_detected` (`PSI >= 0.25`) and trigger champion-challenger retraining.
- **Quality Gate Verification:** Intentionally underfit candidates (`depth=1`, `nEstimators=2`) are marked `Rejected` and blocked (`HTTP 400`) from promotion.

---

## 14. Automated Testing & Real-Browser Verification

- **Unit & Integration Test Suite (`node:test`):** `18 / 18` tests passing across `src/ml/phase2.test.ts` through `phase7.test.ts`, `src/marketplace/phase8.test.ts`, and `src/phase11.integration.test.ts`.
- **Static Analysis & Build:** `tsc --noEmit` (`npm run lint`) passes with `0` errors; `vite build` succeeds cleanly.
- **Headless Chromium Verification (`playwright-cli`):** Verified desktop (`1440×900`) and mobile (`390×844`) views across Marketplace, Recommender, Group Orders, Festival Boxes, Cravings, Chef Portal, and live `POST /api/ml/predict` inference with `0` console errors and `200 OK` API responses.

---

## 15. Challenges & Honest Limitations

1. **Synthetic Training Corpus:** Because Taste of Home 2.0 is a pre-launch platform, historical demand records (`3,720` rows) are deterministically synthesized from plausible Indore seasonal/festival distributions rather than live merchant history. The automated retraining loop is ready to ingest real order actuals once marketplace volume scales.
2. **Delayed Ground Truth:** Real-time inference logs cannot evaluate accuracy until meal slots conclude and actual order quantities are posted; the monitoring dashboard explicitly renders `labels_unavailable` rather than guessing accuracy.
3. **Rule-Based Matching & Content Filtering:** Collaborative filtering requires real multi-user order matrices and is intentionally deferred until sufficient production interactions accumulate.

---

## 16. Future Roadmap

1. **Collaborative Filtering Hybridization:** Blend matrix factorization / item-item collaborative signals once real user order histories exceed cold-start thresholds.
2. **Automated Scheduled Cron Retraining:** Connect daily post-dinner SQLite order aggregates directly into `ml_prediction_logs.actual_demand` to trigger unattended nightly retraining.
3. **Hyperlocal Route Batching:** Optimize multi-drop delivery sequencing across Bhawarkuan and Vijay Nagar hostel clusters.

---

## 17. References

1. Breiman, L. (2001). *Random Forests*. Machine Learning, 45(1), 5–32.
2. Friedman, J. H. (2001). *Greedy Function Approximation: A Gradient Boosting Machine*. Annals of Statistics, 29(5), 1189–1232.
3. Sculley, D., et al. (2015). *Hidden Technical Debt in Machine Learning Systems*. NeurIPS.
4. Siddiqi, N. (2017). *Intelligent Credit Scoring* (Population Stability Index formulation). Wiley.
5. Massey, F. J. (1951). *The Kolmogorov-Smirnov Test for Goodness of Fit*. Journal of the American Statistical Association.
6. Node.js `node:sqlite` & `node:crypto` Official Documentation (Node.js v22 LTS).

---

## Appendix: Technical Competition Viva Q&A

**Q1. Why didn't you just use `train_test_split(shuffle=True)` on the demand dataset?**  
Shuffling time-series order data leaks future festival/trend patterns into the training set and inflates R² artificially. We implemented strict **chronological splitting** (`cutoffDate: 2026-11-04`), fit scalers exclusively on training rows, and explicitly reject leakage columns (`actual_demand`, `same_day_orders`) in `src/ml/validation.ts`.

**Q2. How do you detect data drift, and how do you avoid false positives on rare binary flags like `is_festival`?**  
Numerical features (`price`, `chef_capacity`, `rolling_7d_avg_demand`) use 10-bin **Population Stability Index (PSI)** plus a **two-sample Kolmogorov-Smirnov (KS) test**. Categorical/binary features (`meal_slot`, `customer_segment`, `cuisine`, `is_festival`) use **Jeffreys-smoothed PSI** `((count + 0.5) / (N + 0.5 * K))` so rare categories do not suffer extreme log-ratio distortion from `1e-4` floor clamping.

**Q3. How does your system handle real-time model accuracy when actual demand isn't known at prediction time?**  
It refuses to fabricate it. `PredictionMonitoringService` returns `status: 'labels_unavailable'` with `mae: null` until post-slot actual demand is attached via `POST /api/ml/actuals`, after which real MAE/RMSE/R² are computed.

**Q4. How do you prevent a bad retrained model from reaching customers?**  
Retraining runs a **same-holdout Champion vs. Challenger evaluation** and enforces quality gates (`minR2`, `maxMae`, `maxRmse`, `mustBeatBaseline`, and `mustBeatProductionIfPresent`). Underfit or degraded models are tagged `Rejected` in `ml_models` and blocked (`HTTP 400`) from promotion.

**Q5. Why is Smart Chef Matching rule-based instead of ML, and how is it labeled?**  
For cold-start custom food requests (*Make My Craving*), we lack historical chef-bid acceptance data. Using a transparent deterministic weighted score (`deterministic_weighted_scoring`) avoids inventing fake training labels and remains explainable to chefs and judges.

**Q6. How does Taste of Home actually reduce food waste rather than causing overcooking?**  
The forecast service caps `recommended_prep_quantity` using empirical 90% prediction intervals and chef capacity, ensures it never drops below `confirmed_orders`, and displays `potential_excess_units` and `overproduction_risk` directly in the Chef Portal before prep begins.
