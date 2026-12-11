import type {
  Cuisine,
  CustomerSegment,
  DemandRecord,
  DishCategory,
  MealSlot,
  NumericScalerStats,
  PreprocessorState,
  Season,
  TimeSplitResult,
} from './types';

const CUISINES: Cuisine[] = [
  'Maharashtra',
  'Bihar',
  'Gujarat',
  'Punjab',
  'Rajasthan',
  'South India',
  'Bengal',
];

const DISH_CATEGORIES: DishCategory[] = [
  'thali_meal',
  'snack',
  'sweet_festive',
  'street_homestyle',
  'rice_combo',
];

const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner'];

const SEASONS: Season[] = ['winter', 'summer', 'monsoon', 'festive_autumn'];

const CUSTOMER_SEGMENTS: CustomerSegment[] = [
  'hostel_student',
  'pg_resident',
  'working_professional',
  'family_household',
];

const NUMERIC_FEATURES = [
  'price',
  'chef_capacity',
  'prev_slot_demand',
  'rolling_7d_avg_demand',
  'local_demand_trend',
  'day_of_week_sin',
  'day_of_week_cos',
  'is_weekend',
  'is_festival',
];

/**
 * Time-aware chronological split by unique calendar dates.
 * Ensures zero date overlap or future-to-past leakage between train and test.
 */
export function chronologicalTrainTestSplit(
  records: DemandRecord[],
  testRatio = 0.2,
): TimeSplitResult {
  if (records.length < 10) {
    throw new Error('At least 10 records are required for chronological split.');
  }
  if (testRatio <= 0 || testRatio >= 0.6) {
    throw new Error(`testRatio must be in (0, 0.6), received ${testRatio}.`);
  }

  const sorted = [...records].sort((a, b) =>
    a.order_date.localeCompare(b.order_date),
  );
  const uniqueDates = Array.from(new Set(sorted.map((r) => r.order_date))).sort();
  if (uniqueDates.length < 3) {
    throw new Error('At least 3 unique dates are required to split train/test.');
  }

  const testDateCount = Math.max(1, Math.round(uniqueDates.length * testRatio));
  const splitIndex = uniqueDates.length - testDateCount;
  const cutoffDate = uniqueDates[splitIndex - 1];

  const train = sorted.filter((r) => r.order_date <= cutoffDate);
  const test = sorted.filter((r) => r.order_date > cutoffDate);

  if (train.length === 0 || test.length === 0) {
    throw new Error('Chronological split produced an empty train or test partition.');
  }

  return {
    train,
    test,
    cutoffDate,
    trainDateRange: {
      start: uniqueDates[0],
      end: cutoffDate,
      uniqueDates: splitIndex,
    },
    testDateRange: {
      start: uniqueDates[splitIndex],
      end: uniqueDates[uniqueDates.length - 1],
      uniqueDates: testDateCount,
    },
  };
}

function extractRawNumericValues(row: DemandRecord): Record<string, number> {
  const angle = (2 * Math.PI * row.day_of_week) / 7;
  const isWeekend = row.day_of_week === 0 || row.day_of_week === 6 ? 1 : 0;
  return {
    price: row.price,
    chef_capacity: row.chef_capacity,
    prev_slot_demand: row.prev_slot_demand,
    rolling_7d_avg_demand: row.rolling_7d_avg_demand,
    local_demand_trend: row.local_demand_trend,
    day_of_week_sin: Math.sin(angle),
    day_of_week_cos: Math.cos(angle),
    is_weekend: isWeekend,
    is_festival: row.is_festival,
  };
}

/**
 * Fits z-score scaling parameters strictly on the training partition.
 */
export function fitPreprocessor(trainRecords: DemandRecord[]): PreprocessorState {
  if (trainRecords.length === 0) {
    throw new Error('Cannot fit preprocessor on empty training set.');
  }

  const scalers: Record<string, NumericScalerStats> = {};
  const rawRows = trainRecords.map(extractRawNumericValues);

  for (const col of NUMERIC_FEATURES) {
    const vals = rawRows.map((r) => r[col]);
    const mean = vals.reduce((acc, v) => acc + v, 0) / vals.length;
    const variance =
      vals.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / vals.length;
    const std = Math.sqrt(variance);
    scalers[col] = {
      mean: Number(mean.toFixed(6)),
      std: std > 1e-8 ? Number(std.toFixed(6)) : 1,
    };
  }

  const featureNames: string[] = [
    ...NUMERIC_FEATURES,
    ...CUISINES.map((c) => `cuisine_${c}`),
    ...DISH_CATEGORIES.map((c) => `category_${c}`),
    ...MEAL_SLOTS.map((s) => `slot_${s}`),
    ...SEASONS.map((s) => `season_${s}`),
    ...CUSTOMER_SEGMENTS.map((s) => `segment_${s}`),
  ];

  return {
    version: 'prep-v1',
    featureNames,
    cuisines: CUISINES,
    dishCategories: DISH_CATEGORIES,
    mealSlots: MEAL_SLOTS,
    seasons: SEASONS,
    customerSegments: CUSTOMER_SEGMENTS,
    numericFeatures: NUMERIC_FEATURES,
    scalers,
  };
}

export function transformRecord(
  row: DemandRecord,
  state: PreprocessorState,
): number[] {
  const raw = extractRawNumericValues(row);
  const vec: number[] = [];

  for (const col of state.numericFeatures) {
    const stats = state.scalers[col];
    vec.push((raw[col] - stats.mean) / stats.std);
  }

  for (const c of state.cuisines) vec.push(row.cuisine === c ? 1 : 0);
  for (const cat of state.dishCategories)
    vec.push(row.dish_category === cat ? 1 : 0);
  for (const slot of state.mealSlots) vec.push(row.meal_slot === slot ? 1 : 0);
  for (const season of state.seasons) vec.push(row.season === season ? 1 : 0);
  for (const seg of state.customerSegments)
    vec.push(row.customer_segment === seg ? 1 : 0);

  return vec;
}

export function transformDataset(
  records: DemandRecord[],
  state: PreprocessorState,
): { X: number[][]; y: number[] } {
  const X = records.map((r) => transformRecord(r, state));
  const y = records.map((r) => r.actual_demand);
  return { X, y };
}
