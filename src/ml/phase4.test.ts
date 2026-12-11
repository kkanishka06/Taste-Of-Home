import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../db/sqlite';
import { generateSyntheticIndoreDataset } from './dataset';
import { runFullTrainingComparison } from './forecasting';
import { MLOpsRegistryService } from './registry';

test('experiment tracking, quality gate validation, promotion, rejection, and rollback work end-to-end', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toh-phase4-'));
  const db = openDatabase(path.join(tmpDir, 'test.db'));
  const registry = new MLOpsRegistryService(db, path.join(tmpDir, 'artifacts'));

  try {
    const records = generateSyntheticIndoreDataset({ days: 90, seed: 202602 });
    const report = runFullTrainingComparison(records, 0.2);

    const rf = report.models.find((m) => m.algorithm === 'random_forest')!;
    const gbdt = report.models.find((m) => m.algorithm === 'gradient_boosting')!;

    const rfRun = registry.logTrainingRun({
      experimentName: 'Indore_Demand_Forecasting',
      artifact: rf,
      triggerSource: 'unit-test',
      notes: 'Random Forest benchmark',
    });

    const gbdtRun = registry.logTrainingRun({
      experimentName: 'Indore_Demand_Forecasting',
      artifact: gbdt,
      triggerSource: 'unit-test',
      notes: 'Gradient Boosting benchmark',
    });

    const compared = registry.compareRuns();
    assert.equal(compared.length, 2);
    assert.ok(compared[0].test_rmse <= compared[1].test_rmse);

    // Register v1 (RF), validate, and promote to Production
    const v1 = registry.registerModelVersion({
      runId: rfRun.run_id,
      registeredModelName: 'IndoreDemandForecaster',
      baselineRmse: report.baseline.testMetrics.rmse,
    });
    assert.equal(v1.version_number, 1);
    assert.equal(v1.status, 'Candidate');

    const gate1 = registry.evaluateCandidate(v1.version_id);
    assert.equal(gate1.passed, true);
    assert.equal(gate1.model.status, 'Validated');

    const prod1 = registry.promoteToProduction(v1.version_id, 'admin@toh.in');
    assert.equal(prod1.status, 'Production');

    // Register v2 (GBDT, better RMSE), validate, promote -> v1 becomes Archived
    const v2 = registry.registerModelVersion({
      runId: gbdtRun.run_id,
      registeredModelName: 'IndoreDemandForecaster',
      baselineRmse: report.baseline.testMetrics.rmse,
    });
    const gate2 = registry.evaluateCandidate(v2.version_id);
    assert.equal(gate2.passed, true);

    const prod2 = registry.promoteToProduction(v2.version_id, 'admin@toh.in');
    assert.equal(prod2.status, 'Production');
    assert.equal(registry.getModelVersion(v1.version_id)!.status, 'Archived');

    // Load serialized artifact for Production model
    const loadedArtifact = registry.loadModelArtifact(prod2.version_id);
    assert.equal(loadedArtifact.modelId, gbdt.modelId);

    // Simulate worse candidate v3 (artificially degraded metrics) -> must be Rejected and blocked from promotion
    const worseArtifact = structuredClone(rf);
    worseArtifact.modelId = 'rf-degraded-test';
    worseArtifact.testMetrics = {
      ...worseArtifact.testMetrics,
      rmse: 9.5,
      mae: 7.2,
      r2: 0.42,
    };
    const badRun = registry.logTrainingRun({
      experimentName: 'Indore_Demand_Forecasting',
      artifact: worseArtifact,
      triggerSource: 'unit-test-bad',
    });
    const v3 = registry.registerModelVersion({
      runId: badRun.run_id,
      registeredModelName: 'IndoreDemandForecaster',
      baselineRmse: report.baseline.testMetrics.rmse,
    });
    const gate3 = registry.evaluateCandidate(v3.version_id);
    assert.equal(gate3.passed, false);
    assert.equal(gate3.model.status, 'Rejected');
    assert.throws(() =>
      registry.promoteToProduction(v3.version_id, 'admin@toh.in'),
    );

    // Rollback from v2 back to v1
    const rolledBack = registry.rollbackProductionModel(
      'IndoreDemandForecaster',
      'admin@toh.in',
      v1.version_id,
    );
    assert.equal(rolledBack.version_id, v1.version_id);
    assert.equal(rolledBack.status, 'Production');
    assert.equal(registry.getModelVersion(v2.version_id)!.status, 'Archived');

    const audit = registry.listAuditEvents();
    assert.ok(audit.some((e) => e.event_type === 'MODEL_ROLLED_BACK'));
    assert.ok(audit.some((e) => e.event_type === 'CANDIDATE_REJECTED'));
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
