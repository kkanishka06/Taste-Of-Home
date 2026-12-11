import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { TrainedModelArtifact } from './models';

export type ModelRegistryStatus =
  | 'Candidate'
  | 'Validated'
  | 'Production'
  | 'Rejected'
  | 'Archived';

export interface ExperimentRecord {
  experiment_id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface RunRecord {
  run_id: string;
  experiment_id: string;
  experiment_name?: string;
  model_id: string;
  model_name: string;
  algorithm: string;
  trigger_source: string;
  dataset_fingerprint: string;
  train_count: number;
  test_count: number;
  params_json: string;
  train_mae: number;
  train_rmse: number;
  train_r2: number;
  test_mae: number;
  test_rmse: number;
  test_r2: number;
  test_mape: number;
  feature_importances_json: string;
  artifact_path: string;
  training_duration_ms: number;
  notes: string;
  created_at: string;
}

export interface ModelVersionRecord {
  version_id: string;
  model_name: string;
  version_number: number;
  run_id: string;
  experiment_id: string;
  algorithm: string;
  dataset_fingerprint: string;
  status: ModelRegistryStatus;
  test_mae: number;
  test_rmse: number;
  test_r2: number;
  baseline_rmse: number;
  artifact_path: string;
  decision_reason: string;
  promoted_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface QualityGateThresholds {
  minR2: number;
  maxMae: number;
  maxRmse: number;
  mustBeatBaseline: boolean;
  mustBeatProductionIfPresent: boolean;
}

export const DEFAULT_QUALITY_THRESHOLDS: QualityGateThresholds = {
  minR2: 0.78,
  maxMae: 3.5,
  maxRmse: 4.5,
  mustBeatBaseline: true,
  mustBeatProductionIfPresent: true,
};

export interface AuditEventRecord {
  event_id: string;
  event_type: string;
  actor: string;
  target_id: string;
  details_json: string;
  created_at: string;
}

export class MLOpsRegistryService {
  private readonly db: DatabaseSync;
  private readonly artifactsBaseDir: string;

  constructor(db: DatabaseSync, artifactsBaseDir: string) {
    this.db = db;
    this.artifactsBaseDir = path.resolve(artifactsBaseDir);
    fs.mkdirSync(this.artifactsBaseDir, { recursive: true });
  }

  private resolveSafeArtifactPath(filename: string): string {
    const safeName = path.basename(filename);
    const resolved = path.resolve(this.artifactsBaseDir, safeName);
    if (!resolved.startsWith(this.artifactsBaseDir + path.sep)) {
      throw new Error('Artifact path escaped base artifacts directory.');
    }
    return resolved;
  }

