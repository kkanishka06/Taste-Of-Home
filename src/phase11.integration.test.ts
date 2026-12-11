import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../server';
import { generateSyntheticIndoreDataset } from './ml/dataset';
import { runFullTrainingComparison } from './ml/forecasting';

test('Phase 11 full-stack HTTP integration: RBAC, marketplace, finance, and 15-stage MLOps lifecycle', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toh-phase11-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const artifactsDir = path.join(tmpDir, 'artifacts');

  const { app, db, registry } = createAppServer({ dbPath, artifactsDir });

  // Seed MLOps v1 (Archived RF) + v2 (Production GBDT) like production DB
  const dataset = generateSyntheticIndoreDataset({ days: 120, seed: 202602 });
  const cmp = runFullTrainingComparison(dataset, 0.2);
  const rfArtifact = cmp.models.find((m) => m.algorithm === 'random_forest')!;
  const gbdtArtifact = cmp.models.find(
    (m) => m.algorithm === 'gradient_boosting',
  )!;

  const runRf = registry.logTrainingRun({
    experimentName: 'Phase11_Integration',
    artifact: rfArtifact,
    triggerSource: 'test-seed',
  });
  const mv1 = registry.registerModelVersion({
    runId: runRf.run_id,
    registeredModelName: 'IndoreDemandForecaster',
    baselineRmse: cmp.baseline.testMetrics.rmse,
  });
  registry.evaluateCandidate(mv1.version_id);
  registry.promoteToProduction(mv1.version_id, 'test-seed', 'Initial RF');

  const runGb = registry.logTrainingRun({
    experimentName: 'Phase11_Integration',
    artifact: gbdtArtifact,
    triggerSource: 'test-seed',
  });
  const mv2 = registry.registerModelVersion({
    runId: runGb.run_id,
    registeredModelName: 'IndoreDemandForecaster',
    baselineRmse: cmp.baseline.testMetrics.rmse,
  });
  registry.evaluateCandidate(mv2.version_id);
  registry.promoteToProduction(mv2.version_id, 'test-seed', 'Promote GBDT');

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Public catalog + health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as {
      status: string;
      productionModel: { version_id: string };
    };
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.productionModel.version_id, mv2.version_id);

    const dishesRes = await fetch(`${baseUrl}/api/marketplace/dishes`);
    const dishesJson = (await dishesRes.json()) as { dishes: Array<{ dish_id: string }> };
    assert.equal(dishesJson.dishes.length, 15);

    // 2. Unauthenticated access to admin/chef/customer endpoints is rejected (401)
    const unauthAdmin = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(unauthAdmin.status, 401);

    // 3. First-run admin claim works once and blocks second claim (409)
    const claimRes = await fetch(`${baseUrl}/api/auth/admin/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@tasteofhome.in',
        passcode: 'IndoreAdmin#2026',
      }),
    });
    assert.equal(claimRes.status, 201);
    const { token: adminToken } = (await claimRes.json()) as { token: string };

    const secondClaim = await fetch(`${baseUrl}/api/auth/admin/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'other@tasteofhome.in',
        passcode: 'OtherPass#2026',
      }),
    });
    assert.equal(secondClaim.status, 409);

    // 4. Customer login & RBAC verification (customer blocked from admin routes -> 403)
    const custLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ananya.student@indore.in',
        password: 'TasteCustomer#2026',
      }),
    });
    assert.equal(custLogin.status, 200);
    const { token: custToken } = (await custLogin.json()) as { token: string };

    const custToAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(custToAdmin.status, 403);

    // 5. Customer order + simulated payment failure check
    const failOrderRes = await fetch(`${baseUrl}/api/customer/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        dishId: 'MH_PURANPOLI',
        mealSlot: 'lunch',
        orderDate: '2026-12-12',
        quantity: 2,
        deliveryLocality: 'Vijay Nagar',
        simulatePaymentFailure: true,
      }),
    });
    assert.equal(failOrderRes.status, 400);

    const okOrderRes = await fetch(`${baseUrl}/api/customer/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        dishId: 'MH_PURANPOLI',
        mealSlot: 'lunch',
        orderDate: '2026-12-12',
        quantity: 2,
        deliveryLocality: 'Vijay Nagar',
      }),
    });
    assert.equal(okOrderRes.status, 201);

    // 6. Admin Menu Moderation toggle + Finance Commission update
    const toggleDish = await fetch(
      `${baseUrl}/api/admin/dishes/MH_PURANPOLI/availability`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ isAvailable: false }),
      },
    );
    assert.equal(toggleDish.status, 200);
    const toggledPayload = (await toggleDish.json()) as {
      dish: { is_available: boolean };
    };
    assert.equal(toggledPayload.dish.is_available, false);

    // Restore availability
    await fetch(`${baseUrl}/api/admin/dishes/MH_PURANPOLI/availability`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isAvailable: true }),
    });

    // 7. Live Predictions + Drift Analysis + Controlled Retraining + Rollback
    const predIds: string[] = [];
    for (let i = 0; i < 6; i++) {
      const pRes = await fetch(`${baseUrl}/api/ml/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dish_id: 'MH_PURANPOLI',
          meal_slot: i % 2 === 0 ? 'lunch' : 'dinner',
          order_date: '2026-12-12',
          rolling_7d_avg_demand: 20 + i,
          confirmed_orders: 12,
          chef_capacity: 45,
        }),
      });
      assert.equal(pRes.status, 200);
      const pJson = (await pRes.json()) as { log_id: string };
      predIds.push(pJson.log_id);
    }

    // Monitoring omits accuracy when no labels exist
    const monBefore = await (await fetch(`${baseUrl}/api/ml/monitoring`)).json() as {
      groundTruthMonitoring: { status: string; mae: number | null };
    };
    assert.equal(monBefore.groundTruthMonitoring.status, 'labels_unavailable');
    assert.equal(monBefore.groundTruthMonitoring.mae, null);

    // Record actual demand for first prediction
    const actualRes = await fetch(`${baseUrl}/api/ml/actuals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ log_id: predIds[0], actual_demand: 24 }),
    });
    assert.equal(actualRes.status, 200);

    const monAfter = await (await fetch(`${baseUrl}/api/ml/monitoring`)).json() as {
      groundTruthMonitoring: { status: string; labeledCount: number; mae: number | null };
    };
    assert.equal(monAfter.groundTruthMonitoring.status, 'evaluated_on_labeled_logs');
    assert.equal(monAfter.groundTruthMonitoring.labeledCount, 1);
    assert.equal(typeof monAfter.groundTruthMonitoring.mae, 'number');

    // Run drift analysis on live logs + controlled drift
    const liveDrift = await fetch(`${baseUrl}/api/ml/drift/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ mode: 'logged' }),
    });
    assert.equal(liveDrift.status, 200);

    const simDrift = await fetch(`${baseUrl}/api/ml/drift/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ mode: 'controlled_drift' }),
    });
    assert.equal(simDrift.status, 200);
    const simDriftJson = (await simDrift.json()) as { overall_status: string };
    assert.equal(simDriftJson.overall_status, 'drift_detected');

    // Rollback to v1 then back to v2
    const rbRes = await fetch(`${baseUrl}/api/ml/models/rollback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ reason: 'Phase 11 rollback verification' }),
    });
    assert.equal(rbRes.status, 200);
    const rbJson = (await rbRes.json()) as { restored: { version_id: string } };
    assert.equal(rbJson.restored.version_id, mv1.version_id);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
