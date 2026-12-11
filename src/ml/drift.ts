import crypto from 'node:crypto';
import { createSeededRng, INDORE_DISH_CATALOG } from './dataset';
import type { DemandRecord } from './types';

export type DriftStatus = 'no_drift' | 'moderate_drift' | 'drift_detected';

export interface FeatureDriftDetail {
  feature: string;
  featureType: 'numeric' | 'categorical';
  psi: number;
  ksStatistic: number | null;
  ksPValue: number | null;
  referenceMean: number | null;
  currentMean: number | null;
  status: DriftStatus;
}

export interface DriftAnalysisReport {
  report_id: string;
  reference_source: string;
  current_source: string;
  reference_count: number;
  current_count: number;
  overall_status: DriftStatus;
  max_psi: number;
  drifted_features_count: number;
  retraining_recommended: boolean;
  feature_reports: FeatureDriftDetail[];
  summary_note: string;
  created_at: string;
}

export interface DriftSampleRow {
  price: number;
  chef_capacity: number;
  rolling_7d_avg_demand: number;
  is_festival: number;
  meal_slot: string;
  customer_segment: string;
  cuisine: string;
  predicted_quantity?: number;
}

function classifyPsi(psi: number): DriftStatus {
  if (psi >= 0.25) return 'drift_detected';
  if (psi >= 0.1) return 'moderate_drift';
  return 'no_drift';
}

export function computeTwoSampleKS(
  refVals: number[],
  curVals: number[],
): { statistic: number; pValue: number } {
  const n1 = refVals.length;
  const n2 = curVals.length;
  if (n1 === 0 || n2 === 0) return { statistic: 0, pValue: 1 };

  const a = [...refVals].sort((x, y) => x - y);
  const b = [...curVals].sort((x, y) => x - y);

  let i = 0;
  let j = 0;
  let maxDiff = 0;

  while (i < n1 && j < n2) {
    const val = Math.min(a[i], b[j]);
    while (i < n1 && a[i] <= val) i++;
    while (j < n2 && b[j] <= val) j++;
    const diff = Math.abs(i / n1 - j / n2);
    if (diff > maxDiff) maxDiff = diff;
  }

  const en = Math.sqrt((n1 * n2) / (n1 + n2));
  const lambda = (en + 0.12 + 0.11 / en) * maxDiff;
  // Asymptotic Kolmogorov distribution survival function
  let pSum = 0;
  for (let k = 1; k <= 50; k++) {
    const term = Math.exp(-2 * k * k * lambda * lambda);
    pSum += (k % 2 === 1 ? 1 : -1) * term;
  }
  const pValue = Math.max(0, Math.min(1, 2 * pSum));
  return {
    statistic: Number(maxDiff.toFixed(4)),
    pValue: Number(pValue.toFixed(6)),
  };
}

export function computeNumericPSI(
  refVals: number[],
  curVals: number[],
  numBins = 10,
): number {
  if (refVals.length === 0 || curVals.length === 0) return 0;
  const sortedRef = [...refVals].sort((a, b) => a - b);
  const minVal = sortedRef[0];
  const maxVal = sortedRef[sortedRef.length - 1];
  if (minVal === maxVal) {
    const offRef = curVals.filter((v) => v !== minVal).length;
    return offRef === 0 ? 0 : 0.5;
  }

  const edges: number[] = [Number.NEGATIVE_INFINITY];
  for (let b = 1; b < numBins; b++) {
    const qIdx = Math.floor((b / numBins) * (sortedRef.length - 1));
    const edge = sortedRef[qIdx];
    if (edge > edges[edges.length - 1]) {
      edges.push(edge);
    }
  }
  edges.push(Number.POSITIVE_INFINITY);

  const binCount = edges.length - 1;
  const refCounts = new Array(binCount).fill(0);
  const curCounts = new Array(binCount).fill(0);

  const findBin = (val: number) => {
    for (let b = 0; b < binCount; b++) {
      if (val > edges[b] && val <= edges[b + 1]) return b;
    }
    return binCount - 1;
  };

  for (const v of refVals) refCounts[findBin(v)]++;
  for (const v of curVals) curCounts[findBin(v)]++;

  const eps = 1e-4;
  let psi = 0;
  for (let b = 0; b < binCount; b++) {
    const refPct = Math.max(eps, refCounts[b] / refVals.length);
    const curPct = Math.max(eps, curCounts[b] / curVals.length);
    psi += (curPct - refPct) * Math.log(curPct / refPct);
  }
  return Number(Math.max(0, psi).toFixed(4));
}

