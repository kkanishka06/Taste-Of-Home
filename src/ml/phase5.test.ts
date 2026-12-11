import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../../server';
import { generateSyntheticIndoreDataset } from './dataset';
import { runFullTrainingComparison } from './forecasting';
import { recommendDishesContentBased } from './recommender';
import { matchChefsForCraving } from './chefMatcher';

test('content-based recommender honors dietary/budget/slot filters', () => {
  const catalog = [
    {
      dishId: 'GJ_THEPLA',
      dishName: 'Methi Thepla & Chunda Meal',
      cuisine: 'Gujarat' as const,
      dishCategory: 'thali_meal' as const,
      priceInr: 105,
      supportedSlots: ['breakfast', 'lunch', 'dinner'] as ('breakfast' | 'lunch' | 'dinner')[],
      isVegetarian: true,
      isJainSupported: true,
      isAvailable: true,
      chefAvailable: true,
      chefName: 'Meera Ben',
      indoreArea: 'Vijay Nagar',
      prepMinutes: 25,
    },
    {
      dishId: 'MH_PURANPOLI',
      dishName: 'Puranpoli',
      cuisine: 'Maharashtra' as const,
      dishCategory: 'sweet_festive' as const,
      priceInr: 140,
      supportedSlots: ['lunch', 'dinner'] as ('breakfast' | 'lunch' | 'dinner')[],
      isVegetarian: true,
      isJainSupported: false,
      isAvailable: true,
      chefAvailable: true,
      chefName: 'Sunita Tai',
      indoreArea: 'Palasia',
      prepMinutes: 45,
    },
  ];

  const jainRecs = recommendDishesContentBased(catalog, {
    jainOnly: true,
    mealSlot: 'lunch',
  });
  assert.equal(jainRecs.length, 1);
  assert.equal(jainRecs[0].dish.dishId, 'GJ_THEPLA');
  assert.equal(jainRecs[0].engineType, 'content_based_metadata_filtering');
});

test('transparent chef matcher ranks eligible nearby specialist chefs highest', () => {
  const matches = matchChefsForCraving(
    [
      {
        chefId: 'C1',
        fullName: 'Sunita Joshi',
        locality: 'Vijay Nagar',
        deliveryRadiusKm: 6,
        cuisineSpecialties: ['Maharashtra'],
        signatureDishes: ['Puranpoli', 'Misal Pav'],
        availableSlots: ['lunch', 'dinner'],
        availableDates: ['daily'],
        remainingCapacity: 25,
        isVerified: true,
        isActive: true,
      },
      {
        chefId: 'C2',
        fullName: 'Far Kitchen',
        locality: 'Rau',
        deliveryRadiusKm: 4,
        cuisineSpecialties: ['Maharashtra'],
        signatureDishes: ['Puranpoli'],
        availableSlots: ['lunch'],
        availableDates: ['daily'],
        remainingCapacity: 20,
        isVerified: true,
        isActive: true,
      },
    ],
    {
      dishName: 'Puranpoli',
      cuisine: 'Maharashtra',
      quantity: 5,
      requestedDate: '2026-12-12',
      mealSlot: 'lunch',
      deliveryLocality: 'Vijay Nagar',
    },
  );

  assert.equal(matches[0].chefId, 'C1');
  assert.equal(matches[0].eligible, true);
  assert.equal(matches[0].scoringMethod, 'deterministic_weighted_scoring');
  assert.equal(matches[1].eligible, false); // Rau -> Vijay Nagar > 4km
});

test('Express serving API serves live predictions and rejects invalid inputs', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toh-phase5-'));
  const { app, db, registry } = createAppServer({
    dbPath: path.join(tmpDir, 'serving.db'),
    artifactsDir: path.join(tmpDir, 'artifacts'),
  });

  // Seed one production model into temp registry
  const records = generateSyntheticIndoreDataset({ days: 60, seed: 202602 });
  const report = runFullTrainingComparison(records, 0.2);
  const gbdt = report.models.find((m) => m.algorithm === 'gradient_boosting')!;
  const run = registry.logTrainingRun({
    experimentName: 'Serving_Test_Exp',
    artifact: gbdt,
    triggerSource: 'phase5-test',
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

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as {
      status: string;
      productionModel: { version_id: string };
    };
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.productionModel.version_id, mv.version_id);

    const predRes = await fetch(`${baseUrl}/api/ml/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_date: '2026-12-12',
        dish_id: 'PB_RAJMA_CHAWAL',
        meal_slot: 'lunch',
        is_festival: 0,
        confirmed_orders: 12,
      }),
    });
    assert.equal(predRes.status, 200);
    const predJson = (await predRes.json()) as {
      predicted_quantity: number;
      recommended_prep_quantity: number;
      served_by_version_id: string;
      latency_ms: number;
    };
    assert.ok(predJson.predicted_quantity > 0);
    assert.ok(predJson.recommended_prep_quantity >= 12);
    assert.equal(predJson.served_by_version_id, mv.version_id);
    assert.ok(predJson.latency_ms >= 0);

    // Invalid input should return 400
    const badRes = await fetch(`${baseUrl}/api/ml/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_date: 'bad-date',
        dish_id: 'PB_RAJMA_CHAWAL',
        meal_slot: 'lunch',
      }),
    });
    assert.equal(badRes.status, 400);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
