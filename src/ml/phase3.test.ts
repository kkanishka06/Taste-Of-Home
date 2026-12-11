import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSyntheticIndoreDataset } from './dataset';
import {
  predictDishDemandWithWastePlan,
  runFullTrainingComparison,
  trainDemandModel,
} from './forecasting';
import { predictBatchFromArtifact } from './models';
import { chronologicalTrainTestSplit, transformDataset } from './preprocessing';

test('Random Forest and Gradient Boosting beat baseline on held-out chronological test set', () => {
  const records = generateSyntheticIndoreDataset({ days: 120, seed: 202602 });
  const report = runFullTrainingComparison(records, 0.2);

  assert.equal(report.models.length, 2);
  const rf = report.models.find((m) => m.algorithm === 'random_forest')!;
  const gbdt = report.models.find((m) => m.algorithm === 'gradient_boosting')!;

  assert.ok(rf, 'Random Forest model should be trained');
  assert.ok(gbdt, 'Gradient Boosting model should be trained');

  // Both ML models must outperform the non-ML slot-mean baseline on held-out test set
  assert.ok(
    rf.testMetrics.rmse < report.baseline.testMetrics.rmse,
    `Expected RF RMSE (${rf.testMetrics.rmse}) < baseline RMSE (${report.baseline.testMetrics.rmse})`,
  );
  assert.ok(
    gbdt.testMetrics.rmse < report.baseline.testMetrics.rmse,
    `Expected GBDT RMSE (${gbdt.testMetrics.rmse}) < baseline RMSE (${report.baseline.testMetrics.rmse})`,
  );
  assert.ok(rf.testMetrics.r2 > 0.78, `Expected RF R² > 0.78, got ${rf.testMetrics.r2}`);
  assert.ok(gbdt.testMetrics.r2 > 0.78, `Expected GBDT R² > 0.78, got ${gbdt.testMetrics.r2}`);

  // Feature importances must sum close to 1
  const rfImportanceSum = rf.featureImportances.reduce(
    (s, f) => s + f.importance,
    0,
  );
  assert.ok(rfImportanceSum > 0.98 && rfImportanceSum <= 1.02);
});

test('serialized trained artifact reproduces exact predictions after JSON roundtrip', () => {
  const records = generateSyntheticIndoreDataset({ days: 60, seed: 99 });
  const artifact = trainDemandModel(records, {
    algorithm: 'gradient_boosting',
    testRatio: 0.2,
  });

  const roundtripped = JSON.parse(JSON.stringify(artifact));
  const split = chronologicalTrainTestSplit(records, 0.2);
  const { X } = transformDataset(split.test, roundtripped.preprocessor);

  const predsOriginal = predictBatchFromArtifact(artifact, X);
  const predsRestored = predictBatchFromArtifact(roundtripped, X);

  assert.deepEqual(predsOriginal, predsRestored);
});

test('demand prediction output computes valid prediction interval and waste-safe prep quantity', () => {
  const records = generateSyntheticIndoreDataset({ days: 90, seed: 202602 });
  const artifact = trainDemandModel(records, {
    algorithm: 'random_forest',
    testRatio: 0.2,
  });

  const sample = records[records.length - 1];
  const output = predictDishDemandWithWastePlan(artifact, sample, 10);

  assert.ok(output.predicted_quantity >= 0);
  assert.ok(output.prediction_interval.lower <= output.predicted_quantity);
  assert.ok(output.prediction_interval.upper >= output.predicted_quantity);
  assert.ok(output.recommended_prep_quantity >= 10);
  assert.ok(output.recommended_prep_quantity <= sample.chef_capacity);
});
