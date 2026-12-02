'use client';

import React, { useRef, useState, KeyboardEvent } from 'react';
import { UploadCloud, Globe, FileText, Info, Check, Sparkles, User } from 'lucide-react';
import { countWords, MIN_WORDS, SAMPLE_AI_TEXT, SAMPLE_HUMAN_TEXT } from './shared';

export type TabType = 'upload' | 'url' | 'paste';

interface Props {
  activeTab: TabType;
  onTabChange: (t: TabType) => void;
  pastedText: string;
  onPastedTextChange: (t: string) => void;
  urlInput: string;
  onUrlChange: (u: string) => void;
  onSubmitFile: (file: File) => void;
  onSubmitUrl: (url: string) => void;
  onSubmitText: (text: string) => void;
  onValidationError: (msg: string) => void;
}

const TABS: { id: TabType; label: string; hint: string; Icon: typeof UploadCloud }[] = [
  { id: 'upload', label: 'Upload document', hint: '.docx, .pdf', Icon: UploadCloud },
  { id: 'url', label: 'Web article', hint: 'URL', Icon: Globe },
  { id: 'paste', label: 'Paste text', hint: `${MIN_WORDS}+ words`, Icon: FileText },
];

const primaryButton =
  'inline-flex items-center justify-center px-6 py-2.5 min-h-[44px] rounded-xl bg-[var(--color-primary)] text-white dark:text-[#0f1720] text-sm font-bold shadow-md hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-border-focus)]';
const chipButton =
  'inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-semibold bg-[var(--color-bg)] hover:bg-[var(--color-primary-light)] hover:text-[var(--color-primary)] border border-[var(--color-border)] transition-colors cursor-pointer';

