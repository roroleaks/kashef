import { ENGINE_A_MODEL } from '../gbm';

/**
 * Detection configuration for Kashef.
 *
 * The score thresholds are NOT hand-picked: they are produced by scripts/calibration/fit.py and
 * stored with the model (src/lib/detectors/model/engine-a-model.json):
 *   - ai:    texts scoring at or above this are labelled "Likely AI-assisted". Set so that at most
 *            5% of human training texts are flagged (out-of-fold).
 *   - human: texts scoring at or below this are labelled "Likely human". Set so that at most 10%
 *            of AI training texts are called human (out-of-fold).
 * Anything in between is "Mixed / uncertain".
 */
export const THRESHOLDS = {
  /** Minimum words for a document-level estimate (statistics are unstable below this). */
  minDocumentWords: 250,
  /** Minimum words for a paragraph-level estimate. The model is trained on 150+ word texts, so
   * paragraph scores below that are inherently noisier and are reported with wider ranges. */
  minParagraphWords: 60,
  /** Sentence-subsample resamples used to estimate the score range and stability. */
  bootstrapSamples: 30,
  /** Share of sentences kept in each resample (drawn without replacement, original order kept). */
  subsampleFraction: 0.8,
  paragraphBootstrapSamples: 15,
  /** Score range shown to users: the 10th-90th percentile of resampled scores. */
  rangeQuantiles: [0.1, 0.9] as [number, number],
  /** A paragraph label other than "Mixed" requires this share of resamples to agree. */
  paragraphMinAgreement: 0.8,
  score: {
    human: ENGINE_A_MODEL.thresholds.human,
    ai: ENGINE_A_MODEL.thresholds.ai,
  },
} as const;
