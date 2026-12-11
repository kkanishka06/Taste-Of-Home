import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { openDatabase } from './src/db/sqlite';
import {
  generateSyntheticIndoreDataset,
  INDORE_DISH_CATALOG,
} from './src/ml/dataset';
import { runFullTrainingComparison } from './src/ml/forecasting';
import { MLOpsRegistryService } from './src/ml/registry';
import {
  DemandModelServingService,
  validateAndNormalizePredictionInput,
  type PredictionInputPayload,
} from './src/ml/serving';
import {
  recommendDishesContentBased,
  type RecommendableDish,
} from './src/ml/recommender';
import {
  matchChefsForCraving,
  type ChefMatchCandidate,
} from './src/ml/chefMatcher';
import {
  analyzeDataDrift,
  generateControlledDriftBatch,
  type DriftSampleRow,
} from './src/ml/drift';
import { PredictionMonitoringService } from './src/ml/monitoring';
import {
  RetrainingOrchestratorService,
  type RetrainTriggerType,
} from './src/ml/retraining';
import {
  seedMarketplaceIfEmpty,
  syncSeedMediaAssets,
} from './src/db/seedMarketplace';
import { mountAuthAndMarketplaceRoutes } from './src/routes/authAndMarketplace';
import { requireRole, type AuthenticatedRequest } from './src/auth/auth';

