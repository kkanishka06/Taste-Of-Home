import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../../server';
import { generateSyntheticIndoreDataset } from './dataset';
import { runFullTrainingComparison } from './forecasting';
import { analyzeDataDrift, generateControlledDriftBatch } from './drift';

test('drift detector reports no_drift on matching distributions and drift_detected on controlled drift batch', () => {
  const ref = generateSyntheticIndoreDataset({ days: 60, seed: 202602 });
  const sameDist = generateSyntheticIndoreDataset({ days: 60, seed: 999 });
  const drifted = generateControlledDriftBatch(14, 9091);

  const toRows = (arr: typeof ref) =>
    arr.map((r) => ({
      price: r.price,
      chef_capacity: r.chef_capacity,
      rolling_7d_avg_demand: r.rolling_7d_avg_demand,
      is_festival: r.is_festival,
      meal_slot: r.meal_slot,
      customer_segment: r.customer_segment,
      cuisine: r.cuisine,
    }));

  const stableReport = analyzeDataDrift({
    referenceRows: toRows(ref),
    currentRows: toRows(sameDist),
    referenceSource: 'train_ref',
    currentSource: 'stable_slice',
  });
  assert.equal(stableReport.overall_status, 'no_drift');
  assert.equal(stableReport.retraining_recommended, false);

  const driftReport = analyzeDataDrift({
    referenceRows: toRows(ref),
    currentRows: toRows(drifted),
    referenceSource: 'train_ref',
    currentSource: 'controlled_drift',
  });
  assert.equal(driftReport.overall_status, 'drift_detected');
  assert.equal(driftReport.retraining_recommended, true);
  assert.ok(driftReport.max_psi >= 0.25);
});

test('prediction logging tracks errors, omits accuracy without labels, and computes real accuracy once labels arrive', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toh-phase6-'));
  const { app, db, registry } = createAppServer({
    dbPath: path.join(tmpDir, 'monitoring.db'),
    artifactsDir: path.join(tmpDir, 'artifacts'),
  });

  const records = generateSyntheticIndoreDataset({ days: 60, seed: 202602 });
  const report = runFullTrainingComparison(records, 0.2);
  const gbdt = report.models.find((m) => m.algorithm === 'gradient_boosting')!;
  const run = registry.logTrainingRun({
    experimentName: 'Monitoring_Test_Exp',
    artifact: gbdt,
    triggerSource: 'phase6-test',
  });
  const mv = registry.registerModelVersion({
    runId: run.run_id,
    registeredModelName: 'IndoreDemandForecaster',
    baselineRmse: report.baseline.testMetrics.rmse,
  });
  registry.evaluateCandidate(mv.version_id);
  registry.promoteToProduction(mv.version_id, 'test-admin');

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Trigger 2 valid predictions + 1 invalid prediction
    const p1Res = await fetch(`${baseUrl}/api/ml/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_date: '2026-12-12',
        dish_id: 'PB_RAJMA_CHAWAL',
        meal_slot: 'lunch',
      }),
    });
    const p1 = (await p1Res.json()) as { log_id: string };

    await fetch(`${baseUrl}/api/ml/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_date: '2026-12-12',
        dish_id: 'SI_IDLI',
        meal_slot: 'breakfast',
      }),
    });

    await fetch(`${baseUrl}/api/ml/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_date: 'bad', dish_id: 'SI_IDLI' }),
    });

    // 2. Check monitoring before ground-truth labels arrive (must NOT invent MAE/RMSE)
    const monBefore = (await (
      await fetch(`${baseUrl}/api/ml/monitoring`)
    ).json()) as {
      totalPredictions: number;
      successCount: number;
      errorCount: number;
      groundTruthMonitoring: {
        status: string;
        mae: number | null;
        rmse: number | null;
      };
    };
    assert.equal(monBefore.totalPredictions, 3);
    assert.equal(monBefore.successCount, 2);
    assert.equal(monBefore.errorCount, 1);
    assert.equal(monBefore.groundTruthMonitoring.status, 'labels_unavailable');
    assert.equal(monBefore.groundTruthMonitoring.mae, null);
    assert.equal(monBefore.groundTruthMonitoring.rmse, null);

    // Claim admin token for protected monitoring/drift operations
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

    // 3. Record actual demand for prediction #1 -> monitoring computes real MAE/RMSE
    const actRes = await fetch(`${baseUrl}/api/ml/actuals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ log_id: p1.log_id, actual_demand: 35 }),
    });
    assert.equal(actRes.status, 200);

    const monAfter = (await (
      await fetch(`${baseUrl}/api/ml/monitoring`)
    ).json()) as {
      groundTruthMonitoring: {
        status: string;
        labeledCount: number;
        mae: number | null;
      };
    };
    assert.equal(
      monAfter.groundTruthMonitoring.status,
      'evaluated_on_labeled_logs',
    );
    assert.equal(monAfter.groundTruthMonitoring.labeledCount, 1);
    assert.ok(typeof monAfter.groundTruthMonitoring.mae === 'number');

    // 4. Trigger controlled drift analysis via API
    const driftRes = await fetch(`${baseUrl}/api/ml/drift/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ mode: 'controlled_drift' }),
    });
    assert.equal(driftRes.status, 200);
    const driftJson = (await driftRes.json()) as {
      overall_status: string;
      retraining_recommended: boolean;
    };
    assert.equal(driftJson.overall_status, 'drift_detected');
    assert.equal(driftJson.retraining_recommended, true);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
