'use client';

import React, { useState, useRef, useMemo } from 'react';
import {
  UploadCloud,
  Globe,
  FileText,
  Info,
  Loader2,
  AlertTriangle,
  RotateCcw,
  ShieldAlert,
  Download,
  Copy,
  Check,
  Printer,
  ChevronDown,
  ChevronUp,
  Sparkles,
  BookOpen,
  Languages,
  ShieldCheck,
  FileCheck2,
  FileDown,
} from 'lucide-react';
import type { DetectionResult } from '@/lib/detectors/types';
import { downloadDocxReport, downloadPdfReport } from '@/lib/report/report';

type TabType = 'upload' | 'url' | 'paste';
type ParagraphFilter = 'all' | 'ai' | 'mixed' | 'human';

interface ApiResponse {
  success: boolean;
  source?: string;
  sourceKind?: 'text' | 'file' | 'url';
  wordCount?: number;
  language?: string;
  isEnglish?: boolean;
  warning?: string;
  analysis?: DetectionResult;
  error?: string;
  message?: string;
}

const SAMPLE_ABSTRACT = `Background: Gestational diabetes mellitus is associated with adverse maternal and perinatal outcomes. While insulin has traditionally served as the primary pharmacotherapy when lifestyle modifications fail, oral hypoglycemic agents have emerged as potential alternatives requiring systematic evaluation.

Methods: In this multicenter, double-blind, randomized controlled trial conducted across three academic tertiary hospitals, pregnant women between 24 and 28 weeks of gestation diagnosed with gestational diabetes mellitus were assigned to receive either metformin or standard insulin therapy. Primary composite outcomes included neonatal hypoglycemia, large-for-gestational-age birth weight, and respiratory distress syndrome. Secondary outcomes comprised maternal gestational weight gain, treatment-induced hypertensive disorders, and maternal satisfaction scores assessed longitudinally until six weeks postpartum.

Results: A total of 480 participants underwent randomization, with 242 allocated to metformin and 238 to insulin. Baseline demographic characteristics and mean glycosylated hemoglobin levels were comparable between cohorts. The composite neonatal adverse outcome occurred in 28.5% of infants in the metformin group and 31.2% in the insulin group, demonstrating non-inferiority within the prespecified margin. Mean gestational weight gain from enrollment to delivery was significantly lower in the metformin cohort (4.1 kg versus 6.3 kg, p < 0.001). Maternal treatment compliance exceeded 92% across study sites, with mild gastrointestinal symptoms reported as the predominant transient adverse effect. Neonatal intensive care unit admission rates did not differ significantly between intervention arms.

Conclusions: Among pregnant women with gestational diabetes inadequately controlled by dietary modification, metformin demonstrated comparable perinatal safety outcomes while attenuating maternal gestational weight gain compared to standard insulin therapy. Longitudinal pediatric follow-up remains warranted to evaluate long-term metabolic trajectories.`;

const TABS: { id: TabType; label: string; hint: string; Icon: typeof UploadCloud }[] = [
  { id: 'upload', label: 'Upload Document', hint: '.docx, .pdf', Icon: UploadCloud },
  { id: 'url', label: 'URL', hint: 'Web page, PDF, Word', Icon: Globe },
  { id: 'paste', label: 'Pasted Text', hint: '≥ 250 words', Icon: FileText },
];

const DECISIVE_LABELS = ['Likely human', 'Mixed / uncertain', 'Likely AI-assisted'];

function labelTone(label: string): 'human' | 'ai' | 'mixed' | 'neutral' {
  if (label === 'Likely human') return 'human';
  if (label === 'Likely AI-assisted') return 'ai';
  if (label === 'Mixed / uncertain') return 'mixed';
  return 'neutral';
}

const TONE_PILL: Record<string, string> = {
  human: 'bg-[var(--color-ai-human-bg)] text-[var(--color-ai-human)] border-[var(--color-ai-human-border)]',
  ai: 'bg-[var(--color-ai-high-bg)] text-[var(--color-ai-high)] border-[var(--color-ai-high-border)]',
  mixed: 'bg-[var(--color-ai-mixed-bg)] text-[var(--color-ai-mixed)] border-[var(--color-ai-mixed-border)]',
  neutral: 'bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 border-gray-300 dark:border-gray-700',
};

