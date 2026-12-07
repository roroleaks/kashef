import path from 'node:path';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { loadEvaluationSamples, evaluateEngine, LabeledSample, computeAuc } from '../harness';
import { engineA } from '../../src/lib/detectors/engine-a';
import { ENGINE_A_ISSUES_VERDICTS } from '../../src/lib/detectors/config/thresholds';

/**
 * Accuracy guard (audit item 17). A labelled benchmark goes in eval/benchmark/*.json (same schema
 * as eval/data). Once it holds enough samples, this suite fails if the ranking quality drops.
 * Verdicts (ENGINE_A_ISSUES_VERDICTS) cannot be switched on without it.
 */
const BENCHMARK_DIR = path.resolve(process.cwd(), 'eval', 'benchmark');
const MIN_PER_CLASS = 100;
const MIN_AUC = 0.75;
const MAX_FALSE_POSITIVE_RATE = 0.05;

describe('Evaluation Harness (/eval)', () => {
  const dataDir = path.resolve(process.cwd(), 'eval', 'data');

  it('loads labeled benchmark sample files from eval/data/*.json', () => {
    const samples = loadEvaluationSamples(dataDir);
    expect(samples.length).toBeGreaterThanOrEqual(3);

    for (const sample of samples) {
      expect(sample.id).toBeDefined();
      expect(['human', 'ai', 'mixed']).toContain(sample.label);
      expect(sample.source).toBeDefined();
      expect(sample.notes).toBeDefined();
      expect(typeof sample.text).toBe('string');
      // F1 requirement: every benchmark sample must meet the 250 word floor
      const wordCount = sample.text.trim().split(/\s+/).filter(Boolean).length;
      expect(wordCount).toBeGreaterThanOrEqual(250);
    }
  });

  it('evaluates Engine A on labeled samples and computes performance metrics', async () => {
    const samples = loadEvaluationSamples(dataDir);
    const report = await evaluateEngine(engineA, samples);

    expect(report.engineId).toBe(engineA.id);
    expect(report.metrics.sampleCount).toBe(samples.length);

    // Accuracy and interval
    expect(report.metrics.accuracy).toBeGreaterThanOrEqual(0);
    expect(report.metrics.accuracy).toBeLessThanOrEqual(1);
    expect(report.metrics.accuracyConfidenceInterval[0]).toBeGreaterThanOrEqual(0);
    expect(report.metrics.accuracyConfidenceInterval[1]).toBeLessThanOrEqual(1);

    // Rates
    expect(report.metrics.falsePositiveRate).toBeGreaterThanOrEqual(0);
    expect(report.metrics.falseNegativeRate).toBeGreaterThanOrEqual(0);
    expect(report.metrics.insufficientCount).toBeGreaterThanOrEqual(0);
    expect(report.metrics.insufficientRate).toBeGreaterThanOrEqual(0);

    // Small sample size caveat flag
    expect(report.metrics.isSmallSampleSize).toBe(true);
    expect(report.metrics.isReliable).toBe(false);
    expect(report.metrics.reliabilityCaveat).toContain('Small sample size');
    expect(report.metrics.reliabilityCaveat).toContain('not statistically reliable');

    // Details breakdown
    expect(report.details.length).toBe(samples.length);
    for (const d of report.details) {
      expect(['human', 'ai', 'mixed', 'insufficient', 'unclassified']).toContain(d.predictedClass);
      expect(typeof d.isCorrect).toBe('boolean');
    }
  });

  it('correctly tags synthetic samples and accounts for them', async () => {
    const samples = loadEvaluationSamples(dataDir);
    const syntheticSamples = samples.filter((s: LabeledSample) => s.source.includes('synthetic'));
    expect(syntheticSamples.length).toBeGreaterThanOrEqual(1);

    for (const s of syntheticSamples) {
      expect(s.notes).toContain('Not presented as');
    }
  });

  it('computes AUC correctly (Mann-Whitney, ties count half)', () => {
    expect(computeAuc([0.9, 0.8], [0.1, 0.2])).toBe(1);
    expect(computeAuc([0.1], [0.9])).toBe(0);
    expect(computeAuc([0.5], [0.5])).toBe(0.5);
    expect(computeAuc([], [0.5])).toBeNull();
  });

  it('accuracy guard: benchmark AUC must not drop, and verdicts need a passing benchmark', async () => {
    const benchmark = fs.existsSync(BENCHMARK_DIR) ? loadEvaluationSamples(BENCHMARK_DIR) : [];
    const humans = benchmark.filter((s) => s.label === 'human').length;
    const ais = benchmark.filter((s) => s.label === 'ai').length;
    const benchmarkReady = humans >= MIN_PER_CLASS && ais >= MIN_PER_CLASS;

    if (benchmarkReady) {
      const report = await evaluateEngine(engineA, benchmark);
      expect(report.metrics.auc).not.toBeNull();
      expect(report.metrics.auc as number).toBeGreaterThanOrEqual(MIN_AUC);
      if (ENGINE_A_ISSUES_VERDICTS) {
        expect(report.metrics.falsePositiveRate).toBeLessThanOrEqual(MAX_FALSE_POSITIVE_RATE);
      }
    } else {
      // No calibrated benchmark yet: Engine A must not issue authorship verdicts
      expect(ENGINE_A_ISSUES_VERDICTS).toBe(false);
      const report = await evaluateEngine(engineA, loadEvaluationSamples(dataDir));
      expect(report.metrics.unclassifiedCount).toBe(report.metrics.sampleCount);
    }
  });
});
