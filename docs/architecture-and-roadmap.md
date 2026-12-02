# Kashef — Architecture & Roadmap

## 1. Tech stack

| Concern | Choice | Notes |
| :--- | :--- | :--- |
| Framework | Next.js 15 (App Router) | Server route handlers for `/api/analyze` and `/api/extract`; static pages for `/`, `/method`, `/privacy`. |
| Language | TypeScript 5 (strict) | Zod schemas for every engine result. |
| Styling | Tailwind CSS 3.4 + CSS variables | Light/dark tokens in `globals.css`; tier colours checked for WCAG AA in tests. A print stylesheet produces a clean report for "Save as PDF". |
| Detection | Gradient-boosted model over 14 stylometric features | Calibrated offline in Python (scikit-learn) on RAID, HC3 and MAGE; evaluated at runtime in TypeScript (`gbm.ts`). |
| Extraction | `mammoth` (.docx), `unpdf` (.pdf), `@mozilla/readability` + `jsdom` (URLs) | All in memory. |
| Security | Custom SSRF guard, streaming body limits, per-IP rate limiter, CSP and security headers (`next.config.mjs`) | |
| Language detection | `franc-min` + English function-word ratio | English only. |
| Testing | Vitest 5 | Unit, contract, parity and regression tests. |

## 2. Request flow

```
Browser (Analyzer.tsx)
  └─ POST /api/analyze  ── applyRateLimit ─ parseInput (stream-capped body; docx/pdf/url/text) ─ validateExtractedText (250–50k words, English)
                          └─ analyze(): Engine A (features → GBM → resampled range & stability)
                                        + Engine B (optional LLM second opinion) → combineResults (B can only add uncertainty)
  ◄─ JSON { analysis: { score, label, confidence, evidence[14], paragraphs[], limitations[] } }
```

## 3. Folder structure

```
kashef/
├── docs/                       # this file, detectors.md, detector-interface.md, input-pipeline.md, design-tokens.md
├── eval/                       # evaluation harness + labelled samples
├── public/                     # icon.svg, icons, author photo
├── scripts/calibration/        # fetch_raid.py, fetch_mage.py, build_corpus.py, dump-features.ts, fit.py, README.md
├── src/
│   ├── app/
│   │   ├── api/analyze/route.ts
│   │   ├── api/extract/route.ts
│   │   ├── method/page.tsx     # method + measured accuracy (read from the model file)
│   │   ├── privacy/page.tsx
│   │   ├── error.tsx           # error boundary
│   │   ├── layout.tsx          # metadata, no-flash theme script, skip link
│   │   └── page.tsx            # passes the calibration summary to HomeView
│   ├── components/
│   │   ├── HomeView.tsx        # hero + analyzer + feature cards
│   │   ├── Header.tsx, Footer.tsx, GithubIcon.tsx
│   │   └── analyzer/           # Analyzer (state, timeout, cancel, retry), InputPanel (tabs), ResultView, shared.ts
│   ├── hooks/use-theme.ts
│   └── lib/
│       ├── api/request.ts      # shared request handling for both routes
│       ├── extractors/         # docx, pdf, url, ssrf, utils (word count, language gate)
│       ├── detectors/          # features, gbm, engine-a, engine-b, combiner, summary, config/thresholds, model/
│       └── rate-limiter.ts
├── test/fixtures/              # documents, model parity, regression samples
└── vitest.config.mts
```

## 4. Roadmap

### Done
- [x] Input pipeline: in-memory .docx/.pdf/URL extraction, SSRF guard, rate limiting.
- [x] Detector contract (`DetectionResult`) with Zod validation.
- [x] **Engine A v2**: continuous features, calibrated gradient-boosted model, resampled uncertainty, measured thresholds (replaces the v1 hand-set heuristics, which could not reach an AI verdict on realistic text).
- [x] Engine B hardened: full fallback, input truncation, header auth, prompt-injection wrapping, second-opinion-only policy.
- [x] Evaluation: held-out test set, per-genre/per-model metrics, leave-one-genre-out and paraphrase-robustness checks.
- [x] "How it works" page with measured figures (`/method`).
- [x] Results view: score range with real thresholds, stability, evidence vs reference ranges, paragraph view, JSON / Markdown / print export.
- [x] Security headers, streaming body limits, spoof-resistant client IP, dependency audit clean.

### Next
- [ ] Shared rate-limit store (e.g. Vercel KV / Upstash) or platform WAF rule, so the limit holds across serverless instances.
- [ ] Extend calibration to newer models (GPT-4o/4.1-class, Claude, Gemini) and to edited / casually styled AI text — the largest measured weakness.
- [ ] Measure non-native English writing (false-positive risk).
- [ ] Validate Engine B against the same test set before giving it any weight.
- [ ] Arabic support (needs its own features and calibration data).
