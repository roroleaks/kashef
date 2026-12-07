# Kashef Detection Engines

This document describes the detection architecture, the measurements, their calibration status and known failure modes.

---

## 1. Calibration status (read first)

> An independent audit (Dec 2026) ran Engine A on 94 pre-LLM human documents (Brown Corpus, Project Gutenberg) and 17 AI documents from one model. The original rules labelled **0 of 17** AI texts "Likely AI-assisted", and the composite score ranked AI text *below* human text (AUC 0.38). Four of the six signals pointed the wrong way for modern LLM output.
>
> Kashef therefore follows the audit's route **"B now, then A"**:
> * **Now (B):** Engine A returns `label: "Not classified"`. It reports its six measurements as descriptive stylometry and issues no human/AI verdict.
> * **Later (A):** verdicts return only after thresholds are fitted on a labelled benchmark (hundreds of documents per class, several models, ESL writers) and a held-out AUC, false-positive rate and false-negative rate are reported. The switch is `ENGINE_A_ISSUES_VERDICTS` in `config/thresholds.ts`; the guard is the accuracy test in `eval/__tests__/eval.test.ts`.

## 2. Result fields

| Field | Meaning |
| --- | --- |
| `label` | `Not classified` (Engine A today), `Insufficient evidence` (< 250 words / < 25 words per paragraph), or a verdict from Engine B (`Likely human`, `Mixed / uncertain`, `Likely AI-assisted`). Engine B verdicts are not calibrated either. |
| `score` | **Heuristic score band** `[low, high]` on 0–1. 0 = human-like signals, 1 = machine-like signals. It is a summary of the voting signals, **not a probability**. It widens when the signals disagree. |
| `confidence` | **Signal agreement**: `|#ai − #human| / #voting signals`. Not a statistical confidence. |
| `evidence` | One entry per measurement. Descriptive measurements always have `direction: "neutral"` and no `provisionalScore`. |

---

## 3. Engine A: stylometric measurements (`src/lib/detectors/engine-a.ts`)

Engine A runs in memory with no external calls.

| Measurement | Role | Audit check (human median / AI median) | Notes |
| --- | --- | --- | --- |
| Sentence-length variance | **Votes** | 134.8 / 59.3 | Cut-offs: human-like ≥ 100, machine-like ≤ 60 (near the observed medians; not validated). |
| Expressive punctuation per token (`; : — – ( ) [ ] ? !`) | **Votes** | 0.015 / 0.003 | Cut-offs: human-like ≥ 0.012, machine-like ≤ 0.004. |
| Type-token ratio (MATTR, window 50) | Descriptive | 0.818 / 0.860 | AI text was *more* varied; never crossed the old thresholds. |
| Hapax rate (mean per 500-word window) | Descriptive | 0.416 / 0.492 | Reversed. Now length-independent (was divided by `min(words, 500)`). |
| Repeated trigrams (mean per 300-word window) | Descriptive | 0.010 / 0.003 | Reversed. Now length-independent. |
| Function-word density | Descriptive | 0.445 / 0.387 | The assumed 0.42–0.48 "AI band" was not observed. |

---

## 4. Engine B: language model opinion (`src/lib/detectors/engine-b.ts`)

Optional. Runs only when the server has `GEMINI_API_KEY` or `OPENAI_API_KEY`. Clients cannot request it.

* The text is capped at **3,000 words** and wrapped between delimiters carrying a fresh random nonce; the prompt tells the model that text inside the block is untrusted data and must not be followed.
* The Gemini key is sent in the `x-goog-api-key` header, never in the URL. Provider error bodies are never returned to clients.
* Timeouts, HTTP errors, malformed JSON and schema-invalid JSON all fall back to `Insufficient evidence`, so Engine A's result is still returned.
* **Privacy:** the text is sent to the provider. Kashef does not set or verify any zero-retention option; retention and training depend on the operator's provider account terms.
* Its verdict is the model's opinion and has not been calibrated.

---

## 5. Known Failure Cases & False Positive Risks

Users and evaluators must account for known failure modes:

1. **Formal Academic & Medical Prose**:
   - Scientific papers, clinical trial protocols, and systematic reviews follow strict standardized conventions (passive voice, uniform terminology, structured methodology). This standardisation frequently lowers sentence-length variance and suppresses vocabulary diversity, causing human scientific writing to trigger elevated AI proxy scores.
2. **Non-Native English (ESL) Authorship**:
   - Authors writing in English as an additional language often utilize simpler syntactic structures and repeated transitional phrases, which statistical heuristics may mistakenly flag as machine-like.
3. **Heavily Edited AI Text (Hybrid Authorship)**:
   - A single round of human line editing (breaking long sentences, inserting personal idioms or rhetorical punctuation) alters surface burstiness and TTR, easily evading statistical detection even if the underlying ideation was machine-generated.
4. **Short Texts (< 250 words document, < 25 words paragraph)**:
   - Statistical estimators suffer high variance on small sample sizes. Documents below 250 words and paragraphs below 25 words are tagged as `"Insufficient evidence"` / `"Insufficient text"`.
5. **Non-English text**:
   - Measurements are designed for English. The API returns a `warning` for other languages and the UI shows it above the result.
6. **Modern LLM output**:
   - Current models write with varied vocabulary and little repetition, so lexical-diversity heuristics do not identify them (see section 1).

---

## 6. Multi-Engine Combiner & Range Widening (`src/lib/detectors/combiner.ts`)

Engines labelled `Not classified` or `Insufficient evidence` do not take part in the verdict; their measurements are still merged into `evidence`. When several engines do issue verdicts:
- **Agreement**: When engines produce concordant ranges, the combined score envelope remains focused and confidence is high.
- **Disagreement**: When engines diverge (e.g. Engine A reports `[0.20, 0.35]` and Engine B reports `[0.65, 0.80]`):
  1. The combined score band is **broadened** to encompass the full envelope `[min(low), max(high)]` (e.g. `[0.20, 0.80]`).
  2. Confidence is penalized in direct proportion to the disagreement spread.
  3. The status label automatically transitions to **`Mixed / uncertain`**.
  4. An explicit limitation warning is added documenting the inter-engine divergence.
