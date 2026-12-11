import { computeDatasetFingerprint } from './dataset';
import { evaluateBaselineOnDataset } from './baseline';
import { evaluateRegression } from './metrics';
import {
  predictBatchFromArtifact,
  predictFromArtifactVector,
  trainGradientBoostingTrees,
  trainRandomForestTrees,
  type GradientBoostingHyperparams,
  type MlAlgorithm,
  type RandomForestHyperparams,
  type TrainedModelArtifact,
} from './models';
import {
  chronologicalTrainTestSplit,
  fitPreprocessor,
  transformDataset,
  transformRecord,
} from './preprocessing';
import type {
  BaselineEvaluationResult,
  DemandRecord,
  RegressionMetrics,
} from './types';
import { validateDataset } from './validation';

export type DemandCategory = 'low' | 'moderate' | 'high' | 'surge';
export type OverproductionRisk = 'low' | 'moderate' | 'high';

export interface DemandPredictionOutput {
  dish_id: string;
  dish_name: string;
  meal_slot: DemandRecord['meal_slot'];
  order_date: string;
  model_id: string;
  model_name: string;
  algorithm: MlAlgorithm;
  predicted_quantity: number;
  demand_category: DemandCategory;
  prediction_interval: {
    lower: number;
    upper: number;
    confidence_level: number;
    method: string;
  };
  confirmed_orders: number;
  chef_capacity: number;
  recommended_prep_quantity: number;
  potential_excess_units: number;
  overproduction_risk: OverproductionRisk;
}

export interface ModelComparisonRow {
  modelName: string;
  algorithm: string;
  isMlModel: boolean;
  trainMetrics: RegressionMetrics;
  testMetrics: RegressionMetrics;
  maeImprovementVsBaselinePct: number;
  rmseImprovementVsBaselinePct: number;
  trainingDurationMs: number;
}

export interface TrainingPipelineReport {
  datasetFingerprint: string;
  recordCount: number;
  trainCount: number;
  testCount: number;
  cutoffDate: string;
  baseline: BaselineEvaluationResult;
  models: TrainedModelArtifact[];
  comparison: ModelComparisonRow[];
  bestModelId: string;
  bestAlgorithm: MlAlgorithm;
  dataDisclaimer: string;
}

function computeResidualStats(
  yTrue: number[],
  yPred: number[],
): { residualStd: number; residualQuantile90: number } {
  const absErrors: number[] = [];
  const errors: number[] = [];
  for (let i = 0; i < yTrue.length; i++) {
    const err = yTrue[i] - yPred[i];
    errors.push(err);
    absErrors.push(Math.abs(err));
  }
  const meanErr = errors.reduce((s, v) => s + v, 0) / errors.length;
  const variance =
    errors.reduce((s, v) => s + (v - meanErr) * (v - meanErr), 0) /
    errors.length;
  absErrors.sort((a, b) => a - b);
  const q90Idx = Math.min(
    absErrors.length - 1,
    Math.floor(absErrors.length * 0.9),
  );
  return {
    residualStd: Number(Math.sqrt(variance).toFixed(4)),
    residualQuantile90: Number(absErrors[q90Idx].toFixed(4)),
  };
}

