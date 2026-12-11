import { computeDatasetFingerprint } from './dataset';
import type {
  Cuisine,
  CustomerSegment,
  DatasetValidationReport,
  DemandRecord,
  DishCategory,
  MealSlot,
  Season,
  ValidationIssue,
} from './types';

export const VALID_MEAL_SLOTS: ReadonlySet<MealSlot> = new Set([
  'breakfast',
  'lunch',
  'dinner',
]);

export const VALID_CUISINES: ReadonlySet<Cuisine> = new Set([
  'Maharashtra',
  'Bihar',
  'Gujarat',
  'Punjab',
  'Rajasthan',
  'South India',
  'Bengal',
]);

export const VALID_DISH_CATEGORIES: ReadonlySet<DishCategory> = new Set([
  'thali_meal',
  'snack',
  'sweet_festive',
  'street_homestyle',
  'rice_combo',
]);

export const VALID_SEASONS: ReadonlySet<Season> = new Set([
  'winter',
  'summer',
  'monsoon',
  'festive_autumn',
]);

export const VALID_CUSTOMER_SEGMENTS: ReadonlySet<CustomerSegment> = new Set([
  'hostel_student',
  'pg_resident',
  'working_professional',
  'family_household',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateDataset(
  records: DemandRecord[],
): DatasetValidationReport {
  const issues: ValidationIssue[] = [];
  const seenKeys = new Set<string>();
  const uniqueDates = new Set<string>();
  const cuisineCounts: Record<string, number> = {};
  const mealSlotCounts: Record<string, number> = {};

  if (!Array.isArray(records) || records.length === 0) {
    issues.push({
      severity: 'error',
      code: 'EMPTY_DATASET',
      message: 'Dataset contains zero records.',
    });
    return {
      isValid: false,
      recordCount: 0,
      validCount: 0,
      invalidCount: 0,
      dateRange: { start: null, end: null, uniqueDates: 0 },
      datasetFingerprint: 'empty',
      dataSourceLabel: 'unknown',
      issues,
      summaryStats: {
        avgActualDemand: 0,
        minActualDemand: 0,
        maxActualDemand: 0,
        avgPrice: 0,
        festivalRowCount: 0,
        cuisineCounts: {},
        mealSlotCounts: {},
      },
    };
  }

  let invalidRows = 0;
  let totalDemand = 0;
  let minDemand = Number.POSITIVE_INFINITY;
  let maxDemand = Number.NEGATIVE_INFINITY;
  let totalPrice = 0;
  let festivalRows = 0;
  let exactLeakageMatches = 0;

  records.forEach((row, idx) => {
    let rowHasError = false;

    const addRowError = (code: string, field: string, message: string) => {
      rowHasError = true;
      issues.push({ severity: 'error', code, field, rowIndex: idx, message });
    };

    if (!row.order_date || !ISO_DATE_RE.test(row.order_date)) {
      addRowError(
        'INVALID_DATE',
        'order_date',
        `Row ${idx}: invalid order_date "${row.order_date}". Expected YYYY-MM-DD.`,
      );
    } else {
      const parsed = Date.parse(`${row.order_date}T00:00:00Z`);
      if (Number.isNaN(parsed)) {
        addRowError(
          'UNPARSABLE_DATE',
          'order_date',
          `Row ${idx}: unparsable date "${row.order_date}".`,
        );
      } else {
        uniqueDates.add(row.order_date);
      }
    }

    if (!row.dish_id || typeof row.dish_id !== 'string') {
      addRowError('MISSING_DISH_ID', 'dish_id', `Row ${idx}: missing dish_id.`);
    }

    if (!VALID_MEAL_SLOTS.has(row.meal_slot)) {
      addRowError(
        'INVALID_MEAL_SLOT',
        'meal_slot',
        `Row ${idx}: unsupported meal_slot "${row.meal_slot}".`,
      );
    }

    if (!VALID_CUISINES.has(row.cuisine)) {
      addRowError(
        'INVALID_CUISINE',
        'cuisine',
        `Row ${idx}: unsupported cuisine "${row.cuisine}".`,
      );
    }

    if (!VALID_DISH_CATEGORIES.has(row.dish_category)) {
      addRowError(
        'INVALID_CATEGORY',
        'dish_category',
        `Row ${idx}: unsupported dish_category "${row.dish_category}".`,
      );
    }

    if (!VALID_SEASONS.has(row.season)) {
      addRowError(
        'INVALID_SEASON',
        'season',
        `Row ${idx}: unsupported season "${row.season}".`,
      );
    }

    if (!VALID_CUSTOMER_SEGMENTS.has(row.customer_segment)) {
      addRowError(
        'INVALID_SEGMENT',
        'customer_segment',
        `Row ${idx}: unsupported customer_segment "${row.customer_segment}".`,
      );
    }

    if (
      typeof row.day_of_week !== 'number' ||
      !Number.isInteger(row.day_of_week) ||
      row.day_of_week < 0 ||
      row.day_of_week > 6
    ) {
      addRowError(
        'INVALID_DAY_OF_WEEK',
        'day_of_week',
        `Row ${idx}: day_of_week must be integer 0..6.`,
      );
    }

    if (row.is_festival !== 0 && row.is_festival !== 1) {
      addRowError(
        'INVALID_FESTIVAL_FLAG',
        'is_festival',
        `Row ${idx}: is_festival must be 0 or 1.`,
      );
    }

    if (
      typeof row.price !== 'number' ||
      !Number.isFinite(row.price) ||
      row.price <= 0 ||
      row.price > 5000
    ) {
      addRowError(
        'OUT_OF_RANGE_PRICE',
        'price',
        `Row ${idx}: price ${row.price} is out of allowed bounds (0, 5000].`,
      );
    }

    if (
      typeof row.chef_capacity !== 'number' ||
      !Number.isFinite(row.chef_capacity) ||
      row.chef_capacity < 1 ||
      row.chef_capacity > 500
    ) {
      addRowError(
        'OUT_OF_RANGE_CAPACITY',
        'chef_capacity',
        `Row ${idx}: chef_capacity ${row.chef_capacity} must be in [1, 500].`,
      );
    }

    if (
      typeof row.actual_demand !== 'number' ||
      !Number.isFinite(row.actual_demand) ||
      row.actual_demand < 0 ||
      row.actual_demand > 1000
    ) {
      addRowError(
        'OUT_OF_RANGE_DEMAND',
        'actual_demand',
        `Row ${idx}: actual_demand ${row.actual_demand} must be in [0, 1000].`,
      );
    }

    if (
      typeof row.rolling_7d_avg_demand !== 'number' ||
      !Number.isFinite(row.rolling_7d_avg_demand) ||
      row.rolling_7d_avg_demand < 0
    ) {
      addRowError(
        'INVALID_ROLLING_DEMAND',
        'rolling_7d_avg_demand',
        `Row ${idx}: rolling_7d_avg_demand must be >= 0.`,
      );
    }

    const compositeKey = `${row.order_date}__${row.dish_id}__${row.meal_slot}`;
    if (seenKeys.has(compositeKey)) {
      addRowError(
        'DUPLICATE_COMPOSITE_KEY',
        'record_id',
        `Row ${idx}: duplicate (order_date, dish_id, meal_slot) key ${compositeKey}.`,
      );
    } else {
      seenKeys.add(compositeKey);
    }

    if (row.prev_slot_demand === row.actual_demand && row.rolling_7d_avg_demand === row.actual_demand) {
      exactLeakageMatches++;
    }

    if (rowHasError) {
      invalidRows++;
    } else {
      totalDemand += row.actual_demand;
      minDemand = Math.min(minDemand, row.actual_demand);
      maxDemand = Math.max(maxDemand, row.actual_demand);
      totalPrice += row.price;
      if (row.is_festival === 1) festivalRows++;
      cuisineCounts[row.cuisine] = (cuisineCounts[row.cuisine] ?? 0) + 1;
      mealSlotCounts[row.meal_slot] =
        (mealSlotCounts[row.meal_slot] ?? 0) + 1;
    }
  });

  if (records.length >= 20 && exactLeakageMatches / records.length > 0.4) {
    issues.push({
      severity: 'error',
      code: 'SUSPECTED_TARGET_LEAKAGE',
      message: `More than 40% of rows have historical features identically equal to actual_demand (${exactLeakageMatches}/${records.length}).`,
    });
  }

  const sortedDates = Array.from(uniqueDates).sort();
  const validCount = records.length - invalidRows;
  const hasErrors = issues.some((i) => i.severity === 'error');

  return {
    isValid: !hasErrors,
    recordCount: records.length,
    validCount,
    invalidCount: invalidRows,
    dateRange: {
      start: sortedDates[0] ?? null,
      end: sortedDates[sortedDates.length - 1] ?? null,
      uniqueDates: sortedDates.length,
    },
    datasetFingerprint: computeDatasetFingerprint(records),
    dataSourceLabel: records[0]?.data_source ?? 'synthetic_indore_v1',
    issues,
    summaryStats: {
      avgActualDemand:
        validCount > 0 ? Number((totalDemand / validCount).toFixed(2)) : 0,
      minActualDemand: validCount > 0 ? minDemand : 0,
      maxActualDemand: validCount > 0 ? maxDemand : 0,
      avgPrice:
        validCount > 0 ? Number((totalPrice / validCount).toFixed(2)) : 0,
      festivalRowCount: festivalRows,
      cuisineCounts,
      mealSlotCounts,
    },
  };
}
