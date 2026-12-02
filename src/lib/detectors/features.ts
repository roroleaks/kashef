import { splitSentences, tokenizeWords } from './utils';

/**
 * Continuous stylometric features used by Engine A.
 *
 * Every feature is length-normalised (a rate or a ratio) so documents of different lengths are
 * comparable. The calibrated weights live in ./model/engine-a-model.json and were fitted on the
 * RAID and HC3 corpora with scripts/calibration (see docs/detectors.md).
 *
 * IMPORTANT: the calibration script imports this exact module to compute training features, so any
 * change here requires re-running the calibration (npm run calibrate) to keep the model consistent.
 */

export const FEATURE_NAMES = [
  'sentence_length_cv',
  'sentence_length_mean',
  'lexical_diversity_mattr',
  'hapax_rate',
  'trigram_repetition',
  'expressive_punctuation_rate',
  'comma_rate',
  'function_word_density',
  'llm_vocabulary_rate',
  'stock_phrase_rate',
  'transition_opener_rate',
  'contraction_rate',
  'first_person_rate',
  'mean_word_length',
] as const;

export type FeatureName = (typeof FEATURE_NAMES)[number];
export type FeatureVector = Record<FeatureName, number>;

/** Plain-language descriptions shown in the evidence cards. */
export const FEATURE_INFO: Record<FeatureName, { label: string; what: string; higherMeansAi: string; lowerMeansAi: string }> = {
  sentence_length_cv: {
    label: 'Sentence-length variation',
    what: 'How much sentence lengths vary (standard deviation ÷ mean).',
    higherMeansAi: 'Sentence lengths vary more than usual.',
    lowerMeansAi: 'Sentences are unusually uniform in length.',
  },
  sentence_length_mean: {
    label: 'Average sentence length',
    what: 'Mean number of words per sentence.',
    higherMeansAi: 'Sentences are longer than typical.',
    lowerMeansAi: 'Sentences are shorter than typical.',
  },
  lexical_diversity_mattr: {
    label: 'Vocabulary diversity',
    what: 'Share of distinct words in sliding 50-word windows (MATTR).',
    higherMeansAi: 'Vocabulary is more varied than typical.',
    lowerMeansAi: 'Vocabulary is more repetitive than typical.',
  },
  hapax_rate: {
    label: 'One-off words',
    what: 'Share of words used exactly once, averaged over 200-word windows.',
    higherMeansAi: 'More one-off words than typical.',
    lowerMeansAi: 'Fewer one-off words than typical.',
  },
  trigram_repetition: {
    label: 'Repeated phrases',
    what: 'Share of three-word sequences that occur more than once.',
    higherMeansAi: 'Three-word phrases repeat more than typical.',
    lowerMeansAi: 'Fewer repeated phrases than typical.',
  },
  expressive_punctuation_rate: {
    label: 'Expressive punctuation',
    what: 'Semicolons, colons, dashes, brackets, question and exclamation marks per word.',
    higherMeansAi: 'More expressive punctuation than typical.',
    lowerMeansAi: 'Punctuation is mostly plain commas and full stops.',
  },
  comma_rate: {
    label: 'Comma use',
    what: 'Commas per word.',
    higherMeansAi: 'More commas than typical.',
    lowerMeansAi: 'Fewer commas than typical.',
  },
  function_word_density: {
    label: 'Function words',
    what: 'Share of common structural words (the, of, and, to…).',
    higherMeansAi: 'More function words than typical.',
    lowerMeansAi: 'Fewer function words than typical.',
  },
  llm_vocabulary_rate: {
    label: 'LLM-favoured vocabulary',
    what: 'Words that language models use far more often than people (e.g. "crucial", "delve", "foster"), per 1,000 words.',
    higherMeansAi: 'Uses many words that language models favour.',
    lowerMeansAi: 'Few words that language models favour.',
  },
  stock_phrase_rate: {
    label: 'Stock phrases',
    what: 'Formulaic phrases such as "it is important to note" or "in conclusion", per 1,000 words.',
    higherMeansAi: 'Contains formulaic stock phrases.',
    lowerMeansAi: 'Few formulaic stock phrases.',
  },
  transition_opener_rate: {
    label: 'Transition-word openers',
    what: 'Share of sentences that start with words like "Additionally", "Moreover", "Overall".',
    higherMeansAi: 'Many sentences open with stock transition words.',
    lowerMeansAi: 'Few sentences open with stock transition words.',
  },
  contraction_rate: {
    label: 'Contractions',
    what: "Contractions (don't, it's, we're…) per word.",
    higherMeansAi: 'More contractions than typical.',
    lowerMeansAi: 'Few or no contractions.',
  },
  first_person_rate: {
    label: 'First-person voice',
    what: 'Use of I / me / my per word.',
    higherMeansAi: 'More first-person voice than typical.',
    lowerMeansAi: 'Little first-person voice.',
  },
  mean_word_length: {
    label: 'Average word length',
    what: 'Mean characters per word.',
    higherMeansAi: 'Words are longer than typical.',
    lowerMeansAi: 'Words are shorter than typical.',
  },
};

