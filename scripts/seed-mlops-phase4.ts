import path from 'node:path';
import { openDatabase } from '../src/db/sqlite';
import { generateSyntheticIndoreDataset } from '../src/ml/dataset';
import { runFullTrainingComparison } from '../src/ml/forecasting';
import { MLOpsRegistryService } from '../src/ml/registry';

const dbPath = path.resolve(process.cwd(), 'data', 'taste_of_home.db');
const artifactsDir = path.resolve(process.cwd(), 'artifacts', 'models');

const db = openDatabase(dbPath);
const registry = new MLOpsRegistryService(db, artifactsDir);

try {
  const existingModels = registry.listModelVersions('IndoreDemandForecaster');
  if (existingModels.length === 0) {
    const records = generateSyntheticIndoreDataset({
      days: 120,
      startDate: '2026-08-01',
      seed: 202602,
    });
    const report = runFullTrainingComparison(records, 0.2);

    const rf = report.models.find((m) => m.algorithm === 'random_forest')!;
    const gbdt = report.models.find((m) => m.algorithm === 'gradient_boosting')!;

    const rfRun = registry.logTrainingRun({
      experimentName: 'Indore_Demand_Forecasting_v1',
      experimentDescription:
        'Initial baseline-vs-ensemble evaluation on 120-day synthetic Indore dataset.',
      artifact: rf,
      triggerSource: 'initial-seed',
      notes: 'Random Forest candidate',
    });

    const gbdtRun = registry.logTrainingRun({
      experimentName: 'Indore_Demand_Forecasting_v1',
      artifact: gbdt,
      triggerSource: 'initial-seed',
      notes: 'Gradient Boosted Trees champion candidate',
    });

    const v1 = registry.registerModelVersion({
      runId: rfRun.run_id,
      registeredModelName: 'IndoreDemandForecaster',
      baselineRmse: report.baseline.testMetrics.rmse,
      actor: 'mlops-bootstrap',
    });
    registry.evaluateCandidate(v1.version_id);
    registry.promoteToProduction(
      v1.version_id,
      'mlops-bootstrap',
      'Initial Random Forest baseline-beating release.',
    );

    const v2 = registry.registerModelVersion({
      runId: gbdtRun.run_id,
      registeredModelName: 'IndoreDemandForecaster',
      baselineRmse: report.baseline.testMetrics.rmse,
      actor: 'mlops-bootstrap',
    });
    const gate2 = registry.evaluateCandidate(v2.version_id);
    if (gate2.passed) {
      registry.promoteToProduction(
        v2.version_id,
        'mlops-bootstrap',
        'Gradient Boosting outperformed v1 Random Forest on held-out test RMSE.',
      );
    }
  }

  const runs = registry.compareRuns();
  const versions = registry.listModelVersions('IndoreDemandForecaster');
  const production = registry.getProductionModel('IndoreDemandForecaster');

  console.log(
    JSON.stringify(
      {
        runsLogged: runs.length,
        registeredVersions: versions.map((v) => ({
          version: `v${v.version_number}`,
          algorithm: v.algorithm,
          status: v.status,
          testRmse: v.test_rmse,
          testMae: v.test_mae,
          testR2: v.test_r2,
        })),
        activeProduction: production
          ? {
              version_id: production.version_id,
              version: `v${production.version_number}`,
              algorithm: production.algorithm,
              test_rmse: production.test_rmse,
            }
          : null,
      },
      null,
      2,
    ),
  );
} finally {
  db.close();
}