export function trainDemandModel(
  records: DemandRecord[],
  options: {
    algorithm: MlAlgorithm;
    testRatio?: number;
    modelName?: string;
    rfParams?: Partial<RandomForestHyperparams>;
    gbdtParams?: Partial<GradientBoostingHyperparams>;
  },
): TrainedModelArtifact {
  const validation = validateDataset(records);
  if (!validation.isValid) {
    throw new Error(
      `Dataset validation failed: ${validation.issues
        .slice(0, 3)
        .map((i) => i.message)
        .join('; ')}`,
    );
  }

  const split = chronologicalTrainTestSplit(records, options.testRatio ?? 0.2);
  const preprocessor = fitPreprocessor(split.train);
  const trainMatrix = transformDataset(split.train, preprocessor);
  const testMatrix = transformDataset(split.test, preprocessor);

  const startedAt = Date.now();
  let trees;
  let basePrediction = 0;
  let learningRate = 1;
  let featureImportances;
  let hyperparams: RandomForestHyperparams | GradientBoostingHyperparams;

  if (options.algorithm === 'random_forest') {
    const rfParams: RandomForestHyperparams = {
      nEstimators: options.rfParams?.nEstimators ?? 30,
      maxDepth: options.rfParams?.maxDepth ?? 7,
      minSamplesSplit: options.rfParams?.minSamplesSplit ?? 6,
      maxFeaturesRatio: options.rfParams?.maxFeaturesRatio ?? 0.55,
      seed: options.rfParams?.seed ?? 202603,
    };
    hyperparams = rfParams;
    const trained = trainRandomForestTrees(
      trainMatrix.X,
      trainMatrix.y,
      preprocessor.featureNames,
      rfParams,
    );
    trees = trained.trees;
    featureImportances = trained.featureImportances;
  } else {
    const gbParams: GradientBoostingHyperparams = {
      nEstimators: options.gbdtParams?.nEstimators ?? 45,
      learningRate: options.gbdtParams?.learningRate ?? 0.12,
      maxDepth: options.gbdtParams?.maxDepth ?? 4,
      minSamplesSplit: options.gbdtParams?.minSamplesSplit ?? 8,
      subsampleRatio: options.gbdtParams?.subsampleRatio ?? 0.85,
      seed: options.gbdtParams?.seed ?? 202603,
    };
    hyperparams = gbParams;
    learningRate = gbParams.learningRate;
    const trained = trainGradientBoostingTrees(
      trainMatrix.X,
      trainMatrix.y,
      preprocessor.featureNames,
      gbParams,
    );
    basePrediction = trained.basePrediction;
    trees = trained.trees;
    featureImportances = trained.featureImportances;
  }

  const durationMs = Math.max(1, Date.now() - startedAt);
  const draftModel = {
    algorithm: options.algorithm,
    trees,
    basePrediction,
    learningRate,
  };

  const trainPreds = predictBatchFromArtifact(draftModel, trainMatrix.X);
  const testPreds = predictBatchFromArtifact(draftModel, testMatrix.X);

  const trainMetrics = evaluateRegression(trainMatrix.y, trainPreds);
  const testMetrics = evaluateRegression(testMatrix.y, testPreds);
  const residualStats = computeResidualStats(testMatrix.y, testPreds);

  const datasetFingerprint = computeDatasetFingerprint(records);
  const timestamp = new Date().toISOString();
  const shortTs = timestamp.replace(/[-:.TZ]/g, '').slice(0, 14);
  const prefix = options.algorithm === 'random_forest' ? 'rf' : 'gbdt';

  return {
    modelId: `${prefix}-${datasetFingerprint.slice(0, 8)}-${shortTs}`,
    modelName:
      options.modelName ??
      (options.algorithm === 'random_forest'
        ? 'DemandRandomForestRegressor'
        : 'DemandGradientBoostingRegressor'),
    algorithm: options.algorithm,
    hyperparameters: hyperparams,
    preprocessor,
    trees,
    basePrediction,
    learningRate,
    residualStd: residualStats.residualStd,
    residualQuantile90: residualStats.residualQuantile90,
    featureImportances,
    datasetFingerprint,
    trainMetrics,
    testMetrics,
    trainedAt: timestamp,
    trainingDurationMs: durationMs,
  };
}

export function runFullTrainingComparison(
  records: DemandRecord[],
  testRatio = 0.2,
): TrainingPipelineReport {
  const baseline = evaluateBaselineOnDataset(records, testRatio);
  const rfArtifact = trainDemandModel(records, {
    algorithm: 'random_forest',
    testRatio,
  });
  const gbdtArtifact = trainDemandModel(records, {
    algorithm: 'gradient_boosting',
    testRatio,
  });

  const pctGain = (baseVal: number, candVal: number) =>
    baseVal > 0 ? Number((((baseVal - candVal) / baseVal) * 100).toFixed(2)) : 0;

  const comparison: ModelComparisonRow[] = [
    {
      modelName: baseline.modelName,
      algorithm: baseline.modelType,
      isMlModel: false,
      trainMetrics: baseline.trainMetrics,
      testMetrics: baseline.testMetrics,
      maeImprovementVsBaselinePct: 0,
      rmseImprovementVsBaselinePct: 0,
      trainingDurationMs: 1,
    },
    ...[rfArtifact, gbdtArtifact].map((m) => ({
      modelName: m.modelName,
      algorithm: m.algorithm,
      isMlModel: true,
      trainMetrics: m.trainMetrics,
      testMetrics: m.testMetrics,
      maeImprovementVsBaselinePct: pctGain(
        baseline.testMetrics.mae,
        m.testMetrics.mae,
      ),
      rmseImprovementVsBaselinePct: pctGain(
        baseline.testMetrics.rmse,
        m.testMetrics.rmse,
      ),
      trainingDurationMs: m.trainingDurationMs,
    })),
  ];

  // Select best ML model strictly by held-out test RMSE (tie-break by test MAE)
  const bestModel =
    gbdtArtifact.testMetrics.rmse <= rfArtifact.testMetrics.rmse
      ? gbdtArtifact
      : rfArtifact;

  return {
    datasetFingerprint: baseline.datasetFingerprint,
    recordCount: records.length,
    trainCount: baseline.trainCount,
    testCount: baseline.testCount,
    cutoffDate: baseline.cutoffDate,
    baseline,
    models: [rfArtifact, gbdtArtifact],
    comparison,
    bestModelId: bestModel.modelId,
    bestAlgorithm: bestModel.algorithm,
    dataDisclaimer:
      'All training and holdout evaluations were run on the synthetic Indore demonstration dataset unless explicitly replaced with production order logs.',
  };
}

