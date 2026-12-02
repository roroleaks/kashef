import modelJson from './model/engine-a-model.json';
import { FEATURE_NAMES, FeatureName, FeatureVector } from './features';

/**
 * Runtime evaluator for the gradient-boosted tree model exported by scripts/calibration/fit.py
 * (scikit-learn HistGradientBoostingClassifier). Each tree is stored as parallel arrays:
 *   f = split feature index (-1 for a leaf), t = threshold (x <= t goes left),
 *   l / r = child node indices, v = leaf value (raw log-odds contribution).
 */

interface CompactTree {
  f: number[];
  t: number[];
  l: number[];
  r: number[];
  v: number[];
}

export interface FeatureReference {
  name: FeatureName;
  humanMedian: number;
  aiMedian: number;
  humanP25: number;
  humanP75: number;
  aiP25: number;
  aiP75: number;
  univariateAuc: number;
}

export interface EngineAModel {
  version: string;
  type: string;
  trainedOn: { corpora: string[]; trainTexts: number; testTexts: number; minWords: number; language: string };
  thresholds: { human: number; ai: number };
  reference: FeatureReference[];
  metrics: Record<string, unknown> & {
    testAtLeast250Words: { auc: number; ai_flagged_as_ai: number; human_flagged_as_ai: number; human_called_human: number; ai_called_human: number };
  };
  gbm: { baseline: number; featureOrder: string[]; trees: CompactTree[] };
}

export const ENGINE_A_MODEL = modelJson as unknown as EngineAModel;

// Fail fast if the exported model and the feature code drift apart.
const order = ENGINE_A_MODEL.gbm.featureOrder;
if (order.length !== FEATURE_NAMES.length || order.some((n, i) => n !== FEATURE_NAMES[i])) {
  throw new Error(
    'MODEL_FEATURE_MISMATCH: engine-a-model.json was trained on a different feature set. Re-run npm run calibrate.'
  );
}

function evalTree(tree: CompactTree, x: number[]): number {
  let node = 0;
  while (tree.f[node] !== -1) {
    node = x[tree.f[node]] <= tree.t[node] ? tree.l[node] : tree.r[node];
  }
  return tree.v[node];
}

/** Returns the model's AI-likelihood score in [0, 1] for a feature vector. */
export function predictAiLikelihood(features: FeatureVector): number {
  const x = FEATURE_NAMES.map((n) => features[n]);
  let raw = ENGINE_A_MODEL.gbm.baseline;
  for (const tree of ENGINE_A_MODEL.gbm.trees) raw += evalTree(tree, x);
  return 1 / (1 + Math.exp(-raw));
}