export function computeCategoricalPSI(
  refVals: string[],
  curVals: string[],
): number {
  if (refVals.length === 0 || curVals.length === 0) return 0;
  const categories = new Set([...refVals, ...curVals]);
  const refMap = new Map<string, number>();
  const curMap = new Map<string, number>();

  for (const v of refVals) refMap.set(v, (refMap.get(v) ?? 0) + 1);
  for (const v of curVals) curMap.set(v, (curMap.get(v) ?? 0) + 1);

  const k = Math.max(1, categories.size);
  let psi = 0;
  for (const cat of categories) {
    const refPct = ((refMap.get(cat) ?? 0) + 0.5) / (refVals.length + 0.5 * k);
    const curPct = ((curMap.get(cat) ?? 0) + 0.5) / (curVals.length + 0.5 * k);
    psi += (curPct - refPct) * Math.log(curPct / refPct);
  }
  return Number(Math.max(0, psi).toFixed(4));
}

export function analyzeDataDrift(input: {
  referenceRows: DriftSampleRow[];
  currentRows: DriftSampleRow[];
  referenceSource: string;
  currentSource: string;
  psiThreshold?: number;
}): DriftAnalysisReport {
  const { referenceRows, currentRows } = input;
  if (referenceRows.length < 10 || currentRows.length < 5) {
    throw new Error(
      `Insufficient data for drift analysis (reference=${referenceRows.length}, current=${currentRows.length}). Need at least 10 reference and 5 current rows.`,
    );
  }

  const numericCols: Array<keyof Pick<
    DriftSampleRow,
    'price' | 'chef_capacity' | 'rolling_7d_avg_demand' | 'predicted_quantity'
  >> = ['price', 'chef_capacity', 'rolling_7d_avg_demand'];

  const bothHavePreds =
    referenceRows.every((r) => typeof r.predicted_quantity === 'number') &&
    currentRows.every((r) => typeof r.predicted_quantity === 'number');
  if (bothHavePreds) {
    numericCols.push('predicted_quantity');
  }

  const featureReports: FeatureDriftDetail[] = [];

  for (const col of numericCols) {
    const refVals = referenceRows.map((r) => Number(r[col] ?? 0));
    const curVals = currentRows.map((r) => Number(r[col] ?? 0));
    const psi = computeNumericPSI(refVals, curVals);
    const ks = computeTwoSampleKS(refVals, curVals);
    const refMean = refVals.reduce((s, v) => s + v, 0) / refVals.length;
    const curMean = curVals.reduce((s, v) => s + v, 0) / curVals.length;

    featureReports.push({
      feature: col,
      featureType: 'numeric',
      psi,
      ksStatistic: ks.statistic,
      ksPValue: ks.pValue,
      referenceMean: Number(refMean.toFixed(2)),
      currentMean: Number(curMean.toFixed(2)),
      status: classifyPsi(psi),
    });
  }

  const categoricalCols: Array<
    keyof Pick<
      DriftSampleRow,
      'meal_slot' | 'customer_segment' | 'cuisine' | 'is_festival'
    >
  > = ['meal_slot', 'customer_segment', 'cuisine', 'is_festival'];

  for (const col of categoricalCols) {
    const refVals = referenceRows.map((r) => String(r[col]));
    const curVals = currentRows.map((r) => String(r[col]));
    const psi = computeCategoricalPSI(refVals, curVals);

    featureReports.push({
      feature: col,
      featureType: 'categorical',
      psi,
      ksStatistic: null,
      ksPValue: null,
      referenceMean: null,
      currentMean: null,
      status: classifyPsi(psi),
    });
  }

  const psiThreshold = input.psiThreshold ?? 0.25;
  const maxPsi = Math.max(...featureReports.map((f) => f.psi));
  const driftedCount = featureReports.filter(
    (f) => f.psi >= psiThreshold,
  ).length;
  const moderateCount = featureReports.filter(
    (f) => f.psi >= 0.1 && f.psi < psiThreshold,
  ).length;

  let overallStatus: DriftStatus = 'no_drift';
  if (driftedCount > 0 || maxPsi >= psiThreshold) {
    overallStatus = 'drift_detected';
  } else if (moderateCount > 0) {
    overallStatus = 'moderate_drift';
  }

  const retrainingRecommended = overallStatus === 'drift_detected';
  const summaryNote =
    overallStatus === 'drift_detected'
      ? `Significant input/prediction distribution drift detected across ${driftedCount} feature(s) (max PSI=${maxPsi}). Note: distribution drift alone does not prove accuracy dropped until delayed ground-truth labels arrive, but automated retraining evaluation is recommended.`
      : overallStatus === 'moderate_drift'
        ? `Moderate distribution shift observed across ${moderateCount} feature(s) (max PSI=${maxPsi}). Continue monitoring incoming slots.`
        : `Feature and prediction distributions remain stable relative to reference window (max PSI=${maxPsi}).`;

  return {
    report_id: `DRIFT-${crypto.randomUUID().slice(0, 10)}`,
    reference_source: input.referenceSource,
    current_source: input.currentSource,
    reference_count: referenceRows.length,
    current_count: currentRows.length,
    overall_status: overallStatus,
    max_psi: Number(maxPsi.toFixed(4)),
    drifted_features_count: driftedCount,
    retraining_recommended: retrainingRecommended,
    feature_reports: featureReports.sort((a, b) => b.psi - a.psi),
    summary_note: summaryNote,
    created_at: new Date().toISOString(),
  };
}

