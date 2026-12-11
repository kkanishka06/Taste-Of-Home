import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { evaluateRegression } from './metrics';
import type { DriftAnalysisReport, DriftSampleRow } from './drift';

export interface PredictionLogEntry {
  log_id: string;
  model_version_id: string | null;
  model_algorithm: string | null;
  order_date: string | null;
  dish_id: string | null;
  cuisine: string | null;
  meal_slot: string | null;
  customer_segment: string | null;
  price: number | null;
  chef_capacity: number | null;
  rolling_7d_avg_demand: number | null;
  is_festival: number | null;
  predicted_quantity: number | null;
  actual_demand: number | null;
  latency_ms: number;
  status: 'success' | 'error';
  error_message: string | null;
  input_json: string;
  created_at: string;
}

export interface MonitoringSummary {
  totalPredictions: number;
  successCount: number;
  errorCount: number;
  errorRatePct: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  predictionStats: {
    mean: number | null;
    min: number | null;
    max: number | null;
  };
  groundTruthMonitoring: {
    labeledCount: number;
    unlabeledCount: number;
    status: 'labels_unavailable' | 'evaluated_on_labeled_logs';
    mae: number | null;
    rmse: number | null;
    r2: number | null;
    note: string;
  };
  latestDriftReport: DriftAnalysisReport | null;
}

