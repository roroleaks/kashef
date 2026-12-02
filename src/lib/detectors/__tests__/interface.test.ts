import { describe, it, expect } from 'vitest';
import {
  analyze,
  splitParagraphs,
  splitSentences,
  combineResults,
  DetectionResult,
  DetectionResultSchema,
} from '../index';

const PARA_1 =
  'The committee met on a wet Tuesday in March, and nobody had brought the minutes. Somebody suggested we reconstruct them from memory, which went about as well as you would expect. Half the room remembered a vote on the budget; the other half swore it had been postponed until the spring meeting, when the treasurer would be back from her trip. In the end we agreed to disagree and moved on to the question of the leaking roof, which at least everyone could see.';
const PARA_2 =
  'Fixing the roof turned out to be simpler than fixing the minutes. A local builder came round on Thursday, climbed up with a torch, and pointed out three slipped tiles and a gutter packed with leaves. He quoted a modest sum, said he could do it the following week, and asked whether we wanted the moss scraped off while he was up there. We did. The treasurer, reached by phone, approved the spend in about forty seconds, which may be a club record.';

describe('Detector interface contract', () => {
  it('analyze(text) returns a Zod-valid result with a coherent shape', async () => {
    const text = `${PARA_1}\n\n${PARA_2}\n\n${PARA_1}`;
    const result = await analyze(text);
    expect(() => DetectionResultSchema.parse(result)).not.toThrow();
    expect(result.score[0]).toBeGreaterThanOrEqual(0);
    expect(result.score[1]).toBeLessThanOrEqual(1);
    expect(result.score[0]).toBeLessThanOrEqual(result.score[1]);
    expect(['Likely human', 'Mixed / uncertain', 'Likely AI-assisted']).toContain(result.label);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
    expect(result.evidence.length).toBe(14);
    expect(result.paragraphs.length).toBe(3);
    expect(result.limitations.length).toBeGreaterThan(0);
    expect(result.engineId).toBe('engine-a-statistical');
  });

  it('analyze(text, "statistical") uses Engine A only', async () => {
    const result = await analyze(`${PARA_1}\n\n${PARA_2}\n\n${PARA_1}`, 'statistical');
    expect(result.engineId).toBe('engine-a-statistical');
  });

  it('accurately segments paragraphs preserving order and indices', () => {
    const text = 'Paragraph One text.\n\nParagraph Two text.\n\n\nParagraph Three text.';
    const paras = splitParagraphs(text);
    expect(paras.length).toBe(3);
    expect(paras[0].index).toBe(0);
    expect(paras[0].text).toBe('Paragraph One text.');
    expect(paras[1].index).toBe(1);
    expect(paras[2].index).toBe(2);
  });

  it('protects scholarly/medical abbreviations during sentence segmentation', () => {
    const text =
      'Dr. Raouf Roshdy published a trial vs. standard therapy. The p-value was approx. 0.04. Live birth rate increased!';
    const sentences = splitSentences(text);
    expect(sentences.length).toBe(3);
    expect(sentences[0]).toContain('Dr. Raouf Roshdy');
    expect(sentences[0]).toContain('vs. standard therapy.');
    expect(sentences[1]).toContain('approx. 0.04.');
  });
});

