import {
  DetectorEngine,
  DetectionResult,
  DetectionResultSchema,
  SignalEvidence,
  ParagraphAnalysis,
  DetectionLabel,
} from './types';
import { THRESHOLDS } from './config/thresholds';
import { splitParagraphs, tokenizeWords } from './utils';
import { computeFeatures, segmentSentences, FEATURE_INFO, FeatureVector } from './features';
import { ENGINE_A_MODEL, predictAiLikelihood, FeatureReference } from './gbm';

/**
 * ENGINE A — calibrated statistical stylometry.
 *
 * 1. Computes 14 continuous, length-normalised features (features.ts).
 * 2. Scores them with a gradient-boosted model fitted on labelled human and AI text
 *    (RAID, HC3, MAGE; see scripts/calibration and docs/detectors.md).
 * 3. Estimates uncertainty by re-scoring random 80% subsets of the text's sentences (kept in order). The reported range is the 10th–90th percentile of those scores and
 *    "confidence" is the share of resamples that reach the same label. Both vary with the text.
 * Deterministic: the bootstrap is seeded from the text, so the same text always gets the same result.
 */

const MODEL_METRICS = ENGINE_A_MODEL.metrics.testAtLeast250Words;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export const ENGINE_A_LIMITATIONS = [
  `Calibrated on ${ENGINE_A_MODEL.trainedOn.trainTexts.toLocaleString('en-US')} English texts from three public research benchmarks (RAID, HC3, MAGE). On held-out texts of 250+ words it flagged ${pct(MODEL_METRICS.ai_flagged_as_ai)} of AI-generated texts and wrongly flagged ${pct(MODEL_METRICS.human_flagged_as_ai)} of human-written texts.`,
  'Less reliable for scientific or highly formal writing, fiction, product reviews, AI text that a person has edited or deliberately styled to sound casual, writing by non-native English speakers, and models newer than those in the training data.',
  'This is a statistical estimate, not proof. It must never be the sole basis for academic, disciplinary or employment decisions.',
];

function labelFor(p: number): DetectionLabel {
  if (p >= THRESHOLDS.score.ai) return 'Likely AI-assisted';
  if (p <= THRESHOLDS.score.human) return 'Likely human';
  return 'Mixed / uncertain';
}

/** FNV-1a hash → seed, and mulberry32 PRNG, for reproducible bootstraps. */
function seedFrom(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += Math.max(1, Math.floor(text.length / 4096))) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const round2 = (x: number) => Math.round(x * 100) / 100;

interface ScoredText {
  p: number;
  range: [number, number];
  label: DetectionLabel;
  agreement: number;
  features: FeatureVector;
}

function scoreText(text: string, samples: number): ScoredText {
  const features = computeFeatures(text);
  const p = predictAiLikelihood(features);
  const label = labelFor(p);

  // Subsampling (without replacement) rather than a classic bootstrap: resampling WITH replacement
  // duplicates sentences, which would inflate the repeated-phrase feature and bias every resample.
  const sentences = segmentSentences(text);
  const boot: number[] = [];
  if (sentences.length >= 5) {
    const rand = rng(seedFrom(text));
    const keep = Math.max(3, Math.round(sentences.length * THRESHOLDS.subsampleFraction));
    for (let b = 0; b < samples; b++) {
      const idx = sentences.map((_, i) => i);
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
      const chosen = idx.slice(0, keep).sort((a, b) => a - b);
      boot.push(predictAiLikelihood(computeFeatures(chosen.map((i) => sentences[i]).join('\n'))));
    }
  }
  if (boot.length === 0) {
    // Too few sentences to resample: report a deliberately wide range.
    return { p, range: [round2(Math.max(0, p - 0.25)), round2(Math.min(1, p + 0.25))], label, agreement: 0.5, features };
  }
  const sorted = [...boot].sort((a, b) => a - b);
  const [qLo, qHi] = THRESHOLDS.rangeQuantiles;
  const low = Math.min(p, quantile(sorted, qLo));
  const high = Math.max(p, quantile(sorted, qHi));
  const agreement = boot.filter((x) => labelFor(x) === label).length / boot.length;
  return { p, range: [round2(low), round2(high)], label, agreement, features };
}

function fmt(x: number): string {
  const a = Math.abs(x);
  if (a === 0) return '0';
  if (a >= 100) return x.toFixed(0);
  if (a >= 1) return x.toFixed(2);
  return x.toPrecision(2);
}

