import type { DetectionResult, DetectionLabel } from '@/lib/detectors/types';

export const MIN_WORDS = 250;

export interface AnalyzeResponse {
  success: boolean;
  source?: string;
  wordCount?: number;
  language?: string;
  warning?: string;
  analysis?: DetectionResult;
  error?: string;
  message?: string;
}

/**
 * Mirrors countWords() in src/lib/extractors/utils.ts: tokens containing at least one letter.
 * Kept dependency-free so the client bundle does not pull in server code.
 */
export function countWords(text: string): number {
  const tokens = text.toLowerCase().match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)?/gu) || [];
  return tokens.filter((t) => /\p{L}/u.test(t)).length;
}

export function formatValue(x: number | string): string {
  if (typeof x === 'string') return x;
  const a = Math.abs(x);
  if (a === 0) return '0';
  if (a >= 100) return x.toFixed(0);
  if (a >= 1) return x.toFixed(2);
  return x.toPrecision(2);
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;

export const SIGNAL_LABELS: Record<string, string> = {
  sentence_length_cv: 'Sentence-length variation',
  sentence_length_mean: 'Average sentence length',
  lexical_diversity_mattr: 'Vocabulary diversity',
  hapax_rate: 'One-off words',
  trigram_repetition: 'Repeated phrases',
  expressive_punctuation_rate: 'Expressive punctuation',
  comma_rate: 'Comma use',
  function_word_density: 'Function words',
  llm_vocabulary_rate: 'LLM-favoured vocabulary',
  stock_phrase_rate: 'Stock phrases',
  transition_opener_rate: 'Transition-word openers',
  contraction_rate: 'Contractions',
  first_person_rate: 'First-person voice',
  mean_word_length: 'Average word length',
  document_length: 'Document length',
  paragraph_length: 'Paragraph length',
};

export function signalLabel(name: string): string {
  if (SIGNAL_LABELS[name]) return SIGNAL_LABELS[name];
  const clean = name.replace(/^llm_/, 'LLM: ').replace(/_/g, ' ');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Tailwind classes per verdict tier (text, background, border). */
export function tierClasses(label: DetectionLabel | string): { text: string; bg: string; border: string; solid: string } {
  if (label === 'Likely human')
    return { text: 'text-[var(--color-ai-human)]', bg: 'bg-[var(--color-ai-human-bg)]', border: 'border-[var(--color-ai-human-border)]', solid: 'bg-[var(--color-ai-human)]' };
  if (label === 'Likely AI-assisted')
    return { text: 'text-[var(--color-ai-high)]', bg: 'bg-[var(--color-ai-high-bg)]', border: 'border-[var(--color-ai-high-border)]', solid: 'bg-[var(--color-ai-high)]' };
  if (label === 'Insufficient evidence')
    return { text: 'text-[var(--color-text-muted)]', bg: 'bg-[var(--color-bg)]', border: 'border-[var(--color-border)]', solid: 'bg-[var(--color-text-muted)]' };
  return { text: 'text-[var(--color-ai-mixed)]', bg: 'bg-[var(--color-ai-mixed-bg)]', border: 'border-[var(--color-ai-mixed-border)]', solid: 'bg-[var(--color-ai-mixed)]' };
}

export const SAMPLE_AI_TEXT = `Introduction to Photosynthesis

Photosynthesis is one of the most important biological processes on Earth. It is the process by which green plants, algae, and some bacteria convert light energy into chemical energy. This process not only provides the energy that fuels nearly all life on our planet but also produces the oxygen that we breathe.

Photosynthesis takes place primarily in the leaves of plants, specifically within specialized structures called chloroplasts. Chloroplasts contain a green pigment called chlorophyll, which is responsible for capturing light energy from the sun. This is also the reason why plants appear green to our eyes.

The process of photosynthesis can be summarized by a simple equation. Plants take in carbon dioxide from the air and water from the soil. Using the energy from sunlight, they convert these raw materials into glucose and oxygen. The glucose is used by the plant as a source of energy and as a building block for growth, while the oxygen is released into the atmosphere.

Photosynthesis occurs in two main stages. The first stage is known as the light-dependent reactions. During this stage, light energy is absorbed by chlorophyll and used to split water molecules, releasing oxygen as a byproduct. The second stage is known as the Calvin cycle, or the light-independent reactions. During this stage, the energy captured in the first stage is used to convert carbon dioxide into glucose.

It is important to understand that photosynthesis plays a crucial role in maintaining the balance of gases in our atmosphere. Without it, life as we know it would not be possible.

In conclusion, photosynthesis is a remarkable process that sustains life on Earth. By understanding how it works, students can gain a deeper appreciation for the interconnectedness of living organisms and the environment.`;

/** Public-domain human writing: Henry David Thoreau, "Walden" (1854), chapter "Where I Lived, and What I Lived For". */
export const SAMPLE_HUMAN_TEXT = `I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived. I did not wish to live what was not life, living is so dear; nor did I wish to practise resignation, unless it was quite necessary. I wanted to live deep and suck out all the marrow of life, to live so sturdily and Spartan-like as to put to rout all that was not life, to cut a broad swath and shave close, to drive life into a corner, and reduce it to its lowest terms, and, if it proved to be mean, why then to get the whole and genuine meanness of it, and publish its meanness to the world; or if it were sublime, to know it by experience, and be able to give a true account of it in my next excursion.

Still we live meanly, like ants; though the fable tells us that we were long ago changed into men; like pygmies we fight with cranes; it is error upon error, and clout upon clout, and our best virtue has for its occasion a superfluous and evitable wretchedness. Our life is frittered away by detail. An honest man has hardly need to count more than his ten fingers, or in extreme cases he may add his ten toes, and lump the rest. Simplicity, simplicity, simplicity! I say, let your affairs be as two or three, and not a hundred or a thousand; instead of a million count half a dozen, and keep your accounts on your thumb-nail.

Why should we live with such hurry and waste of life? We are determined to be starved before we are hungry. Men say that a stitch in time saves nine, and so they take a thousand stitches to-day to save nine to-morrow. As for work, we haven't any of any consequence. We have the Saint Vitus' dance, and cannot possibly keep our heads still.`;