const FUNCTION_WORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on', 'with', 'he',
  'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we', 'her', 'she', 'or', 'an',
  'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up', 'out', 'if', 'about', 'who',
  'which', 'me', 'when', 'can', 'no', 'just', 'him', 'into', 'your', 'some', 'could', 'them', 'other',
  'than', 'then', 'now', 'only', 'its', 'over', 'also', 'after', 'how', 'our', 'even', 'because', 'any',
  'these', 'most', 'us', 'is', 'was', 'are', 'were', 'been', 'has', 'had', 'does', 'did', 'such',
]);

/**
 * Words over-represented in LLM output relative to human writing. Drawn from published
 * "excess vocabulary" analyses of post-2022 text (e.g. Kobak et al. 2024, Liang et al. 2024)
 * plus common chat-model register. Fixed list; not tuned on the evaluation data.
 */
const LLM_VOCABULARY = new Set([
  'delve', 'delves', 'delving', 'crucial', 'pivotal', 'vital', 'essential', 'comprehensive', 'robust',
  'foster', 'fosters', 'fostering', 'landscape', 'realm', 'tapestry', 'intricate', 'intricacies',
  'seamless', 'seamlessly', 'leverage', 'leveraging', 'utilize', 'utilizing', 'navigate', 'navigating',
  'furthermore', 'moreover', 'additionally', 'notably', 'ultimately', 'overall', 'ensure', 'ensuring',
  'enhance', 'enhancing', 'enhanced', 'various', 'numerous', 'significant', 'significantly', 'valuable',
  'insights', 'insightful', 'underscore', 'underscores', 'underscoring', 'highlight', 'highlights',
  'highlighting', 'showcase', 'showcasing', 'showcases', 'boasts', 'vibrant', 'testament', 'embark',
  'meticulous', 'meticulously', 'commendable', 'noteworthy', 'paramount', 'multifaceted', 'nuanced',
  'holistic', 'profound', 'profoundly', 'transformative', 'innovative', 'unwavering', 'invaluable',
  'resonate', 'resonates', 'endeavor', 'endeavors', 'elevate', 'elevating', 'empower', 'empowering',
  'streamline', 'streamlining', 'optimize', 'optimizing', 'facilitate', 'facilitates', 'facilitating',
  'garner', 'garnered', 'bolster', 'bolstering', 'captivating', 'compelling', 'groundbreaking',
  'remarkable', 'remarkably', 'invaluable', 'thereby', 'whilst', 'encompasses', 'encompassing',
  'crucially', 'importantly', 'interplay', 'cornerstone', 'dynamic', 'dynamics', 'ever-evolving',
]);

const STOCK_PHRASES = [
  'it is important to note', "it's important to note", 'it is worth noting', "it's worth noting",
  'in conclusion', 'in summary', 'to sum up', 'overall,', 'plays a crucial role', 'plays a vital role',
  'plays a key role', 'plays a significant role', 'a wide range of', 'a variety of', "in today's",
  'in the realm of', 'when it comes to', 'it is essential to', 'it is crucial to', 'serves as a',
  'not only', 'as well as', 'in order to', 'there are several', 'there are many', 'here are some',
  'here are a few', 'can help you', 'by doing so', 'on the other hand', 'it can be', 'this means that',
  'in addition to', 'each of these', 'a testament to', 'stands as', 'the importance of',
];

const TRANSITION_OPENERS = new Set([
  'additionally', 'moreover', 'furthermore', 'overall', 'however', 'therefore', 'thus', 'ultimately',
  'consequently', 'finally', 'firstly', 'secondly', 'lastly', 'in', 'similarly', 'importantly',
  'notably', 'nevertheless', 'nonetheless', 'hence', 'conversely', 'meanwhile', 'specifically',
]);
// 'in' only counts when followed by addition/conclusion/summary/contrast/particular/fact/general.
const IN_PHRASE_OPENER = /^in (addition|conclusion|summary|contrast|particular|fact|general|short|essence|other words)\b/i;

