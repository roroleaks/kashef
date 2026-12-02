'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { BarChart2, Layers, Lock, Target } from 'lucide-react';
import type { CalibrationSummary } from '@/lib/detectors/summary';
import { Analyzer } from '@/components/analyzer/Analyzer';
import { pct } from '@/components/analyzer/shared';

export function HomeView({ calibration }: { calibration: CalibrationSummary }) {
  const [hasResult, setHasResult] = useState(false);

  return (
    <main id="main" className="container my-5 sm:my-8 flex-1 w-full">
      {!hasResult && (
        <section className="no-print mb-6 p-5 sm:p-8 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)] text-xs font-bold uppercase tracking-wider mb-3">
              AI text detector · English
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[var(--color-text)]">
              Was this written by a person or by AI?
            </h1>
            <p className="mt-3 text-[15px] sm:text-base text-[var(--color-text-muted)] leading-relaxed">
              Kashef measures 14 writing patterns and scores them with a model calibrated on public research benchmarks. Every result shows its evidence, its uncertainty, and the tool’s measured error rates.
            </p>
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="inline-flex items-center gap-1.5 text-[var(--color-text)]">
                <Target className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                <span>
                  Caught <strong>{pct(calibration.aiFlagged)}</strong> of AI texts · wrongly flagged <strong>{pct(calibration.humanFlagged)}</strong> of human texts
                </span>
              </span>
              <Link href="/method" className="inline-block py-1.5 font-semibold text-[var(--color-primary)] hover:underline">
                How it’s measured
              </Link>
            </p>
          </div>

          <div className="hidden md:flex items-center gap-4 shrink-0 bg-[var(--color-bg)] p-4 rounded-2xl border border-[var(--color-border)]">
            <Image src="/dr-raouf-roshdy.jpg" alt="Dr. Raouf Roshdy" width={72} height={72} className="size-[72px] rounded-full object-cover ring-2 ring-[var(--color-primary)]/30" />
            <div>
              <p className="text-sm font-bold text-[var(--color-text)]">Dr. Raouf Roshdy</p>
              <p className="text-sm text-[var(--color-text-muted)]">Creator of Kashef</p>
            </div>
          </div>
        </section>
      )}

      {hasResult && <h1 className="visually-hidden">Kashef analysis result</h1>}
      <section aria-label="Analyse text" className="mb-10">
        <Analyzer calibration={calibration} onHasResultChange={setHasResult} />
      </section>

      {!hasResult && (
        <section aria-labelledby="features-heading" className="no-print mb-10">
          <h2 id="features-heading" className="visually-hidden">
            What makes Kashef different
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { Icon: BarChart2, title: 'Measured, not guessed', text: `Calibrated on ${calibration.trainTexts.toLocaleString('en-US')} labelled human and AI texts, and tested on ${calibration.testTexts.toLocaleString('en-US')} it never saw.` },
              { Icon: Layers, title: 'Evidence you can check', text: 'See each writing measure next to typical human and AI values, plus a paragraph-by-paragraph view.' },
              { Icon: Lock, title: 'Nothing stored', text: 'Documents and text are processed in memory and discarded. No account, no database, no tracking.' },
            ].map(({ Icon, title, text }) => (
              <div key={title} className="card">
                <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-3">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="text-base font-bold text-[var(--color-text)] mb-1">{title}</h3>
                <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
