import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSyntheticIndoreDataset,
  computeDatasetFingerprint,
} from './dataset';
import { validateDataset } from './validation';
import {
  chronologicalTrainTestSplit,
  fitPreprocessor,
  transformDataset,
} from './preprocessing';
import { evaluateRegression } from './metrics';
import {
  HistoricalSlotMeanBaseline,
  evaluateBaselineOnDataset,
} from './baseline';

test('synthetic dataset generation is deterministic and free of target leakage', () => {
  const run1 = generateSyntheticIndoreDataset({ days: 60, seed: 202602 });
  const run2 = generateSyntheticIndoreDataset({ days: 60, seed: 202602 });

  assert.equal(run1.length, run2.length);
  assert.ok(run1.length > 500, 'Expected multi-dish multi-slot dataset');
  assert.equal(
    computeDatasetFingerprint(run1),
    computeDatasetFingerprint(run2),
  );
  assert.equal(run1[0].data_source, 'synthetic_indore_v1');

  // Verify rolling 7d demand is not trivially identical to actual_demand
  const identicalCount = run1.filter(
    (r) =>
      r.rolling_7d_avg_demand === r.actual_demand &&
      r.prev_slot_demand === r.actual_demand,
  ).length;
  assert.ok(
    identicalCount / run1.length < 0.1,
    'Historical lag features must not leak current actual_demand',
  );
});

test('dataset validation accepts clean synthetic dataset and catches invalid records', () => {
  const records = generateSyntheticIndoreDataset({ days: 40, seed: 42 });
  const cleanReport = validateDataset(records);

  assert.equal(cleanReport.isValid, true);
  assert.equal(cleanReport.invalidCount, 0);
  assert.equal(cleanReport.dateRange.uniqueDates, 40);

  // Inject corrupted records (negative price, duplicate key, invalid slot)
  const corrupted = structuredClone(records);
  corrupted[0].price = -50;
  // @ts-expect-error testing runtime invalid slot handling
  corrupted[1].meal_slot = 'midnight_snack';
  corrupted.push({ ...records[2] }); // duplicate key

  const badReport = validateDataset(corrupted);
  assert.equal(badReport.isValid, false);
  assert.ok(badReport.issues.some((i) => i.code === 'OUT_OF_RANGE_PRICE'));
  assert.ok(badReport.issues.some((i) => i.code === 'INVALID_MEAL_SLOT'));
  assert.ok(badReport.issues.some((i) => i.code === 'DUPLICATE_COMPOSITE_KEY'));
});

test('chronological train/test split preserves strict temporal ordering', () => {
  const records = generateSyntheticIndoreDataset({ days: 50, seed: 101 });
  const split = chronologicalTrainTestSplit(records, 0.2);

  const maxTrainDate = split.train
    .map((r) => r.order_date)
    .sort()
    .at(-1)!;
  const minTestDate = split.test
    .map((r) => r.order_date)
    .sort()
    .at(0)!;

  assert.ok(
    maxTrainDate < minTestDate,
    `Expected maxTrainDate (${maxTrainDate}) < minTestDate (${minTestDate})`,
  );
  assert.equal(split.trainDateRange.uniqueDates, 40);
  assert.equal(split.testDateRange.uniqueDates, 10);
});

test('preprocessor fits scalers strictly on training data and transforms test rows', () => {
  const records = generateSyntheticIndoreDataset({ days: 30, seed: 7 });
  const split = chronologicalTrainTestSplit(records, 0.2);
  const state = fitPreprocessor(split.train);

  const trainMatrix = transformDataset(split.train, state);
  const testMatrix = transformDataset(split.test, state);

  assert.equal(trainMatrix.X.length, split.train.length);
  assert.equal(testMatrix.X.length, split.test.length);
  assert.equal(trainMatrix.X[0].length, state.featureNames.length);
  assert.equal(testMatrix.X[0].length, state.featureNames.length);
});

test('regression metrics compute exact MAE, RMSE, and R2', () => {
  const metrics = evaluateRegression([10, 20, 30], [12, 18, 30]);
  assert.equal(metrics.mae, 1.3333);
  assert.equal(metrics.rmse, 1.633);
  assert.ok(metrics.r2 > 0.95 && metrics.r2 <= 1);
});

test('baseline model fits and evaluates on held-out chronological test set', () => {
  const records = generateSyntheticIndoreDataset({ days: 120, seed: 202602 });
  const result = evaluateBaselineOnDataset(records, 0.2);

  assert.equal(result.modelType, 'historical_slot_mean_baseline');
  assert.ok(result.trainCount > result.testCount);
  assert.ok(result.testMetrics.mae > 0);
  assert.ok(result.testMetrics.rmse >= result.testMetrics.mae);

  const model = new HistoricalSlotMeanBaseline();
  assert.throws(() =>
    model.predictOne({
      dish_id: 'MH_PURANPOLI',
      cuisine: 'Maharashtra',
      meal_slot: 'lunch',
    }),
  );
});
