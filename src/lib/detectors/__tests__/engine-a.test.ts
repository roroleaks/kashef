import { describe, it, expect } from 'vitest';
import { engineA } from '../engine-a';
import { DetectionResultSchema } from '../types';
import { splitSentences, splitParagraphs } from '../utils';

describe('Step 3: Engine A — Statistical Signals & Heuristics', () => {
  const shortText = 'This is a short sample document with fewer than two hundred and fifty words.';

  const humanProse = `
    For over thirty years, clinical practice in high-risk obstetrics has evolved continuously.
    When Dr. Raouf Roshdy and his surgical team initially reported outcomes from their multicenter cohort in 2021,
    the findings astonished senior faculty! Standard protocols had long favored conservative medical observation.
    However, our comprehensive hemodynamic data told an entirely different story across two hundred consecutive patients.
    Why did such marked maternal disparities persist?
    The pathophysiologic explanation lies predominantly within placental microvascular compliance;
    specifically, early uterine artery notch disappearance was observed in seventy-eight percent of normotensive outcomes.
    Conversely, women exhibiting persistent bilateral notches faced a fourfold higher incidence of early placental abruption.
    Rigid guidelines fail clinicians precisely because human biology is intrinsically heterogenous.
    Personalized maternal surveillance—rather than rigid administrative dogmas—must govern modern obstetric decisions.
    Without humble, empirical, and individualized physiological monitoring, clinicians inevitably risk either premature iatrogenic delivery or catastrophic maternal morbidity.
    True scientific rigor demands perpetual skepticism and unyielding empirical validation.
    Throughout our subsequent longitudinal investigations, maternal cardiac output indices demonstrated substantial intra-patient variability, reinforcing the necessity of tailored bedside hemodynamics.
    Ultimately, maternal medicine is an art grounded in empirical science, demanding relentless clinical attention.
  `.repeat(2); // > 250 words

  const aiProse = `
    Artificial intelligence plays a crucial role in modern clinical environments by optimizing diagnostic workflows and enhancing patient care.
    Machine learning algorithms have demonstrated significant capabilities across various medical specialties, including radiology, pathology, and cardiology.
    Furthermore, predictive analytics enable clinical teams to identify patient deterioration before adverse medical events occur.
    In addition to clinical decision support, artificial intelligence assists healthcare administrative teams in scheduling patient appointments efficiently.
    It is important to note that the adoption of artificial intelligence requires robust data governance and comprehensive cybersecurity protocols.
    Healthcare institutions must implement standardized frameworks to ensure that algorithmic predictions are fair, transparent, and reproducible.
    Moreover, medical professionals must collaborate closely with computational scientists to develop tools that align with hospital workflows.
    Training healthcare practitioners to interpret predictive analytics effectively is another essential requirement for successful system adoption.
    In conclusion, the strategic implementation of artificial intelligence has the potential to streamline operations and enhance clinical outcomes.
    As healthcare technologies continue to evolve, ongoing interdisciplinary collaboration will remain necessary to maximize patient safety.
    Continuous monitoring of automated decision support systems ensures compliance with institutional regulatory standards.
    Healthcare stakeholders must remain vigilant in auditing machine learning outputs across diverse patient populations.
  `.repeat(2); // > 250 words

  // 260+ words Arabic medical document
  const arabicParagraph =
    'تعتبر إدارة ارتفاع ضغط الدم أثناء الحمل من أهم التحديات السريرية التي تواجه أطباء النساء والتوليد في مختلف أنحاء العالم. يتطلب التشخيص الدقيق مراقبة مستمرة للعلامات الحيوية وتحديد وظائف الكبد والكلى بدقة متناهية لتفادي حدوث مضاعفات خطيرة للأم والجنين. وقد أثبتت الدراسات الحديثة أن استخدام كبريتات المغنيسيوم يساهم بشكل فعال في الوقاية من التشنجات النفاسية لدى الحوامل المصابات بحالات شديدة من تسمم الحمل. كما أن التدخل المبكر لتنظيم ضغط الدم يقلل من مخاطر النزيف الدماغي والانفصال المبكر للمشيمة، مما يضمن سلامة الأم والمولود ويحسن النتائج السريرية على المدى الطويل في جميع المراكز الطبية المتخصصة.';
  const arabicLongDoc = `${arabicParagraph} ${arabicParagraph} ${arabicParagraph}`; // ~270 words

  it('rejects documents with fewer than 250 words returning Insufficient evidence', async () => {
    const result = await engineA.analyze(shortText);
    expect(() => DetectionResultSchema.parse(result)).not.toThrow();

    expect(result.label).toBe('Insufficient evidence');
    expect(result.score[0]).toBe(0.0);
    expect(result.score[1]).toBe(1.0);
    expect(result.confidence).toBeLessThan(0.3);
    expect(result.evidence[0].name).toBe('document_length');
    expect(result.evidence[0].reason).toContain('below the minimum threshold of 250 words');
  });

  it('evaluates document with > 250 words returning all six statistical signals', async () => {
    const result = await engineA.analyze(humanProse);
    expect(() => DetectionResultSchema.parse(result)).not.toThrow();

    const signalNames = result.evidence.map((s) => s.name);
    expect(signalNames).toContain('sentence_length_variance');
    expect(signalNames).toContain('type_token_ratio');
    expect(signalNames).toContain('hapax_legomena_rate');
    expect(signalNames).toContain('ngram_repetition');
    expect(signalNames).toContain('punctuation_profile');
    expect(signalNames).toContain('function_word_profile');

    for (const sig of result.evidence) {
      expect(sig.value).toBeDefined();
      expect(['human', 'ai', 'neutral']).toContain(sig.direction);
      expect(typeof sig.reason).toBe('string');
      expect(sig.reason.length).toBeGreaterThan(10);
    }
  });

  it('assigns Insufficient text to paragraphs below the 25-word threshold', async () => {
    const mixedLengthDoc = `${humanProse}\n\nToo short.\n\n${humanProse}`;
    const result = await engineA.analyze(mixedLengthDoc);

    const shortPara = result.paragraphs.find((p) => p.wordCount < 25);
    expect(shortPara).toBeDefined();
    expect(shortPara?.label).toBe('Insufficient evidence');
    expect(shortPara?.score[0]).toBe(0.0);
    expect(shortPara?.score[1]).toBe(1.0);
    expect(shortPara?.signals[0].reason).toContain('Insufficient text: paragraph has');
  });

  it('issues no authorship verdict (descriptive stylometry only) for documents or paragraphs', async () => {
    for (const text of [humanProse, aiProse]) {
      const result = await engineA.analyze(text);
      expect(result.label).toBe('Not classified');
      for (const p of result.paragraphs) {
        expect(['Not classified', 'Insufficient evidence']).toContain(p.label);
      }
      expect(result.limitations.some((l) => l.startsWith('No authorship verdict'))).toBe(true);
    }
  });

  it('only sentence-length variance and punctuation vote; the other four signals are descriptive', async () => {
    const result = await engineA.analyze(humanProse);
    for (const name of ['type_token_ratio', 'hapax_legomena_rate', 'ngram_repetition', 'function_word_profile']) {
      const sig = result.evidence.find((e) => e.name === name);
      expect(sig?.direction).toBe('neutral');
      expect(sig?.provisionalScore).toBeUndefined();
    }
  });

  it('confidence reflects signal agreement and is not a constant', async () => {
    const uniform = await engineA.analyze(aiProse); // flat lengths, no expressive punctuation
    const human = await engineA.analyze(humanProse);
    const confidences = new Set([uniform.confidence, human.confidence]);
    expect(uniform.confidence).toBe(1);
    expect(confidences.size).toBeGreaterThan(1);
  });

  it('places uniform, unpunctuated prose higher on the heuristic band than bursty prose', async () => {
    const ai = await engineA.analyze(aiProse);
    const human = await engineA.analyze(humanProse);
    expect(ai.score[0] + ai.score[1]).toBeGreaterThan(human.score[0] + human.score[1]);
  });

  it('A3/length: hapax rate and trigram repetition do not grow with document length', async () => {
    const short = await engineA.analyze(humanProse);
    const long = await engineA.analyze(Array(20).fill(humanProse).join('\n\n'));
    const get = (r: typeof short, n: string) => r.evidence.find((e) => e.name === n)?.value as number;
    // Old implementation: hapax divided by min(words, 500) and kept growing; now bounded in [0, 1]
    expect(get(long, 'hapax_legomena_rate')).toBeLessThanOrEqual(1);
    expect(Math.abs(get(long, 'hapax_legomena_rate') - get(short, 'hapax_legomena_rate'))).toBeLessThan(0.25);
  });

  // GROUP A: Unicode Tokenizer Tests
  it('A2: parses 260+ word Arabic document without dropping tokens and returns active analysis', async () => {
    const result = await engineA.analyze(arabicLongDoc);
    expect(() => DetectionResultSchema.parse(result)).not.toThrow();
    // Must NOT be treated as 0 words or insufficient text
    expect(result.label).not.toBe('Insufficient evidence');
    const docLengthSignal = result.evidence.find((e) => e.name === 'document_length');
    expect(docLengthSignal).toBeUndefined(); // Passes word count threshold
    expect(result.score[0]).toBeGreaterThanOrEqual(0);
    expect(result.score[1]).toBeLessThanOrEqual(1);
  });

  it('A3: retains Arabic tokens in mixed English+Arabic document (> 300 words)', async () => {
    const mixedDoc = `${humanProse} بالإضافة إلى ذلك فإن التشخيص السريري الدقيق يمثل ركنا أساسيا في الرعاية الصحية الحديثة.`;
    const result = await engineA.analyze(mixedDoc);
    expect(() => DetectionResultSchema.parse(result)).not.toThrow();
    expect(result.label).not.toBe('Insufficient evidence');
  });

  // GROUP B: Sentence Splitter Tests
  it('B1: correctly splits sentence abbreviations and quote boundaries', () => {
    // 1. Saint and Mount abbreviations
    const s1 = splitSentences('St. Louis is a city. Mt. Everest is a mountain.');
    expect(s1).toEqual(['St. Louis is a city.', 'Mt. Everest is a mountain.']);

    // 2. Multi-dot abbreviations protected (expected: 1 sentence, not split after abbreviations)
    const s2 = splitSentences('e.g. apples, oranges. i.e. citrus fruits.');
    expect(s2).toEqual(['e.g. apples, oranges. i.e. citrus fruits.']);

    // 3. Period inside closing quotes
    const s3 = splitSentences('He said "hello." Then he left.');
    expect(s3).toEqual(['He said "hello."', 'Then he left.']);

    // 4. Sentence ending with single capital letter grade
    const s4 = splitSentences('She got an A. The next day.');
    expect(s4).toEqual(['She got an A.', 'The next day.']);

    // 5. Junior and Senior
    const s5 = splitSentences('Jr. Smith arrived. Sr. Jones left.');
    expect(s5).toEqual(['Jr. Smith arrived.', 'Sr. Jones left.']);

    // 6. Latin scholarly abbreviations (etc., cf.)
    const s6 = splitSentences('etc. and so on. cf. the reference.');
    expect(s6).toEqual(['etc. and so on.', 'cf. the reference.']);

    // 7. Corporate designations (Inc., Ltd.)
    const s7 = splitSentences('Inc. announced profits. Ltd. closed.');
    expect(s7).toEqual(['Inc. announced profits.', 'Ltd. closed.']);

    // 8. Decimal numbers preserved without breaking sentence boundary
    const s8 = splitSentences('The p-value was 0.04. Significant!');
    expect(s8).toEqual(['The p-value was 0.04.', 'Significant!']);
  });

  it('B2: abbreviation protection is case-sensitive and does not swallow real sentence endings', () => {
    expect(splitSentences('The answer was no. We left early.')).toHaveLength(2);
    expect(splitSentences('We bought apples, pears, etc. Then we went home.')).toHaveLength(2);
    expect(splitSentences('He works at Acme Co. The pay is good.')).toHaveLength(2);
    // Still protected where the sentence clearly continues
    expect(splitSentences('Smith et al. (2020) found it. Smith et al. reported this.')).toHaveLength(2);
    expect(splitSentences('See No. 5 for details. Next.')).toHaveLength(2);
    expect(splitSentences('Prices rose, etc., as expected. Fine.')).toHaveLength(2);
  });

  // GROUP C: Paragraph Splitter Fallback
  it('C2: splits single newline separated lines into separate paragraphs', () => {
    const paras = splitParagraphs('Short line one.\nShort line two.\nShort line three.');
    expect(paras.length).toBe(3);
    expect(paras[0].text).toBe('Short line one.');
    expect(paras[1].text).toBe('Short line two.');
    expect(paras[2].text).toBe('Short line three.');
  });

  // GROUP D: Engine A Logic Fixes
  it('D1: single-sentence document (>250 words) returns neutral variance signal instead of false AI classification', async () => {
    // A single continuous sentence with 260 words
    const words = Array(260).fill('clinical').join(' ') + '.';
    const result = await engineA.analyze(words);
    const varSignal = result.evidence.find((e) => e.name === 'sentence_length_variance');
    expect(varSignal).toBeDefined();
    expect(varSignal?.direction).toBe('neutral');
    expect(varSignal?.provisionalScore).toBe(0.5);
    expect(varSignal?.reason).toContain('Insufficient sentence diversity');
  });

  it('D2: function word density at 0.419 and 0.421 is reported consistently and does not vote', async () => {
    // Both 0.419 and 0.421 round to 0.42 and land in the typical AI range
    const fwWordsA = Array(419).fill('the');
    const contentWordsA = Array(581).fill('hospital');
    const docA = [...fwWordsA, ...contentWordsA].join(' ') + '.';

    const fwWordsB = Array(421).fill('the');
    const contentWordsB = Array(579).fill('hospital');
    const docB = [...fwWordsB, ...contentWordsB].join(' ') + '.';

    const resA = await engineA.analyze(docA);
    const resB = await engineA.analyze(docB);

    const fwSigA = resA.evidence.find((e) => e.name === 'function_word_profile');
    const fwSigB = resB.evidence.find((e) => e.name === 'function_word_profile');

    expect(fwSigA?.value).toBe(0.419);
    expect(fwSigB?.value).toBe(0.421);
    expect(fwSigA?.direction).toBe('neutral');
    expect(fwSigB?.direction).toBe('neutral');
  });
});
