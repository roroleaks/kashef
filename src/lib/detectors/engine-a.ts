import {
  DetectorEngine,
  DetectionResult,
  DetectionResultSchema,
  SignalEvidence,
  ParagraphAnalysis,
  DetectionLabel,
} from './types';
import { THRESHOLDS, ENGINE_A_ISSUES_VERDICTS } from './config/thresholds';
import { splitParagraphs, splitSentences, tokenizeWords } from './utils';

const COMMON_FUNCTION_WORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on',
  'with', 'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we',
  'say', 'her', 'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their',
  'what', 'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when',
  'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know', 'take', 'people', 'into',
  'year', 'your', 'good', 'some', 'could', 'them', 'see', 'other', 'than', 'then', 'now',
  'look', 'only', 'come', 'its', 'over', 'think', 'also', 'back', 'after', 'use', 'two',
  'how', 'our', 'work', 'first', 'well', 'way', 'even', 'new', 'want', 'because', 'any',
  'these', 'give', 'day', 'most', 'us', 'between', 'during', 'through', 'under', 'such',
]);

/**
 * Computes sentence-length variance (burstiness indicator).
 * Returns -1 sentinel if text has fewer than 2 sentences, preventing false AI classifications.
 */
function computeSentenceLengthVariance(text: string): { variance: number; mean: number } {
  const sentences = splitSentences(text);
  if (sentences.length < 2) {
    return { variance: -1, mean: tokenizeWords(text).length };
  }

  const lengths = sentences.map((s) => tokenizeWords(s).length).filter((len) => len > 0);
  if (lengths.length < 2) {
    return { variance: -1, mean: lengths[0] || 0 };
  }

  const mean = lengths.reduce((acc, val) => acc + val, 0) / lengths.length;
  const variance =
    lengths.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (lengths.length - 1);

  return { variance: Math.round(variance * 100) / 100, mean: Math.round(mean * 10) / 10 };
}

/**
 * Computes Moving-Average Type-Token Ratio (MATTR) with window=50 for length invariance
 * when words.length > 100, or standard TTR for short passages.
 */
function computeTypeTokenRatio(words: string[]): number {
  if (words.length === 0) return 0;
  if (words.length <= 100) {
    const unique = new Set(words);
    return Math.round((unique.size / words.length) * 1000) / 1000;
  }
  const windowSize = 50;
  let ttrSum = 0;
  const numWindows = words.length - windowSize + 1;
  for (let i = 0; i < numWindows; i++) {
    const windowWords = words.slice(i, i + windowSize);
    const uniqueInWindow = new Set(windowWords).size;
    ttrSum += uniqueInWindow / windowSize;
  }
  return Math.round((ttrSum / numWindows) * 1000) / 1000;
}

/**
 * Splits a token list into consecutive, non-overlapping windows of `size` tokens.
 * A trailing remainder shorter than half a window is merged into the previous window so that
 * every window has a comparable sample size. Texts shorter than one window form a single window.
 */
function windowsOf(words: string[], size: number): string[][] {
  if (words.length <= size) return [words];
  const windows: string[][] = [];
  for (let i = 0; i < words.length; i += size) {
    windows.push(words.slice(i, i + size));
  }
  const last = windows[windows.length - 1];
  if (windows.length > 1 && last.length < size / 2) {
    windows.pop();
    windows[windows.length - 1] = windows[windows.length - 1].concat(last);
  }
  return windows;
}

