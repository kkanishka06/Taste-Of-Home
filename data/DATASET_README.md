# Taste of Home 2.0 — Demonstration Dataset Specification

> **Important Disclosure:** All records in `data/indore_synthetic_demand.json` are **synthetic demonstration data** (`data_source: "synthetic_indore_v1"`). They are designed to model realistic Indore regional homemade food demand dynamics (hostel meal slots, weekend peaks, festive spikes, and seasonal shifts) for verifying the MLOps pipeline. **Synthetic evaluation metrics must never be presented as proof of live market performance.**

## Schema & Leakage Prevention

| Field | Type | Description | Leakage-Safe? |
| :--- | :--- | :--- | :--- |
| `record_id` | string | Unique composite ID (`SYN-<date>-<dish>-<slot>`) | Identifier |
| `order_date` | YYYY-MM-DD | Target meal service date | Feature |
| `dish_id`, `dish_name` | string | Dish identifier from 15-dish regional catalog | Feature |
| `cuisine` | enum | Maharashtra, Bihar, Gujarat, Punjab, Rajasthan, South India, Bengal | Feature |
| `dish_category` | enum | `thali_meal`, `snack`, `sweet_festive`, `street_homestyle`, `rice_combo` | Feature |
| `meal_slot` | enum | `breakfast`, `lunch`, `dinner` | Feature |
| `day_of_week` | 0–6 | Day of week (`0 = Sunday`) | Feature |
| `season` | enum | `winter`, `summer`, `monsoon`, `festive_autumn` | Feature |
| `is_festival` | 0 \| 1 | Festival day indicator (e.g., Ganesh Chaturthi, Diwali, Chhath) | Feature |
| `price` | number (INR) | Effective unit meal price | Feature |
| `customer_segment` | enum | `hostel_student`, `pg_resident`, `working_professional`, `family_household` | Feature |
| `chef_capacity` | integer | Available kitchen capacity for that slot | Feature |
| `prev_slot_demand` | number | Previous historical observation strictly `< order_date` | Lag Feature |
| `rolling_7d_avg_demand` | number | Trailing 7-observation mean strictly `< order_date` | Lag Feature |
| `local_demand_trend` | number | Trailing 7d vs prior 14d demand ratio strictly `< order_date` | Lag Feature |
| `actual_demand` | integer | Target units demanded on `order_date` | Target |
