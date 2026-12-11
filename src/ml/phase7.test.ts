import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../../server';
import { generateSyntheticIndoreDataset } from './dataset';
import { runFullTrainingComparison } from './forecasting';

test('automated retraining skips insufficient data, rejects worse candidates, promotes better drifted challenger, and rolls back cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toh-phase7-'));
  const { app, db, registry, retraining } = createAppServer({
    dbPath: path.join(tmpDir, 'retrain.db'),
    artifactsDir: path.join(tmpDir, 'artifacts'),
  });

  // Bootstrap initial Production v1 (Random Forest)
  const baseRecords = generateSyntheticIndoreDataset({ days: 120, seed: 202602 });
  const initialReport = runFullTrainingComparison(baseRecords, 0.2);
  const rf = initialReport.models.find((m) => m.algorithm === 'random_forest')!;
  const initRun = registry.logTrainingRun({
    experimentName: 'Phase7_Bootstrap',
    artifact: rf,
    triggerSource: 'bootstrap',
  });
  const v1 = registry.registerModelVersion({
    runId: initRun.run_id,
    registeredModelName: 'IndoreDemandForecaster',
    baselineRmse: initialReport.baseline.testMetrics.rmse,
  });
  registry.evaluateCandidate(v1.version_id);
  registry.promoteToProduction(v1.version_id, 'bootstrap-admin');

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const claimRes = await fetch(`${baseUrl}/api/auth/admin/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@toh.in',
        passcode: 'AdminStrong#2026',
      }),
    });
    assert.equal(claimRes.status, 201);
    const { token: adminToken } = (await claimRes.json()) as { token: string };
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    };

    // 1. Failure scenario: insufficient new data -> skipped without disturbing Production v1
    const skipRes = await fetch(`${baseUrl}/api/ml/retrain`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        triggerType: 'new_labeled_data',
        minNewRecordsRequired: 50,
        includeControlledDriftBatch: false,
      }),
    });
    assert.equal(skipRes.status, 200);
    const skipJson = (await skipRes.json()) as {
      job: { status: string; decision: string };
      activeProductionModel: { version_id: string };
    };
    assert.equal(skipJson.job.status, 'skipped_insufficient_data');
    assert.equal(skipJson.activeProductionModel.version_id, v1.version_id);

    // 2. Failure scenario: underfit challenger performs worse -> Rejected, Production v1 retained!
    const rejectRes = await fetch(`${baseUrl}/api/ml/retrain`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        triggerType: 'manual',
        algorithm: 'gradient_boosting',
        simulateUnderfitCandidate: true,
      }),
    });
    assert.equal(rejectRes.status, 200);
    const rejectJson = (await rejectRes.json()) as {
      job: { status: string; decision: string };
      candidateModel: { version_id: string; status: string };
      activeProductionModel: { version_id: string };
    };
    assert.equal(rejectJson.job.status, 'completed_rejected');
    assert.equal(rejectJson.candidateModel.status, 'Rejected');
    assert.equal(rejectJson.activeProductionModel.version_id, v1.version_id);

    // Confirm Rejected candidate cannot be force-promoted
    const badPromoteRes = await fetch(
      `${baseUrl}/api/ml/models/${rejectJson.candidateModel.version_id}/promote`,
      { method: 'POST', headers: adminHeaders, body: '{}' },
    );
    assert.equal(badPromoteRes.status, 400);

    // 3. Success scenario: drift triggers retraining on controlled drift batch -> GBDT beats old v1 on shifted holdout -> Promoted!
    const driftAnalyzeRes = await fetch(`${baseUrl}/api/ml/drift/analyze`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ mode: 'controlled_drift' }),
    });
    assert.equal(driftAnalyzeRes.status, 200);

    const triggers = retraining.evaluateTriggers();
    assert.equal(triggers.shouldRetrain, true);

    const promoteRes = await fetch(`${baseUrl}/api/ml/retrain`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        triggerType: 'drift_threshold',
        algorithm: 'gradient_boosting',
        includeControlledDriftBatch: true,
      }),
    });
    assert.equal(promoteRes.status, 200);
    const promoteJson = (await promoteRes.json()) as {
      job: {
        status: string;
        champion_holdout_rmse: number;
        challenger_holdout_rmse: number;
      };
      candidateModel: { version_id: string; status: string };
      activeProductionModel: { version_id: string };
    };
    assert.equal(promoteJson.job.status, 'completed_promoted');
    assert.equal(promoteJson.candidateModel.status, 'Production');
    assert.ok(
      promoteJson.job.challenger_holdout_rmse <
        promoteJson.job.champion_holdout_rmse,
    );

    // Verify serving immediately switches to new Production model
    const prodRes = await fetch(`${baseUrl}/api/ml/production-model`);
    const prodJson = (await prodRes.json()) as { version_id: string };
    assert.equal(prodJson.version_id, promoteJson.candidateModel.version_id);

    // 4. Rollback back to v1 and verify serving switches back
    const rbRes = await fetch(`${baseUrl}/api/ml/models/rollback`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ targetVersionId: v1.version_id }),
    });
    assert.equal(rbRes.status, 200);

    const prodAfterRb = (await (
      await fetch(`${baseUrl}/api/ml/production-model`)
    ).json()) as { version_id: string };
    assert.equal(prodAfterRb.version_id, v1.version_id);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
