import type { DetectionResult, SignalEvidence } from '@/lib/detectors/types';

/**
 * Downloadable analysis reports (Word and PDF) laid out like a standard AI-detection report:
 *   1. Summary: overall score, share of text in each band, verdict statement
 *   2. The document itself, every paragraph highlighted by its score band
 *   3. Measurements and limitations
 * Generated entirely in the browser: the analyzed text is never sent anywhere to build them.
 *
 * Bands are descriptive (heuristic score bands, not probabilities). Kashef does not label text as
 * AI-written until it is calibrated; the report says so on its first page.
 */

export interface ReportInput {
  analysis: DetectionResult;
  source?: string;
  wordCount?: number;
  language?: string;
  warning?: string;
}

export type Band = 'human' | 'mixed' | 'machine' | 'short';

export const BAND_INFO: Record<Band, { label: string; short: string; fill: string; text: string; rgb: [number, number, number] }> = {
  human: { label: 'Human-like signals (score below 40)', short: 'Human-like (below 40)', fill: 'DCFCE7', text: '166534', rgb: [220, 252, 231] },
  mixed: { label: 'Mixed signals (40 to 60)', short: 'Mixed (40-60)', fill: 'FEF3C7', text: '92400E', rgb: [254, 243, 199] },
  machine: { label: 'Machine-like signals (above 60)', short: 'Machine-like (above 60)', fill: 'FEE2E2', text: '991B1B', rgb: [254, 226, 226] },
  short: { label: 'Too short to score (under 25 words)', short: 'Too short (< 25 words)', fill: 'F1F5F9', text: '475569', rgb: [241, 245, 249] },
};

export interface ReportModel {
  title: string;
  generatedAt: string;
  source: string;
  facts: [string, string][];
  overall: { low: number; high: number; band: Band };
  breakdown: { band: Band; words: number; percent: number }[];
  verdictText: string;
  warning?: string;
  paragraphs: { number: number; words: number; band: Band; scoreText: string; text: string }[];
  measurements: { name: string; value: string; role: string; reason: string }[];
  limitations: string[];
  disclaimer: string;
}