export function createAppServer(options?: {
  dbPath?: string;
  artifactsDir?: string;
}) {
  const dbPath =
    options?.dbPath ?? path.resolve(process.cwd(), 'data', 'taste_of_home.db');
  const artifactsDir =
    options?.artifactsDir ?? path.resolve(process.cwd(), 'artifacts', 'models');

  const db = openDatabase(dbPath);
  seedMarketplaceIfEmpty(db);
  syncSeedMediaAssets(db);
  const registry = new MLOpsRegistryService(db, artifactsDir);
  const serving = new DemandModelServingService(registry);
  const monitoring = new PredictionMonitoringService(db);
  const retraining = new RetrainingOrchestratorService(
    db,
    registry,
    monitoring,
    serving,
  );

  const app = express();
  app.use(express.json({ limit: '1mb' }));
  const marketplace = mountAuthAndMarketplaceRoutes(app, db);

  app.get('/api/health', (_req, res) => {
    try {
      const prod = registry.getProductionModel('IndoreDemandForecaster');
      res.json({
        status: 'ok',
        service: 'Taste of Home 2.0 API & Model Serving',
        productionModel: prod
          ? {
              version_id: prod.version_id,
              version: `v${prod.version_number}`,
              algorithm: prod.algorithm,
              test_rmse: prod.test_rmse,
              test_r2: prod.test_r2,
            }
          : null,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'Health check failed' });
    }
  });

  app.get('/api/ml/production-model', (_req, res) => {
    try {
      const { meta, artifact } = serving.getActiveProductionModel();
      res.json({
        version_id: meta.version_id,
        model_name: meta.model_name,
        version_number: meta.version_number,
        algorithm: meta.algorithm,
        status: meta.status,
        dataset_fingerprint: meta.dataset_fingerprint,
        test_mae: meta.test_mae,
        test_rmse: meta.test_rmse,
        test_r2: meta.test_r2,
        feature_importances: artifact.featureImportances.slice(0, 8),
        trained_at: artifact.trainedAt,
      });
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'No active model found',
      });
    }
  });

  app.get('/api/ml/experiments', (_req, res) => {
    res.json({
      experiments: registry.listExperiments(),
      runs: registry.compareRuns(),
    });
  });

  app.get('/api/ml/models', (_req, res) => {
    res.json({
      models: registry.listModelVersions('IndoreDemandForecaster'),
    });
  });

  app.post('/api/ml/predict', (req, res) => {
    const started = performance.now();
    try {
      const payload = req.body as PredictionInputPayload;
      const normalized = validateAndNormalizePredictionInput(payload);
      const prediction = serving.predict(payload);
      const logged = monitoring.logSuccess({
        modelVersionId: prediction.served_by_version_id,
        modelAlgorithm: prediction.algorithm,
        orderDate: normalized.order_date,
        dishId: normalized.dish_id,
        cuisine: normalized.cuisine,
        mealSlot: normalized.meal_slot,
        customerSegment: normalized.customer_segment,
        price: normalized.price,
        chefCapacity: normalized.chef_capacity,
        rolling7dAvgDemand: normalized.rolling_7d_avg_demand,
        isFestival: normalized.is_festival,
        predictedQuantity: prediction.predicted_quantity,
        latencyMs: prediction.latency_ms,
        rawPayload: payload,
      });
      res.json({ ...prediction, log_id: logged.log_id });
    } catch (err) {
      const latencyMs = Number((performance.now() - started).toFixed(2));
      const msg =
        err instanceof Error ? err.message : 'Invalid prediction input';
      monitoring.logFailure({
        latencyMs,
        errorMessage: msg,
        rawPayload: req.body,
      });
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/ml/predict/batch', (req, res) => {
    const started = performance.now();
    try {
      const items = (req.body as { items?: PredictionInputPayload[] })?.items;
      const predictions = serving.predictBatch(items ?? []);
      const logIds: string[] = [];
      for (let i = 0; i < predictions.length; i++) {
        const payload = items![i];
        const normalized = validateAndNormalizePredictionInput(payload);
        const pred = predictions[i];
        const logged = monitoring.logSuccess({
          modelVersionId: pred.served_by_version_id,
          modelAlgorithm: pred.algorithm,
          orderDate: normalized.order_date,
          dishId: normalized.dish_id,
          cuisine: normalized.cuisine,
          mealSlot: normalized.meal_slot,
          customerSegment: normalized.customer_segment,
          price: normalized.price,
          chefCapacity: normalized.chef_capacity,
          rolling7dAvgDemand: normalized.rolling_7d_avg_demand,
          isFestival: normalized.is_festival,
          predictedQuantity: pred.predicted_quantity,
          latencyMs: pred.latency_ms,
          rawPayload: payload,
        });
        logIds.push(logged.log_id);
      }
      res.json({
        count: predictions.length,
        predictions: predictions.map((p, idx) => ({
          ...p,
          log_id: logIds[idx],
        })),
      });
    } catch (err) {
      const latencyMs = Number((performance.now() - started).toFixed(2));
      const msg = err instanceof Error ? err.message : 'Invalid batch payload';
      monitoring.logFailure({
        latencyMs,
        errorMessage: msg,
        rawPayload: req.body,
      });
      res.status(400).json({ error: msg });
    }
  });

  app.get('/api/ml/monitoring', (_req, res) => {
    res.json(monitoring.getMonitoringSummary());
  });

  app.get('/api/ml/prediction-logs', (req, res) => {
    const limit = Math.max(
      1,
      Math.min(200, Number(req.query.limit ?? 50) || 50),
    );
    res.json({ logs: monitoring.listLogs(limit) });
  });

  app.post('/api/ml/actuals', requireRole('admin'), (req, res) => {
    try {
      const { log_id, actual_demand } = req.body as {
        log_id?: string;
        actual_demand?: number;
      };
      if (!log_id || typeof actual_demand !== 'number') {
        res.status(400).json({
          error: 'log_id and numeric actual_demand are required.',
        });
        return;
      }
      const updated = monitoring.recordActualDemand(log_id, actual_demand);
      res.json({ updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to record actuals',
      });
    }
  });

  app.get('/api/ml/drift/reports', (_req, res) => {
    res.json({ reports: monitoring.listDriftReports(20) });
  });

  app.post('/api/ml/drift/analyze', requireRole('admin'), (req, res) => {
    try {
      const mode = (req.body as { mode?: string })?.mode ?? 'logged';
      const referenceDataset = generateSyntheticIndoreDataset({
        days: 120,
        seed: 202602,
      });
      const referenceRows: DriftSampleRow[] = referenceDataset.map((r) => ({
        price: r.price,
        chef_capacity: r.chef_capacity,
        rolling_7d_avg_demand: r.rolling_7d_avg_demand,
        is_festival: r.is_festival,
        meal_slot: r.meal_slot,
        customer_segment: r.customer_segment,
        cuisine: r.cuisine,
      }));

      let currentRows: DriftSampleRow[] = [];
      let currentSource = 'production_prediction_logs';

      if (mode === 'controlled_drift') {
        const drifted = generateControlledDriftBatch(14, 9091);
        currentRows = drifted.map((r) => ({
          price: r.price,
          chef_capacity: r.chef_capacity,
          rolling_7d_avg_demand: r.rolling_7d_avg_demand,
          is_festival: r.is_festival,
          meal_slot: r.meal_slot,
          customer_segment: r.customer_segment,
          cuisine: r.cuisine,
        }));
        currentSource = 'controlled_synthetic_drift_batch';
      } else {
        currentRows = monitoring.getLoggedRowsForDrift(500);
        if (currentRows.length < 5) {
          res.status(400).json({
            error:
              'Need at least 5 logged production predictions to run drift analysis on live logs, or pass mode="controlled_drift".',
          });
          return;
        }
      }

      const report = analyzeDataDrift({
        referenceRows,
        currentRows,
        referenceSource: 'synthetic_indore_v1_reference_window',
        currentSource,
      });
      monitoring.saveDriftReport(report);
      res.json(report);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Drift analysis failed',
      });
    }
  });

  app.post('/api/ml/recommend', (req, res) => {
    try {
      const liveDishes = marketplace.listDishes({ includeUnavailable: false });
      const catalog: RecommendableDish[] =
        liveDishes.length > 0
          ? liveDishes.map((d) => ({
              dishId: d.dish_id,
              dishName: d.dish_name,
              cuisine: d.cuisine as RecommendableDish['cuisine'],
              dishCategory: d.dish_category as RecommendableDish['dishCategory'],
              priceInr: d.price_inr,
              supportedSlots: d.supported_slots,
              isVegetarian: d.is_vegetarian,
              isJainSupported: d.is_jain_supported,
              isAvailable: d.is_available,
              chefAvailable: d.chef_verified && d.chef_remaining_capacity > 0,
              chefName: d.chef_name,
              indoreArea: d.chef_locality,
              prepMinutes: d.prep_minutes,
            }))
          : INDORE_DISH_CATALOG.map((d, idx) => ({
              dishId: d.dishId,
              dishName: d.dishName,
              cuisine: d.cuisine,
              dishCategory: d.dishCategory,
              priceInr: d.basePriceInr,
              supportedSlots: d.supportedSlots,
              isVegetarian: d.isVegetarian,
              isJainSupported: d.isJainSupported,
              isAvailable: true,
              chefAvailable: true,
              chefName: `Indore Home Chef #${idx + 1}`,
              indoreArea: 'Vijay Nagar',
              prepMinutes: d.defaultPrepMinutes,
            }));
      const recommendations = recommendDishesContentBased(
        catalog,
        req.body ?? {},
      );
      res.json({
        engine: 'content_based_metadata_filtering',
        count: recommendations.length,
        recommendations,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : 'Invalid recommendation query',
      });
    }
  });

  app.post('/api/ml/match-chefs', (req, res) => {
    try {
      const { chefs, request } = req.body as {
        chefs?: ChefMatchCandidate[];
        request?: Parameters<typeof matchChefsForCraving>[1];
      };
      if (!Array.isArray(chefs) || !request) {
        res.status(400).json({
          error: 'Both chefs array and request object are required.',
        });
        return;
      }
      const matches = matchChefsForCraving(chefs, request);
      res.json({
        scoringMethod: 'deterministic_weighted_scoring',
        matches,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid match request',
      });
    }
  });

  app.get('/api/ml/retraining/triggers', (_req, res) => {
    res.json(retraining.evaluateTriggers());
  });

  app.get('/api/ml/retraining/jobs', (_req, res) => {
    res.json({ jobs: retraining.listJobs(30) });
  });

  app.post(
    '/api/ml/retrain',
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      try {
        const body = (req.body ?? {}) as {
          triggerType?: RetrainTriggerType;
          algorithm?: 'random_forest' | 'gradient_boosting';
          includeControlledDriftBatch?: boolean;
          minNewRecordsRequired?: number;
          simulateUnderfitCandidate?: boolean;
        };
        const result = retraining.runRetraining({
          triggerType: body.triggerType ?? 'manual',
          actor: req.authUser?.email ?? 'admin-console',
          algorithm: body.algorithm,
          includeControlledDriftBatch: body.includeControlledDriftBatch,
          minNewRecordsRequired: body.minNewRecordsRequired,
          simulateUnderfitCandidate: body.simulateUnderfitCandidate,
        });
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Retraining failed',
        });
      }
    },
  );

  app.post(
    '/api/ml/models/:versionId/promote',
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { reason } = (req.body ?? {}) as {
          reason?: string;
        };
        const promoted = registry.promoteToProduction(
          req.params.versionId,
          req.authUser?.email ?? 'admin-console',
          reason,
        );
        serving.invalidateCache();
        res.json({ promoted });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Promotion failed',
        });
      }
    },
  );

  app.post(
    '/api/ml/models/rollback',
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { targetVersionId, reason } = (req.body ?? {}) as {
          targetVersionId?: string;
          reason?: string;
        };
        const restored = registry.rollbackProductionModel(
          'IndoreDemandForecaster',
          req.authUser?.email ?? 'admin-console',
          targetVersionId,
          reason,
        );
        serving.invalidateCache();
        res.json({ restored });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Rollback failed',
        });
      }
    },
  );

  return { app, db, registry, serving, monitoring, retraining, marketplace };
}