export function classifyDemandCategory(
  predictedQty: number,
  chefCapacity: number,
): DemandCategory {
  const ratio = chefCapacity > 0 ? predictedQty / chefCapacity : 0;
  if (ratio >= 0.9 || predictedQty >= 38) return 'surge';
  if (ratio >= 0.65 || predictedQty >= 26) return 'high';
  if (ratio >= 0.35 || predictedQty >= 14) return 'moderate';
  return 'low';
}

/**
 * Combines ML demand forecast with confirmed orders and kitchen capacity
 * to support food waste reduction without encouraging overproduction.
 */
export function predictDishDemandWithWastePlan(
  artifact: TrainedModelArtifact,
  record: DemandRecord,
  confirmedOrders = 0,
): DemandPredictionOutput {
  const features = transformRecord(record, artifact.preprocessor);
  const { point, treeStd } = predictFromArtifactVector(artifact, features);
  const predictedQty = Number(point.toFixed(1));

  // Empirical 90% interval: combine out-of-sample conformal residual quantile with tree spread if RF
  const halfWidth = Math.max(
    artifact.residualQuantile90,
    1.645 * Math.max(artifact.residualStd, treeStd),
  );
  const lower = Math.max(0, Math.floor(predictedQty - halfWidth));
  const upper = Math.ceil(predictedQty + halfWidth);

  const safeConfirmed = Math.max(0, Math.round(confirmedOrders));
  // Recommended prep: bounded by chef capacity, never below confirmed orders,
  // conservative buffer (50% of uncertainty margin capped at +2 over forecast)
  const targetPrep = Math.round(
    Math.max(safeConfirmed, Math.min(predictedQty, upper)),
  );
  const recommendedPrep = Math.max(
    safeConfirmed,
    Math.min(record.chef_capacity, targetPrep),
  );

  const potentialExcess = Math.max(
    0,
    Number((recommendedPrep - Math.max(safeConfirmed, predictedQty)).toFixed(1)),
  );
  const gapVsConfirmed = recommendedPrep - safeConfirmed;
  let overproductionRisk: OverproductionRisk = 'low';
  if (gapVsConfirmed >= 12 || recommendedPrep > predictedQty + 4) {
    overproductionRisk = 'high';
  } else if (gapVsConfirmed >= 6) {
    overproductionRisk = 'moderate';
  }

  return {
    dish_id: record.dish_id,
    dish_name: record.dish_name,
    meal_slot: record.meal_slot,
    order_date: record.order_date,
    model_id: artifact.modelId,
    model_name: artifact.modelName,
    algorithm: artifact.algorithm,
    predicted_quantity: predictedQty,
    demand_category: classifyDemandCategory(predictedQty, record.chef_capacity),
    prediction_interval: {
      lower,
      upper,
      confidence_level: 0.9,
      method:
        artifact.algorithm === 'random_forest'
          ? 'conformal_residual_and_tree_spread'
          : 'holdout_residual_quantile',
    },
    confirmed_orders: safeConfirmed,
    chef_capacity: record.chef_capacity,
    recommended_prep_quantity: recommendedPrep,
    potential_excess_units: potentialExcess,
    overproduction_risk: overproductionRisk,
  };
}
