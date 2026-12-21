import React from 'react';
import Image from 'next/image';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { InputTabs } from '@/components/InputTabs';
import { AppQrCode } from '@/components/AppQrCode';
import { BarChart2, Layers, Download, ShieldCheck } from 'lucide-react';

function AuthorCard({ className = '' }: { className?: string }) {
  return (
    <div className={`items-center gap-4 shrink-0 bg-[var(--color-bg)] p-4 sm:p-5 rounded-2xl border border-[var(--color-border)] shadow-xs ${className}`}>
      <Image
        src="/dr-raouf-roshdy.jpg"
        alt="Dr. Raouf Roshdy"
        width={80}
        height={80}
        className="size-16 sm:size-20 rounded-full object-cover ring-2 ring-[var(--color-primary)]/40 shadow-sm"
      />
      <div>
        <p className="text-sm font-bold text-[var(--color-text)] tracking-tight">Dr. Raouf Roshdy</p>
        <p className="text-sm text-[var(--color-text-muted)] mt-0.5">Lead Clinical & AI Researcher</p>
        <span className="inline-flex items-center mt-2 text-xs font-semibold px-2 py-0.5 rounded-md bg-[var(--color-primary-light)] text-[var(--color-primary)] border border-[var(--color-primary)]/20">
          Author & Platform Architect
        </span>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />

      <main className="container my-6 sm:my-8 flex-1">
        {/* Eyebrow & Hero Section with Author Profile on the right */}
        <div className="mb-6 sm:mb-8 p-5 sm:p-8 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-6 relative overflow-hidden">
          {/* Subtle accent bar at top */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-accent)] to-[var(--color-primary)] opacity-80" />

          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)] text-xs font-bold uppercase tracking-[0.14em] mb-3">
              Writing-style analysis
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[var(--color-text)]">
              Kashef — Stylometric Document Analysis
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--color-text-muted)] leading-relaxed">
              Measures sentence rhythm, punctuation, vocabulary and repetition in a document, with a per-paragraph breakdown. Kashef does not yet label text as human- or AI-written: its thresholds are still being calibrated, so it describes style rather than guessing authorship.
            </p>

            {/* Quick feature tags */}
            <div className="hidden sm:flex flex-wrap items-center gap-2 mt-4 text-xs font-medium text-[var(--color-text-muted)]">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-bg)] border border-[var(--color-border)]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Nothing stored by Kashef
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-bg)] border border-[var(--color-border)]">
                <BarChart2 className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                6 style measurements
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-bg)] border border-[var(--color-border)]">
                <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Paragraph breakdown
              </span>
            </div>
          </div>

          {/* Author card: beside the hero on desktop; below the input on mobile so the input comes first */}
          <div className="hidden md:flex flex-col gap-3 self-center shrink-0">
            <AuthorCard className="flex" />
            <AppQrCode className="flex" />
          </div>
        </div>

        {/* Input Interface */}
        <section aria-label="Analysis Input" className="mb-10">
          <InputTabs />
        </section>

        <AuthorCard className="flex md:hidden mb-10" />

        {/* Pipeline Architecture Highlights */}
        <section aria-label="System Capabilities" className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
          <div className="card hover:border-[var(--color-primary)]/40 transition-colors">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-3">
              <BarChart2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-1">
              Style measurements
            </h3>
            <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
              Sentence-length variance, expressive punctuation, type-token ratio, once-only words, repeated trigrams and function-word density, computed in memory on the server.
            </p>
          </div>

          <div className="card hover:border-[var(--color-primary)]/40 transition-colors">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-3">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-1">
              Per-paragraph breakdown
            </h3>
            <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
              Each paragraph of 25 words or more gets its own measurements, so you can see where the style changes.
            </p>
          </div>

          <div className="card hover:border-[var(--color-primary)]/40 transition-colors">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-3">
              <Download className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-1">
              JSON and Markdown export
            </h3>
            <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
              Download the full result as JSON or copy a Markdown summary that keeps the limitations attached.
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
