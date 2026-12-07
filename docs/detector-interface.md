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
  score: [number, number];       // Heuristic score band [low, high] on 0-1 (NOT a probability)
  label: DetectionLabel;         // 'Likely human' | 'Mixed / uncertain' | 'Likely AI-assisted' | 'Insufficient evidence' | 'Not classified'
  confidence: number;            // Signal agreement 0-1 (NOT a statistical confidence)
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
  score: [number, number];       // Paragraph heuristic score band [low, high]
  label: DetectionLabel;
  signals: SignalEvidence[];
}
```

---

## 2. Orchestration & Utilities

* **Registry & Orchestration (`src/lib/detectors/index.ts`)**:
  * `registerEngine(engine: DetectorEngine)`: Registers interchangeable engine modules.
  * `getDetector(engineId?: string)`: Resolves engine by ID with fallback to the default engine.
  * `analyze(text: string, engineId?: string)`: Main execution facade adhering strictly to `analyze(text) -> DetectionResult`.
* **Segmentation Utilities (`src/lib/detectors/utils.ts`)**:
  * `splitParagraphs(text)`: Preserves original paragraph ordering, whitespace integrity, and word counts.
  * `splitSentences(text)`: Segments sentences while safeguarding scholarly, medical, and title abbreviations (e.g. `Dr.`, `Prof.`, `vs.`, `e.g.`, `i.e.`, `approx.`, `R. Roshdy`).

---

## 3. Verification & Test Summary

* **Unit Tests**: `vitest run src/lib/detectors/__tests__/interface.test.ts`
  * Interface contract compliance verified.
  * Engine registration and retrieval verified.
  * Score range structure (`[low, high]`) verified.
  * Paragraph segmentation and sentence abbreviation protection verified.
* **Overall Vitest Suite**: 60 / 60 tests passing across pipeline, interface, engine-a, engine-b, and evaluation suites.
* **Typecheck**: `tsc --noEmit` exited with 0 errors.
* **Lint**: `eslint .` exited with 0 errors.
* **Build**: `next build` compiled successfully.

---

## 4. Detection Engines Registered

* `engine-a-statistical`: Heuristic stylometry (sentence-length variance, MATTR lexical diversity, hapax rate, n-gram repetition, punctuation diversity, function-word density).
* `engine-b-llm`: Optional server-side LLM opinion (semantic predictability, rhetorical markers, authorial voice). Uncalibrated; provider retention terms apply.
* `combiner`: Multi-engine consensus and score envelope range widening.
