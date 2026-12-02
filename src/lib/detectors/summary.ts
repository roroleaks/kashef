import { ENGINE_A_MODEL } from './gbm';

/** Small, serialisable summary of the calibrated model, safe to pass to client components. */
export interface CalibrationSummary {
  thresholds: { human: number; ai: number };
  aiFlagged: number;
  aiCalledHuman: number;
  humanFlagged: number;
  humanCalledHuman: number;
  auc: number;
  trainTexts: number;
  testTexts: number;
  modelVersion: string;
}

export function getCalibrationSummary(): CalibrationSummary {
  const m = ENGINE_A_MODEL.metrics.testAtLeast250Words;
  return {
    thresholds: ENGINE_A_MODEL.thresholds,
    aiFlagged: m.ai_flagged_as_ai,
    aiCalledHuman: m.ai_called_human,
    humanFlagged: m.human_flagged_as_ai,
    humanCalledHuman: m.human_called_human,
    auc: m.auc,
    trainTexts: ENGINE_A_MODEL.trainedOn.trainTexts,
    testTexts: ENGINE_A_MODEL.trainedOn.testTexts,
    modelVersion: ENGINE_A_MODEL.version,
  };
}
