import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  computeDatasetFingerprint,
  generateSyntheticIndoreDataset,
} from './dataset';
import { generateControlledDriftBatch } from './drift';
import { evaluateRegression } from './metrics';
import { predictBatchFromArtifact, type MlAlgorithm } from './models';
import { trainDemandModel } from './forecasting';
import { evaluateBaselineOnDataset } from './baseline';
import {
  chronologicalTrainTestSplit,
  transformDataset,
} from './preprocessing';
import {
  DEFAULT_QUALITY_THRESHOLDS,
  MLOpsRegistryService,
  type ModelVersionRecord,
  type QualityGateThresholds,
} from './registry';
import { PredictionMonitoringService } from './monitoring';
import { DemandModelServingService } from './serving';
import type { DemandRecord } from './types';
import { validateDataset } from './validation';

export type RetrainTriggerType =
  | 'drift_threshold'
  | 'new_labeled_data'
  | 'scheduled'
  | 'manual';

export type RetrainJobStatus =
  | 'completed_promoted'
  | 'completed_rejected'
  | 'skipped_insufficient_data'
  | 'failed';

export interface RetrainingJobRecord {
  job_id: string;
  trigger_type: RetrainTriggerType;
  trigger_details_json: string;
  status: RetrainJobStatus;
  new_records_count: number;
  dataset_fingerprint: string;
  candidate_version_id: string | null;
  previous_production_version_id: string | null;
  champion_holdout_rmse: number | null;
  challenger_holdout_rmse: number | null;
  decision: string;
  decision_reason: string;
  actor: string;
  created_at: string;
}

export interface TriggerStatusSummary {
  shouldRetrain: boolean;
  reasons: string[];
  latestDriftStatus: string | null;
  latestMaxPsi: number | null;
  psiThreshold: number;
  labeledProductionLogs: number;
  minLabeledRowsForTrigger: number;
}

export interface RunRetrainingOptions {
  triggerType: RetrainTriggerType;
  actor: string;
  algorithm?: MlAlgorithm;
  incomingRecords?: DemandRecord[];
  includeControlledDriftBatch?: boolean;
  minNewRecordsRequired?: number;
  simulateUnderfitCandidate?: boolean;
  thresholds?: QualityGateThresholds;
  experimentName?: string;
}

export class RetrainingOrchestratorService {
  private readonly db: DatabaseSync;
  private readonly registry: MLOpsRegistryService;
  private readonly monitoring: PredictionMonitoringService;
  private readonly serving: DemandModelServingService;

  constructor(
    db: DatabaseSync,
    registry: MLOpsRegistryService,
    monitoring: PredictionMonitoringService,
    serving: DemandModelServingService,
  ) {
    this.db = db;
    this.registry = registry;
    this.monitoring = monitoring;
    this.serving = serving;
  }

  evaluateTriggers(options?: {
    psiThreshold?: number;
    minLabeledRowsForTrigger?: number;
  }): TriggerStatusSummary {
    const psiThreshold = options?.psiThreshold ?? 0.25;
    const minLabeled = options?.minLabeledRowsForTrigger ?? 15;
    const latestDrift = this.monitoring.listDriftReports(1)[0] ?? null;
    const mon = this.monitoring.getMonitoringSummary();

    const reasons: string[] = [];
    if (latestDrift && latestDrift.max_psi >= psiThreshold) {
      reasons.push(
        `Drift threshold exceeded (max PSI=${latestDrift.max_psi} >= ${psiThreshold})`,
      );
    }
    if (mon.groundTruthMonitoring.labeledCount >= minLabeled) {
      reasons.push(
        `New labeled production data threshold reached (${mon.groundTruthMonitoring.labeledCount} >= ${minLabeled})`,
      );
    }

    return {
      shouldRetrain: reasons.length > 0,
      reasons,
      latestDriftStatus: latestDrift?.overall_status ?? null,
      latestMaxPsi: latestDrift?.max_psi ?? null,
      psiThreshold,
      labeledProductionLogs: mon.groundTruthMonitoring.labeledCount,
      minLabeledRowsForTrigger: minLabeled,
    };
  }

