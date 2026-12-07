/**
 * Extracts normalized tokens from text using Unicode-aware letter and number matching.
 * Correctly parses multi-lingual scripts (e.g., Arabic, Latin, Greek, Cyrillic, CJK).
 */
export function tokenizeWords(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)?/gu) || []).filter((w) => w.length > 0);
}

/**
 * Text segmentation utilities for the Kashef detector engine modules.
 */

export interface SegmentedParagraph {
  text: string;
  index: number;
  wordCount: number;
}

/**
 * Minimum line length required to treat single newline separated lines as distinct paragraphs
 * during fallback. Lines shorter than 20 chars are typically list markers, headers, or whitespace,
 * unless terminated by terminal sentence punctuation.
 */
export const MIN_FALLBACK_LINE_LENGTH = 20;

/**
 * Splits document text into clean, non-empty paragraphs.
 */
export function splitParagraphs(text: string): SegmentedParagraph[] {
  const rawParagraphs = text.split(/\n\s*\n+/);
  const result: SegmentedParagraph[] = [];

  let idx = 0;
  for (const raw of rawParagraphs) {
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      const words = trimmed.split(/\s+/).filter(Boolean).length;
      result.push({
        text: trimmed,
        index: idx++,
        wordCount: words,
      });
    }
  }

  // Fallback if no double newlines exist but text is long: split by single newline
  if (result.length <= 1 && text.includes('\n')) {
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length >= MIN_FALLBACK_LINE_LENGTH || (l.length >= 10 && /[.?!]$/.test(l)));
    if (lines.length > 1) {
      return lines.map((l, i) => ({
        text: l,
        index: i,
        wordCount: l.split(/\s+/).filter(Boolean).length,
      }));
    }
  }

  return result;
}

/**
 * Splits text into sentences, protecting against false splits on medical/scholarly abbreviations.
 */
export function splitSentences(text: string): string[] {
  // 1. Protect multi-dot abbreviations (e.g. e.g., i.e., Ph.D., U.S., M.D., B.A., M.A., M.S., U.S.A.)
  let protectedText = text.replace(
    /\b(Ph\.D|U\.S|M\.D|B\.A|M\.A|M\.S|e\.g|i\.e|U\.S\.A)\./gi,
    (m) => m.replace(/\./g, '__DOT__')
  );

  // Protect periods immediately preceding parenthetical exemplars e.g. "oranges. i.e. citrus"
  protectedText = protectedText.replace(/\.\s+(?=(?:i__DOT__e__DOT__|e__DOT__g__DOT__|ie|eg)\b)/gi, '__DOT__ ');

  // 2a. Titles that always precede a name: protect unconditionally (case-sensitive).
  protectedText = protectedText.replace(/\b(Dr|Mr|Mrs|Ms|Prof|St|Mt)\./g, '$1__DOT__');

  // 2b. Abbreviations that can also END a sentence ("…pears, etc. Then…", "Acme Co. The pay…",
  // "The answer was no. We left."): protect only when the next character shows the sentence
  // continues — a lowercase letter, a digit, an opening parenthesis or a comma. Case-sensitive, so
  // the ordinary word "no" is never treated as the abbreviation "No.".
  protectedText = protectedText.replace(
    /\b(vs|eg|ie|al|approx|Approx|dept|Dept|vol|Vol|fig|Fig|ref|Ref|Jr|Sr|etc|cf|pp|Inc|Ltd|Co|No|Ph|MD|BA|MA|MS|PhD)\.(?=\s*(?:[a-z0-9(,]|$))/g,
    '$1__DOT__'
  );
  // "No. 5", "Fig. 2", "Vol. 3": number abbreviations followed by a digit
  protectedText = protectedText.replace(/\b(No|Fig|Vol|Ref|pp)\.(?=\s+\d)/g, '$1__DOT__');

  // 2c. Sentence-initial abbreviations ("Jr. Smith arrived. Inc. announced…"): when the abbreviation
  // starts the text or follows a sentence boundary it cannot itself end a sentence.
  protectedText = protectedText.replace(
    /(^|[.?!]\s+)(Jr|Sr|Inc|Ltd|Co|etc|cf)\./g,
    '$1$2__DOT__'
  );

  // 3. Protect initials (e.g., "R. Roshdy", "J. K. Rowling")
  // Must NOT protect standalone letters ending sentences, e.g. "got an A. The next day."
  protectedText = protectedText.replace(
    /(?<!\b[a-z]+\s+)\b([A-Z])\.(?=\s+[A-Z])/g,
    '$1__DOT__'
  );

  // 4. Split on sentence endings (. ! ?) followed by optional closing quotes/parens and whitespace
  const rawSentences = protectedText.split(/(?<=[.?!]['"’”\)]*)\s+/);

  return rawSentences
    .map((s) => s.replace(/__DOT__/g, '.').trim())
    .filter((s) => s.length > 0);
}
