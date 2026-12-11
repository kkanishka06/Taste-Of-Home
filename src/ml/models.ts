import { createSeededRng } from './dataset';
import type { PreprocessorState, RegressionMetrics } from './types';

export type MlAlgorithm = 'random_forest' | 'gradient_boosting';

export interface TreeNode {
  isLeaf: boolean;
  value: number;
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

export interface RandomForestHyperparams {
  nEstimators: number;
  maxDepth: number;
  minSamplesSplit: number;
  maxFeaturesRatio: number;
  seed: number;
}

export interface GradientBoostingHyperparams {
  nEstimators: number;
  learningRate: number;
  maxDepth: number;
  minSamplesSplit: number;
  subsampleRatio: number;
  seed: number;
}

export interface FeatureImportanceItem {
  feature: string;
  importance: number;
}

export interface TrainedModelArtifact {
  modelId: string;
  modelName: string;
  algorithm: MlAlgorithm;
  hyperparameters: RandomForestHyperparams | GradientBoostingHyperparams;
  preprocessor: PreprocessorState;
  trees: TreeNode[];
  basePrediction: number; // 0 for RF, mean(y_train) for GBDT
  learningRate: number; // 1 for RF, lr for GBDT
  residualStd: number; // out-of-sample test residual std for prediction intervals
  residualQuantile90: number; // 90% empirical absolute residual quantile
  featureImportances: FeatureImportanceItem[];
  datasetFingerprint: string;
  trainMetrics: RegressionMetrics;
  testMetrics: RegressionMetrics;
  trainedAt: string;
  trainingDurationMs: number;
}

interface SplitCandidate {
  featureIndex: number;
  threshold: number;
  gain: number;
  leftIndices: number[];
  rightIndices: number[];
}

function meanOfIndices(y: number[], indices: number[]): number {
  let s = 0;
  for (let i = 0; i < indices.length; i++) {
    s += y[indices[i]];
  }
  return s / indices.length;
}

function findBestSplit(
  X: number[][],
  y: number[],
  indices: number[],
  featureIndices: number[],
  minSamplesSplit: number,
  importanceAccum: number[],
): SplitCandidate | null {
  const n = indices.length;
  if (n < minSamplesSplit) return null;

  let totalSum = 0;
  let totalSqSum = 0;
  for (let i = 0; i < n; i++) {
    const val = y[indices[i]];
    totalSum += val;
    totalSqSum += val * val;
  }
  const parentSse = totalSqSum - (totalSum * totalSum) / n;
  if (parentSse <= 1e-9) return null;

  let bestFeature = -1;
  let bestThreshold = 0;
  let bestGain = 1e-7;

  const minLeaf = Math.max(2, Math.floor(minSamplesSplit / 2));

  for (const fIdx of featureIndices) {
    // Pair (featureVal, targetVal) and sort ascending by featureVal
    const pairs: Array<{ x: number; y: number }> = new Array(n);
    for (let i = 0; i < n; i++) {
      const rowIdx = indices[i];
      pairs[i] = { x: X[rowIdx][fIdx], y: y[rowIdx] };
    }
    pairs.sort((a, b) => a.x - b.x);

    // Skip constant feature in this node
    if (pairs[0].x === pairs[n - 1].x) continue;

    let leftSum = 0;
    let leftCount = 0;

    for (let i = 0; i < n - 1; i++) {
      leftSum += pairs[i].y;
      leftCount += 1;

      if (pairs[i].x === pairs[i + 1].x) continue;
      const rightCount = n - leftCount;
      if (leftCount < minLeaf || rightCount < minLeaf) continue;

      const rightSum = totalSum - leftSum;
      // Maximize reduction in SSE: (leftSum^2 / leftCount + rightSum^2 / rightCount) - totalSum^2 / n
      const splitScore =
        (leftSum * leftSum) / leftCount + (rightSum * rightSum) / rightCount;
      const baseScore = (totalSum * totalSum) / n;
      const gain = splitScore - baseScore;

      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = fIdx;
        bestThreshold = (pairs[i].x + pairs[i + 1].x) / 2;
      }
    }
  }