export class PredictionMonitoringService {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  logSuccess(input: {
    modelVersionId: string;
    modelAlgorithm: string;
    orderDate: string;
    dishId: string;
    cuisine: string;
    mealSlot: string;
    customerSegment: string;
    price: number;
    chefCapacity: number;
    rolling7dAvgDemand: number;
    isFestival: number;
    predictedQuantity: number;
    latencyMs: number;
    rawPayload: unknown;
  }): PredictionLogEntry {
    const entry: PredictionLogEntry = {
      log_id: `PRED-${crypto.randomUUID().slice(0, 12)}`,
      model_version_id: input.modelVersionId,
      model_algorithm: input.modelAlgorithm,
      order_date: input.orderDate,
      dish_id: input.dishId,
      cuisine: input.cuisine,
      meal_slot: input.mealSlot,
      customer_segment: input.customerSegment,
      price: input.price,
      chef_capacity: input.chefCapacity,
      rolling_7d_avg_demand: input.rolling7dAvgDemand,
      is_festival: input.isFestival,
      predicted_quantity: input.predictedQuantity,
      actual_demand: null,
      latency_ms: input.latencyMs,
      status: 'success',
      error_message: null,
      input_json: JSON.stringify(input.rawPayload ?? {}),
      created_at: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
      INSERT INTO ml_prediction_logs (
        log_id, model_version_id, model_algorithm, order_date, dish_id, cuisine,
        meal_slot, customer_segment, price, chef_capacity, rolling_7d_avg_demand,
        is_festival, predicted_quantity, actual_demand, latency_ms, status,
        error_message, input_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        entry.log_id,
        entry.model_version_id,
        entry.model_algorithm,
        entry.order_date,
        entry.dish_id,
        entry.cuisine,
        entry.meal_slot,
        entry.customer_segment,
        entry.price,
        entry.chef_capacity,
        entry.rolling_7d_avg_demand,
        entry.is_festival,
        entry.predicted_quantity,
        entry.actual_demand,
        entry.latency_ms,
        entry.status,
        entry.error_message,
        entry.input_json,
        entry.created_at,
      );

    return entry;
  }

  logFailure(input: {
    latencyMs: number;
    errorMessage: string;
    rawPayload: unknown;
  }): PredictionLogEntry {
    const entry: PredictionLogEntry = {
      log_id: `PRED-ERR-${crypto.randomUUID().slice(0, 10)}`,
      model_version_id: null,
      model_algorithm: null,
      order_date: null,
      dish_id: null,
      cuisine: null,
      meal_slot: null,
      customer_segment: null,
      price: null,
      chef_capacity: null,
      rolling_7d_avg_demand: null,
      is_festival: null,
      predicted_quantity: null,
      actual_demand: null,
      latency_ms: input.latencyMs,
      status: 'error',
      error_message: input.errorMessage,
      input_json: JSON.stringify(input.rawPayload ?? {}),
      created_at: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
      INSERT INTO ml_prediction_logs (
        log_id, model_version_id, model_algorithm, order_date, dish_id, cuisine,
        meal_slot, customer_segment, price, chef_capacity, rolling_7d_avg_demand,
        is_festival, predicted_quantity, actual_demand, latency_ms, status,
        error_message, input_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        entry.log_id,
        entry.model_version_id,
        entry.model_algorithm,
        entry.order_date,
        entry.dish_id,
        entry.cuisine,
        entry.meal_slot,
        entry.customer_segment,
        entry.price,
        entry.chef_capacity,
        entry.rolling_7d_avg_demand,
        entry.is_festival,
        entry.predicted_quantity,
        entry.actual_demand,
        entry.latency_ms,
        entry.status,
        entry.error_message,
        entry.input_json,
        entry.created_at,
      );

    return entry;
  }

  recordActualDemand(logId: string, actualDemand: number): PredictionLogEntry {
    if (
      typeof actualDemand !== 'number' ||
      !Number.isFinite(actualDemand) ||
      actualDemand < 0
    ) {
      throw new Error('actual_demand must be a non-negative number.');
    }
    const existing = this.db
      .prepare(`SELECT * FROM ml_prediction_logs WHERE log_id = ?`)
      .get(logId) as PredictionLogEntry | undefined;
    if (!existing) {
      throw new Error(`Prediction log not found: ${logId}`);
    }
    if (existing.status !== 'success') {
      throw new Error('Cannot attach actual label to a failed prediction log.');
    }
    this.db
      .prepare(`UPDATE ml_prediction_logs SET actual_demand = ? WHERE log_id = ?`)
      .run(actualDemand, logId);
    return this.db
      .prepare(`SELECT * FROM ml_prediction_logs WHERE log_id = ?`)
      .get(logId) as unknown as PredictionLogEntry;
  }

  listLogs(limit = 100): PredictionLogEntry[] {
    return this.db
      .prepare(
        `SELECT * FROM ml_prediction_logs ORDER BY created_at DESC LIMIT ?`,
      )
      .all(limit) as unknown as PredictionLogEntry[];
  }

  getLoggedRowsForDrift(limit = 500): DriftSampleRow[] {
    const rows = this.db
      .prepare(
        `SELECT price, chef_capacity, rolling_7d_avg_demand, is_festival,
                meal_slot, customer_segment, cuisine, predicted_quantity
         FROM ml_prediction_logs
         WHERE status = 'success'
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(limit) as Array<{
      price: number;
      chef_capacity: number;
      rolling_7d_avg_demand: number;
      is_festival: number;
      meal_slot: string;
      customer_segment: string;
      cuisine: string;
      predicted_quantity: number;
    }>;
    return rows;
  }

  saveDriftReport(report: DriftAnalysisReport): DriftAnalysisReport {
    this.db
      .prepare(
        `
      INSERT INTO ml_drift_reports (
        report_id, reference_source, current_source, reference_count,
        current_count, overall_status, max_psi, drifted_features_count,
        retraining_recommended, feature_reports_json, summary_note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        report.report_id,
        report.reference_source,
        report.current_source,
        report.reference_count,
        report.current_count,
        report.overall_status,
        report.max_psi,
        report.drifted_features_count,
        report.retraining_recommended ? 1 : 0,
        JSON.stringify(report.feature_reports),
        report.summary_note,
        report.created_at,
      );
    return report;
  }

  listDriftReports(limit = 20): DriftAnalysisReport[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM ml_drift_reports ORDER BY created_at DESC LIMIT ?`,
      )
      .all(limit) as Array<{
      report_id: string;
      reference_source: string;
      current_source: string;
      reference_count: number;
      current_count: number;
      overall_status: DriftAnalysisReport['overall_status'];
      max_psi: number;
      drifted_features_count: number;
      retraining_recommended: number;
      feature_reports_json: string;
      summary_note: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      report_id: r.report_id,
      reference_source: r.reference_source,
      current_source: r.current_source,
      reference_count: r.reference_count,
      current_count: r.current_count,
      overall_status: r.overall_status,
      max_psi: r.max_psi,
      drifted_features_count: r.drifted_features_count,
      retraining_recommended: r.retraining_recommended === 1,
      feature_reports: JSON.parse(r.feature_reports_json),
      summary_note: r.summary_note,
      created_at: r.created_at,
    }));
  }

  getMonitoringSummary(): MonitoringSummary {
    const allLogs = this.db
      .prepare(
        `SELECT status, latency_ms, predicted_quantity, actual_demand FROM ml_prediction_logs`,
      )
      .all() as Array<{
      status: 'success' | 'error';
      latency_ms: number;
      predicted_quantity: number | null;
      actual_demand: number | null;
    }>;

    const total = allLogs.length;
    const successes = allLogs.filter((l) => l.status === 'success');
    const errors = allLogs.filter((l) => l.status === 'error');
    const latencies = allLogs.map((l) => l.latency_ms).sort((a, b) => a - b);

    const avgLatency =
      total > 0
        ? Number(
            (latencies.reduce((s, v) => s + v, 0) / total).toFixed(2),
          )
        : 0;
    const p95Latency =
      total > 0
        ? latencies[Math.min(total - 1, Math.floor(total * 0.95))]
        : 0;

    const preds = successes
      .map((s) => s.predicted_quantity)
      .filter((v): v is number => typeof v === 'number');

    const labeled = successes.filter(
      (s) =>
        typeof s.actual_demand === 'number' &&
        typeof s.predicted_quantity === 'number',
    );

    let groundTruthMonitoring: MonitoringSummary['groundTruthMonitoring'];
    if (labeled.length === 0) {
      groundTruthMonitoring = {
        labeledCount: 0,
        unlabeledCount: successes.length,
        status: 'labels_unavailable',
        mae: null,
        rmse: null,
        r2: null,
        note:
          'Actual post-slot demand labels are not yet available. Real-time production accuracy is intentionally omitted rather than fabricated.',
      };
    } else {
      const yTrue = labeled.map((l) => l.actual_demand as number);
      const yPred = labeled.map((l) => l.predicted_quantity as number);
      const metrics = evaluateRegression(yTrue, yPred);
      groundTruthMonitoring = {
        labeledCount: labeled.length,
        unlabeledCount: successes.length - labeled.length,
        status: 'evaluated_on_labeled_logs',
        mae: metrics.mae,
        rmse: metrics.rmse,
        r2: metrics.r2,
        note: `Computed from ${labeled.length} prediction log(s) that have verified post-slot actual demand labels.`,
      };
    }

    const latestDriftReport = this.listDriftReports(1)[0] ?? null;

    return {
      totalPredictions: total,
      successCount: successes.length,
      errorCount: errors.length,
      errorRatePct:
        total > 0 ? Number(((errors.length / total) * 100).toFixed(2)) : 0,
      avgLatencyMs: avgLatency,
      p95LatencyMs: p95Latency,
      predictionStats: {
        mean:
          preds.length > 0
            ? Number(
                (preds.reduce((s, v) => s + v, 0) / preds.length).toFixed(2),
              )
            : null,
        min: preds.length > 0 ? Math.min(...preds) : null,
        max: preds.length > 0 ? Math.max(...preds) : null,
      },
      groundTruthMonitoring,
      latestDriftReport,
    };
  }
}
