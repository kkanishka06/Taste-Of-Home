# Taste of Home 2.0 — Ghar Se Door, Ghar Jaisa Swaad

An AI-powered women-led homemade food marketplace (initial launch market: **Indore, Madhya Pradesh**) engineered around a **15-stage end-to-end MLOps lifecycle**, **Food Waste Reduction**, **Content-Based Meal Recommendations**, **Transparent Deterministic Chef Matching**, **Hostel Group Ordering**, **Festival Food Boxes**, and a **19-Module Admin & ML Intelligence Center**.

---

## 1. Key Capabilities

### Taste Intelligence Engine
1. **Food Demand Forecasting (`src/ml/models.ts`, `src/ml/forecasting.ts`)**:
   - Trains **Random Forest** and **Gradient Boosted Regression Trees** on a 120-day Indore demand corpus (`3,720` records across `15` dishes and `7` regional cuisines) using strict **chronological train/test splitting** (`2,976` train / `744` held-out test) and fit-on-train-only preprocessing (`src/ml/preprocessing.ts`).
   - Evaluates **MAE**, **RMSE**, and **R²** against a slot-level historical mean baseline (`HistoricalSlotMeanBaseline_v1`).
   - Computes empirical **90% prediction intervals** (`residualQuantile90` + tree spread) and a **Food Waste Reduction Prep Planner** (bounded by confirmed orders and kitchen capacity, flagging `low` / `moderate` / `high` overproduction risk).
2. **Content-Based Personalized Recommender (`src/ml/recommender.ts`)**:
   - Filters active dishes by cuisine affinity, dietary rules (`Veg` / `Jain`), budget cap, meal slot, and kitchen availability without fabricating nonexistent user histories.
3. **Smart Chef Matching Engine (`src/ml/chefMatcher.ts`)**:
   - Ranks Indore women home chefs for custom *Make My Craving* requests via **transparent deterministic weighted scoring** (`deterministic_weighted_scoring` — explicitly labeled rule-based, not trained ML) using cuisine match, signature dish overlap, locality distance vs. delivery radius, slot availability, and remaining capacity.

### 15-Stage MLOps Pipeline (`src/ml/*`, `src/db/sqlite.ts`)
1. Data Ingestion (`src/ml/dataset.ts`, seeded `data/indore_synthetic_demand.json`)
2. Data Validation (`src/ml/validation.ts`)
3. Leakage-Free Preprocessing (`src/ml/preprocessing.ts`)
4. Model Training (`RandomForest` & `GradientBoosting` in `src/ml/models.ts`)
5. Held-Out Evaluation (`MAE`, `RMSE`, `R²`, `MAPE` in `src/ml/metrics.ts`)
6. Experiment Tracking (`ml_experiments` & `ml_runs` in SQLite)
7. Traceable Model Versioning (`ml_models` with `Candidate`, `Validated`, `Production`, `Rejected`, `Archived`)
8. Real-Time Model Serving (`POST /api/ml/predict`, `POST /api/ml/predict/batch` in `src/ml/serving.ts`)
9. Production Prediction & Latency Logging (`ml_prediction_logs`)
10. Statistical Data Drift Monitoring (10-bin **PSI** + two-sample **KS-Test** + Jeffreys-smoothed categorical PSI in `src/ml/drift.ts`)
11. Honest Ground-Truth Performance Monitoring (`labels_unavailable` omits fabricated live accuracy until delayed post-slot actuals arrive via `POST /api/ml/actuals`)
12. Automated Retraining Orchestrator (`src/ml/retraining.ts` — drift threshold & new labeled data triggers)
13. Same-Holdout Champion vs. Challenger Comparison (`ml_retraining_jobs`)
14. Quality-Gate Controlled Model Promotion (`POST /api/ml/models/:versionId/promote` — blocks `Rejected` candidates)
15. One-Click Production Rollback (`POST /api/ml/models/rollback` with immediate serving cache invalidation)

