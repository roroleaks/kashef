# Step 2: Modular Detector Interface Specification

Implemented and verified in repo `roroleaks/kashef`.

---

## 1. Detector Interface Contract (`src/lib/detectors/types.ts`)

All detection engines in Kashef (statistical proxies, LLM classifier, ensemble combiner) implement the interchangeable contract:

```typescript
export interface DetectorEngine {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  analyze(text: string): Promise<DetectionResult>;
}
```

### Response Payload Structure (`DetectionResult`)
```typescript
export interface DetectionResult {
  score: [number, number];       // Overall probability range [low, high], e.g. [0.68, 0.82]
  label: DetectionLabel;         // 'Likely human' | 'Mixed / uncertain' | 'Likely AI-assisted' | 'Insufficient evidence'
  confidence: number;            // Normalized confidence level (0.0 to 1.0)
  evidence: SignalEvidence[];    // Global diagnostic signals & benchmarks
  paragraphs: ParagraphAnalysis[]; // Granular per-paragraph scores & signals
  limitations: string[];         // Plain-language limitations notice array
  engineId?: string;             // Identifier of the executing engine
  timestamp: string;             // ISO-8601 evaluation timestamp
}
```

### Per-Paragraph Granularity (`ParagraphAnalysis`)
```typescript
export interface ParagraphAnalysis {
  text: string;
  index: number;
  wordCount: number;
  score: [number, number];       // Local probability range [low, high]
  label: DetectionLabel;
  signals: SignalEvidence[];
}
```

---

## 2. Orchestration & Utilities

* **Entry point (`src/lib/detectors/index.ts`)**:
  * `analyze(text, engineId?)`: `statistical` / `engine-a-statistical` runs Engine A only. Anything else (including `combined`, `llm`, or no choice) runs Engine A as the primary verdict plus Engine B as a second opinion when an LLM key is configured. Engine B is never used on its own. Unknown engine ids are rejected with HTTP 400 by the API layer (`src/lib/api/request.ts`).
  * `activeEngines()`: which engines are active on this server.
* **Combiner (`src/lib/detectors/combiner.ts`)**: the first decisive result is primary; second opinions can only downgrade a contradicting verdict to "Mixed / uncertain" (wider range, lower confidence). `engineId` names only the engines that actually contributed.
* **Segmentation Utilities (`src/lib/detectors/utils.ts`)**:
  * `splitParagraphs(text)`: preserves paragraph order and word counts.
  * `splitSentences(text)`: segments sentences while protecting abbreviations (`Dr.`, `Prof.`, `vs.`, `e.g.`, `i.e.`, `approx.`, initials).
  * `features.ts › segmentSentences(text)`: additionally treats line breaks (headings, list items) as sentence boundaries.

---

## 3. Field semantics

* `score`: AI-likelihood range [low, high] — the 10th–90th percentile of scores over 30 resampled versions of the text (random 80% of sentences). Not a literal probability that a specific text is AI-written; see `docs/detectors.md` for measured error rates.
* `confidence`: **stability** — the share of resampled versions that reached the same label (0–1).
* `evidence[]`: one entry per feature, most informative first, with `benchmark` giving the typical (25th–75th percentile) human and AI ranges.
* `limitations[]`: always includes the measured accuracy and known weaknesses.

---

## 4. Tests

`npm test` runs the interface, combiner, Engine A (including TypeScript/scikit-learn parity and regression samples), Engine B (mocked providers and every failure mode), request-limit, rate-limit and pipeline suites.
