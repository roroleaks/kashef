/**
 * Centralized Threshold Configuration for Kashef Detection Engines.
 *
 * IMPORTANT — CALIBRATION STATUS:
 * None of these numbers has been fitted on a labelled benchmark. An independent audit
 * (Dec 2026, 94 human documents from the Brown Corpus / Gutenberg and 17 AI documents from one
 * model) found that the original thresholds could not produce an AI verdict on ordinary prose and
 * that four of the six signals pointed the wrong way for modern LLM output (composite AUC 0.38).
 *
 * Consequently Engine A no longer issues "Likely human / AI" verdicts (see `ENGINE_A_ISSUES_VERDICTS`).
 * The six measurements are reported as descriptive stylometry. Only the two signals that separated
 * the classes in the expected direction in that check (sentence-length variance and expressive
 * punctuation) contribute to the heuristic score band, and their cut-offs were moved towards the
 * medians observed there. Re-enable verdicts only after fitting thresholds on a labelled benchmark
 * (hundreds of documents per class, several models, ESL writers) and reporting held-out AUC,
 * false-positive and false-negative rates.
 */

/**
 * Engine A emits 'Not classified' instead of a verdict until a calibrated benchmark exists
 * (audit route for item 1: "B now, then A" — descriptive stylometry now; verdicts return only after
 * a held-out benchmark shows a usable AUC and false-positive rate).
 * The accuracy guard in eval/__tests__/eval.test.ts must pass before this is switched on.
 */
export const ENGINE_A_ISSUES_VERDICTS = false;

export interface ProvisionalThreshold<T> {
  value: T;
  status: 'provisional';
  rationale: string;
}

export const THRESHOLDS = {
  // Document and paragraph length requirements
  minDocumentWords: {
    value: 250,
    status: 'provisional',
    rationale:
      'Statistical proxies (variance, TTR, hapax) destabilize significantly on short texts (< 250 words) due to sample sparsity.',
  } as ProvisionalThreshold<number>,

  minParagraphWords: {
    value: 25,
    status: 'provisional',
    rationale:
      'Paragraphs with fewer than 25 words lack sufficient sentence diversity to compute reliable variance or n-gram repetition.',
  } as ProvisionalThreshold<number>,

  // 1. Sentence-length variance (Burstiness proxy)
  sentenceLengthVariance: {
    value: {
      humanThreshold: 100.0, // Audit check: human median 134.8
      aiThreshold: 60.0, // Audit check: AI median 59.3 (range 31.8-97.8)
    },
    status: 'provisional',
    rationale:
      'Human writers mix short declarative sentences with complex clauses; LLM output tends towards uniform sentence lengths. In the audit check this signal separated the classes in the expected direction (AUC 0.85 for human > AI). Cut-offs sit near the observed medians and are not validated.',
  } as ProvisionalThreshold<{ humanThreshold: number; aiThreshold: number }>,

  // 2. Type-Token Ratio (TTR: Unique words / Total words, with MATTR window=50 for length invariance)
  typeTokenRatio: {
    value: {
      humanThreshold: 0.52, // Rich lexical diversity
      aiThreshold: 0.44, // Redundant lexical choices
    },
    status: 'provisional',
    rationale:
      'DESCRIPTIVE ONLY (does not vote). MATTR (window 50) fell between 0.74 and 0.91 for all English text in the audit check, so the cut-offs were never crossed, and AI text scored HIGHER than human text (median 0.860 vs 0.818).',
  } as ProvisionalThreshold<{ humanThreshold: number; aiThreshold: number }>,

  // 3. Hapax Rate (Proportion of unique words occurring exactly once, length-normalized)
  hapaxRate: {
    value: {
      humanThreshold: 0.48, // High single-occurrence word count
      aiThreshold: 0.36, // Lower hapax rate due to high-frequency token preference
    },
    status: 'provisional',
    rationale:
      'DESCRIPTIVE ONLY (does not vote). Computed as the mean hapax proportion over 500-word windows so it no longer grows with document length. In the audit check AI text scored HIGHER than human text (median 0.492 vs 0.416), the opposite of the original assumption.',
  } as ProvisionalThreshold<{ humanThreshold: number; aiThreshold: number }>,

  // 4. Repeated N-Grams (Repeated 3-grams / total 3-grams)
  ngramRepetition: {
    value: {
      humanThreshold: 0.05, // Infrequent phrase repetition (< 5%)
      aiThreshold: 0.12, // High phrase repetition (> 12%)
    },
    status: 'provisional',
    rationale:
      'DESCRIPTIVE ONLY (does not vote). Computed as the mean repeated-trigram share over 300-word windows so it no longer rises with document length. In the audit check AI text repeated itself LESS than human text (median 0.003 vs 0.010).',
  } as ProvisionalThreshold<{ humanThreshold: number; aiThreshold: number }>,

  // 5. Punctuation Profile (Diversity & frequency of non-period/comma marks: ; : — ( ) ? !)
  punctuationDiversity: {
    value: {
      humanThreshold: 0.012, // Moderate use of diverse rhetorical punctuation
      aiThreshold: 0.004, // Monotone punctuation, predominantly commas and periods
    },
    status: 'provisional',
    rationale:
      'Human writers deploy semicolons, dashes, and parentheticals for cadence. In the audit check this signal separated the classes in the expected direction (human median 0.015, AI median 0.003 per token). Cut-offs are not validated.',
  } as ProvisionalThreshold<{ humanThreshold: number; aiThreshold: number }>,

  // 6. Function Word Profile (Proportion of structural stop words)
  functionWordDensity: {
    value: {
      humanRange: [0.32, 0.54] as [number, number],
      aiTypicalRange: [0.42, 0.48] as [number, number],
    },
    status: 'provisional',
    rationale:
      'DESCRIPTIVE ONLY (does not vote). The assumed 42%-48% AI band was not observed: in the audit check AI text had LOWER function-word density than human text (median 0.387 vs 0.445).',
  } as ProvisionalThreshold<{ humanRange: [number, number]; aiTypicalRange: [number, number] }>,

  // Score tier boundaries mapping 0.0-1.0 probability to status tiers
  scoreTiers: {
    value: {
      likelyHumanMax: 0.40, // [0.00, 0.40] -> Likely human
      mixedMin: 0.35, // [0.35, 0.65] -> Mixed / uncertain
      mixedMax: 0.65,
      likelyAiMin: 0.60, // [0.60, 1.00] -> Likely AI-assisted
    },
    status: 'provisional',
    rationale:
      'Used only by the combiner for verdicts produced by Engine B (LLM). Engine A does not map its score band to a verdict while ENGINE_A_ISSUES_VERDICTS is false.',
  } as ProvisionalThreshold<{
    likelyHumanMax: number;
    mixedMin: number;
    mixedMax: number;
    likelyAiMin: number;
  }>,
} as const;
