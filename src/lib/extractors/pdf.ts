import { extractText } from 'unpdf';

const TERMINAL_RE = /[.?!:;"”’)\]]$/;
const LIST_START_RE = /^(?:[•\-–*]\s|\d{1,3}[.)]\s|[a-z][.)]\s|[IVX]{1,5}\.\s)/;

/** Typical length of a FULL line: the 80th percentile, so short last lines and list items don't drag it down. */
function fullLineLength(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.8))];
}

/**
 * Re-flows PDF text, which arrives with one visual line per row, into real paragraphs.
 *
 * Lines inside a block are joined with a space unless the line looks like the end of a paragraph:
 * it ends with terminal punctuation AND is clearly shorter than a typical full line (the last line
 * of a paragraph rarely reaches the right margin), or the next line starts a list item.
 * Blank lines always remain paragraph breaks. A word hyphenated across a line break is re-joined.
 */
export function reflowPdfLines(text: string): string {
  const blocks = text.split(/\n\s*\n+/);
  const allLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const typical = fullLineLength(allLines.map((l) => l.length));

  const out: string[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    let current = lines[0];
    for (let i = 1; i < lines.length; i++) {
      const prev = lines[i - 1];
      const next = lines[i];
      const endsParagraph =
        (TERMINAL_RE.test(prev) && prev.length < typical * 0.75) || LIST_START_RE.test(next);

      if (endsParagraph) {
        out.push(current);
        current = next;
      } else if (/[a-z]-$/.test(current) && /^[a-z]/.test(next)) {
        current = current.slice(0, -1) + next; // re-join hyphenated word
      } else {
        current = `${current} ${next}`;
      }
    }
    out.push(current);
  }
  return out.join('\n\n');
}

/**
 * Extracts digital text layer from an in-memory PDF buffer using unpdf.
 * Visual lines are re-flowed into paragraphs so the paragraph breakdown matches .docx and pasted text.
 * If the PDF has no digital text layer (e.g. scanned image), throws NO_TEXT_LAYER.
 * Purely in-memory: no files are written to disk.
 */
export async function extractFromPdf(buffer: Buffer): Promise<string> {
  try {
    const uint8 = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    const { text } = await extractText(uint8, { mergePages: true });
    const rawString = typeof text === 'string' ? text : Array.isArray(text) ? (text as string[]).join('\n\n') : '';
    const cleanText = reflowPdfLines(
      rawString.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n')
    ).trim();

    // Check if any actual words exist in the text layer
    const words = cleanText.split(/\s+/).filter((w: string) => w.length > 0);

    if (words.length < 5) {
      throw new Error(
        'NO_TEXT_LAYER: No extractable text layer found in PDF (document appears to be a scanned image). OCR text recognition is out of scope.'
      );
    }

    return cleanText;
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('NO_TEXT_LAYER')) {
      throw err;
    }
    throw new Error(
      `PDF_PARSE_ERROR: Failed to parse .pdf document: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}