async function startServer() {
  const { app, registry, serving, monitoring } = createAppServer();

  // Ensure MLOps Registry & initial baseline monitoring logs exist on fresh clones
  if (registry.listModelVersions('IndoreDemandForecaster').length === 0) {
    const records = generateSyntheticIndoreDataset({
      days: 120,
      startDate: '2026-08-01',
      seed: 202602,
    });
    const report = runFullTrainingComparison(records, 0.2);
    const rf = report.models.find((m) => m.algorithm === 'random_forest')!;
    const gbdt = report.models.find(
      (m) => m.algorithm === 'gradient_boosting',
    )!;
    const rfRun = registry.logTrainingRun({
      experimentName: 'Indore_Demand_Forecasting_v1',
      artifact: rf,
      triggerSource: 'auto-bootstrap',
    });
    const gbRun = registry.logTrainingRun({
      experimentName: 'Indore_Demand_Forecasting_v1',
      artifact: gbdt,
      triggerSource: 'auto-bootstrap',
    });
    const v1 = registry.registerModelVersion({
      runId: rfRun.run_id,
      registeredModelName: 'IndoreDemandForecaster',
      baselineRmse: report.baseline.testMetrics.rmse,
      actor: 'auto-bootstrap',
    });
    registry.evaluateCandidate(v1.version_id);
    registry.promoteToProduction(v1.version_id, 'auto-bootstrap', 'Initial RF');
    const v2 = registry.registerModelVersion({
      runId: gbRun.run_id,
      registeredModelName: 'IndoreDemandForecaster',
      baselineRmse: report.baseline.testMetrics.rmse,
      actor: 'auto-bootstrap',
    });
    if (registry.evaluateCandidate(v2.version_id).passed) {
      registry.promoteToProduction(
        v2.version_id,
        'auto-bootstrap',
        'Gradient Boosting beat v1 RF on held-out RMSE.',
      );
    }
    serving.invalidateCache();
  }

  if (
    monitoring.getMonitoringSummary().totalPredictions === 0 &&
    registry.getProductionModel('IndoreDemandForecaster')
  ) {
    const sampleInputs: PredictionInputPayload[] = [
      {
        dish_id: 'MH_PURANPOLI',
        meal_slot: 'lunch',
        order_date: '2026-12-10',
        rolling_7d_avg_demand: 21,
        confirmed_orders: 12,
        chef_capacity: 45,
        customer_segment: 'working_professional',
      },
      {
        dish_id: 'BR_LITTI_CHOKHA',
        meal_slot: 'dinner',
        order_date: '2026-12-10',
        rolling_7d_avg_demand: 25,
        confirmed_orders: 15,
        chef_capacity: 55,
        customer_segment: 'hostel_student',
      },
      {
        dish_id: 'GJ_DHOKLA',
        meal_slot: 'breakfast',
        order_date: '2026-12-10',
        rolling_7d_avg_demand: 29,
        confirmed_orders: 18,
        chef_capacity: 50,
        customer_segment: 'hostel_student',
      },
      {
        dish_id: 'RJ_DAL_BAATI',
        meal_slot: 'lunch',
        order_date: '2026-12-10',
        rolling_7d_avg_demand: 19,
        confirmed_orders: 10,
        chef_capacity: 50,
        customer_segment: 'family_household',
      },
      {
        dish_id: 'SI_IDLI',
        meal_slot: 'breakfast',
        order_date: '2026-12-10',
        rolling_7d_avg_demand: 31,
        confirmed_orders: 20,
        chef_capacity: 60,
        customer_segment: 'pg_resident',
      },
      {
        dish_id: 'PB_RAJMA_CHAWAL',
        meal_slot: 'dinner',
        order_date: '2026-12-10',
        rolling_7d_avg_demand: 24,
        confirmed_orders: 14,
        chef_capacity: 55,
        customer_segment: 'hostel_student',
      },
    ];
    for (const payload of sampleInputs) {
      const normalized = validateAndNormalizePredictionInput(payload);
      const pred = serving.predict(payload);
      monitoring.logSuccess({
        modelVersionId: pred.served_by_version_id,
        modelAlgorithm: pred.algorithm,
        orderDate: normalized.order_date,
        dishId: normalized.dish_id,
        cuisine: normalized.cuisine,
        mealSlot: normalized.meal_slot,
        customerSegment: normalized.customer_segment,
        price: normalized.price,
        chefCapacity: normalized.chef_capacity,
        rolling7dAvgDemand: normalized.rolling_7d_avg_demand,
        isFestival: normalized.is_festival,
        predictedQuantity: pred.predicted_quantity,
        latencyMs: pred.latency_ms,
        rawPayload: payload,
      });
    }
  }

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Taste of Home 2.0 running on http://0.0.0.0:${port}`);
  });
}

// Only auto-start HTTP listener when executed directly as entrypoint
const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