export function InputPanel(props: Props) {
  const { activeTab, onTabChange, pastedText, onPastedTextChange, urlInput, onUrlChange } = props;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Record<TabType, HTMLButtonElement | null>>({ upload: null, url: null, paste: null });
  const [isDragging, setIsDragging] = useState(false);

  const words = countWords(pastedText);
  const progress = Math.min(100, Math.round((words / MIN_WORDS) * 100));

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    if (next >= 0) {
      e.preventDefault();
      onTabChange(TABS[next].id);
      tabRefs.current[TABS[next].id]?.focus();
    }
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!name.endsWith('.docx') && !name.endsWith('.pdf')) {
      props.onValidationError('Only Word (.docx) and PDF (.pdf) files are supported.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      props.onValidationError('This file is larger than the 10 MB limit.');
      return;
    }
    props.onSubmitFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const url = urlInput.trim();
    if (!/^https?:\/\/\S+\.\S+/i.test(url)) {
      props.onValidationError('Please enter a full web address starting with http:// or https://');
      return;
    }
    props.onSubmitUrl(url);
  };

  const submitText = (e: React.FormEvent) => {
    e.preventDefault();
    if (words < MIN_WORDS) {
      props.onValidationError(`This text has ${words} ${words === 1 ? 'word' : 'words'}. Kashef needs at least ${MIN_WORDS} for a meaningful estimate.`);
      return;
    }
    props.onSubmitText(pastedText.trim());
  };

  return (
    <div className="space-y-4 no-print">
      <div role="tablist" aria-label="Choose what to analyse" className="flex border border-[var(--color-border)] rounded-2xl bg-[var(--color-bg)] p-1.5 gap-1">
        {TABS.map(({ id, label, hint, Icon }, idx) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={selected}
              aria-controls={`tabpanel-${id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onTabChange(id)}
              onKeyDown={(e) => onTabKey(e, idx)}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-2 sm:px-4 min-h-[44px] text-sm font-semibold rounded-xl transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-border-focus)] ${
                selected
                  ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm border border-[var(--color-border)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
              <span className="hidden md:inline text-xs font-normal px-1.5 py-0.5 rounded bg-[var(--color-bg)] text-[var(--color-text-muted)]">{hint}</span>
            </button>
          );
        })}
      </div>

      <div className="card">
        {/* Upload */}
        <div role="tabpanel" id="tabpanel-upload" aria-labelledby="tab-upload" hidden={activeTab !== 'upload'} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`border-2 border-dashed rounded-2xl p-6 sm:p-10 text-center transition-colors ${
              isDragging ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]' : 'border-[var(--color-border)] hover:border-[var(--color-primary)]'
            }`}
          >
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-3">
              <UploadCloud className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-base font-bold text-[var(--color-text)] mb-1">Drop a document here, or choose a file</p>
            <p className="text-sm text-[var(--color-text-muted)] mb-5 max-w-md mx-auto">
              Word (.docx) or PDF (.pdf), up to 10 MB. Files are read in memory and never stored.
            </p>
            <label htmlFor="file-upload-input" className={primaryButton}>
              Choose file
            </label>
            <input
              ref={fileInputRef}
              id="file-upload-input"
              type="file"
              accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="visually-hidden"
            />
          </div>
          <p className="flex items-start gap-2 text-sm text-[var(--color-text-muted)]">
            <Info className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Needs at least {MIN_WORDS} words of English text. Scanned PDFs without a text layer need OCR first.
            </span>
          </p>
        </div>

        {/* URL */}
        <form role="tabpanel" id="tabpanel-url" aria-labelledby="tab-url" hidden={activeTab !== 'url'} onSubmit={submitUrl} noValidate className="space-y-4">
          <label htmlFor="url-input" className="block text-sm font-bold text-[var(--color-text)]">
            Article web address
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Globe className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="url-input"
                type="url"
                inputMode="url"
                autoComplete="url"
                value={urlInput}
                onChange={(e) => onUrlChange(e.target.value)}
                placeholder="https://example.com/article"
                className="w-full bg-[var(--color-bg)] focus:bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl pl-10 pr-3.5 py-2.5 min-h-[44px] text-sm text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-border-focus)] focus:ring-2 focus:ring-[var(--color-primary)]/20"
              />
            </div>
            <button type="submit" disabled={!urlInput.trim()} className={primaryButton}>
              Analyse article
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--color-text-muted)]">Examples:</span>
            <button type="button" className={chipButton} onClick={() => onUrlChange('https://en.wikipedia.org/wiki/Lighthouse')}>
              Wikipedia: Lighthouse
            </button>
            <button type="button" className={chipButton} onClick={() => onUrlChange('https://en.wikipedia.org/wiki/Bicycle')}>
              Wikipedia: Bicycle
            </button>
          </div>
          <p className="flex items-start gap-2 text-sm text-[var(--color-text-muted)]">
            <Info className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>Kashef fetches the page, keeps only the main article text, and analyses it. Private and internal addresses are blocked.</span>
          </p>
        </form>

        {/* Paste */}
        <form role="tabpanel" id="tabpanel-paste" aria-labelledby="tab-paste" hidden={activeTab !== 'paste'} onSubmit={submitText} className="space-y-3">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <label htmlFor="paste-textarea" className="text-sm font-bold text-[var(--color-text)]">
              Text to analyse
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chipButton} onClick={() => onPastedTextChange(SAMPLE_AI_TEXT)}>
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> AI-written example
              </button>
              <button type="button" className={chipButton} onClick={() => onPastedTextChange(SAMPLE_HUMAN_TEXT)}>
                <User className="w-3.5 h-3.5" aria-hidden="true" /> Human-written example
              </button>
            </div>
          </div>
          <textarea
            id="paste-textarea"
            rows={9}
            value={pastedText}
            onChange={(e) => onPastedTextChange(e.target.value)}
            aria-describedby="word-count-status"
            placeholder={`Paste at least ${MIN_WORDS} words of English text…`}
            className="w-full bg-[var(--color-bg)] focus:bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl p-3.5 text-[15px] text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-border-focus)] focus:ring-2 focus:ring-[var(--color-primary)]/20 resize-y leading-relaxed"
          />
          <div id="word-count-status" className="space-y-1.5">
            <div className="flex justify-between items-center text-sm flex-wrap gap-1">
              <span className={`font-bold ${words >= MIN_WORDS ? 'text-[var(--color-ai-human)]' : 'text-[var(--color-text)]'}`}>
                {words.toLocaleString('en-US')} words <span className="font-normal text-[var(--color-text-muted)]">· {pastedText.length.toLocaleString('en-US')} characters</span>
              </span>
              <span className="text-xs font-semibold">
                {words >= MIN_WORDS ? (
                  <span className="text-[var(--color-ai-human)] inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" /> Long enough
                  </span>
                ) : (
                  <span className="text-[var(--color-text-muted)]">{MIN_WORDS - words} more words needed</span>
                )}
              </span>
            </div>
            <div className="w-full h-1.5 bg-[var(--color-border)] rounded-full overflow-hidden" aria-hidden="true">
              <div className={`h-full transition-all duration-300 ${words >= MIN_WORDS ? 'bg-[var(--color-ai-human)]' : 'bg-[var(--color-primary)]'}`} style={{ width: `${progress}%` }} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 pt-1">
            <button
              type="button"
              onClick={() => onPastedTextChange('')}
              disabled={!pastedText}
              className="text-sm px-2 py-2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] disabled:opacity-40 cursor-pointer"
            >
              Clear
            </button>
            <button type="submit" disabled={words < MIN_WORDS} className={primaryButton}>
              Analyse text
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
