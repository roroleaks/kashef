import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { engineA } from '@/lib/detectors/engine-a';
import { buildReportModel, buildDocxReport, buildPdfReport, bandOf, reportFileName } from '../report';

const HUMAN = `I read the other day some verses written by an eminent painter which were original and not conventional. The soul always hears an admonition in such lines, let the subject be what it may. Speak your latent conviction, and it shall be the universal sense; for the inmost in due time becomes the outmost, and our first thought is rendered back to us by the trumpets of the Last Judgment. Familiar as the voice of the mind is to each, the highest merit we ascribe to Moses, Plato, and Milton is, that they set at naught books and traditions, and spoke not what men, but what they thought!`;
const AI = `Urban green spaces play a vital role in shaping the health and well-being of city residents. These spaces offer far more than aesthetic appeal and provide measurable benefits for physical health. Access to parks encourages residents to engage in regular physical activity such as walking and cycling. Trees and vegetation help filter air pollutants and reduce the incidence of respiratory conditions. Green spaces also contribute meaningfully to mental health and community connection across neighborhoods.`;
const TEXT = [HUMAN, HUMAN, AI, AI, AI].join('\n\n');

describe('AI-detection style reports', () => {
  it('bands paragraphs by score midpoint at the 40 / 60 boundaries', () => {
    expect(bandOf([0.1, 0.3])).toBe('human');
    expect(bandOf([0.4, 0.6])).toBe('mixed');
    expect(bandOf([0.61, 0.86])).toBe('machine');
  });

  it('builds a summary whose word breakdown adds up to 100%', async () => {
    const analysis = await engineA.analyze(TEXT);
    const m = buildReportModel({ analysis, source: 'Pasted text', wordCount: 400, language: 'eng' });
    const total = m.breakdown.reduce((a, b) => a + b.percent, 0);
    expect(total).toBeGreaterThanOrEqual(99);
    expect(total).toBeLessThanOrEqual(101);
    expect(m.paragraphs).toHaveLength(5);
    expect(m.verdictText).toContain('No authorship verdict');
  });

  it('produces valid .docx and .pdf files', async () => {
    const analysis = await engineA.analyze(TEXT);
    const input = { analysis, source: 'Pasted text', wordCount: 400, language: 'eng', warning: undefined };
    const docx = Buffer.from(await (await buildDocxReport(input)).arrayBuffer());
    const pdf = Buffer.from(await (await buildPdfReport(input)).arrayBuffer());
    expect(docx.subarray(0, 2).toString()).toBe('PK');
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    if (process.env.KASHEF_REPORT_OUT) {
      fs.writeFileSync(`${process.env.KASHEF_REPORT_OUT}/report.docx`, docx);
      fs.writeFileSync(`${process.env.KASHEF_REPORT_OUT}/report.pdf`, pdf);
    }
  });

  it('makes safe file names', () => {
    expect(reportFileName('https://example.com/a b.pdf', 'pdf')).toBe('kashef-ai-detection-report-example-com-a-b.pdf');
  });
});
