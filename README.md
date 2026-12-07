# Kashef (كاشف)

> **Stylometric document analysis with a per-paragraph breakdown**  
> An open research tool that measures writing style. Created by Dr. Raouf Roshdy.

---

## Overview

Kashef measures the writing style of a document: sentence-length variance, expressive punctuation, vocabulary richness (MATTR), once-only words, repeated trigrams and function-word density, per document and per paragraph.

**Kashef does not currently label text as human- or AI-written.** An independent audit (Dec 2026) found that the original thresholds could not tell modern AI text from human text, so verdicts are switched off until the detector is calibrated on a labelled benchmark. See [`docs/detectors.md`](docs/detectors.md#1-calibration-status-read-first).

### Key Principles
* **Honest output**: no uncalibrated verdicts. The score band is a heuristic summary, not a probability, and "signal agreement" is not a statistical confidence.
* **Not stored by Kashef**: uploaded files (`.docx`, `.pdf`), URLs and pasted text are processed in server memory; Kashef has no database and does not log the text. The hosting platform's and (if Engine B is enabled) the AI provider's own terms apply.
* **Security Guardrails**: Hardened against Server-Side Request Forgery (SSRF) and reduces the check-to-fetch window for DNS rebinding with socket connection IP pinning, multi-tier IP/DNS subnet filtering, encoded/numeric IP normalization, and per-redirect verification capped at 3 hops.
* **Rate Limiting**: in-memory sliding window, 20 requests per minute per IP, per server instance. The client IP comes from platform-set headers (`x-vercel-forwarded-for`, `x-real-ip`); `cf-connecting-ip` is trusted only with `KASHEF_TRUST_CLOUDFLARE=true`. For a limit shared across instances, replace the store with a shared one (for example Upstash Redis).
* **Request size**: JSON bodies are capped at 2 MB and uploads at 10 MB, enforced while the body streams in (not only from `Content-Length`). Note that hosting platforms may impose a lower request-body limit.
* **Design System**: Directly extracted from Dr. Raouf Roshdy's medical AI suite (`ehc-obgyn-guidelines` and `AIFV`), featuring WCAG AA accessible contrast, light and dark modes, and full keyboard navigation.

---

## Getting Started

### Prerequisites
* Node.js 20+ (Node.js 24 recommended)
* npm 10+

### Installation & Run

```bash
# Clone the repository
git clone https://github.com/roroleaks/kashef.git
cd kashef

# Install dependencies
npm install

# Run the development server
npm run dev

# Run unit tests
npm run test

# Run type check and lint
npm run typecheck
npm run lint

# Build for production
npm run build
```

---

## Detection Engines

Kashef features a modular multi-engine architecture operating behind a unified `analyze(text)` contract:

* **Engine A — Stylometry (`src/lib/detectors/engine-a.ts`)**: in-memory measurements with no network calls. Two signals (sentence-length variance, expressive punctuation) feed a heuristic score band; four are descriptive only. Returns `Not classified`.
* **Engine B — Language model (`src/lib/detectors/engine-b.ts`)**: optional, server-side, enabled only by `GEMINI_API_KEY` or `OPENAI_API_KEY`. Sends at most 3,000 words inside a nonce-delimited block. Its verdict is uncalibrated. Any failure falls back to Engine A. Clients cannot select engines.
* **Combiner (`src/lib/detectors/combiner.ts`)**: merges engine outputs; engines without a verdict contribute measurements only.

---

## Input Pipeline (`POST /api/extract` & `POST /api/analyze`)
* **File Upload**: Accepts Microsoft Word (`.docx`) and Adobe PDF (`.pdf`) up to 10 MB.
* **URL Extraction**: web pages (via `@mozilla/readability` and `jsdom`), plain text, and links to PDF or Word files (detected by content type, extension or file signature) with an 8 s overall deadline (all redirects included) and a 10 MB limit.
* **PDF**: visual lines are re-flowed into paragraphs so the paragraph breakdown matches .docx and pasted text.
* **Reports**: Word (.docx) and PDF reports in a standard AI-detection layout (score card, share of text per band, colour-highlighted document, measurements, limitations), generated in the browser.
* **Errors**: user and upstream faults return 4xx/502 with generic messages (no internal library errors).
* **Minimum Length**: Requires at least 250 words for reliable statistical significance.
* **Language Support**: English only. Other languages (detected with `franc-min`) get a visible warning; Arabic and RTL support are planned.

---

## License & Credits

Created by **Dr. Raouf Roshdy** ([GitHub: @roroleaks](https://github.com/roroleaks)).  
Distributed for research and educational purposes.
