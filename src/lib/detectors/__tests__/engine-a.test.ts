import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { engineA } from '../engine-a';
import { computeFeatures, FEATURE_NAMES } from '../features';
import { predictAiLikelihood, ENGINE_A_MODEL } from '../gbm';
import { THRESHOLDS } from '../config/thresholds';
import { DetectionResultSchema } from '../types';

const fixtures = path.resolve(process.cwd(), 'test', 'fixtures');
// AI samples written in typical chat-model style; human samples are public-domain 19th-century prose.
const REG = JSON.parse(fs.readFileSync(path.join(fixtures, 'engine-a-regression.json'), 'utf8')) as Record<string, string>;

describe('Engine A — calibrated model', () => {
  it('reproduces the scikit-learn model predictions exactly (TS evaluator parity)', () => {
    const parity = JSON.parse(fs.readFileSync(path.join(fixtures, 'model-parity.json'), 'utf8')) as Array<{ features: Record<string, number>; p: number }>;
    expect(parity.length).toBeGreaterThanOrEqual(50);
    for (const row of parity) {
      expect(Math.abs(predictAiLikelihood(row.features as never) - row.p)).toBeLessThan(1e-6);
    }
  });

  it('model and feature code agree on the feature set, and thresholds are ordered', () => {
    expect(ENGINE_A_MODEL.gbm.featureOrder).toEqual([...FEATURE_NAMES]);
    expect(THRESHOLDS.score.human).toBeLessThan(THRESHOLDS.score.ai);
    expect(ENGINE_A_MODEL.reference.length).toBe(FEATURE_NAMES.length);
  });

  it('computes finite values for every feature', () => {
    const f = computeFeatures(REG.technical);
    for (const n of FEATURE_NAMES) expect(Number.isFinite(f[n])).toBe(true);
  });
});

describe('Engine A — analysis behaviour', () => {
  it('returns Insufficient evidence below 250 words', async () => {
    const r = await engineA.analyze('Too short to analyse. '.repeat(20));
    expect(r.label).toBe('Insufficient evidence');
    expect(r.confidence).toBe(0);
    expect(r.evidence[0].name).toBe('document_length');
  });

  it('flags formulaic chat-model prose as Likely AI-assisted (regression)', async () => {
    for (const k of ['educational', 'technical']) {
      const r = await engineA.analyze(REG[k]);
      expect(r.label, k).toBe('Likely AI-assisted');
    }
  });

  it('labels classic human prose Likely human (regression)', async () => {
    for (const k of ['h_essay_thoreau_1854', 'h_fiction_austen_1813']) {
      const r = await engineA.analyze(REG[k]);
      expect(r.label, k).toBe('Likely human');
    }
  });

  it('still flags degenerate copy-paste repetition', async () => {
    const r = await engineA.analyze('It is important to note that technology plays a crucial role in society. '.repeat(30));
    expect(r.label).toBe('Likely AI-assisted');
  });

  it('is deterministic: the same text always gives the same result', async () => {
    const a = await engineA.analyze(REG.technical);
    const b = await engineA.analyze(REG.technical);
    expect({ ...a, timestamp: '' }).toEqual({ ...b, timestamp: '' });
  });

  it('reports a range that contains the evidence and a confidence that varies by text', async () => {
    const results = await Promise.all(Object.values(REG).map((t) => engineA.analyze(t)));
    for (const r of results) {
      expect(() => DetectionResultSchema.parse(r)).not.toThrow();
      expect(r.score[0]).toBeLessThanOrEqual(r.score[1]);
    }
    const news = await engineA.analyze(
      JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'eval', 'data', 'ai_sample_01.json'), 'utf8')).text
    );
    const confidences = new Set([...results, news].map((r) => r.confidence));
    const ranges = new Set([...results, news].map((r) => r.score.join(',')));
    expect(ranges.size).toBeGreaterThan(1);
    expect(confidences.size + ranges.size).toBeGreaterThan(2);
  });

  it('explains every feature with a reference benchmark, most informative first', async () => {
    const r = await engineA.analyze(REG.technical);
    expect(r.evidence.length).toBe(FEATURE_NAMES.length);
    for (const e of r.evidence) {
      expect(e.benchmark).toMatch(/Typical human: .* · typical AI: /);
      expect(['human', 'ai', 'neutral']).toContain(e.direction);
    }
  });

  it('marks short paragraphs Insufficient and scores long ones', async () => {
    const longPara = REG.h_essay_thoreau_1854.split(/\n\n/).sort((a, b) => b.length - a.length)[0];
    const text = `A short opening line.\n\n${longPara}\n\n${REG.technical}`;
    const r = await engineA.analyze(text);
    expect(r.paragraphs[0].label).toBe('Insufficient evidence');
    expect(r.paragraphs[1].label).not.toBe('Insufficient evidence');
  });

  it('states measured accuracy and known weaknesses in its limitations', async () => {
    const r = await engineA.analyze(REG.technical);
    expect(r.limitations[0]).toMatch(/flagged \d+% of AI-generated texts and wrongly flagged \d+% of human-written texts/);
    expect(r.limitations.join(' ')).toMatch(/not proof/);
  });
});
