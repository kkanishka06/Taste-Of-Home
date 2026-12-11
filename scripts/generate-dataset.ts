import fs from 'node:fs';
import path from 'node:path';
import { generateSyntheticIndoreDataset } from '../src/ml/dataset';
import { validateDataset } from '../src/ml/validation';
import { evaluateBaselineOnDataset } from '../src/ml/baseline';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

const records = generateSyntheticIndoreDataset({
  days: 120,
  startDate: '2026-08-01',
  seed: 202602,
});

const validation = validateDataset(records);
if (!validation.isValid) {
  console.error('Validation failed:', validation.issues.slice(0, 5));
  process.exit(1);
}

const baselineResult = evaluateBaselineOnDataset(records, 0.2);

const datasetPayload = {
  metadata: {
    datasetName: 'Indore Women Home Chef Synthetic Demand Dataset v1',
    dataSource: 'synthetic_indore_v1',
    disclaimer:
      'Synthetic demonstration dataset created for MLOps pipeline verification. Does not represent real market demand.',
    generatedAt: new Date().toISOString(),
    validation,
    baselineEvaluation: baselineResult,
  },
  records,
};

fs.writeFileSync(
  path.join(dataDir, 'indore_synthetic_demand.json'),
  JSON.stringify(datasetPayload, null, 2),
);

console.log(
  JSON.stringify(
    {
      recordsGenerated: records.length,
      dateRange: validation.dateRange,
      fingerprint: validation.datasetFingerprint,
      validationIsValid: validation.isValid,
      baseline: baselineResult,
    },
    null,
    2,
  ),
);