/**
 * Generates a clearly labeled controlled drift batch for live competition demonstrations
 * (e.g., Indore hostel exam-week dinner surge + winter festive price & demand shift).
 */
export function generateControlledDriftBatch(
  days = 14,
  seed = 9091,
): DemandRecord[] {
  const rng = createSeededRng(seed);
  const startMs = Date.parse('2026-12-01T00:00:00Z');
  const records: DemandRecord[] = [];

  for (let d = 0; d < days; d++) {
    const dateStr = new Date(startMs + d * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const dayOfWeek = new Date(`${dateStr}T00:00:00Z`).getUTCDay();

    for (const dish of INDORE_DISH_CATALOG) {
      // Exam-week surge shifts heavily toward dinner and hostel students with higher prices & demand
      const slot = dish.supportedSlots.includes('dinner')
        ? 'dinner'
        : dish.supportedSlots[0];
      const rolling7d = Number(
        (dish.baseDailyDemand * (1.42 + rng() * 0.25)).toFixed(2),
      );
      const prevDemand = Math.round(rolling7d * (0.95 + rng() * 0.15));
      const shiftedPrice = Math.round((dish.basePriceInr * 1.24) / 5) * 5;
      const shiftedCap = dish.typicalChefCapacity + 14;
      const isFestival: 0 | 1 = d % 4 === 0 ? 1 : 0;

      const actualDemand = Math.max(
        5,
        Math.round(
          rolling7d * 1.12 +
            (isFestival ? 8 : 0) +
            (rng() - 0.3) * 4,
        ),
      );

      records.push({
        record_id: `DRIFT-SYN-${dateStr}-${dish.dishId}-${slot}`,
        order_date: dateStr,
        dish_id: dish.dishId,
        dish_name: dish.dishName,
        cuisine: dish.cuisine,
        dish_category: dish.dishCategory,
        meal_slot: slot,
        day_of_week: dayOfWeek,
        season: 'winter',
        is_festival: isFestival,
        festival_name: isFestival ? 'Winter Campus Fest' : null,
        price: shiftedPrice,
        customer_segment: 'hostel_student',
        chef_capacity: shiftedCap,
        prev_slot_demand: prevDemand,
        rolling_7d_avg_demand: rolling7d,
        local_demand_trend: 1.32,
        actual_demand: actualDemand,
        data_source: 'synthetic_indore_v1',
      });
    }
  }
  return records;
}