  if (bestFeature === -1) return null;

  const leftIndices: number[] = [];
  const rightIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    const rowIdx = indices[i];
    if (X[rowIdx][bestFeature] <= bestThreshold) {
      leftIndices.push(rowIdx);
    } else {
      rightIndices.push(rowIdx);
    }
  }

  if (leftIndices.length === 0 || rightIndices.length === 0) return null;

  importanceAccum[bestFeature] += bestGain;

  return {
    featureIndex: bestFeature,
    threshold: bestThreshold,
    gain: bestGain,
    leftIndices,
    rightIndices,
  };
}

function buildRegressionTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesSplit: number,
  maxFeatures: number,
  rng: () => number,
  importanceAccum: number[],
): TreeNode {
  const leafValue = meanOfIndices(y, indices);
  if (depth >= maxDepth || indices.length < minSamplesSplit) {
    return { isLeaf: true, value: Number(leafValue.toFixed(6)) };
  }

  const totalFeatures = X[0].length;
  let candidateFeatures: number[];
  if (maxFeatures >= totalFeatures) {
    candidateFeatures = Array.from({ length: totalFeatures }, (_, i) => i);
  } else {
    // Fisher-Yates partial shuffle for feature subsampling
    const pool = Array.from({ length: totalFeatures }, (_, i) => i);
    for (let i = 0; i < maxFeatures; i++) {
      const swapIdx = i + Math.floor(rng() * (totalFeatures - i));
      const tmp = pool[i];
      pool[i] = pool[swapIdx];
      pool[swapIdx] = tmp;
    }
    candidateFeatures = pool.slice(0, maxFeatures);
  }

  const split = findBestSplit(
    X,
    y,
    indices,
    candidateFeatures,
    minSamplesSplit,
    importanceAccum,
  );
  if (!split) {
    return { isLeaf: true, value: Number(leafValue.toFixed(6)) };
  }

  return {
    isLeaf: false,
    value: Number(leafValue.toFixed(6)),
    featureIndex: split.featureIndex,
    threshold: Number(split.threshold.toFixed(6)),
    left: buildRegressionTree(
      X,
      y,
      split.leftIndices,
      depth + 1,
      maxDepth,
      minSamplesSplit,
      maxFeatures,
      rng,
      importanceAccum,
    ),
    right: buildRegressionTree(
      X,
      y,
      split.rightIndices,
      depth + 1,
      maxDepth,
      minSamplesSplit,
      maxFeatures,
      rng,
      importanceAccum,
    ),
  };
}

export function predictTree(node: TreeNode, x: number[]): number {
  let curr: TreeNode = node;
  while (!curr.isLeaf) {
    const fIdx = curr.featureIndex ?? 0;
    const threshold = curr.threshold ?? 0;
    if (x[fIdx] <= threshold) {
      curr = curr.left!;
    } else {
      curr = curr.right!;
    }
  }
  return curr.value;
}

export function normalizeFeatureImportances(
  accum: number[],
  featureNames: string[],
): FeatureImportanceItem[] {
  const total = accum.reduce((s, v) => s + v, 0);
  return featureNames
    .map((feature, idx) => ({
      feature,
      importance:
        total > 0 ? Number((accum[idx] / total).toFixed(4)) : 0,
    }))
    .sort((a, b) => b.importance - a.importance);
}

