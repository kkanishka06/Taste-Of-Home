import fs from 'node:fs';
import path from 'node:path';
import { generateSyntheticIndoreDataset } from '../src/ml/dataset';
import { runFullTrainingComparison } from '../src/ml/forecasting';

const records = generateSyntheticIndoreDataset({
  days: 120,
  startDate: '2026-08-01',
  seed: 202602,
});

const report = runFullTrainingComparison(records, 0.2);

const artifactsDir = path.resolve(process.cwd(), 'artifacts', 'models');
fs.mkdirSync(artifactsDir, { recursive: true });

for (const model of report.models) {
  const outPath = path.join(artifactsDir, `${model.modelId}.json`);
  fs.writeFileSync(outPath, JSON.stringify(model, null, 2));
}

console.log(
  JSON.stringify(
    {
      datasetFingerprint: report.datasetFingerprint,
      trainCount: report.trainCount,
      testCount: report.testCount,
      cutoffDate: report.cutoffDate,
      bestModelId: report.bestModelId,
      bestAlgorithm: report.bestAlgorithm,
      comparison: report.comparison,
      top5FeaturesBestModel: report.models
        .find((m) => m.modelId === report.bestModelId)
        ?.featureImportances.slice(0, 5),
      dataDisclaimer: report.dataDisclaimer,
    },
    null,
    2,
  ),
);