const CONTRACTION = /^[\p{L}]+'(t|s|re|ve|ll|d|m)$/u;
const FIRST_PERSON = new Set(['i', 'me', 'my', 'mine', 'myself']);

/** Splits into sentences, also treating line breaks (headings, list items) as boundaries. */
export function segmentSentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => splitSentences(line))
    .map((s) => s.trim())
    .filter((s) => tokenizeWords(s).length > 0);
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

function mattr(words: string[], window = 50): number {
  if (words.length === 0) return 0;
  if (words.length <= window) return new Set(words).size / words.length;
  const counts = new Map<string, number>();
  let unique = 0;
  for (let i = 0; i < window; i++) {
    const c = (counts.get(words[i]) || 0) + 1;
    counts.set(words[i], c);
    if (c === 1) unique++;
  }
  let sum = unique / window;
  for (let i = window; i < words.length; i++) {
    const out = words[i - window];
    const co = counts.get(out)! - 1;
    counts.set(out, co);
    if (co === 0) unique--;
    const ci = (counts.get(words[i]) || 0) + 1;
    counts.set(words[i], ci);
    if (ci === 1) unique++;
    sum += unique / window;
  }
  return sum / (words.length - window + 1);
}

function hapaxRate(words: string[], window = 200): number {
  if (words.length === 0) return 0;
  const chunks: string[][] = [];
  if (words.length <= window) chunks.push(words);
  else for (let i = 0; i + window <= words.length; i += window) chunks.push(words.slice(i, i + window));
  return mean(
    chunks.map((chunk) => {
      const counts = new Map<string, number>();
      chunk.forEach((w) => counts.set(w, (counts.get(w) || 0) + 1));
      let once = 0;
      counts.forEach((c) => {
        if (c === 1) once++;
      });
      return once / chunk.length;
    })
  );
}

function trigramRepetition(words: string[]): number {
  if (words.length < 3) return 0;
  const counts = new Map<string, number>();
  for (let i = 0; i <= words.length - 3; i++) {
    const g = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    counts.set(g, (counts.get(g) || 0) + 1);
  }
  let repeated = 0;
  counts.forEach((c) => {
    if (c > 1) repeated += c;
  });
  return repeated / (words.length - 2);
}

function countPhrases(lower: string, phrases: string[]): number {
  let n = 0;
  for (const p of phrases) {
    let idx = lower.indexOf(p);
    while (idx !== -1) {
      n++;
      idx = lower.indexOf(p, idx + p.length);
    }
  }
  return n;
}

/** Normalises typographic apostrophes so contractions tokenise consistently. */
function normalise(text: string): string {
  return text.replace(/[‘’ʼ]/g, "'");
}

export function computeFeatures(rawText: string): FeatureVector {
  const text = normalise(rawText);
  const words = tokenizeWords(text);
  const n = Math.max(1, words.length);
  const sentences = segmentSentences(text);
  const sentLens = sentences.map((s) => tokenizeWords(s).length);
  const sentMean = mean(sentLens);
  const lower = text.toLowerCase();

  const openers = sentences.filter((s) => {
    const first = tokenizeWords(s)[0];
    if (!first || !TRANSITION_OPENERS.has(first)) return false;
    return first !== 'in' || IN_PHRASE_OPENER.test(s);
  }).length;

  return {
    sentence_length_cv: sentMean > 0 ? std(sentLens) / sentMean : 0,
    sentence_length_mean: sentMean,
    lexical_diversity_mattr: mattr(words),
    hapax_rate: hapaxRate(words),
    trigram_repetition: trigramRepetition(words),
    expressive_punctuation_rate: (text.match(/[;:—–()?!]|(?<=\s)-(?=\s)/g) || []).length / n,
    comma_rate: (text.match(/,/g) || []).length / n,
    function_word_density: words.filter((w) => FUNCTION_WORDS.has(w)).length / n,
    llm_vocabulary_rate: (words.filter((w) => LLM_VOCABULARY.has(w)).length / n) * 1000,
    stock_phrase_rate: (countPhrases(lower, STOCK_PHRASES) / n) * 1000,
    transition_opener_rate: sentences.length ? openers / sentences.length : 0,
    contraction_rate: words.filter((w) => CONTRACTION.test(w)).length / n,
    first_person_rate: words.filter((w) => FIRST_PERSON.has(w)).length / n,
    mean_word_length: mean(words.map((w) => w.length)),
  };
}