const TONE_BAR: Record<string, string> = {
  human: 'bg-[var(--color-ai-human)]',
  ai: 'bg-[var(--color-ai-high)]',
  mixed: 'bg-[var(--color-ai-mixed)]',
  neutral: 'bg-slate-500 dark:bg-slate-400',
};

const TONE_CARD: Record<string, string> = {
  human: 'border-[var(--color-ai-human-border)] bg-[var(--color-ai-human-bg)]/25',
  ai: 'border-[var(--color-ai-high-border)] bg-[var(--color-ai-high-bg)]/25',
  mixed: 'border-[var(--color-ai-mixed-border)] bg-[var(--color-ai-mixed-bg)]/25',
  neutral: 'border-[var(--color-border)] bg-[var(--color-bg)]/40',
};

export const InputTabs: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('upload');
  const [urlInput, setUrlInput] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResponse | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [paragraphFilter, setParagraphFilter] = useState<ParagraphFilter>('all');
  const [isParagraphsExpanded, setIsParagraphsExpanded] = useState(true);
  const [isMethodologyOpen, setIsMethodologyOpen] = useState(false);
  const [copiedParagraphIdx, setCopiedParagraphIdx] = useState<number | null>(null);
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [reportBusy, setReportBusy] = useState<'docx' | 'pdf' | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Record<TabType, HTMLButtonElement | null>>({ upload: null, url: null, paste: null });

  const selectTab = (tab: TabType) => {
    setActiveTab(tab);
    setErrorMessage(null);
  };

  // WAI-ARIA tabs pattern: arrow keys, Home and End move between tabs (roving tabindex)
  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const ids = TABS.map((t) => t.id);
    const current = ids.indexOf(activeTab);
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = (current + 1) % ids.length;
    else if (e.key === 'ArrowLeft') next = (current - 1 + ids.length) % ids.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = ids.length - 1;
    if (next === null) return;
    e.preventDefault();
    selectTab(ids[next]);
    tabRefs.current[ids[next]]?.focus();
  };

  // Word & character counts for textarea
  const textWordCount = useMemo(() => {
    return pastedText.trim().split(/\s+/).filter(Boolean).length;
  }, [pastedText]);

  const textCharCount = pastedText.length;
  const wordCountProgress = Math.min(100, Math.round((textWordCount / 250) * 100));

  // Reset for a new analysis. Pasted text and the URL are kept so they can be edited and re-run.
  const handleReset = () => {
    setResult(null);
    setErrorMessage(null);
    setSelectedFileName(null);
    setParagraphFilter('all');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Sends the analysis request. No fake progress steps: the server answers in one pass.
  const submitAnalysis = async (body: FormData | string, isFormData: boolean) => {
    setIsLoading(true);
    setErrorMessage(null);
    setResult(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: isFormData ? undefined : { 'Content-Type': 'application/json' },
        body,
      });

      const contentType = response.headers.get('content-type') || '';
      let data: ApiResponse;

      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        throw new Error(
          response.ok
            ? 'Received unexpected non-JSON response from server.'
            : `Server error (${response.status}): ${text.slice(0, 120)}`
        );
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || data.error || 'Analysis failed. Please check your input.');
      }

      setResult(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // 1. Handle File Upload
  const handleFileSelected = (file: File) => {
    const nameLower = file.name.toLowerCase();
    if (!nameLower.endsWith('.docx') && !nameLower.endsWith('.pdf')) {
      setErrorMessage('Unsupported file format. Please upload a Microsoft Word (.docx) or Adobe PDF (.pdf) document.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('File size exceeds the maximum allowed limit of 10 MB.');
      return;
    }

    setSelectedFileName(file.name);
    const formData = new FormData();
    formData.append('file', file);
    submitAnalysis(formData, true);
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelected(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelected(file);
  };

  // 2. Handle URL Submit
  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setErrorMessage('Please enter a valid URL.');
      return;
    }
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      setErrorMessage('URL must begin with http:// or https://');
      return;
    }

    submitAnalysis(JSON.stringify({ url: trimmed }), false);
  };

  // 3. Handle Pasted Text Submit
  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setErrorMessage('Please paste text to analyze.');
      return;
    }
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length < 250) {
      setErrorMessage(
        `Insufficient text: Input contains ${words.length} words. A minimum of 250 words is required for reliable statistical stylometry.`
      );
      return;
    }

    submitAnalysis(JSON.stringify({ text: trimmed }), false);
  };

  // Quick Sample Loader
  const handleLoadSampleText = () => {
    setPastedText(SAMPLE_ABSTRACT);
    setErrorMessage(null);
  };

  // Quick Sample URL Loader
  const handleLoadSampleUrl = (url: string) => {
    setUrlInput(url);
    setErrorMessage(null);
  };

  // Export structured JSON
  const handleDownloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kashef-report-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Word / PDF report, generated in the browser
  const handleDownloadReport = async (kind: 'docx' | 'pdf') => {
    if (!result?.analysis) return;
    setReportBusy(kind);
    try {
      const input = {
        analysis: result.analysis,
        source: result.source || selectedFileName || undefined,
        wordCount: result.wordCount,
        language: result.language,
        warning: result.warning,
      };
      await (kind === 'docx' ? downloadDocxReport(input) : downloadPdfReport(input));
    } catch {
      setErrorMessage('The report could not be created. Please try again or use the JSON export.');
    } finally {
      setReportBusy(null);
    }
  };

  // Copy Markdown Summary
  const handleCopySummary = () => {
    if (!result?.analysis) return;
    const an = result.analysis;
    const low = Math.round(an.score[0] * 100);
    const high = Math.round(an.score[1] * 100);
    const verdictLine =
      an.label === 'Not classified'
        ? '- **Verdict**: none issued (descriptive stylometry only; thresholds are not calibrated)'
        : `- **Verdict**: ${an.label} (uncalibrated)`;
    const markdown = `# Kashef Analysis Summary
- **Source**: ${result.source || selectedFileName || 'Document'}
- **Word Count**: ${result.wordCount || 'N/A'} words
${verdictLine}
- **Heuristic score band**: ${low} – ${high} (0 = human-like signals, 100 = machine-like signals; not a probability)
- **Signal agreement**: ${Math.round(an.confidence * 100)}%
- **Engine**: ${an.engineId || 'engine-a-statistical'}${result.warning ? `\n- **Warning**: ${result.warning}` : ''}

## Key Evidence Signals:
${an.evidence.map((sig) => `- **${sig.name.replace(/_/g, ' ')}**: ${sig.value} (${sig.direction.toUpperCase()}) — ${sig.reason}`).join('\n')}

---
*Disclaimer: Reference aid only. Kashef's measurements are not calibrated detectors and must never be the sole basis for academic or disciplinary decisions.*`;

    navigator.clipboard.writeText(markdown);
    setSummaryCopied(true);
    setTimeout(() => setSummaryCopied(false), 2500);
  };

  // Copy individual paragraph text
  const handleCopyParagraph = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedParagraphIdx(idx);
    setTimeout(() => setCopiedParagraphIdx(null), 2000);
  };

  const analysis = result?.analysis;
  const hasVerdict = analysis ? DECISIVE_LABELS.includes(analysis.label) : false;
  const paragraphsHaveVerdicts = analysis?.paragraphs.some((p) => DECISIVE_LABELS.includes(p.label)) ?? false;

  // Filtered paragraphs
  const filteredParagraphs = useMemo(() => {
    if (!analysis?.paragraphs) return [];
    if (paragraphFilter === 'all') return analysis.paragraphs;
    if (paragraphFilter === 'ai') return analysis.paragraphs.filter((p) => p.label === 'Likely AI-assisted');
    if (paragraphFilter === 'mixed') return analysis.paragraphs.filter((p) => p.label === 'Mixed / uncertain');
    if (paragraphFilter === 'human') return analysis.paragraphs.filter((p) => p.label === 'Likely human');
    return analysis.paragraphs;
  }, [analysis, paragraphFilter]);

  return (
    <div className="w-full space-y-6">
      {/* Live Region for Screen Readers */}
      <div id="analysis-status-region" role="status" aria-live="polite" className="visually-hidden">
        {isLoading ? 'Analyzing document…' : errorMessage ? `Error: ${errorMessage}` : result ? 'Analysis complete' : ''}
      </div>

      {/* Input Selection Tabs */}
      {!result && (
        <div
          role="tablist"
          aria-label="Document input sources"
          className="flex flex-row border border-[var(--color-border)] rounded-2xl overflow-hidden bg-[var(--color-bg)] p-1.5 shadow-xs"
        >
          {TABS.map(({ id, label, hint, Icon }) => (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={activeTab === id}
              aria-controls={`tabpanel-${id}`}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => selectTab(id)}
              onKeyDown={handleTabKeyDown}
              className={`flex-1 flex items-center justify-center gap-2 py-3 px-3 sm:px-5 min-h-[46px] text-sm font-semibold rounded-xl transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
                activeTab === id
                  ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm border border-[var(--color-border)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
              <span className="hidden md:inline text-xs font-normal px-1.5 py-0.5 rounded bg-[var(--color-bg)] text-[var(--color-text-muted)]">
                {hint}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 text-sm flex items-start gap-3 animate-in fade-in">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
          <div className="flex-1">
            <p className="font-semibold text-sm">Analysis Request Notice</p>
            <p className="text-sm mt-0.5 opacity-90 leading-relaxed">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error"
            className="text-xs font-semibold px-2 py-1 rounded hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="card p-8 sm:p-10 text-center space-y-4 animate-in fade-in duration-200">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center shadow-inner">
            <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-bold text-[var(--color-text)]">Analyzing document…</h3>
            <p className="text-sm text-[var(--color-text-muted)]">
              Text is processed in memory and is not stored by Kashef.
            </p>
          </div>
        </div>
      )}

      {/* Input Form Panels */}
      {!result && !isLoading && (
        <div className="card">
          {/* TAB 1: FILE UPLOAD */}
          {activeTab === 'upload' && (
            <div
              role="tabpanel"
              id="tabpanel-upload"
              aria-labelledby="tab-upload"
              className="space-y-4"
            >
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center transition-all bg-[var(--color-bg)]/40 ${
                  isDragging
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/20 scale-[0.99]'
                    : 'border-[var(--color-border)] hover:border-[var(--color-primary)]'
                }`}
              >
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-4 shadow-xs">
                  <UploadCloud className="w-7 h-7" aria-hidden="true" />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] mb-1">
                  Drag and drop your manuscript file here, or browse
                </h3>
                <p className="text-xs text-[var(--color-text-muted)] mb-5 max-w-md mx-auto leading-relaxed">
                  Accepts Microsoft Word (<strong>.docx</strong>) and Adobe PDF (<strong>.pdf</strong>) up to 10 MB. Files are processed in memory and not stored by Kashef.
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <input
                    ref={fileInputRef}
                    id="file-upload-input"
                    type="file"
                    accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={onFileInputChange}
                    className="visually-hidden peer"
                  />
                  <label
                    htmlFor="file-upload-input"
                    className="inline-flex items-center justify-center px-6 py-2.5 min-h-[44px] rounded-xl bg-[#1a5c8a] dark:bg-[#4da8da] text-white dark:text-[#0f1720] text-sm font-bold shadow-md shadow-[#1a5c8a]/20 cursor-pointer hover:opacity-95 transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-[var(--color-primary)] peer-focus-visible:ring-offset-[var(--color-surface)]"
                  >
                    Choose Document File
                  </label>
                </div>

                <div className="flex items-center justify-center gap-3 mt-6 text-xs text-[var(--color-text-muted)]">
                  <span className="px-2 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] font-medium">DOCX (Mammoth)</span>
                  <span className="px-2 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] font-medium">PDF (Text Layer)</span>
                  <span className="px-2 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] font-medium">Max 10 MB</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] leading-relaxed">
                <Info className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Document Requirements:</strong> A minimum of 250 words is required for reliable statistical stylometry. PDF documents must feature an extractable text layer (scanned images require prior OCR).
                </span>
              </div>
            </div>
          )}

          {/* TAB 2: ARTICLE URL */}
          {activeTab === 'url' && (
            <form
              onSubmit={handleUrlSubmit}
              role="tabpanel"
              id="tabpanel-url"
              aria-labelledby="tab-url"
              className="space-y-4"
            >
              <div>
                <label htmlFor="url-input" className="block text-xs font-bold text-[var(--color-text)] mb-2">
                  Link to a web page, PDF or Word document
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Globe className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="url-input"
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://en.wikipedia.org/wiki/Gestational_diabetes"
                      required
                      className="w-full bg-[var(--color-bg)] focus:bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl pl-10 pr-3.5 py-2.5 min-h-[44px] text-sm text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-border-focus)] transition-colors"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!urlInput.trim()}
                    className="inline-flex items-center justify-center px-6 py-2.5 min-h-[44px] rounded-xl bg-[#1a5c8a] dark:bg-[#4da8da] text-white dark:text-[#0f1720] text-xs font-bold shadow-md shadow-[#1a5c8a]/20 hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer shrink-0"
                  >
                    Analyze URL
                  </button>
                </div>
              </div>

              {/* Sample Quick URLs */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-[var(--color-text-muted)]">Try sample:</span>
                <button
                  type="button"
                  onClick={() => handleLoadSampleUrl('https://en.wikipedia.org/wiki/Gestational_diabetes')}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--color-bg)] hover:bg-[var(--color-primary-light)] hover:text-[var(--color-primary)] border border-[var(--color-border)] transition-colors cursor-pointer"
                >
                  Wikipedia: Gestational Diabetes
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadSampleUrl('https://en.wikipedia.org/wiki/Preeclampsia')}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--color-bg)] hover:bg-[var(--color-primary-light)] hover:text-[var(--color-primary)] border border-[var(--color-border)] transition-colors cursor-pointer"
                >
                  Wikipedia: Preeclampsia
                </button>
              </div>

              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Safe fetching:</strong> private and internal addresses are blocked, DNS answers are pinned, and fetches are limited to 3 redirects, 8 seconds in total and 10 MB.
                </span>
              </div>
            </form>
          )}

          {/* TAB 3: PASTED DIRECT TEXT */}
          {activeTab === 'paste' && (
            <form
              onSubmit={handlePasteSubmit}
              role="tabpanel"
              id="tabpanel-paste"
              aria-labelledby="tab-paste"
              className="space-y-4"
            >
              <div>
                <div className="flex justify-between items-center mb-2 flex-wrap gap-2">
                  <label htmlFor="paste-textarea" className="block text-xs font-bold text-[var(--color-text)]">
                    Direct Clinical / Manuscript Text
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleLoadSampleText}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Load Sample Abstract (270 words)</span>
                    </button>
                  </div>
                </div>

                <textarea
                  id="paste-textarea"
                  rows={9}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste the text to analyze here (minimum 250 words)…"
                  className="w-full bg-[var(--color-bg)] focus:bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-3.5 text-sm text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-border-focus)] transition-colors resize-y leading-relaxed font-sans"
                />

                {/* Live Word Count & Progress Indicator */}
                <div className="mt-2.5 space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${textWordCount >= 250 ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--color-text)]'}`}>
                        {textWordCount} words
                      </span>
                      <span className="text-[var(--color-text-muted)]">• {textCharCount} chars</span>
                    </div>

                    <div className="text-xs font-semibold">
                      {textWordCount >= 250 ? (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Minimum met
                        </span>
                      ) : (
                        <span className="text-[var(--color-text-muted)]">
                          {250 - textWordCount} more words needed
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Micro Progress Bar */}
                  <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        textWordCount >= 250
                          ? 'bg-emerald-500'
                          : 'bg-[var(--color-primary)]'
                      }`}
                      style={{ width: `${wordCountProgress}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => setPastedText('')}
                  disabled={!pastedText}
                  className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Clear text
                </button>
                <button
                  type="submit"
                  disabled={textWordCount < 250}
                  className="inline-flex items-center justify-center px-6 py-2.5 min-h-[44px] rounded-xl bg-[#1a5c8a] dark:bg-[#4da8da] text-white dark:text-[#0f1720] text-xs font-bold shadow-md shadow-[#1a5c8a]/20 hover:opacity-95 disabled:opacity-50 transition-all cursor-pointer"
                >
                  Analyze Pasted Text
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ANALYSIS RESULT PRESENTATION */}
      {result && analysis && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Top Control Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs">
            <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)] flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--color-text)]">
                <FileCheck2 className="w-4 h-4 text-[var(--color-primary)]" aria-hidden="true" />
                <span className="break-all">{result.source || selectedFileName || 'Analyzed document'}</span>
              </span>
              <span>•</span>
              <span className="font-semibold text-[var(--color-text)]">{result.wordCount} words</span>
              <span>•</span>
              <span
                className="uppercase px-1.5 py-0.5 rounded bg-[var(--color-bg)] border border-[var(--color-border)] font-mono text-xs"
                title="Detected language (ISO 639-3)"
              >
                {result.language || 'und'}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-primary-light)] text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer"
                title="Copy Markdown Summary to clipboard"
              >
                {summaryCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{summaryCopied ? 'Summary Copied' : 'Copy Summary'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadReport('docx')}
                disabled={reportBusy !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-primary-light)] text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer disabled:opacity-60"
                title="Download the report as a Word document"
              >
                {reportBusy === 'docx' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <FileDown className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>Word Report</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadReport('pdf')}
                disabled={reportBusy !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-primary-light)] text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer disabled:opacity-60"
                title="Download the report as a PDF"
              >
                {reportBusy === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <FileDown className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>PDF Report</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-primary-light)] text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer"
                title="Download full JSON assessment report"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON Report</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-primary-light)] text-xs font-semibold text-[var(--color-text)] transition-colors cursor-pointer"
                title="Print or save as PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--color-primary)] text-white dark:text-[#0f1720] hover:opacity-95 text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New Analysis</span>
              </button>
            </div>
          </div>

          {/* Non-English warning (audit P3) */}
          {result.warning && (
            <div
              role="alert"
              className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-sm flex items-start gap-3"
            >
              <Languages className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-bold">Language not supported</p>
                <p className="mt-0.5 leading-relaxed">
                  {result.warning} The measurements below were designed for English and are unreliable for this text.
                </p>
              </div>
            </div>
          )}

          {/* Primary Assessment Card */}
          <div className="card space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-[var(--color-border)]">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-text-muted)] mb-2">
                  {hasVerdict ? 'Authorship estimate (uncalibrated)' : 'Stylometric profile'}
                </p>
                <div className="flex items-center gap-3 flex-wrap">
                  <span
                    className={`inline-flex items-center px-4 py-2 rounded-full text-base font-extrabold border shadow-xs ${TONE_PILL[labelTone(analysis.label)]}`}
                  >
                    {analysis.label === 'Not classified' ? 'No verdict: descriptive only' : analysis.label}
                  </span>
                  <div className="text-sm text-[var(--color-text-muted)] space-x-2">
                    <span title="How far the voting signals point the same way. Not a statistical confidence.">
                      Signal agreement: <strong className="text-[var(--color-text)]">{Math.round(analysis.confidence * 100)}%</strong>
                    </span>
                    <span aria-hidden="true">•</span>
                    <span>
                      Engine: <strong className="text-[var(--color-text)] font-mono text-xs">{analysis.engineId || 'engine-a-statistical'}</strong>
                    </span>
                  </div>
                </div>
                {!hasVerdict && analysis.label === 'Not classified' && (
                  <p className="mt-3 text-sm text-[var(--color-text-muted)] leading-relaxed">
                    Kashef does not label this text as human or AI. Its thresholds have not been calibrated on labelled
                    data, and an independent check found the earlier rules could not tell AI text from human text.
                    The measurements below describe the writing style only.
                  </p>
                )}
              </div>

              <div className="text-left lg:text-right bg-[var(--color-bg)] p-3.5 sm:p-4 rounded-xl border border-[var(--color-border)] self-start lg:self-auto min-w-[200px]">
                <span className="text-xs uppercase font-bold text-[var(--color-text-muted)] block mb-1">
                  Heuristic score band
                </span>
                <span className="text-2xl sm:text-3xl font-black text-[var(--color-text)] tracking-tight font-mono">
                  {Math.round(analysis.score[0] * 100)} – {Math.round(analysis.score[1] * 100)}
                </span>
                <span className="block text-xs text-[var(--color-text-muted)] mt-1">out of 100 · not a probability</span>
              </div>
            </div>

            {/* Score band scale: markers at the 40 / 60 tier boundaries used for verdicts */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold text-[var(--color-text-muted)]">
                <span>0 · human-like signals</span>
                <span>machine-like signals · 100</span>
              </div>
              <div
                className="w-full h-3.5 bg-gray-200 dark:bg-gray-800 rounded-full relative overflow-hidden p-0.5"
                role="img"
                aria-label={`Heuristic score band from ${Math.round(analysis.score[0] * 100)} to ${Math.round(analysis.score[1] * 100)} out of 100`}
              >
                <div className="absolute left-[40%] top-0 bottom-0 w-[1px] bg-black/20 dark:bg-white/20 z-10" />
                <div className="absolute left-[60%] top-0 bottom-0 w-[1px] bg-black/20 dark:bg-white/20 z-10" />
                <div
                  className={`h-full rounded-full transition-all duration-500 shadow-xs ${TONE_BAR[labelTone(analysis.label)]}`}
                  style={{
                    marginLeft: `${Math.round(analysis.score[0] * 100)}%`,
                    width: `${Math.max(4, Math.round((analysis.score[1] - analysis.score[0]) * 100))}%`,
                  }}
                />
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                Summary of the two signals that vote (sentence-length variance and expressive punctuation). A wide band
                means they disagree.
              </p>
            </div>

            {/* Evaluated Proxy Evidence Signals Grid */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                  <span>Measurements ({analysis.evidence.length})</span>
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {analysis.evidence.map((sig, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]/60 hover:bg-[var(--color-bg)] transition-colors space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--color-text)] capitalize">
                        {sig.name.replace(/_/g, ' ')}
                      </span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          sig.direction === 'human'
                            ? 'bg-[var(--color-ai-human-bg)] text-[var(--color-ai-human)] border border-[var(--color-ai-human-border)]'
                            : sig.direction === 'ai'
                            ? 'bg-[var(--color-ai-high-bg)] text-[var(--color-ai-high)] border border-[var(--color-ai-high-border)]'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-700'
                        }`}
                      >
                        {sig.direction === 'human'
                          ? 'Human-aligned'
                          : sig.direction === 'ai'
                          ? 'AI-aligned'
                          : sig.provisionalScore === undefined
                          ? 'Descriptive'
                          : 'Neutral'}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-extrabold font-mono text-[var(--color-text)]">
                        {typeof sig.value === 'number' ? sig.value.toFixed(2) : sig.value}
                      </span>
                    </div>

                    <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
                      {sig.reason}
                    </p>

                    {sig.benchmark && (
                      <div className="text-xs text-[var(--color-text-muted)] pt-2 border-t border-[var(--color-border)]/60 font-mono">
                        {sig.benchmark}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Paragraph Heat-Map Breakdown */}
            {analysis.paragraphs && analysis.paragraphs.length > 0 && (
              <div className="pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
                      Paragraphs ({analysis.paragraphs.length})
                    </h4>
                  </div>

                  {/* Paragraph Filter Tabs & Toggle */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {paragraphsHaveVerdicts && (
                    <div className="flex items-center bg-[var(--color-bg)] p-1 rounded-lg border border-[var(--color-border)] text-xs font-semibold" role="group" aria-label="Filter paragraphs">
                      <button
                        type="button"
                        onClick={() => setParagraphFilter('all')}
                        aria-pressed={paragraphFilter === 'all'}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          paragraphFilter === 'all'
                            ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs font-bold'
                            : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                        }`}
                      >
                        All ({analysis.paragraphs.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setParagraphFilter('ai')}
                        aria-pressed={paragraphFilter === 'ai'}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          paragraphFilter === 'ai'
                            ? 'bg-[var(--color-surface)] text-[var(--color-ai-high)] shadow-xs font-bold'
                            : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                        }`}
                      >
                        Flagged AI ({analysis.paragraphs.filter((p) => p.label === 'Likely AI-assisted').length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setParagraphFilter('mixed')}
                        aria-pressed={paragraphFilter === 'mixed'}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          paragraphFilter === 'mixed'
                            ? 'bg-[var(--color-surface)] text-[var(--color-ai-mixed)] shadow-xs font-bold'
                            : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                        }`}
                      >
                        Mixed ({analysis.paragraphs.filter((p) => p.label === 'Mixed / uncertain').length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setParagraphFilter('human')}
                        aria-pressed={paragraphFilter === 'human'}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          paragraphFilter === 'human'
                            ? 'bg-[var(--color-surface)] text-[var(--color-ai-human)] shadow-xs font-bold'
                            : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                        }`}
                      >
                        Human ({analysis.paragraphs.filter((p) => p.label === 'Likely human').length})
                      </button>
                    </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsParagraphsExpanded(!isParagraphsExpanded)}
                      className="p-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-surface)] text-[var(--color-text-muted)] cursor-pointer"
                      aria-expanded={isParagraphsExpanded}
                      aria-controls="paragraph-list"
                      aria-label={isParagraphsExpanded ? 'Collapse paragraphs' : 'Expand paragraphs'}
                      title={isParagraphsExpanded ? 'Collapse paragraphs' : 'Expand paragraphs'}
                    >
                      {isParagraphsExpanded ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                {/* Paragraph Items */}
                {isParagraphsExpanded && (
                  <div id="paragraph-list" className="space-y-3 max-h-[520px] overflow-y-auto pr-1.5">
                    {filteredParagraphs.length === 0 ? (
                      <p className="text-xs text-[var(--color-text-muted)] py-4 text-center italic">
                        No paragraphs match the selected filter.
                      </p>
                    ) : (
                      filteredParagraphs.map((p, idx) => (
                        <div
                          key={p.index ?? idx}
                          className={`p-4 rounded-xl border text-sm leading-relaxed transition-all ${TONE_CARD[labelTone(p.label)]}`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                            <span className="font-bold text-[var(--color-text)]">
                              Paragraph #{p.index + 1} ({p.wordCount} words)
                            </span>
                            <div className="flex items-center gap-2">
                              {p.label !== 'Insufficient evidence' && (
                                <span className="text-xs font-mono font-bold text-[var(--color-text)]" title="Heuristic score band (not a probability)">
                                  {Math.round(p.score[0] * 100)}–{Math.round(p.score[1] * 100)}
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded-md text-xs font-bold border ${TONE_PILL[labelTone(p.label)]}`}
                              >
                                {p.label === 'Not classified' ? 'Descriptive' : p.label === 'Insufficient evidence' ? 'Too short' : p.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyParagraph(p.text, p.index)}
                                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 text-[var(--color-text-muted)] cursor-pointer"
                                title="Copy paragraph text"
                                aria-label={`Copy paragraph ${p.index + 1}`}
                              >
                                {copiedParagraphIdx === p.index ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                          <p className="text-[var(--color-text)] select-text">
                            {p.text}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Methodology & Limitations Collapsible */}
            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={() => setIsMethodologyOpen(!isMethodologyOpen)}
                aria-expanded={isMethodologyOpen}
                aria-controls="methodology-panel"
                className="w-full flex items-center justify-between p-3.5 rounded-xl bg-[var(--color-bg)] hover:bg-[var(--color-bg)]/80 border border-[var(--color-border)] text-sm font-bold text-[var(--color-text)] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[var(--color-primary)]" />
                  <span>About the method</span>
                </span>
                {isMethodologyOpen ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
              </button>

              {isMethodologyOpen && (
                <div
                  id="methodology-panel"
                  className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] space-y-3 leading-relaxed animate-in fade-in"
                >
                  <p>
                    <strong>Engine A (stylometry):</strong> measures sentence-length variance, expressive punctuation
                    (; : — ( ) ? !), moving-average type-token ratio, the share of once-only words, repeated three-word
                    sequences (trigrams) and function-word density. Only the first two feed the score band; the other
                    four are shown for reference because they did not separate human from AI text in an independent
                    check. Engine A issues no human/AI verdict until it has been calibrated on a labelled benchmark.
                  </p>
                  <p>
                    <strong>Engine B (language model, optional):</strong> when the server has an API key configured, a
                    language model is asked for its opinion on rhetorical patterns and voice. Its verdict is not
                    calibrated either. The text (up to 3,000 words) is sent to that provider, whose own retention terms
                    apply.
                  </p>
                </div>
              )}

              {/* Methodological Boundaries Advisory Box */}
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-amber-900 dark:text-amber-200 text-sm space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Limitations</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-amber-800/90 dark:text-amber-300/90 leading-relaxed pl-1">
                  {analysis.limitations.map((lim, idx) => (
                    <li key={idx}>{lim}</li>
                  ))}
                </ul>
              </div>

              {/* Report downloads at the end of the result */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]">
                <div>
                  <p className="text-sm font-bold text-[var(--color-text)]">Download the full report</p>
                  <p className="text-sm text-[var(--color-text-muted)]">
                    Summary, all measurements, every paragraph and the limitations. Created in your browser.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadReport('docx')}
                    disabled={reportBusy !== null}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#1a5c8a] dark:bg-[#4da8da] text-white dark:text-[#0f1720] text-sm font-bold hover:opacity-95 cursor-pointer disabled:opacity-60"
                  >
                    {reportBusy === 'docx' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <FileDown className="w-4 h-4" aria-hidden="true" />}
                    <span>Word (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadReport('pdf')}
                    disabled={reportBusy !== null}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm font-bold hover:bg-[var(--color-primary-light)] cursor-pointer disabled:opacity-60"
                  >
                    {reportBusy === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <FileDown className="w-4 h-4" aria-hidden="true" />}
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};