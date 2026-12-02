import { francAll } from 'franc-min';
import { tokenizeWords } from '../detectors/utils';

export const MIN_WORD_COUNT = 250;
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * High-frequency English function words. In English prose they make up roughly 30-50% of
 * tokens; in other languages they are close to 0%. Used as a second opinion next to franc,
 * whose relative scores are too compressed to separate e.g. French from English on their own.
 */
const ENGLISH_MARKERS = new Set([
  'the', 'of', 'and', 'to', 'a', 'in', 'is', 'that', 'it', 'for', 'was', 'on', 'are', 'as', 'with',
  'be', 'this', 'by', 'at', 'from', 'or', 'have', 'an', 'they', 'which', 'you', 'were', 'but', 'not',
  'we', 'i', 'he', 'she', 'his', 'her', 'their', 'has', 'had', 'been', 'will', 'would', 'can', 'there',
]);
// Measured: 99.9% of 6,109 English corpus texts score >= 0.20; French, German and Spanish prose score ~0.02.
const ENGLISH_MARKER_MIN_RATIO = 0.1;

function englishMarkerRatio(text: string): number {
  const tokens = tokenizeWords(text.slice(0, 20_000));
  if (tokens.length === 0) return 0;
  return tokens.filter((t) => ENGLISH_MARKERS.has(t)).length / tokens.length;
}

export type ValidationCode = 'INSUFFICIENT_TEXT' | 'UNSUPPORTED_LANGUAGE';

export interface ValidationResult {
  valid: boolean;
  code?: ValidationCode;
  wordCount: number;
  language: string;
  isEnglish: boolean;
  message?: string;
}

/**
 * Counts words the same way the detection engines do: tokens that contain at least one letter.
 * Bare numbers and punctuation runs are not words. This single counter is used by the API,
 * the engines and (mirrored) by the UI, so the 250-word gate means the same thing everywhere.
 */
export function countWords(text: string): number {
  return tokenizeWords(text).filter((t) => /\p{L}/u.test(t)).length;
}

/** Language detection using franc-min (ISO 639-3 codes, e.g. 'eng', 'arb', 'fra'). */
export function detectLanguage(text: string): { language: string; isEnglish: boolean } {
  const best = francAll(text.slice(0, 20_000))[0]?.[0] ?? 'und';
  const markerRatio = englishMarkerRatio(text);
  // franc alone misfires on technical English (sometimes 'sco' or 'nld'); the marker ratio alone
  // can't name the language. English requires a solid share of English function words.
  const isEnglish = markerRatio >= ENGLISH_MARKER_MIN_RATIO;
  return { language: isEnglish ? 'eng' : best === 'eng' ? 'und' : best, isEnglish };
}

/**
 * Validates text before detection: at least 250 words, and English.
 * Kashef's statistical model is calibrated on English text only; scoring other languages
 * with English function-word lists and thresholds produces meaningless verdicts, so they
 * are refused instead of being scored with a warning.
 */
export function validateExtractedText(text: string): ValidationResult {
  const wordCount = countWords(text);

  if (wordCount < MIN_WORD_COUNT) {
    return {
      valid: false,
      code: 'INSUFFICIENT_TEXT',
      wordCount,
      language: 'und',
      isEnglish: false,
      message: `This text has ${wordCount} ${wordCount === 1 ? 'word' : 'words'}. Kashef needs at least ${MIN_WORD_COUNT} words for a meaningful estimate.`,
    };
  }

  const { language, isEnglish } = detectLanguage(text);
  if (!isEnglish) {
    return {
      valid: false,
      code: 'UNSUPPORTED_LANGUAGE',
      wordCount,
      language,
      isEnglish,
      message: `This text appears to be in a language other than English (detected: ${language}). Kashef is calibrated for English only, so it cannot give a reliable estimate.`,
    };
  }

  return { valid: true, wordCount, language, isEnglish };
}