export function trainRandomForestTrees(
  X: number[][],
  y: number[],
  featureNames: string[],
  params: RandomForestHyperparams,
): { trees: TreeNode[]; featureImportances: FeatureImportanceItem[] } {
  const rng = createSeededRng(params.seed);
  const n = X.length;
  const totalFeatures = X[0].length;
  const maxFeatures = Math.max(
    1,
    Math.min(totalFeatures, Math.round(totalFeatures * params.maxFeaturesRatio)),
  );
  const importanceAccum = new Array(totalFeatures).fill(0);
  const trees: TreeNode[] = [];

  for (let t = 0; t < params.nEstimators; t++) {
    const bootstrapIndices: number[] = new Array(n);
    for (let i = 0; i < n; i++) {
      bootstrapIndices[i] = Math.floor(rng() * n);
    }
    const tree = buildRegressionTree(
      X,
      y,
      bootstrapIndices,
      0,
      params.maxDepth,
      params.minSamplesSplit,
      maxFeatures,
      rng,
      importanceAccum,
    );
    trees.push(tree);
  }

  return {
    trees,
    featureImportances: normalizeFeatureImportances(
      importanceAccum,
      featureNames,
    ),
  };
}

export function trainGradientBoostingTrees(
  X: number[][],
  y: number[],
  featureNames: string[],
  params: GradientBoostingHyperparams,
): {
  basePrediction: number;
  trees: TreeNode[];
  featureImportances: FeatureImportanceItem[];
} {
  const rng = createSeededRng(params.seed);
  const n = X.length;
  const totalFeatures = X[0].length;
  const basePrediction =
    y.reduce((sum, v) => sum + v, 0) / Math.max(1, y.length);
  const currentPreds = new Array(n).fill(basePrediction);
  const residuals = new Array(n).fill(0);
  const importanceAccum = new Array(totalFeatures).fill(0);
  const trees: TreeNode[] = [];

  const subsampleSize = Math.max(
    10,
    Math.min(n, Math.round(n * params.subsampleRatio)),
  );

  for (let m = 0; m < params.nEstimators; m++) {
    for (let i = 0; i < n; i++) {
      residuals[i] = y[i] - currentPreds[i];
    }

    // Subsample without replacement via partial Fisher-Yates
    const pool = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < subsampleSize; i++) {
      const swapIdx = i + Math.floor(rng() * (n - i));
      const tmp = pool[i];
      pool[i] = pool[swapIdx];
      pool[swapIdx] = tmp;
    }
    const sampleIndices = pool.slice(0, subsampleSize);

    const tree = buildRegressionTree(
      X,
      residuals,
      sampleIndices,
      0,
      params.maxDepth,
      params.minSamplesSplit,
      totalFeatures,
      rng,
      importanceAccum,
    );
    trees.push(tree);

    for (let i = 0; i < n; i++) {
      currentPreds[i] += params.learningRate * predictTree(tree, X[i]);
    }
  }

  return {
    basePrediction: Number(basePrediction.toFixed(6)),
    trees,
    featureImportances: normalizeFeatureImportances(
      importanceAccum,
      featureNames,
    ),
  };
}

export function predictFromArtifactVector(
  artifact: Pick<
    TrainedModelArtifact,
    'algorithm' | 'trees' | 'basePrediction' | 'learningRate'
  >,
  x: number[],
): { point: number; treeStd: number } {
  if (artifact.algorithm === 'random_forest') {
    const preds = artifact.trees.map((t) => predictTree(t, x));
    const mean = preds.reduce((s, v) => s + v, 0) / preds.length;
    const variance =
      preds.reduce((s, v) => s + (v - mean) * (v - mean), 0) / preds.length;
    return {
      point: Math.max(0, mean),
      treeStd: Math.sqrt(variance),
    };
  }

  let sum = artifact.basePrediction;
  for (const tree of artifact.trees) {
    sum += artifact.learningRate * predictTree(tree, x);
  }
  return {
    point: Math.max(0, sum),
    treeStd: 0,
  };
}

export function predictBatchFromArtifact(
  artifact: Pick<
    TrainedModelArtifact,
    'algorithm' | 'trees' | 'basePrediction' | 'learningRate'
  >,
  X: number[][],
): number[] {
  return X.map((row) =>
    Number(predictFromArtifactVector(artifact, row).point.toFixed(2)),
  );
}