function prettyName(name: string): string {
  const s = name.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function signalRole(sig: SignalEvidence): string {
  if (sig.provisionalScore === undefined) return 'Descriptive';
  if (sig.direction === 'human') return 'Human-like';
  if (sig.direction === 'ai') return 'Machine-like';
  return 'Neutral';
}

function formatValue(v: number | string): string {
  return typeof v === 'number' ? (Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(3)) : v;
}

/** Band of a score range by its midpoint, using the same 40 / 60 boundaries as the UI scale. */
export function bandOf(score: [number, number]): Band {
  const mid = (score[0] + score[1]) / 2;
  if (mid < 0.4) return 'human';
  if (mid > 0.6) return 'machine';
  return 'mixed';
}

export function buildReportModel(input: ReportInput): ReportModel {
  const { analysis } = input;
  const low = Math.round(analysis.score[0] * 100);
  const high = Math.round(analysis.score[1] * 100);
  const overallBand: Band = analysis.label === 'Insufficient evidence' ? 'short' : bandOf(analysis.score);

  const paragraphs = analysis.paragraphs.map((p) => {
    const band: Band = p.label === 'Insufficient evidence' ? 'short' : bandOf(p.score);
    return {
      number: p.index + 1,
      words: p.wordCount,
      band,
      scoreText:
        band === 'short'
          ? 'Too short'
          : `${Math.round(p.score[0] * 100)}–${Math.round(p.score[1] * 100)}`,
      text: p.text,
    };
  });

  const totalWords = paragraphs.reduce((a, p) => a + p.words, 0) || 1;
  const breakdown = (['human', 'mixed', 'machine', 'short'] as Band[]).map((band) => {
    const words = paragraphs.filter((p) => p.band === band).reduce((a, p) => a + p.words, 0);
    return { band, words, percent: Math.round((words / totalWords) * 100) };
  });

  const verdictText =
    analysis.label === 'Not classified'
      ? 'No authorship verdict. Kashef does not label this text as human- or AI-written: its thresholds have not been calibrated on labelled data. The colours show where the writing style looks more human-like or more machine-like; they are not proof of AI use.'
      : analysis.label === 'Insufficient evidence'
      ? 'Insufficient evidence: the text is too short for analysis.'
      : `${analysis.label}. This is the opinion of an uncalibrated engine and is not proof of AI use.`;

  return {
    title: 'AI Writing Detection Report',
    generatedAt: new Date().toLocaleString(),
    source: input.source || 'Document',
    facts: [
      ['Document', input.source || 'Document'],
      ['Words', String(input.wordCount ?? 'N/A')],
      ['Language', input.language || 'und'],
      ['Engine', analysis.engineId || 'engine-a-statistical'],
      ['Signal agreement', `${Math.round(analysis.confidence * 100)}%`],
      ['Date', new Date().toLocaleDateString()],
    ],
    overall: { low, high, band: overallBand },
    breakdown,
    verdictText,
    warning: input.warning,
    paragraphs,
    measurements: analysis.evidence.map((sig) => ({
      name: prettyName(sig.name),
      value: formatValue(sig.value),
      role: signalRole(sig),
      reason: sig.reason,
    })),
    limitations: analysis.limitations,
    disclaimer:
      'Reference aid only. The score is a heuristic summary of writing-style signals (0 = human-like, 100 = machine-like), not a probability that AI was used. It must never be the sole basis for academic, disciplinary or administrative decisions.',
  };
}

export function reportFileName(source: string | undefined, ext: 'docx' | 'pdf'): string {
  const base =
    (source || 'document')
      .replace(/^https?:\/\//, '')
      .replace(/\.(docx|pdf)$/i, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'document';
  return `kashef-ai-detection-report-${base}.${ext}`;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------------------------
// Word (.docx)
// ---------------------------------------------------------------------------------------------

/** Builds the Word report as a Blob. The library is loaded only when needed. */
export async function buildDocxReport(input: ReportInput): Promise<Blob> {
  const m = buildReportModel(input);
  const d = await import('docx');
  const {
    Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle,
    ShadingType, AlignmentType, Header, Footer, PageNumber,
  } = d;

  const FONT = 'Arial';
  const NAVY = '0F172A';
  const MUTED = '64748B';
  const BODY = '334155';
  const W = 9026; // A4 printable width in DXA (1-inch margins)
  const line = { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' };
  const grid = { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line };
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

  const run = (text: string, o: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}) =>
    new TextRun({ text, font: FONT, size: o.size ?? 21, bold: o.bold, italics: o.italics, color: o.color ?? BODY });
  const para = (children: InstanceType<typeof TextRun>[], o: { after?: number; before?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
    new Paragraph({ children, spacing: { before: o.before ?? 0, after: o.after ?? 100 }, alignment: o.align });
  const heading = (text: string) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 280, after: 120 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: 'CBD5E1' } },
      children: [run(text.toUpperCase(), { bold: true, size: 26, color: NAVY })],
    });
  const cell = (children: InstanceType<typeof Paragraph>[], width: number, fill?: string) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      shading: fill ? { type: ShadingType.CLEAR, fill, color: 'auto' } : undefined,
      margins: { top: 100, bottom: 100, left: 140, right: 140 },
      children,
    });
  const headerCell = (text: string, width: number) =>
    cell([para([run(text, { bold: true, size: 19, color: 'FFFFFF' })], { after: 0 })], width, NAVY);

  const overall = BAND_INFO[m.overall.band];

  // 1. Score card: big score on the left, breakdown on the right
  const scoreCard = new Table({
    width: { size: W, type: WidthType.DXA },
    borders: grid,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          cell(
            [
              para([run('OVERALL SCORE', { bold: true, size: 16, color: MUTED })], { after: 60 }),
              para([run(`${m.overall.low}–${m.overall.high}`, { bold: true, size: 56, color: overall.text })], { after: 40 }),
              para([run('out of 100', { size: 18, color: MUTED })], { after: 60 }),
              para([run(overall.label, { bold: true, size: 18, color: overall.text })], { after: 0 }),
            ],
            3200,
            overall.fill
          ),
          cell(
            [
              para([run('SHARE OF THE TEXT', { bold: true, size: 16, color: MUTED })], { after: 80 }),
              ...m.breakdown
                .filter((b) => b.words > 0 || b.band !== 'short')
                .map((b) =>
                  para(
                    [
                      run(`${b.percent}%  `, { bold: true, size: 24, color: BAND_INFO[b.band].text }),
                      run(`${BAND_INFO[b.band].label} · ${b.words} words`, { size: 19 }),
                    ],
                    { after: 60 }
                  )
                ),
            ],
            W - 3200
          ),
        ],
      }),
    ],
  });

  const factsTable = new Table({
    width: { size: W, type: WidthType.DXA },
    borders: grid,
    rows: m.facts.map(
      ([k, v]) =>
        new TableRow({
          children: [
            cell([para([run(k, { bold: true, size: 19, color: NAVY })], { after: 0 })], 2600, 'F8FAFC'),
            cell([para([run(v, { size: 19 })], { after: 0 })], W - 2600),
          ],
        })
    ),
  });

  const callout = (text: string, fill: string, color: string) =>
    new Table({
      width: { size: W, type: WidthType.DXA },
      borders: { top: line, bottom: line, right: line, left: { style: BorderStyle.SINGLE, size: 24, color } },
      rows: [new TableRow({ children: [cell([para([run(text, { size: 19, color })], { after: 0 })], W, fill)] })],
    });

  // Legend row
  const legend = new Table({
    width: { size: W, type: WidthType.DXA },
    borders: grid,
    rows: [
      new TableRow({
        children: (['human', 'mixed', 'machine', 'short'] as Band[]).map((b) =>
          cell([para([run(BAND_INFO[b].label, { bold: true, size: 16, color: BAND_INFO[b].text })], { after: 0 })], Math.floor(W / 4), BAND_INFO[b].fill)
        ),
      }),
    ],
  });

  // 2. Highlighted document: one shaded block per paragraph with its score in the margin
  const highlighted = new Table({
    width: { size: W, type: WidthType.DXA },
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: { style: BorderStyle.SINGLE, size: 12, color: 'FFFFFF' }, insideVertical: none },
    rows: m.paragraphs.map(
      (p) =>
        new TableRow({
          children: [
            cell(
              [
                para([run(`¶ ${p.number}`, { bold: true, size: 16, color: BAND_INFO[p.band].text })], { after: 20 }),
                para([run(p.scoreText, { bold: true, size: 18, color: BAND_INFO[p.band].text })], { after: 0 }),
              ],
              1100,
              BAND_INFO[p.band].fill
            ),
            cell([para([run(p.text, { size: 20 })], { after: 0 })], W - 1100, BAND_INFO[p.band].fill),
          ],
        })
    ),
  });

  const measurements = new Table({
    width: { size: W, type: WidthType.DXA },
    borders: grid,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [headerCell('Measurement', 2300), headerCell('Value', 1100), headerCell('Role', 1300), headerCell('Explanation', W - 4700)],
      }),
      ...m.measurements.map(
        (r, i) =>
          new TableRow({
            children: [
              cell([para([run(r.name, { bold: true, size: 18 })], { after: 0 })], 2300, i % 2 ? 'F8FAFC' : undefined),
              cell([para([run(r.value, { size: 18 })], { after: 0 })], 1100, i % 2 ? 'F8FAFC' : undefined),
              cell([para([run(r.role, { size: 18 })], { after: 0 })], 1300, i % 2 ? 'F8FAFC' : undefined),
              cell([para([run(r.reason, { size: 17 })], { after: 0 })], W - 4700, i % 2 ? 'F8FAFC' : undefined),
            ],
          })
      ),
    ],
  });

  const children = [
    para([run('KASHEF  |  WRITING-STYLE ANALYSIS', { bold: true, size: 18, color: '0D9488' })], { after: 60 }),
    para([run(m.title, { bold: true, size: 40, color: NAVY })], { after: 80 }),
    para([run(m.source, { size: 21, italics: true, color: MUTED })], { after: 200 }),
    scoreCard,
    para([], { after: 120 }),
    callout(m.verdictText, 'FFFBEB', '92400E'),
    ...(m.warning ? [para([], { after: 80 }), callout(`Language warning: ${m.warning}`, 'FEF2F2', '991B1B')] : []),
    para([], { after: 120 }),
    factsTable,
    heading('Highlighted document'),
    para([run('Each paragraph is shaded by its score band. The number on the left is the paragraph score (0–100).', { size: 19, color: MUTED })], { after: 100 }),
    legend,
    para([], { after: 120 }),
    highlighted,
    heading('Measurements'),
    measurements,
    heading('Limitations'),
    ...m.limitations.map((l) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 60 }, children: [run(l, { size: 19 })] })),
    para([], { after: 160 }),
    callout(m.disclaimer, 'F1F5F9', '475569'),
  ];

  const doc = new Document({
    creator: 'Kashef',
    title: m.title,
    styles: { default: { document: { run: { font: FONT, size: 21, color: BODY } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 },
          },
        },
        headers: {
          default: new Header({
            children: [
              para([run(`Kashef AI Writing Detection Report  •  ${m.source}`.slice(0, 110), { size: 16, italics: true, color: MUTED })], {
                align: AlignmentType.RIGHT,
                after: 120,
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  run(`Generated ${m.generatedAt}  •  Heuristic score, not a probability  •  Page `, { size: 16, color: MUTED }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, bold: true, color: NAVY }),
                  run(' of ', { size: 16, color: MUTED }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 16, bold: true, color: NAVY }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
  return Packer.toBlob(doc);
}

export async function downloadDocxReport(input: ReportInput): Promise<void> {
  triggerDownload(await buildDocxReport(input), reportFileName(input.source, 'docx'));
}

// ---------------------------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------------------------

// jsPDF's built-in fonts only cover Latin-1; replace characters they cannot draw.
function pdfSafe(t: string): string {
  return t
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/•/g, '-')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?');
}

function hexRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

/** Builds the PDF report as a Blob. The library is loaded only when needed. */
export async function buildPdfReport(input: ReportInput): Promise<Blob> {
  const m = buildReportModel(input);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 48;
  const width = pageW - margin * 2;
  const bottom = pageH - margin - 14;
  let y = margin;

  const font = (size: number, style: 'normal' | 'bold' | 'italic' = 'normal', color: [number, number, number] = [51, 65, 85]) => {
    pdf.setFont('helvetica', style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
  };
  const ensure = (h: number) => {
    if (y + h > bottom) {
      pdf.addPage();
      y = margin;
    }
  };
  const lines = (text: string, w: number) => pdf.splitTextToSize(pdfSafe(text), w) as string[];
  const write = (text: string, size = 10, style: 'normal' | 'bold' | 'italic' = 'normal', color?: [number, number, number], gap = 4) => {
    font(size, style, color);
    const lh = size * 1.35;
    for (const l of lines(text, width)) {
      ensure(lh);
      pdf.text(l, margin, y + size);
      y += lh;
    }
    y += gap;
  };
  const sectionTitle = (text: string) => {
    ensure(40);
    y += 10;
    write(text.toUpperCase(), 13, 'bold', [15, 23, 42], 2);
    pdf.setDrawColor(203, 213, 225);
    pdf.line(margin, y, margin + width, y);
    y += 10;
  };

  // Title block
  write('KASHEF  |  WRITING-STYLE ANALYSIS', 9, 'bold', [13, 148, 136], 2);
  write(m.title, 20, 'bold', [15, 23, 42], 2);
  write(m.source, 10, 'italic', [100, 116, 139], 12);

  // Score card
  const overall = BAND_INFO[m.overall.band];
  const cardH = 112;
  ensure(cardH);
  pdf.setFillColor(...overall.rgb);
  pdf.rect(margin, y, 170, cardH, 'F');
  pdf.setDrawColor(226, 232, 240);
  pdf.rect(margin, y, width, cardH, 'S');
  font(8, 'bold', [100, 116, 139]);
  pdf.text('OVERALL SCORE', margin + 12, y + 18);
  font(30, 'bold', hexRgb(overall.text));
  pdf.text(`${m.overall.low}-${m.overall.high}`, margin + 12, y + 54);
  font(9, 'normal', [100, 116, 139]);
  pdf.text('out of 100', margin + 12, y + 70);
  font(8, 'bold', hexRgb(overall.text));
  pdf.text(lines(overall.label, 150), margin + 12, y + 88);

  font(8, 'bold', [100, 116, 139]);
  pdf.text('SHARE OF THE TEXT', margin + 186, y + 18);
  let by = y + 36;
  const barX = margin + 186;
  const barW = width - 196;
  for (const b of m.breakdown.filter((b) => b.words > 0 || b.band !== 'short')) {
    const info = BAND_INFO[b.band];
    pdf.setFillColor(241, 245, 249);
    pdf.rect(barX, by - 8, barW * 0.45, 9, 'F');
    pdf.setFillColor(...hexRgb(info.text));
    pdf.rect(barX, by - 8, Math.max(1, barW * 0.45 * (b.percent / 100)), 9, 'F');
    font(9, 'bold', hexRgb(info.text));
    pdf.text(`${b.percent}%`, barX + barW * 0.45 + 8, by);
    font(8, 'normal');
    pdf.text(pdfSafe(info.label), barX + barW * 0.45 + 40, by);
    by += 18;
  }
  y += cardH + 14;

  // Verdict callout
  const callout = (text: string, fill: [number, number, number], accent: [number, number, number]) => {
    font(9, 'normal', accent);
    const ls = lines(text, width - 24);
    const h = ls.length * 12.5 + 16;
    ensure(h);
    pdf.setFillColor(...fill);
    pdf.rect(margin, y, width, h, 'F');
    pdf.setFillColor(...accent);
    pdf.rect(margin, y, 4, h, 'F');
    pdf.text(ls, margin + 14, y + 16);
    y += h + 10;
  };
  callout(m.verdictText, [255, 251, 235], [146, 64, 14]);
  if (m.warning) callout(`Language warning: ${m.warning}`, [254, 242, 242], [153, 27, 27]);

  // Facts
  for (const [k, v] of m.facts) {
    font(9, 'bold', [15, 23, 42]);
    ensure(14);
    pdf.text(pdfSafe(k), margin, y + 9);
    font(9, 'normal');
    pdf.text(lines(v, width - 130), margin + 130, y + 9);
    y += 14;
  }

  // Highlighted document
  sectionTitle('Highlighted document');
  // Legend
  let lx = margin;
  for (const b of ['human', 'mixed', 'machine', 'short'] as Band[]) {
    const info = BAND_INFO[b];
    pdf.setFillColor(...info.rgb);
    pdf.rect(lx, y, 10, 10, 'F');
    font(7.5, 'normal', hexRgb(info.text));
    pdf.text(pdfSafe(info.short), lx + 14, y + 8);
    lx += width / 4;
  }
  y += 22;

  for (const p of m.paragraphs) {
    const info = BAND_INFO[p.band];
    font(9.5, 'normal', [30, 41, 59]);
    const textW = width - 66;
    const ls = lines(p.text, textW);
    const lh = 13;
    let i = 0;
    let first = true;
    while (i < ls.length) {
      // Fill as many lines as fit on this page, shading behind them
      const room = Math.max(1, Math.floor((bottom - y - 12) / lh));
      if (room < 2 && i === 0) {
        pdf.addPage();
        y = margin;
        continue;
      }
      const chunk = ls.slice(i, i + room);
      const h = chunk.length * lh + 12;
      pdf.setFillColor(...info.rgb);
      pdf.rect(margin, y, width, h, 'F');
      pdf.setFillColor(...hexRgb(info.text));
      pdf.rect(margin, y, 3, h, 'F');
      if (first) {
        font(8, 'bold', hexRgb(info.text));
        pdf.text(`P${p.number}`, margin + 10, y + 14);
        pdf.text(pdfSafe(p.scoreText), margin + 10, y + 26);
        first = false;
      }
      font(9.5, 'normal', [30, 41, 59]);
      pdf.text(chunk, margin + 58, y + 15);
      y += h;
      i += chunk.length;
      if (i < ls.length) {
        pdf.addPage();
        y = margin;
      }
    }
    y += 6;
  }

  // Measurements
  sectionTitle('Measurements');
  for (const r of m.measurements) {
    write(`${r.name}: ${r.value}   [${r.role}]`, 9.5, 'bold', [15, 23, 42], 1);
    write(r.reason, 8.5, 'normal', [71, 85, 105], 6);
  }

  // Limitations
  sectionTitle('Limitations');
  for (const l of m.limitations) write(`- ${l}`, 8.5, 'normal', undefined, 3);
  y += 6;
  callout(m.disclaimer, [241, 245, 249], [71, 85, 105]);

  // Footer with page numbers
  const pages = pdf.getNumberOfPages();
  for (let n = 1; n <= pages; n++) {
    pdf.setPage(n);
    font(7.5, 'normal', [100, 116, 139]);
    pdf.text(
      pdfSafe(`Kashef AI Writing Detection Report - generated ${m.generatedAt} - heuristic score, not a probability - page ${n} of ${pages}`),
      pageW - margin,
      pageH - 24,
      { align: 'right' }
    );
  }
  return pdf.output('blob');
}

export async function downloadPdfReport(input: ReportInput): Promise<void> {
  triggerDownload(await buildPdfReport(input), reportFileName(input.source, 'pdf'));
}