### Marketplace, Finance & RBAC (`src/marketplace/service.ts`, `src/auth/auth.ts`)
- **Regional Marketplace & Checkout**: Browse 15 dishes across 7 regional cuisines, filter by meal slot / Indore locality / Jain support, place orders with simulated payment success or failure, and submit reviews tied strictly to delivered orders.
- **Daily / Weekly / Monthly Subscriptions**: Configurable Veg/Jain tiffin plans with pause, resume, and skip-date extension rules.
- **Make My Craving**: Customers submit custom dish requests; payment is **strictly locked** until a chef submits a proposal and the customer approves it.
- **Hostel Group Ordering**: Students in Indore hostels (e.g., Bhawarkuan) pool orders into combined chef prep batches and split delivery fees with real calculated savings.
- **Festival Food Boxes**: Limited-inventory pre-orders (`Ganesh Chaturthi Ukadiche Modak`, `Diwali Mithai`, `Chhath Thekua`) with atomic inventory decrements.
- **Financial Ledger**: Tracks Gross Order Value (GOV), configurable category commissions (5%–40%), chef payouts, delivery/packaging/payment-gateway costs, discounts, refunds, contribution margin, and operating profit.
- **RBAC Security**: `scrypt` password hashing, HMAC-SHA256 Bearer tokens held in JS memory, `requireRole('customer' | 'chef' | 'admin')`, and first-run Admin Claim / environment passcode verification.

---

## 2. Verified Benchmark Results

Evaluated strictly on the chronological held-out test split (`2026-11-04` to `2026-11-28`, `n = 744`):

| Model / Version | Status | Train MAE / RMSE / R² | Held-Out Test MAE | Held-Out Test RMSE | Held-Out Test R² |
| --- | --- | --- | --- | --- | --- |
| `HistoricalSlotMeanBaseline_v1` | Baseline | — | `3.9478` | `5.5438` | `0.7292` |
| `v1` Random Forest (`MV-...-v1-56cbe3`) | `Archived` | `1.2976` / `1.6616` / `0.9760` | `1.8082` | `2.4798` | `0.9458` |
| `v2` Gradient Boosting (`MV-...-v2-bf1e88`) | `Production` | `1.1172` / `1.4241` / `0.9824` | **`1.3751`** | **`1.7669`** | **`0.9725`** |

---

## 3. Prerequisites & Local Setup (Windows, macOS & Linux)