function hapaxProportion(words: string[]): number {
  if (words.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
  let hapax = 0;
  for (const c of counts.values()) if (c === 1) hapax++;
  return hapax / words.length;
}

/**
 * Hapax legomena rate, length-independent: the mean share of once-only words per 500-word window.
 * (The previous version divided the whole-document hapax count by min(words, 500), so the value
 * grew without bound on long documents.)
 */
function computeHapaxRate(words: string[]): number {
  if (words.length === 0) return 0;
  const ws = windowsOf(words, 500);
  const mean = ws.reduce((acc, w) => acc + hapaxProportion(w), 0) / ws.length;
  return Math.round(mean * 1000) / 1000;
}

function trigramRepetition(words: string[], n: number): number {
  if (words.length < n + 1) return 0;
  const totalNgrams = words.length - n + 1;
  const seen = new Set<string>();
  let duplicates = 0;
  for (let i = 0; i <= words.length - n; i++) {
    const gram = words.slice(i, i + n).join(' ');
    if (seen.has(gram)) duplicates++;
    else seen.add(gram);
  }
  return duplicates / totalNgrams;
}

/**
 * Repeated trigram share, length-independent: the mean share per 300-word window.
 */
function computeNgramRepetition(words: string[], n: number = 3): number {
  if (words.length < n + 1) return 0;
  const ws = windowsOf(words, 300);
  const mean = ws.reduce((acc, w) => acc + trigramRepetition(w, n), 0) / ws.length;
  return Math.round(mean * 1000) / 1000;
}

/**
 * Computes expressive punctuation frequency per token.
 */
function computePunctuationProfile(text: string, tokenCount: number): { perToken: number; count: number } {
  if (tokenCount === 0) return { perToken: 0, count: 0 };
  // Expressive/rhetorical punctuation: semicolons, colons, dashes, brackets, question and exclamation marks
  const expressiveMarks = text.match(/[;:—–()[\]?!]/g) || [];
  const perToken = Math.round((expressiveMarks.length / tokenCount) * 10000) / 10000;
  return { perToken, count: expressiveMarks.length };
}

/**
 * Computes function word density.
 */
function computeFunctionWordDensity(words: string[]): number {
  if (words.length === 0) return 0;
  const fwCount = words.filter((w) => COMMON_FUNCTION_WORDS.has(w)).length;
  return Math.round((fwCount / words.length) * 1000) / 1000;
}

const DESCRIPTIVE_NOTE =
  'Reported for reference only; not used as authorship evidence because it did not separate human from AI text in the expected direction in an independent check.';

/**
 * Computes the six stylometric measurements.
 *
 * Only two of them vote (sentence-length variance and expressive punctuation); the other four are
 * descriptive and always carry direction 'neutral'. See config/thresholds.ts for the evidence.
 *
 * Returns the heuristic composite of the voting signals, the spread between them, and their
 * agreement (|#ai - #human| / #voting).
 */
function extractStatisticalSignals(text: string, words: string[]): {
  signals: SignalEvidence[];
  compositeScore: number;
  spread: number;
  agreement: number;
} {
  const signals: SignalEvidence[] = [];
  const votes: { score: number; weight: number; direction: 'human' | 'ai' | 'neutral' }[] = [];

  // 1. Sentence-length variance (votes)
  const { variance } = computeSentenceLengthVariance(text);
  const vHuman = THRESHOLDS.sentenceLengthVariance.value.humanThreshold;
  const vAi = THRESHOLDS.sentenceLengthVariance.value.aiThreshold;
  const vBench = `>= ${vHuman}: human-like variation; <= ${vAi}: uniform, machine-like pacing (uncalibrated)`;
  if (variance === -1) {
    signals.push({
      name: 'sentence_length_variance',
      value: -1,
      direction: 'neutral',
      reason: 'Insufficient sentence diversity to compute variance (fewer than two sentences).',
      benchmark: '>= 2 sentences required',
      provisionalScore: 0.5,
    });
    votes.push({ score: 0.5, weight: 1.0, direction: 'neutral' });
  } else if (variance >= vHuman) {
    signals.push({
      name: 'sentence_length_variance',
      value: variance,
      direction: 'human',
      reason: `High sentence-length variance (${variance}): sentence lengths vary a lot, which is more typical of human writing.`,
      benchmark: vBench,
      provisionalScore: 0.25,
    });
    votes.push({ score: 0.25, weight: 1.0, direction: 'human' });
  } else if (variance <= vAi) {
    signals.push({
      name: 'sentence_length_variance',
      value: variance,
      direction: 'ai',
      reason: `Low sentence-length variance (${variance}): sentence lengths are uniform, which is more typical of LLM output (and of some formal human genres).`,
      benchmark: vBench,
      provisionalScore: 0.75,
    });
    votes.push({ score: 0.75, weight: 1.0, direction: 'ai' });
  } else {
    signals.push({
      name: 'sentence_length_variance',
      value: variance,
      direction: 'neutral',
      reason: `Moderate sentence-length variance (${variance}).`,
      benchmark: vBench,
      provisionalScore: 0.5,
    });
    votes.push({ score: 0.5, weight: 1.0, direction: 'neutral' });
  }

  // 2. Expressive punctuation per token (votes)
  const punct = computePunctuationProfile(text, words.length);
  const puncHuman = THRESHOLDS.punctuationDiversity.value.humanThreshold;
  const puncAi = THRESHOLDS.punctuationDiversity.value.aiThreshold;
  const pBench = `>= ${puncHuman}: varied rhetorical punctuation; <= ${puncAi}: flat punctuation (uncalibrated)`;
  if (punct.perToken >= puncHuman) {
    signals.push({
      name: 'punctuation_profile',
      value: punct.perToken,
      direction: 'human',
      reason: `Frequent expressive punctuation (${punct.count} marks, ${punct.perToken} per token).`,
      benchmark: pBench,
      provisionalScore: 0.3,
    });
    votes.push({ score: 0.3, weight: 0.6, direction: 'human' });
  } else if (punct.perToken <= puncAi) {
    signals.push({
      name: 'punctuation_profile',
      value: punct.perToken,
      direction: 'ai',
      reason: `Sparse expressive punctuation (${punct.count} marks, ${punct.perToken} per token).`,
      benchmark: pBench,
      provisionalScore: 0.7,
    });
    votes.push({ score: 0.7, weight: 0.6, direction: 'ai' });
  } else {
    signals.push({
      name: 'punctuation_profile',
      value: punct.perToken,
      direction: 'neutral',
      reason: `Moderate expressive punctuation (${punct.perToken} per token).`,
      benchmark: pBench,
      provisionalScore: 0.5,
    });
    votes.push({ score: 0.5, weight: 0.6, direction: 'neutral' });
  }

  // 3-6. Descriptive measurements (never vote)
  const ttr = computeTypeTokenRatio(words);
  signals.push({
    name: 'type_token_ratio',
    value: ttr,
    direction: 'neutral',
    reason: `Moving-average type-token ratio (window 50): ${ttr}. ${DESCRIPTIVE_NOTE}`,
    benchmark: 'Descriptive only',
  });

  const hapax = computeHapaxRate(words);
  signals.push({
    name: 'hapax_legomena_rate',
    value: hapax,
    direction: 'neutral',
    reason: `Share of once-only words per 500-word window: ${hapax}. ${DESCRIPTIVE_NOTE}`,
    benchmark: 'Descriptive only',
  });

  const ngramRep = computeNgramRepetition(words, 3);
  signals.push({
    name: 'ngram_repetition',
    value: ngramRep,
    direction: 'neutral',
    reason: `Share of repeated 3-word sequences per 300-word window: ${ngramRep}. ${DESCRIPTIVE_NOTE}`,
    benchmark: 'Descriptive only',
  });

  const fwDensity = computeFunctionWordDensity(words);
  signals.push({
    name: 'function_word_profile',
    value: fwDensity,
    direction: 'neutral',
    reason: `Share of common function words: ${fwDensity}. ${DESCRIPTIVE_NOTE}`,
    benchmark: 'Descriptive only',
  });

  const totalWeight = votes.reduce((acc, v) => acc + v.weight, 0);
  const compositeScore =
    totalWeight > 0 ? votes.reduce((acc, v) => acc + v.score * v.weight, 0) / totalWeight : 0.5;
  const scores = votes.map((v) => v.score);
  const spread = Math.max(...scores) - Math.min(...scores);
  const aiVotes = votes.filter((v) => v.direction === 'ai').length;
  const humanVotes = votes.filter((v) => v.direction === 'human').length;
  const agreement = votes.length > 0 ? Math.abs(aiVotes - humanVotes) / votes.length : 0;

  return {
    signals,
    compositeScore: Math.round(compositeScore * 1000) / 1000,
    spread,
    agreement: Math.round(agreement * 100) / 100,
  };
}

/**
 * Builds a heuristic score band around the composite. The band widens with disagreement between the
 * voting signals (half their spread) on top of a fixed base margin. It is not a statistical interval.
 */
function scoreBand(composite: number, spread: number, baseMargin: number): [number, number] {
  const margin = baseMargin + spread / 2;
  const low = Math.max(0, Math.round((composite - margin) * 100) / 100);
  const high = Math.min(1, Math.round((composite + margin) * 100) / 100);
  return [low, high];
}

/**
 * Maps a score band to a verdict. Only used if ENGINE_A_ISSUES_VERDICTS is switched on after
 * calibration; otherwise Engine A returns 'Not classified'.
 */
function deriveLabel(low: number, high: number): DetectionLabel {
  if (!ENGINE_A_ISSUES_VERDICTS) return 'Not classified';
  const midpoint = (low + high) / 2;
  const tiers = THRESHOLDS.scoreTiers.value;
  if (midpoint <= tiers.likelyHumanMax && high <= 0.45) return 'Likely human';
  if (midpoint >= tiers.likelyAiMin && low >= 0.55) return 'Likely AI-assisted';
  return 'Mixed / uncertain';
}

/**
 * ENGINE A: Statistical Language Proxies (Purely heuristic, in-memory, zero model calls)
 */
export const engineA: DetectorEngine = {
  id: 'engine-a-statistical',
  name: 'Engine A — Statistical Linguistic Proxies',
  description:
    'Descriptive stylometry: sentence-length variance, expressive punctuation, lexical diversity, hapax rate, trigram repetition and function-word density. Issues no authorship verdict until calibrated.',

  async analyze(text: string): Promise<DetectionResult> {
    const totalWords = tokenizeWords(text);

    // Below document-level minimum: return Insufficient evidence
    if (totalWords.length < THRESHOLDS.minDocumentWords.value) {
      const result: DetectionResult = {
        score: [0.0, 1.0],
        label: 'Insufficient evidence',
        confidence: 0.1,
        evidence: [
          {
            name: 'document_length',
            value: totalWords.length,
            direction: 'neutral',
            reason: `Document contains ${totalWords.length} words, which is below the minimum threshold of ${THRESHOLDS.minDocumentWords.value} words required for statistical stability.`,
            benchmark: `>= ${THRESHOLDS.minDocumentWords.value} words required`,
          },
        ],
        paragraphs: splitParagraphs(text).map((p) => ({
          text: p.text,
          index: p.index,
          wordCount: p.wordCount,
          score: [0.0, 1.0],
          label: 'Insufficient evidence',
          signals: [
            {
              name: 'insufficient_text',
              value: p.wordCount,
              direction: 'neutral',
              reason: 'Insufficient text: document below overall minimum length threshold.',
            },
          ],
        })),
        limitations: [
          'Document is too short for reliable statistical stylometry.',
          'Provisional thresholds require at least 250 words to avoid small-sample volatility.',
        ],
        engineId: this.id,
        timestamp: new Date().toISOString(),
      };
      return DetectionResultSchema.parse(result);
    }

    // 1. Compute document-level signals
    const { signals, compositeScore, spread, agreement } = extractStatisticalSignals(text, totalWords);

    // 2. Heuristic score band (not a probability) and signal agreement (not a statistical confidence)
    const scoreRange = scoreBand(compositeScore, spread, 0.05);
    const label = deriveLabel(scoreRange[0], scoreRange[1]);
    const confidence = agreement;

    // 3. Process paragraphs individually
    const rawParagraphs = splitParagraphs(text);
    const minParaWords = THRESHOLDS.minParagraphWords.value;

    const paragraphs: ParagraphAnalysis[] = rawParagraphs.map((p) => {
      const pWords = tokenizeWords(p.text);

      if (pWords.length < minParaWords) {
        return {
          text: p.text,
          index: p.index,
          wordCount: pWords.length,
          score: [0.0, 1.0] as [number, number],
          label: 'Insufficient evidence' as DetectionLabel,
          signals: [
            {
              name: 'paragraph_length',
              value: pWords.length,
              direction: 'neutral' as const,
              reason: `Insufficient text: paragraph has ${pWords.length} words (minimum ${minParaWords} required for paragraph-level analysis).`,
              benchmark: `>= ${minParaWords} words required`,
            },
          ],
        };
      }

      const pExtraction = extractStatisticalSignals(p.text, pWords);
      // Paragraphs use a wider base margin: fewer sentences, noisier measurements
      const [pLow, pHigh] = scoreBand(pExtraction.compositeScore, pExtraction.spread, 0.1);

      return {
        text: p.text,
        index: p.index,
        wordCount: pWords.length,
        score: [pLow, pHigh] as [number, number],
        label: deriveLabel(pLow, pHigh),
        signals: pExtraction.signals,
      };
    });

    // 4. Construct final contract and validate via Zod schema
    const result: DetectionResult = {
      score: scoreRange,
      label,
      confidence,
      evidence: signals,
      paragraphs,
      limitations: [
        ...(ENGINE_A_ISSUES_VERDICTS
          ? []
          : [
              'No authorship verdict: these thresholds have not been calibrated on labelled data, and an independent check found the original rules could not tell AI text from human text. The measurements are shown as descriptive stylometry only.',
            ]),
        'The score band is a heuristic summary of two signals (sentence-length variance and expressive punctuation). It is not a probability, and "signal agreement" is not a statistical confidence.',
        'Known failure cases: formal academic prose, non-native English (ESL), heavily edited AI text, or short texts can trigger false signals.',
        'Probabilistic indicator: must never be the sole basis for disciplinary or academic integrity determinations.',
      ],
      engineId: this.id,
      timestamp: new Date().toISOString(),
    };

    return DetectionResultSchema.parse(result);
  },
};
