'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { CalibrationSummary } from '@/lib/detectors/summary';
import { InputPanel, TabType } from './InputPanel';
import { ResultView } from './ResultView';
import { AnalyzeResponse } from './shared';

const CLIENT_TIMEOUT_MS = 45_000;

type Submission = { kind: 'file'; file: File } | { kind: 'url'; url: string } | { kind: 'text'; text: string };

interface Props {
  calibration: CalibrationSummary;
  onHasResultChange?: (hasResult: boolean) => void;
}

/** Turns transport-level failures into plain-language messages. Server messages are already friendly. */
async function readResponse(res: Response): Promise<AnalyzeResponse> {
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  if (!isJson) {
    throw new Error(
      res.status >= 500
        ? 'Kashef’s server had a problem processing this request. Please try again in a moment.'
        : `The server returned an unexpected response (HTTP ${res.status}). Please try again.`
    );
  }
  const data = (await res.json()) as AnalyzeResponse;
  if (!res.ok || !data.success) throw new Error(data.message || 'The analysis could not be completed. Please try again.');
  return data;
}

export function Analyzer({ calibration, onHasResultChange }: Props) {
  const [activeTab, setActiveTab] = useState<TabType>('upload');
  const [pastedText, setPastedText] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [status, setStatus] = useState('');
  const lastSubmission = useRef<Submission | null>(null);
  const controller = useRef<AbortController | null>(null);
  const resultHeading = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => onHasResultChange?.(result !== null), [result, onHasResultChange]);
  useEffect(() => () => controller.current?.abort(), []);

  const submit = async (s: Submission) => {
    lastSubmission.current = s;
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;
    const timer = setTimeout(() => ctrl.abort('timeout'), CLIENT_TIMEOUT_MS);

    setLoading(true);
    setError(null);
    setResult(null);
    setStatus('Analysing…');

    try {
      let body: BodyInit;
      const headers: Record<string, string> = {};
      if (s.kind === 'file') {
        const fd = new FormData();
        fd.append('file', s.file);
        body = fd;
      } else {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(s.kind === 'url' ? { url: s.url } : { text: s.text });
      }
      const res = await fetch('/api/analyze', { method: 'POST', headers, body, signal: ctrl.signal });
      const data = await readResponse(res);
      setResult(data);
      setStatus(`Analysis complete: ${data.analysis?.label}.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => resultHeading.current?.focus(), 50);
    } catch (err: unknown) {
      let msg: string;
      if (ctrl.signal.aborted) {
        msg = ctrl.signal.reason === 'timeout' ? 'This is taking too long. The website or server may be slow; please try again.' : 'Analysis cancelled.';
      } else if (err instanceof TypeError) {
        msg = 'Couldn’t reach Kashef. Check your internet connection and try again.';
      } else {
        msg = err instanceof Error ? err.message : String(err);
      }
      setError(msg);
      setStatus(`Error: ${msg}`);
      setTimeout(() => errorRef.current?.focus(), 50);
    } finally {
      clearTimeout(timer);
      if (controller.current === ctrl) {
        controller.current = null;
        setLoading(false);
      }
    }
  };

  const reset = () => {
    setResult(null);
    setError(null);
    setPastedText('');
    setUrlInput('');
    setStatus('');
  };

  return (
    <div className="w-full space-y-5">
      <div role="status" aria-live="polite" className="visually-hidden">
        {status}
      </div>

      {error && (
        <div
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="no-print p-4 rounded-xl border border-[var(--color-ai-high-border)] bg-[var(--color-ai-high-bg)] text-[var(--color-text)] flex items-start gap-3 focus:outline-none"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[var(--color-ai-high)]" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-bold text-sm">Couldn’t analyse this</p>
            <p className="text-sm mt-0.5 leading-relaxed">{error}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            {lastSubmission.current && !/at least \d+|language other than English|Only Word|10 MB|full web address/.test(error) && (
              <button
                type="button"
                onClick={() => lastSubmission.current && submit(lastSubmission.current)}
                className="text-sm font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] cursor-pointer"
              >
                Try again
              </button>
            )}
            <button type="button" onClick={() => setError(null)} className="text-sm font-semibold px-3 py-1.5 rounded-lg cursor-pointer hover:bg-[var(--color-surface)]">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div className="card p-8 text-center space-y-4 no-print" aria-busy="true">
          <Loader2 className="w-8 h-8 mx-auto animate-spin text-[var(--color-primary)]" aria-hidden="true" />
          <p className="text-base font-bold text-[var(--color-text)]">Analysing…</p>
          <p className="text-sm text-[var(--color-text-muted)]">
            {lastSubmission.current?.kind === 'url' ? 'Fetching the article and measuring its writing patterns.' : 'Measuring writing patterns. This usually takes a few seconds.'}
          </p>
          <button
            type="button"
            onClick={() => controller.current?.abort('cancel')}
            className="text-sm font-semibold px-4 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] cursor-pointer hover:bg-[var(--color-surface)]"
          >
            Cancel
          </button>
        </div>
      )}

      {!loading && !result && (
        <InputPanel
          activeTab={activeTab}
          onTabChange={(t) => {
            setActiveTab(t);
            setError(null);
          }}
          pastedText={pastedText}
          onPastedTextChange={setPastedText}
          urlInput={urlInput}
          onUrlChange={setUrlInput}
          onSubmitFile={(file) => submit({ kind: 'file', file })}
          onSubmitUrl={(url) => submit({ kind: 'url', url })}
          onSubmitText={(text) => submit({ kind: 'text', text })}
          onValidationError={(m) => setError(m)}
        />
      )}

      {result?.analysis && (
        <div ref={resultHeading} tabIndex={-1} className="focus:outline-none" aria-label="Analysis result">
          <ResultView result={result} calibration={calibration} onReset={reset} />
        </div>
      )}
    </div>
  );
}