/** Middle 50% of values in the reference corpus, e.g. "0.41–0.52". */
function range(lo: number, hi: number): string {
  return lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`;
}

/**
 * Describes where the text sits on each feature relative to typical human and AI writing in the
 * calibration corpus. Model-agnostic and factual: it explains the evidence, not the tree internals.
 */
function describeEvidence(features: FeatureVector): SignalEvidence[] {
  const refs = [...ENGINE_A_MODEL.reference].sort(
    (a, b) => Math.abs(b.univariateAuc - 0.5) - Math.abs(a.univariateAuc - 0.5)
  );
  return refs.map((ref: FeatureReference) => {
    const info = FEATURE_INFO[ref.name];
    const x = features[ref.name];
    // Compare against the medians; when they tie (e.g. stock phrases: most texts have none),
    // fall back to the 75th percentiles, which do separate human and AI text.
    let hRef = ref.humanMedian;
    let aRef = ref.aiMedian;
    if (hRef === aRef) {
      hRef = ref.humanP75;
      aRef = ref.aiP75;
    }
    const informative = Math.abs(ref.univariateAuc - 0.5) >= 0.05 && hRef !== aRef;
    const t = informative ? (x - hRef) / (aRef - hRef) : 0.5;
    const direction: SignalEvidence['direction'] = !informative ? 'neutral' : t >= 0.75 ? 'ai' : t <= 0.25 ? 'human' : 'neutral';
    const aiIsHigher = aRef > hRef;
    let reason: string;
    if (direction === 'ai') reason = `${aiIsHigher ? info.higherMeansAi : info.lowerMeansAi} This is closer to typical AI-generated text.`;
    else if (direction === 'human') reason = `Closer to typical human writing on this measure.`;
    else reason = informative ? 'Between typical human and typical AI values.' : 'This measure varies a lot in both human and AI writing, so it carries little weight.';
    return {
      name: ref.name,
      value: Number(x.toPrecision(3)),
      direction,
      reason: `${info.what} ${reason}`,
      benchmark: `Typical human: ${range(ref.humanP25, ref.humanP75)} · typical AI: ${range(ref.aiP25, ref.aiP75)}`,
    };
  });
}

function insufficient(text: string, words: number, engineId: string): DetectionResult {
  return DetectionResultSchema.parse({
    score: [0, 1],
    label: 'Insufficient evidence',
    confidence: 0,
    evidence: [
      {
        name: 'document_length',
        value: words,
        direction: 'neutral',
        reason: `The text has ${words} words; at least ${THRESHOLDS.minDocumentWords} are needed for a meaningful estimate.`,
        benchmark: `>= ${THRESHOLDS.minDocumentWords} words required`,
      },
    ],
    paragraphs: splitParagraphs(text).map((p) => ({
      text: p.text,
      index: p.index,
      wordCount: p.wordCount,
      score: [0, 1],
      label: 'Insufficient evidence',
      signals: [],
    })),
    limitations: [`Too short: at least ${THRESHOLDS.minDocumentWords} words are needed.`],
    engineId,
    timestamp: new Date().toISOString(),
  });
}

export const engineA: DetectorEngine = {
  id: 'engine-a-statistical',
  name: 'Engine A — Calibrated Statistical Stylometry',
  description:
    'Gradient-boosted model over 14 stylometric features, calibrated on the RAID, HC3 and MAGE benchmarks, with sentence-bootstrap uncertainty.',

  async analyze(text: string): Promise<DetectionResult> {
    const words = tokenizeWords(text).length;
    if (words < THRESHOLDS.minDocumentWords) return insufficient(text, words, this.id);

    const doc = scoreText(text, words > 10_000 ? 15 : THRESHOLDS.bootstrapSamples);
    const evidence = describeEvidence(doc.features);

    const paragraphs: ParagraphAnalysis[] = splitParagraphs(text).map((p) => {
      const pWords = tokenizeWords(p.text).length;
      if (pWords < THRESHOLDS.minParagraphWords) {
        return {
          text: p.text,
          index: p.index,
          wordCount: pWords,
          score: [0, 1] as [number, number],
          label: 'Insufficient evidence' as DetectionLabel,
          signals: [
            {
              name: 'paragraph_length',
              value: pWords,
              direction: 'neutral' as const,
              reason: `Too short to score on its own (${pWords} words; ${THRESHOLDS.minParagraphWords} needed).`,
            },
          ],
        };
      }
      const s = scoreText(p.text, THRESHOLDS.paragraphBootstrapSamples);
      const label: DetectionLabel = s.agreement >= THRESHOLDS.paragraphMinAgreement ? s.label : 'Mixed / uncertain';
      return {
        text: p.text,
        index: p.index,
        wordCount: pWords,
        score: s.range,
        label,
        signals: describeEvidence(s.features).filter((e) => e.direction !== 'neutral').slice(0, 3),
      };
    });

    const limitations = [...ENGINE_A_LIMITATIONS];
    if (paragraphs.length > 1) {
      limitations.push(
        'Paragraph scores are less reliable than the document score because each paragraph is a much smaller sample.'
      );
    }

    return DetectionResultSchema.parse({
      score: doc.range,
      label: doc.label,
      confidence: round2(doc.agreement),
      evidence,
      paragraphs,
      limitations,
      engineId: this.id,
      timestamp: new Date().toISOString(),
    });
  },
};
