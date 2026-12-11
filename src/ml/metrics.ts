import type { RegressionMetrics } from './types';

export function evaluateRegression(
  yTrue: number[],
  yPred: number[],
): RegressionMetrics {
  if (yTrue.length === 0 || yTrue.length !== yPred.length) {
    throw new Error(
      `Invalid metric input lengths: yTrue=${yTrue.length}, yPred=${yPred.length}`,
    );
  }

  const n = yTrue.length;
  let absErrorSum = 0;
  let sqErrorSum = 0;
  let pctErrorSum = 0;
  let nonZeroCount = 0;
  let meanTrue = 0;

  for (let i = 0; i < n; i++) {
    meanTrue += yTrue[i];
  }
  meanTrue /= n;

  let totalVarSum = 0;

  for (let i = 0; i < n; i++) {
    const err = yTrue[i] - yPred[i];
    absErrorSum += Math.abs(err);
    sqErrorSum += err * err;
    totalVarSum += (yTrue[i] - meanTrue) * (yTrue[i] - meanTrue);
    if (Math.abs(yTrue[i]) > 1e-6) {
      pctErrorSum += Math.abs(err) / Math.abs(yTrue[i]);
      nonZeroCount++;
    }
  }

  const mae = absErrorSum / n;
  const rmse = Math.sqrt(sqErrorSum / n);
  const r2 = totalVarSum > 1e-9 ? 1 - sqErrorSum / totalVarSum : 0;
  const mape = nonZeroCount > 0 ? (pctErrorSum / nonZeroCount) * 100 : 0;

  return {
    mae: Number(mae.toFixed(4)),
    rmse: Number(rmse.toFixed(4)),
    r2: Number(r2.toFixed(4)),
    mape: Number(mape.toFixed(2)),
    sampleCount: n,
  };
}
