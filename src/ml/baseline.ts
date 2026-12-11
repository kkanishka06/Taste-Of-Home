import { computeDatasetFingerprint } from './dataset';
import { evaluateRegression } from './metrics';
import { chronologicalTrainTestSplit } from './preprocessing';
import type { BaselineEvaluationResult, DemandRecord } from './types';

/**
 * Simple, leakage-free baseline regressor that predicts historical mean
 * demand per (dish_id, meal_slot), backing off to (cuisine, meal_slot) and
 * global training mean when a combination is unseen.
 */
export class HistoricalSlotMeanBaseline {
  private dishSlotMeans = new Map<string, number>();
  private cuisineSlotMeans = new Map<string, number>();
  private globalMean = 0;
  private isFitted = false;

  fit(trainRecords: DemandRecord[]): void {
    if (trainRecords.length === 0) {
      throw new Error('Cannot fit baseline model on empty training records.');
    }

    const dishSlotSums = new Map<string, { sum: number; count: number }>();
    const cuisineSlotSums = new Map<string, { sum: number; count: number }>();
    let total = 0;

    for (const r of trainRecords) {
      total += r.actual_demand;

      const dsKey = `${r.dish_id}__${r.meal_slot}`;
      const ds = dishSlotSums.get(dsKey) ?? { sum: 0, count: 0 };
      ds.sum += r.actual_demand;
      ds.count += 1;
      dishSlotSums.set(dsKey, ds);

      const csKey = `${r.cuisine}__${r.meal_slot}`;
      const cs = cuisineSlotSums.get(csKey) ?? { sum: 0, count: 0 };
      cs.sum += r.actual_demand;
      cs.count += 1;
      cuisineSlotSums.set(csKey, cs);
    }

    this.dishSlotMeans.clear();
    for (const [k, v] of dishSlotSums.entries()) {
      this.dishSlotMeans.set(k, v.sum / v.count);
    }

    this.cuisineSlotMeans.clear();
    for (const [k, v] of cuisineSlotSums.entries()) {
      this.cuisineSlotMeans.set(k, v.sum / v.count);
    }

    this.globalMean = total / trainRecords.length;
    this.isFitted = true;
  }

  predictOne(
    record: Pick<DemandRecord, 'dish_id' | 'cuisine' | 'meal_slot'>,
  ): number {
    if (!this.isFitted) {
      throw new Error('Baseline model must be fitted before calling predict.');
    }
    const dsKey = `${record.dish_id}__${record.meal_slot}`;
    if (this.dishSlotMeans.has(dsKey)) {
      return Number((this.dishSlotMeans.get(dsKey) as number).toFixed(2));
    }
    const csKey = `${record.cuisine}__${record.meal_slot}`;
    if (this.cuisineSlotMeans.has(csKey)) {
      return Number((this.cuisineSlotMeans.get(csKey) as number).toFixed(2));
    }
    return Number(this.globalMean.toFixed(2));
  }

  predict(records: DemandRecord[]): number[] {
    return records.map((r) => this.predictOne(r));
  }
}

export function evaluateBaselineOnDataset(
  records: DemandRecord[],
  testRatio = 0.2,
): BaselineEvaluationResult {
  const split = chronologicalTrainTestSplit(records, testRatio);
  const model = new HistoricalSlotMeanBaseline();
  model.fit(split.train);

  const trainPreds = model.predict(split.train);
  const testPreds = model.predict(split.test);

  return {
    modelName: 'HistoricalSlotMeanBaseline_v1',
    modelType: 'historical_slot_mean_baseline',
    datasetFingerprint: computeDatasetFingerprint(records),
    trainCount: split.train.length,
    testCount: split.test.length,
    cutoffDate: split.cutoffDate,
    trainMetrics: evaluateRegression(
      split.train.map((r) => r.actual_demand),
      trainPreds,
    ),
    testMetrics: evaluateRegression(
      split.test.map((r) => r.actual_demand),
      testPreds,
    ),
    dataDisclaimer:
      'Evaluated on synthetic Indore demonstration demand data; does not represent live market accuracy.',
  };
}