  private writeAudit(
    eventType: string,
    actor: string,
    targetId: string,
    details: Record<string, unknown>,
  ): void {
    const stmt = this.db.prepare(`
      INSERT INTO ml_audit_events (event_id, event_type, actor, target_id, details_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      `EVT-${crypto.randomUUID().slice(0, 12)}`,
      eventType,
      actor,
      targetId,
      JSON.stringify(details),
      new Date().toISOString(),
    );
  }

  createOrGetExperiment(name: string, description: string): ExperimentRecord {
    const existing = this.db
      .prepare(`SELECT * FROM ml_experiments WHERE name = ?`)
      .get(name) as ExperimentRecord | undefined;
    if (existing) return existing;

    const record: ExperimentRecord = {
      experiment_id: `EXP-${crypto.randomUUID().slice(0, 10)}`,
      name,
      description,
      created_at: new Date().toISOString(),
    };
    this.db
      .prepare(
        `INSERT INTO ml_experiments (experiment_id, name, description, created_at) VALUES (?, ?, ?, ?)`,
      )
      .run(
        record.experiment_id,
        record.name,
        record.description,
        record.created_at,
      );
    return record;
  }

  listExperiments(): ExperimentRecord[] {
    return this.db
      .prepare(`SELECT * FROM ml_experiments ORDER BY created_at DESC`)
      .all() as unknown as ExperimentRecord[];
  }

  logTrainingRun(input: {
    experimentName: string;
    experimentDescription?: string;
    artifact: TrainedModelArtifact;
    triggerSource: string;
    notes?: string;
  }): RunRecord {
    const exp = this.createOrGetExperiment(
      input.experimentName,
      input.experimentDescription ??
        'Demand forecasting experiment for Indore home-chef dishes.',
    );

    const runId = `RUN-${crypto.randomUUID().slice(0, 12)}`;
    const artifactFilename = `${input.artifact.modelId}_${runId}.json`;
    const artifactPath = this.resolveSafeArtifactPath(artifactFilename);
    fs.writeFileSync(artifactPath, JSON.stringify(input.artifact, null, 2));

    const row: RunRecord = {
      run_id: runId,
      experiment_id: exp.experiment_id,
      model_id: input.artifact.modelId,
      model_name: input.artifact.modelName,
      algorithm: input.artifact.algorithm,
      trigger_source: input.triggerSource,
      dataset_fingerprint: input.artifact.datasetFingerprint,
      train_count: input.artifact.trainMetrics.sampleCount,
      test_count: input.artifact.testMetrics.sampleCount,
      params_json: JSON.stringify(input.artifact.hyperparameters),
      train_mae: input.artifact.trainMetrics.mae,
      train_rmse: input.artifact.trainMetrics.rmse,
      train_r2: input.artifact.trainMetrics.r2,
      test_mae: input.artifact.testMetrics.mae,
      test_rmse: input.artifact.testMetrics.rmse,
      test_r2: input.artifact.testMetrics.r2,
      test_mape: input.artifact.testMetrics.mape,
      feature_importances_json: JSON.stringify(
        input.artifact.featureImportances.slice(0, 10),
      ),
      artifact_path: artifactFilename,
      training_duration_ms: input.artifact.trainingDurationMs,
      notes: input.notes ?? '',
      created_at: input.artifact.trainedAt,
    };

    this.db
      .prepare(
        `
      INSERT INTO ml_runs (
        run_id, experiment_id, model_id, model_name, algorithm, trigger_source,
        dataset_fingerprint, train_count, test_count, params_json,
        train_mae, train_rmse, train_r2, test_mae, test_rmse, test_r2, test_mape,
        feature_importances_json, artifact_path, training_duration_ms, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        row.run_id,
        row.experiment_id,
        row.model_id,
        row.model_name,
        row.algorithm,
        row.trigger_source,
        row.dataset_fingerprint,
        row.train_count,
        row.test_count,
        row.params_json,
        row.train_mae,
        row.train_rmse,
        row.train_r2,
        row.test_mae,
        row.test_rmse,
        row.test_r2,
        row.test_mape,
        row.feature_importances_json,
        row.artifact_path,
        row.training_duration_ms,
        row.notes,
        row.created_at,
      );

    this.writeAudit('RUN_LOGGED', input.triggerSource, runId, {
      experimentId: exp.experiment_id,
      algorithm: row.algorithm,
      testRmse: row.test_rmse,
      testR2: row.test_r2,
    });

    return { ...row, experiment_name: exp.name };
  }

  listRuns(experimentId?: string): RunRecord[] {
    if (experimentId) {
      return this.db
        .prepare(
          `SELECT r.*, e.name AS experiment_name
           FROM ml_runs r
           JOIN ml_experiments e ON r.experiment_id = e.experiment_id
           WHERE r.experiment_id = ?
           ORDER BY r.created_at DESC`,
        )
        .all(experimentId) as unknown as RunRecord[];
    }
    return this.db
      .prepare(
        `SELECT r.*, e.name AS experiment_name
         FROM ml_runs r
         JOIN ml_experiments e ON r.experiment_id = e.experiment_id
         ORDER BY r.created_at DESC`,
      )
      .all() as unknown as RunRecord[];
  }

  compareRuns(runIds?: string[]): RunRecord[] {
    const all = this.listRuns();
    const filtered =
      runIds && runIds.length > 0
        ? all.filter((r) => runIds.includes(r.run_id))
        : all;
    return [...filtered].sort((a, b) => a.test_rmse - b.test_rmse);
  }

  registerModelVersion(input: {
    runId: string;
    registeredModelName: string;
    baselineRmse: number;
    actor?: string;
    decisionReason?: string;
  }): ModelVersionRecord {
    const run = this.db
      .prepare(`SELECT * FROM ml_runs WHERE run_id = ?`)
      .get(input.runId) as RunRecord | undefined;
    if (!run) {
      throw new Error(`Run not found: ${input.runId}`);
    }

    const maxVerRow = this.db
      .prepare(
        `SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM ml_models WHERE model_name = ?`,
      )
      .get(input.registeredModelName) as { max_ver: number };
    const nextVersion = maxVerRow.max_ver + 1;
    const now = new Date().toISOString();

    const record: ModelVersionRecord = {
      version_id: `MV-${input.registeredModelName}-v${nextVersion}-${crypto
        .randomUUID()
        .slice(0, 6)}`,
      model_name: input.registeredModelName,
      version_number: nextVersion,
      run_id: run.run_id,
      experiment_id: run.experiment_id,
      algorithm: run.algorithm,
      dataset_fingerprint: run.dataset_fingerprint,
      status: 'Candidate',
      test_mae: run.test_mae,
      test_rmse: run.test_rmse,
      test_r2: run.test_r2,
      baseline_rmse: input.baselineRmse,
      artifact_path: run.artifact_path,
      decision_reason:
        input.decisionReason ?? 'Registered as Candidate pending validation.',
      promoted_by: null,
      created_at: now,
      updated_at: now,
    };

    this.db
      .prepare(
        `
      INSERT INTO ml_models (
        version_id, model_name, version_number, run_id, experiment_id, algorithm,
        dataset_fingerprint, status, test_mae, test_rmse, test_r2, baseline_rmse,
        artifact_path, decision_reason, promoted_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        record.version_id,
        record.model_name,
        record.version_number,
        record.run_id,
        record.experiment_id,
        record.algorithm,
        record.dataset_fingerprint,
        record.status,
        record.test_mae,
        record.test_rmse,
        record.test_r2,
        record.baseline_rmse,
        record.artifact_path,
        record.decision_reason,
        record.promoted_by,
        record.created_at,
        record.updated_at,
      );

    this.writeAudit(
      'MODEL_REGISTERED',
      input.actor ?? 'system',
      record.version_id,
      {
        modelName: record.model_name,
        version: record.version_number,
        status: record.status,
      },
    );

    return record;
  }

  evaluateCandidate(
    versionId: string,
    thresholds: QualityGateThresholds = DEFAULT_QUALITY_THRESHOLDS,
    actor = 'mlops-gate',
  ): { passed: boolean; model: ModelVersionRecord; reasons: string[] } {
    const model = this.getModelVersion(versionId);
    if (!model) {
      throw new Error(`Model version not found: ${versionId}`);
    }

    const failureReasons: string[] = [];
    if (model.test_r2 < thresholds.minR2) {
      failureReasons.push(
        `Test R² (${model.test_r2}) < required minimum (${thresholds.minR2}).`,
      );
    }
    if (model.test_mae > thresholds.maxMae) {
      failureReasons.push(
        `Test MAE (${model.test_mae}) > allowed maximum (${thresholds.maxMae}).`,
      );
    }
    if (model.test_rmse > thresholds.maxRmse) {
      failureReasons.push(
        `Test RMSE (${model.test_rmse}) > allowed maximum (${thresholds.maxRmse}).`,
      );
    }
    if (
      thresholds.mustBeatBaseline &&
      model.test_rmse >= model.baseline_rmse
    ) {
      failureReasons.push(
        `Test RMSE (${model.test_rmse}) did not improve over baseline RMSE (${model.baseline_rmse}).`,
      );
    }

    const currentProd = this.getProductionModel(model.model_name);
    if (
      thresholds.mustBeatProductionIfPresent &&
      currentProd &&
      currentProd.version_id !== model.version_id &&
      model.test_rmse > currentProd.test_rmse
    ) {
      failureReasons.push(
        `Candidate RMSE (${model.test_rmse}) is worse than current Production v${currentProd.version_number} RMSE (${currentProd.test_rmse}).`,
      );
    }

    const passed = failureReasons.length === 0;
    const nextStatus: ModelRegistryStatus = passed ? 'Validated' : 'Rejected';
    const reasonText = passed
      ? `Passed all quality gates (Test RMSE=${model.test_rmse}, R²=${model.test_r2}).`
      : failureReasons.join(' ');
    const now = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE ml_models SET status = ?, decision_reason = ?, updated_at = ? WHERE version_id = ?`,
      )
      .run(nextStatus, reasonText, now, versionId);

    this.writeAudit(
      passed ? 'CANDIDATE_VALIDATED' : 'CANDIDATE_REJECTED',
      actor,
      versionId,
      {
        passed,
        reasons: passed ? [reasonText] : failureReasons,
      },
    );

    return {
      passed,
      model: this.getModelVersion(versionId)!,
      reasons: passed ? [reasonText] : failureReasons,
    };
  }

  promoteToProduction(
    versionId: string,
    actor: string,
    reason?: string,
  ): ModelVersionRecord {
    const candidate = this.getModelVersion(versionId);
    if (!candidate) {
      throw new Error(`Model version not found: ${versionId}`);
    }
    if (candidate.status === 'Rejected') {
      throw new Error(
        `Cannot promote Rejected model ${versionId}: ${candidate.decision_reason}`,
      );
    }
    if (candidate.status !== 'Validated' && candidate.status !== 'Archived') {
      throw new Error(
        `Model ${versionId} must be Validated (or Archived for rollback) before promotion. Current status: ${candidate.status}.`,
      );
    }

    const now = new Date().toISOString();
    const promotionReason =
      reason ??
      `Promoted v${candidate.version_number} (${candidate.algorithm}) to Production.`;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `UPDATE ml_models
           SET status = 'Archived', updated_at = ?
           WHERE model_name = ? AND status = 'Production'`,
        )
        .run(now, candidate.model_name);

      this.db
        .prepare(
          `UPDATE ml_models
           SET status = 'Production', decision_reason = ?, promoted_by = ?, updated_at = ?
           WHERE version_id = ?`,
        )
        .run(promotionReason, actor, now, versionId);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    this.writeAudit('MODEL_PROMOTED', actor, versionId, {
      modelName: candidate.model_name,
      version: candidate.version_number,
      reason: promotionReason,
    });

    return this.getModelVersion(versionId)!;
  }

