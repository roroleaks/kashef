import { DetectionResult } from './types';
import { engineA } from './engine-a';
import { engineB, isEngineBConfigured } from './engine-b';
import { combineResults } from './combiner';

const STATISTICAL_IDS = new Set(['statistical', 'engine-a-statistical']);

/**
 * Unified entry point.
 *   - 'statistical' / 'engine-a-statistical': Engine A only (calibrated).
 *   - anything else, including 'combined', 'llm', 'engine-b-llm' or no choice: Engine A as the
 *     primary verdict, plus Engine B as a second opinion when an LLM key is configured.
 * Engine B is never used on its own: it is uncalibrated, so it may only add uncertainty.
 */
export async function analyze(text: string, engineId?: string): Promise<DetectionResult> {
  if ((engineId && STATISTICAL_IDS.has(engineId)) || !isEngineBConfigured()) {
    return engineA.analyze(text);
  }
  const [a, b] = await Promise.all([engineA.analyze(text), engineB.analyze(text)]);
  return combineResults([a, b]);
}

/** Engines active on this server, for display. */
export function activeEngines(): { statistical: true; llmSecondOpinion: boolean } {
  return { statistical: true, llmSecondOpinion: isEngineBConfigured() };
}

export * from './types';
export * from './utils';
export * from './features';
export * from './engine-a';
export * from './engine-b';
export * from './combiner';
export * from './config/thresholds';