### Prerequisites
- **Node.js `>= 22.14.0`** (required because persistence uses Node's built-in `node:sqlite` `DatabaseSync` module — zero native C++ build tools needed on Windows!)
- **npm `>= 10`**

Verify Node version:
```bash
node -v
```

### Quick Start (macOS / Linux / Git Bash)
```bash
npm install
npm run dev
```
Open `http://localhost:3000`. On first launch, `server.ts` automatically creates `data/taste_of_home.db` (SQLite WAL mode + relational/MLOps indexes), seeds the Indore marketplace & MLOps registry (`v1` Archived RF + `v2` Production GBDT), and logs 6 initial baseline forecasts.

### Windows Setup (PowerShell or Command Prompt)
1. Install dependencies:
   ```powershell
   npm install
   ```
2. Optional environment configuration (PowerShell):
   ```powershell
   Copy-Item .env.example .env
   ```
   *(If you leave `ADMIN_PASSCODE` unset, you can claim Admin access directly in the UI via **Sign In -> Admin Access -> First-Run Setup**.)*
3. Start the full-stack app on port `3000`:
   ```powershell
   npm run dev
   ```
4. Run all automated ML, Marketplace, and HTTP Integration tests (`18` tests):
   ```powershell
   npx tsx --test src/ml/*.test.ts src/marketplace/*.test.ts src/phase11.integration.test.ts
   ```
5. Type-check & build production bundle:
   ```powershell
   npm run lint
   npm run build
   ```
   > **Note for Windows `npm run clean`:** `package.json` defines `"clean": "rm -rf dist server.js"`. In Windows PowerShell/CMD, delete `dist` with `Remove-Item -Recurse -Force dist` or run `npm run clean` inside Git Bash.

### Optional Utility Scripts
- Regenerate synthetic Indore dataset: `npx tsx scripts/generate-dataset.ts`
- Run standalone Phase 3 training comparison: `npx tsx scripts/train-phase3.ts`
- Re-seed Phase 4 MLOps registry: `npx tsx scripts/seed-mlops-phase4.ts`

---

## 4. Demonstration Accounts

| Role | Email | Password / Access | Notes |
| --- | --- | --- | --- |
| Customer | `ananya.student@indore.in` | `TasteCustomer#2026` | 1-click autofill in Sign In modal |
| Customer | `rohan.pg@indore.in` | `TasteCustomer#2026` | Bhawarkuan hostel resident |
| Home Chef | `sunita.joshi@toh.in` | `TasteChef#2026` | 1-click autofill in Sign In modal (`Vijay Nagar`) |
| Home Chef | `rekha.sinha@toh.in` | `TasteChef#2026` | `Bhawarkuan` |
| Admin | Any email (e.g. `admin@tasteofhome.in`) | `ADMIN_PASSCODE` env var or First-Run Claim (8+ chars) | Unlocks 19-module Admin & ML Intelligence Center |

---

## 5. Live Competition Judge Demo Walkthrough (5–7 Minutes)

1. **Minute 0–1 — Customer Marketplace & Content-Based Recommender**:
   - Open `http://localhost:3000` -> show regional cuisine filters, `Jain Meals Only` toggle, and live **Content-Based Recommender** scores (`Match by cuisine + budget + slot`).
   - Switch to **Hostel Group Orders** (`Ahilya Bai Hostel Block B` showing combined prep + real delivery split savings) and **Festival Food Boxes** (live inventory).
2. **Minute 1–2 — Make My Craving & Smart Chef Matching**:
   - Sign in as Customer (`Fill Customer (Ananya)`) -> open **Cravings** -> point out `CRV-DEMO-1` and explain how **Smart Chef Matching** (`deterministic_weighted_scoring`) ranks eligible chefs, and how payment stays **locked** until proposal approval.
3. **Minute 2–3.5 — Women Home Chef Partner Portal & Food Waste Planner**:
   - Sign out -> Sign in as Chef (`Fill Chef Partner (Sunita Tai)`).
   - Run **ML Demand Forecast & Waste Reduction Planner** (`Puranpoli`, `Lunch`, `10` confirmed orders) -> show live output (`19.7` predicted units, `90% interval [16, 23]`, `20` recommended prep, `Moderate` risk, served by `v2` in `~3 ms`).
4. **Minute 3.5–5.5 — 19-Module Admin & 15-Stage MLOps Pipeline**:
   - Sign in via **Admin Access** -> tour **Platform Overview** and **Financial Management** (live editable 20% commission rules + SQLite P&L).
   - Open **ML Intelligence Center** -> run a live prediction & inspect top feature importances.
   - Open **Model Monitoring & Drift**: highlight honest **`labels_unavailable`** status (no fake accuracy), record a real actual demand (`POST /api/ml/actuals`) to see live MAE compute immediately, then click **Simulate Controlled Drift** to trigger **PSI + KS-Test** drift detection (`drift_detected`).
   - Open **Training & Auto-Retrain** -> run **Retrain with Controlled Drift Batch** and **Test Quality Gate Rejection (Underfit)** to demonstrate champion-vs-challenger gating.
   - Open **Model Registry** -> show `Candidate`, `Validated`, `Production`, `Rejected`, `Archived` states and execute a live **Rollback**.

---

## 6. Troubleshooting

- **`Error: Cannot find module 'node:sqlite'`**: Upgrade Node.js to **`22.14+`**.
- **Port `3000` already in use**: Set `PORT=3000` after freeing the port (`npx kill-port 3000` or stop existing `tsx` process).
- **Reset local database cleanly**: Stop the server, delete `data/taste_of_home.db*`, and run `npm run dev` — all schemas, indexes, marketplace seed, MLOps registry, and baseline prediction logs auto-initialize cleanly.
- **Additional Documentation**: Full 17-section Academic Project Report & Technical Viva Q&A is available in [`docs/PROJECT_REPORT_AND_VIVA.md`](docs/PROJECT_REPORT_AND_VIVA.md).