  private saveJob(job: RetrainingJobRecord): RetrainingJobRecord {
    this.db
      .prepare(
        `
      INSERT INTO ml_retraining_jobs (
        job_id, trigger_type, trigger_details_json, status, new_records_count,
        dataset_fingerprint, candidate_version_id, previous_production_version_id,
        champion_holdout_rmse, challenger_holdout_rmse, decision, decision_reason,
        actor, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        job.job_id,
        job.trigger_type,
        job.trigger_details_json,
        job.status,
        job.new_records_count,
        job.dataset_fingerprint,
        job.candidate_version_id,
        job.previous_production_version_id,
        job.champion_holdout_rmse,
        job.challenger_holdout_rmse,
        job.decision,
        job.decision_reason,
        job.actor,
        job.created_at,
      );
    return job;
  }

  listJobs(limit = 30): RetrainingJobRecord[] {
    return this.db
      .prepare(
        `SELECT * FROM ml_retraining_jobs ORDER BY created_at DESC LIMIT ?`,
      )
      .all(limit) as unknown as RetrainingJobRecord[];
  }

  runRetraining(options: RunRetrainingOptions): {
    job: RetrainingJobRecord;
    candidateModel: ModelVersionRecord | null;
    activeProductionModel: ModelVersionRecord | null;
  } {
    const jobId = `RETRAIN-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const baseRecords = generateSyntheticIndoreDataset({
      days: 120,
      startDate: '2026-08-01',
      seed: 202602,
    });

    const newRecords: DemandRecord[] = options.incomingRecords
      ? [...options.incomingRecords]
      : options.includeControlledDriftBatch
        ? generateControlledDriftBatch(14, 9091)
        : [];

    const currentProd = this.registry.getProductionModel(
      'IndoreDemandForecaster',
    );
    const minRequired = options.minNewRecordsRequired ?? 0;

    if (newRecords.length < minRequired) {
      const job = this.saveJob({
        job_id: jobId,
        trigger_type: options.triggerType,
        trigger_details_json: JSON.stringify({
          minNewRecordsRequired: minRequired,
          receivedNewRecords: newRecords.length,
        }),
        status: 'skipped_insufficient_data',
        new_records_count: newRecords.length,
        dataset_fingerprint: computeDatasetFingerprint(baseRecords),
        candidate_version_id: null,
        previous_production_version_id: currentProd?.version_id ?? null,
        champion_holdout_rmse: currentProd?.test_rmse ?? null,
        challenger_holdout_rmse: null,
        decision: 'SKIPPED',
        decision_reason: `Insufficient new labeled data for retraining (${newRecords.length} < ${minRequired} required). Existing Production model retained.`,
        actor: options.actor,
        created_at: now,
      });

      return {
        job,
        candidateModel: null,
        activeProductionModel: currentProd ?? null,
      };
    }

    // Merge base records + unique new records (chronological order)
    const dedupMap = new Map<string, DemandRecord>();
    for (const r of baseRecords) {
      dedupMap.set(`${r.order_date}__${r.dish_id}__${r.meal_slot}`, r);
    }
    for (const r of newRecords) {
      dedupMap.set(`${r.order_date}__${r.dish_id}__${r.meal_slot}`, r);
    }
    const mergedRecords = Array.from(dedupMap.values()).sort((a, b) =>
      a.order_date.localeCompare(b.order_date),
    );

    const validation = validateDataset(mergedRecords);
    if (!validation.isValid) {
      const msg = validation.issues
        .slice(0, 3)
        .map((i) => i.message)
        .join('; ');
      const job = this.saveJob({
        job_id: jobId,
        trigger_type: options.triggerType,
        trigger_details_json: JSON.stringify({ validationErrors: msg }),
        status: 'failed',
        new_records_count: newRecords.length,
        dataset_fingerprint: validation.datasetFingerprint,
        candidate_version_id: null,
        previous_production_version_id: currentProd?.version_id ?? null,
        champion_holdout_rmse: currentProd?.test_rmse ?? null,
        challenger_holdout_rmse: null,
        decision: 'FAILED_VALIDATION',
        decision_reason: `Retraining aborted because combined dataset failed validation: ${msg}`,
        actor: options.actor,
        created_at: now,
      });
      return {
        job,
        candidateModel: null,
        activeProductionModel: currentProd ?? null,
      };
    }

    const algorithm: MlAlgorithm = options.algorithm ?? 'gradient_boosting';
    const split = chronologicalTrainTestSplit(mergedRecords, 0.2);
    const baselineEval = evaluateBaselineOnDataset(mergedRecords, 0.2);

    const candidateArtifact = trainDemandModel(mergedRecords, {
      algorithm,
      testRatio: 0.2,
      modelName: options.simulateUnderfitCandidate
        ? 'UnderfitChallengerRegressor'
        : algorithm === 'random_forest'
          ? 'DemandRandomForestRegressor'
          : 'DemandGradientBoostingRegressor',
      gbdtParams: options.simulateUnderfitCandidate
        ? { nEstimators: 2, learningRate: 0.05, maxDepth: 1 }
        : undefined,
      rfParams: options.simulateUnderfitCandidate
        ? { nEstimators: 2, maxDepth: 1 }
        : undefined,
    });

    // Fair Champion-vs-Challenger comparison on the EXACT same chronological holdout test set
    let championHoldoutRmse: number | null = null;
    if (currentProd) {
      const prodArtifact = this.registry.loadModelArtifact(
        currentProd.version_id,
      );
      const prodMatrix = transformDataset(split.test, prodArtifact.preprocessor);
      const prodPreds = predictBatchFromArtifact(prodArtifact, prodMatrix.X);
      const prodMetricsOnSameHoldout = evaluateRegression(
        prodMatrix.y,
        prodPreds,
      );
      championHoldoutRmse = prodMetricsOnSameHoldout.rmse;
    }

    const challengerHoldoutRmse = candidateArtifact.testMetrics.rmse;
    const run = this.registry.logTrainingRun({
      experimentName:
        options.experimentName ?? 'Indore_Automated_Retraining_Runs',
      experimentDescription:
        'Automated drift/label-triggered champion-vs-challenger retraining cycles.',
      artifact: candidateArtifact,
      triggerSource: options.triggerType,
      notes: options.simulateUnderfitCandidate
        ? 'Simulated underfit challenger test'
        : `Retrained with ${newRecords.length} new record(s)`,
    });

    const candidateVersion = this.registry.registerModelVersion({
      runId: run.run_id,
      registeredModelName: 'IndoreDemandForecaster',
      baselineRmse: baselineEval.testMetrics.rmse,
      actor: options.actor,
    });

    // Gate check: use fair same-holdout champion RMSE instead of stale historical RMSE
    const thresholds = options.thresholds ?? DEFAULT_QUALITY_THRESHOLDS;
    const failureReasons: string[] = [];
    if (candidateArtifact.testMetrics.r2 < thresholds.minR2) {
      failureReasons.push(
        `Holdout R² (${candidateArtifact.testMetrics.r2}) < minimum (${thresholds.minR2}).`,
      );
    }
    if (candidateArtifact.testMetrics.mae > thresholds.maxMae) {
      failureReasons.push(
        `Holdout MAE (${candidateArtifact.testMetrics.mae}) > maximum (${thresholds.maxMae}).`,
      );
    }
    if (candidateArtifact.testMetrics.rmse > thresholds.maxRmse) {
      failureReasons.push(
        `Holdout RMSE (${candidateArtifact.testMetrics.rmse}) > maximum (${thresholds.maxRmse}).`,
      );
    }
    if (
      thresholds.mustBeatBaseline &&
      challengerHoldoutRmse >= baselineEval.testMetrics.rmse
    ) {
      failureReasons.push(
        `Challenger RMSE (${challengerHoldoutRmse}) did not beat baseline (${baselineEval.testMetrics.rmse}).`,
      );
    }
    if (
      championHoldoutRmse !== null &&
      challengerHoldoutRmse >= championHoldoutRmse
    ) {
      failureReasons.push(
        `Challenger RMSE (${challengerHoldoutRmse}) did not improve over current Production v${currentProd!.version_number} RMSE (${championHoldoutRmse}) on identical holdout.`,
      );
    }

    if (failureReasons.length === 0) {
      // Mark Validated then Promote
      this.db
        .prepare(
          `UPDATE ml_models SET status = 'Validated', decision_reason = ?, updated_at = ? WHERE version_id = ?`,
        )
        .run(
          `Passed quality gates & beat champion on holdout (Challenger RMSE=${challengerHoldoutRmse}${championHoldoutRmse !== null ? ` vs Champion RMSE=${championHoldoutRmse}` : ''}).`,
          new Date().toISOString(),
          candidateVersion.version_id,
        );

      const promoted = this.registry.promoteToProduction(
        candidateVersion.version_id,
        options.actor,
        `Automated retraining (${options.triggerType}) promoted v${candidateVersion.version_number}: holdout RMSE ${challengerHoldoutRmse}${championHoldoutRmse !== null ? ` improved over champion ${championHoldoutRmse}` : ''}.`,
      );
      this.serving.invalidateCache();

      const job = this.saveJob({
        job_id: jobId,
        trigger_type: options.triggerType,
        trigger_details_json: JSON.stringify({
          algorithm,
          includeControlledDriftBatch: Boolean(
            options.includeControlledDriftBatch,
          ),
          baselineHoldoutRmse: baselineEval.testMetrics.rmse,
        }),
        status: 'completed_promoted',
        new_records_count: newRecords.length,
        dataset_fingerprint: validation.datasetFingerprint,
        candidate_version_id: promoted.version_id,
        previous_production_version_id: currentProd?.version_id ?? null,
        champion_holdout_rmse: championHoldoutRmse,
        challenger_holdout_rmse: challengerHoldoutRmse,
        decision: 'PROMOTED',
        decision_reason: promoted.decision_reason,
        actor: options.actor,
        created_at: now,
      });

      return {
        job,
        candidateModel: promoted,
        activeProductionModel: promoted,
      };
    } else {
      const rejectReason = failureReasons.join(' ');
      this.db
        .prepare(
          `UPDATE ml_models SET status = 'Rejected', decision_reason = ?, updated_at = ? WHERE version_id = ?`,
        )
        .run(rejectReason, new Date().toISOString(), candidateVersion.version_id);

      const rejected = this.registry.getModelVersion(
        candidateVersion.version_id,
      )!;

      const job = this.saveJob({
        job_id: jobId,
        trigger_type: options.triggerType,
        trigger_details_json: JSON.stringify({
          algorithm,
          simulateUnderfitCandidate: Boolean(options.simulateUnderfitCandidate),
          baselineHoldoutRmse: baselineEval.testMetrics.rmse,
        }),
        status: 'completed_rejected',
        new_records_count: newRecords.length,
        dataset_fingerprint: validation.datasetFingerprint,
        candidate_version_id: rejected.version_id,
        previous_production_version_id: currentProd?.version_id ?? null,
        champion_holdout_rmse: championHoldoutRmse,
        challenger_holdout_rmse: challengerHoldoutRmse,
        decision: 'REJECTED_RETAINED_PRODUCTION',
        decision_reason: rejectReason,
        actor: options.actor,
        created_at: now,
      });

      return {
        job,
        candidateModel: rejected,
        activeProductionModel: currentProd ?? null,
      };
    }
  }
}