  rollbackProductionModel(
    registeredModelName: string,
    actor: string,
    targetVersionId?: string,
    reason?: string,
  ): ModelVersionRecord {
    const currentProd = this.getProductionModel(registeredModelName);
    let target: ModelVersionRecord | undefined;

    if (targetVersionId) {
      target = this.getModelVersion(targetVersionId);
    } else {
      target = this.db
        .prepare(
          `SELECT * FROM ml_models
           WHERE model_name = ? AND status = 'Archived'
           ORDER BY version_number DESC
           LIMIT 1`,
        )
        .get(registeredModelName) as ModelVersionRecord | undefined;
    }

    if (!target) {
      throw new Error(
        `No eligible historical model version available to roll back ${registeredModelName}.`,
      );
    }
    if (target.status === 'Rejected') {
      throw new Error(`Cannot roll back to a Rejected model (${target.version_id}).`);
    }

    const rollbackReason =
      reason ??
      `Rolled back from v${currentProd?.version_number ?? '?'} to v${target.version_number}.`;
    const now = new Date().toISOString();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `UPDATE ml_models
           SET status = 'Archived', updated_at = ?
           WHERE model_name = ? AND status = 'Production'`,
        )
        .run(now, registeredModelName);

      this.db
        .prepare(
          `UPDATE ml_models
           SET status = 'Production', decision_reason = ?, promoted_by = ?, updated_at = ?
           WHERE version_id = ?`,
        )
        .run(rollbackReason, actor, now, target.version_id);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    this.writeAudit('MODEL_ROLLED_BACK', actor, target.version_id, {
      previousProductionVersionId: currentProd?.version_id ?? null,
      restoredVersionId: target.version_id,
      reason: rollbackReason,
    });