describe('Step 2: Multi-Engine Combiner & Range Widening', () => {
  const concordantResultA: DetectionResult = {
    score: [0.7, 0.85],
    label: 'Likely AI-assisted',
    confidence: 0.8,
    evidence: [
      {
        name: 'burstiness',
        value: 18.2,
        direction: 'ai',
        reason: 'Low variance in sentence lengths',
      },
    ],
    paragraphs: [
      {
        text: 'Sample paragraph text.',
        index: 0,
        wordCount: 30,
        score: [0.65, 0.8],
        label: 'Likely AI-assisted',
        signals: [],
      },
    ],
    limitations: ['Statistical heuristic limitation.'],
    engineId: 'engine-a',
    timestamp: new Date().toISOString(),
  };

  const concordantResultB: DetectionResult = {
    score: [0.72, 0.88],
    label: 'Likely AI-assisted',
    confidence: 0.82,
    evidence: [
      {
        name: 'perplexity',
        value: 12.4,
        direction: 'ai',
        reason: 'Low cross-entropy loss',
      },
    ],
    paragraphs: [
      {
        text: 'Sample paragraph text.',
        index: 0,
        wordCount: 30,
        score: [0.7, 0.85],
        label: 'Likely AI-assisted',
        signals: [],
      },
    ],
    limitations: ['Model classifier limitation.'],
    engineId: 'engine-b',
    timestamp: new Date().toISOString(),
  };

  const divergentResultHuman: DetectionResult = {
    score: [0.15, 0.35],
    label: 'Likely human',
    confidence: 0.78,
    evidence: [
      {
        name: 'burstiness',
        value: 52.0,
        direction: 'human',
        reason: 'High natural variance in sentence lengths',
      },
    ],
    paragraphs: [
      {
        text: 'Sample paragraph text.',
        index: 0,
        wordCount: 30,
        score: [0.15, 0.35],
        label: 'Likely human',
        signals: [],
      },
    ],
    limitations: ['Stylometric proxy heuristic.'],
    engineId: 'engine-a',
    timestamp: new Date().toISOString(),
  };

  it('keeps the primary verdict and range when engines agree', () => {
    const combined = combineResults([concordantResultA, concordantResultB]);
    expect(() => DetectionResultSchema.parse(combined)).not.toThrow();
    expect(combined.label).toBe('Likely AI-assisted');
    expect(combined.score).toEqual([0.7, 0.85]);
    expect(combined.confidence).toBe(0.8);
    expect(combined.evidence.length).toBe(2);
    expect(combined.limitations).toEqual(['Statistical heuristic limitation.', 'Model classifier limitation.']);
    expect(combined.engineId).toBe('ensemble(engine-a+engine-b)');
  });

  it('downgrades to Mixed, widens the range and lowers confidence when engines contradict', () => {
    const combined = combineResults([divergentResultHuman, concordantResultA]);
    expect(combined.score).toEqual([0.15, 0.85]);
    expect(combined.label).toBe('Mixed / uncertain');
    expect(combined.confidence).toBeLessThan(divergentResultHuman.confidence);
    expect(combined.limitations.some((lim) => lim.includes('The engines disagree'))).toBe(true);
  });

  it('never lets a second opinion turn a human verdict into an AI accusation', () => {
    const combined = combineResults([divergentResultHuman, concordantResultB]);
    expect(combined.label).not.toBe('Likely AI-assisted');
  });

  it('does not upgrade a Mixed primary verdict on the strength of a second opinion', () => {
    const mixedPrimary: DetectionResult = { ...concordantResultA, label: 'Mixed / uncertain', score: [0.45, 0.6] };
    const combined = combineResults([mixedPrimary, concordantResultB]);
    expect(combined.label).toBe('Mixed / uncertain');
    expect(combined.score).toEqual([0.45, 0.6]);
  });

  it('uses paragraph analysis from the primary engine', () => {
    const combined = combineResults([divergentResultHuman, concordantResultA]);
    expect(combined.paragraphs).toEqual(divergentResultHuman.paragraphs);
  });

  it('E1: ignores an engine that returned Insufficient evidence, with a note', () => {
    const insufficientResult: DetectionResult = {
      score: [0.0, 1.0],
      label: 'Insufficient evidence',
      confidence: 0,
      evidence: [{ name: 'document_length', value: 40, direction: 'neutral', reason: 'Document contains only 40 words.' }],
      paragraphs: [],
      limitations: ['Document is too short.'],
      engineId: 'engine-c-short',
      timestamp: new Date().toISOString(),
    };
    const combined = combineResults([insufficientResult, concordantResultA]);
    expect(combined.label).toBe('Likely AI-assisted');
    expect(combined.score).toEqual([0.7, 0.85]);
    expect(combined.limitations.some((lim) => lim.includes('could not produce an estimate'))).toBe(true);
    expect(combined.limitations).toContain('Document is too short.');
    // Only contributing engines are named in engineId.
    expect(combined.engineId).toBe('engine-a');
  });

  it('returns Insufficient evidence when every engine is insufficient', () => {
    const a: DetectionResult = { ...concordantResultA, label: 'Insufficient evidence', score: [0, 1] };
    const b: DetectionResult = { ...concordantResultB, label: 'Insufficient evidence', score: [0, 1] };
    expect(combineResults([a, b]).label).toBe('Insufficient evidence');
  });

  it('E3: preserves evidence from distinct engines with the same signal name', () => {
    const engineARep: DetectionResult = {
      ...concordantResultA,
      evidence: [{ name: 'ngram_repetition', value: 0.15, direction: 'ai', reason: 'Engine A' }],
    };
    const engineBRep: DetectionResult = {
      ...concordantResultB,
      evidence: [{ name: 'ngram_repetition', value: 0.08, direction: 'ai', reason: 'Engine B' }],
    };
    expect(combineResults([engineARep, engineBRep]).evidence.length).toBe(2);
  });
});
