import { DetectionResult, DetectionResultSchema, DetectionLabel } from './types';

/**
 * Combines a primary engine result with optional second opinions.
 *
 * Policy (deliberately conservative):
 *   - The FIRST decisive result is the primary verdict. In Kashef that is Engine A, the only
 *     engine with measured, calibrated accuracy.
 *   - Other engines are second opinions. They can only ADD uncertainty: if a second opinion
 *     contradicts the primary verdict (one says "Likely human", the other "Likely AI-assisted"),
 *     the combined label becomes "Mixed / uncertain", the range is widened to cover both, and
 *     confidence is reduced. A second opinion can never, on its own, push a text into
 *     "Likely AI-assisted" — an unvalidated engine should not be able to create an accusation.
 *   - Paragraph analysis comes from the primary engine.
 *   - Results with "Insufficient evidence" are ignored (with a note) unless all are insufficient.
 */
export function combineResults(results: DetectionResult[]): DetectionResult {
  if (!results || results.length === 0) {
    throw new Error('NO_RESULTS_TO_COMBINE: At least one engine result is required.');
  }
  if (results.length === 1) return DetectionResultSchema.parse(results[0]);

  const decisive = results.filter((r) => r.label !== 'Insufficient evidence');
  // Only engines that actually contributed are named, so the UI never claims an input that failed.
  const contributing = decisive.length > 0 ? decisive : results;
  const engineId =
    contributing.length === 1 ? contributing[0].engineId : `ensemble(${contributing.map((r) => r.engineId || 'unknown').join('+')})`;
  const limitations = new Set<string>();

  if (decisive.length === 0) {
    results.forEach((r) => r.limitations.forEach((l) => limitations.add(l)));
    return DetectionResultSchema.parse({
      ...results[0],
      limitations: Array.from(limitations),
      engineId,
      timestamp: new Date().toISOString(),
    });
  }

  const [primary, ...seconds] = decisive;
  primary.limitations.forEach((l) => limitations.add(l));
  const excluded = results.filter((r) => r.label === 'Insufficient evidence');
  if (excluded.length > 0) {
    limitations.add(`${excluded.length} engine(s) could not produce an estimate and were left out.`);
    // Keep the excluded engines' own explanation (e.g. why the LLM second opinion was unavailable).
    excluded.forEach((r) => r.limitations.forEach((l) => limitations.add(l)));
  }

  const opposite = (a: DetectionLabel, b: DetectionLabel) =>
    (a === 'Likely human' && b === 'Likely AI-assisted') || (a === 'Likely AI-assisted' && b === 'Likely human');

  let label = primary.label;
  let score: [number, number] = [...primary.score] as [number, number];
  let confidence = primary.confidence;

  for (const s of seconds) {
    s.limitations.forEach((l) => limitations.add(l));
    if (opposite(primary.label, s.label)) {
      label = 'Mixed / uncertain';
      score = [Math.min(score[0], s.score[0]), Math.max(score[1], s.score[1])];
      confidence = Math.min(confidence, 0.5) * 0.8;
      limitations.add(
        `The engines disagree (${primary.engineId}: ${primary.label}; ${s.engineId}: ${s.label}), so the result is reported as uncertain.`
      );
    }
  }

  // Each engine's evidence is kept as-is (same-named signals from different engines are distinct).
  const evidence = decisive.flatMap((r) => r.evidence);

  return DetectionResultSchema.parse({
    score: [Math.round(score[0] * 100) / 100, Math.round(score[1] * 100) / 100],
    label,
    confidence: Math.round(confidence * 100) / 100,
    evidence,
    paragraphs: primary.paragraphs,
    limitations: Array.from(limitations),
    engineId,
    timestamp: new Date().toISOString(),
  });
}
