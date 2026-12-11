export type MealSlot = 'breakfast' | 'lunch' | 'dinner';

export type DishCategory =
  | 'thali_meal'
  | 'snack'
  | 'sweet_festive'
  | 'street_homestyle'
  | 'rice_combo';

export type Cuisine =
  | 'Maharashtra'
  | 'Bihar'
  | 'Gujarat'
  | 'Punjab'
  | 'Rajasthan'
  | 'South India'
  | 'Bengal';

export type Season = 'winter' | 'summer' | 'monsoon' | 'festive_autumn';

export type CustomerSegment =
  | 'hostel_student'
  | 'pg_resident'
  | 'working_professional'
  | 'family_household';

export interface DishCatalogItem {
  dishId: string;
  dishName: string;
  cuisine: Cuisine;
  dishCategory: DishCategory;
  basePriceInr: number;
  supportedSlots: MealSlot[];
  isVegetarian: boolean;
  isJainSupported: boolean;
  defaultPrepMinutes: number;
  baseDailyDemand: number;
  typicalChefCapacity: number;
}

export interface DemandRecord {
  record_id: string;
  order_date: string; // YYYY-MM-DD
  dish_id: string;
  dish_name: string;
  cuisine: Cuisine;
  dish_category: DishCategory;
  meal_slot: MealSlot;
  day_of_week: number; // 0 (Sun) - 6 (Sat)
  season: Season;
  is_festival: 0 | 1;
  festival_name: string | null;
  price: number;
  customer_segment: CustomerSegment;
  chef_capacity: number;
  // Strictly historical features computed strictly from dates < order_date (no target leakage)
  prev_slot_demand: number;
  rolling_7d_avg_demand: number;
  local_demand_trend: number; // ratio of recent 7d vs prior 14d (clipped)
  // Target variable
  actual_demand: number;
  // Provenance marker
  data_source: 'synthetic_indore_v1';
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  rowIndex?: number;
  field?: string;
}

export interface DatasetValidationReport {
  isValid: boolean;
  recordCount: number;
  validCount: number;
  invalidCount: number;
  dateRange: {
    start: string | null;
    end: string | null;
    uniqueDates: number;
  };
  datasetFingerprint: string;
  dataSourceLabel: string;
  issues: ValidationIssue[];
  summaryStats: {
    avgActualDemand: number;
    minActualDemand: number;
    maxActualDemand: number;
    avgPrice: number;
    festivalRowCount: number;
    cuisineCounts: Record<string, number>;
    mealSlotCounts: Record<string, number>;
  };
}

export interface TimeSplitResult {
  train: DemandRecord[];
  test: DemandRecord[];
  cutoffDate: string;
  trainDateRange: { start: string; end: string; uniqueDates: number };
  testDateRange: { start: string; end: string; uniqueDates: number };
}

export interface NumericScalerStats {
  mean: number;
  std: number;
}

export interface PreprocessorState {
  version: string;
  featureNames: string[];
  cuisines: Cuisine[];
  dishCategories: DishCategory[];
  mealSlots: MealSlot[];
  seasons: Season[];
  customerSegments: CustomerSegment[];
  numericFeatures: string[];
  scalers: Record<string, NumericScalerStats>;
}

export interface RegressionMetrics {
  mae: number;
  rmse: number;
  r2: number;
  mape: number;
  sampleCount: number;
}

export interface BaselineEvaluationResult {
  modelName: string;
  modelType: 'historical_slot_mean_baseline';
  datasetFingerprint: string;
  trainCount: number;
  testCount: number;
  cutoffDate: string;
  trainMetrics: RegressionMetrics;
  testMetrics: RegressionMetrics;
  dataDisclaimer: string;
}