    return this.getModelVersion(target.version_id)!;
  }

  getModelVersion(versionId: string): ModelVersionRecord | undefined {
    return this.db
      .prepare(`SELECT * FROM ml_models WHERE version_id = ?`)
      .get(versionId) as ModelVersionRecord | undefined;
  }

  getProductionModel(registeredModelName = 'IndoreDemandForecaster'): ModelVersionRecord | undefined {
    return this.db
      .prepare(
        `SELECT * FROM ml_models WHERE model_name = ? AND status = 'Production' LIMIT 1`,
      )
      .get(registeredModelName) as ModelVersionRecord | undefined;
  }

  listModelVersions(registeredModelName?: string): ModelVersionRecord[] {
    if (registeredModelName) {
      return this.db
        .prepare(
          `SELECT * FROM ml_models WHERE model_name = ? ORDER BY version_number DESC`,
        )
        .all(registeredModelName) as unknown as ModelVersionRecord[];
    }
    return this.db
      .prepare(`SELECT * FROM ml_models ORDER BY created_at DESC, version_number DESC`)
      .all() as unknown as ModelVersionRecord[];
  }

  loadModelArtifact(versionId: string): TrainedModelArtifact {
    const model = this.getModelVersion(versionId);
    if (!model) {
      throw new Error(`Model version not found: ${versionId}`);
    }
    const resolved = this.resolveSafeArtifactPath(model.artifact_path);
    const raw = fs.readFileSync(resolved, 'utf8');
    return JSON.parse(raw) as TrainedModelArtifact;
  }

  listAuditEvents(limit = 50): AuditEventRecord[] {
    return this.db
      .prepare(`SELECT * FROM ml_audit_events ORDER BY created_at DESC LIMIT ?`)
      .all(limit) as unknown as AuditEventRecord[];
  }
}
