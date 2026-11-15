import React from 'react';
import Image from 'next/image';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { InputTabs } from '@/components/InputTabs';
import { BarChart2, Layers, Download, ShieldCheck, CheckCircle2 } from 'lucide-react';

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />

      <main className="container my-6 sm:my-8 flex-1">
        {/* Eyebrow & Hero Section with Author Profile on the right */}
        <div className="mb-8 p-6 sm:p-8 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-6 relative overflow-hidden">
          {/* Subtle accent bar at top */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-accent)] to-[var(--color-primary)] opacity-80" />

          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary-light)] text-[var(--color-primary)] text-[11px] font-bold uppercase tracking-[0.14em] mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)] animate-pulse" />
              Linguistic Stylometry & AI Authorship Analysis
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[var(--color-text)]">
              Kashef — Document Origin & Authorship Estimation
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--color-text-muted)] leading-relaxed">
              Multi-signal probabilistic evaluation combining statistical language proxies (sentence burstiness, transition entropy, lexical richness) with server-side LLM semantics and per-paragraph signal breakdowns.
            </p>

            {/* Quick feature tags */}
            <div className="flex flex-wrap items-center gap-2 mt-4 text-[11px] font-medium text-[var(--color-text-muted)]">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-bg)] border border-[var(--color-border)]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Zero-Retention Ephemeral RAM
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-bg)] border border-[var(--color-border)]">
                <BarChart2 className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                6 Stylometric Evidence Signals
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-bg)] border border-[var(--color-border)]">
                <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Paragraph-Level Heatmap
              </span>
            </div>
          </div>

          {/* Dr. Raouf Roshdy Photo Card at the right of the first page */}
          <div className="flex items-center gap-4 shrink-0 bg-[var(--color-bg)] p-4 sm:p-5 rounded-2xl border border-[var(--color-border)] self-start md:self-center shadow-xs">
            <div className="relative">
              <Image
                src="/dr-raouf-roshdy.jpg"
                alt="Dr. Raouf Roshdy"
                width={80}
                height={80}
                className="size-16 sm:size-20 rounded-full object-cover ring-2 ring-[var(--color-primary)]/40 shadow-sm"
              />
              <span className="absolute bottom-0 right-0 p-0.5 rounded-full bg-emerald-500 text-white" title="Verified Creator">
                <CheckCircle2 className="w-3.5 h-3.5 fill-emerald-500 text-white" />
              </span>
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--color-text)] tracking-tight flex items-center gap-1.5">
                Dr. Raouf Roshdy
              </p>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5 font-medium">
                Lead Clinical & AI Researcher
              </p>
              <span className="inline-flex items-center mt-2 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[var(--color-primary-light)] text-[var(--color-primary)] border border-[var(--color-primary)]/20">
                Author & Platform Architect
              </span>
            </div>
          </div>
        </div>

        {/* Input Interface */}
        <section aria-label="Analysis Input" className="mb-10">
          <InputTabs />
        </section>

        {/* Pipeline Architecture Highlights */}
        <section aria-label="System Capabilities" className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
          <div className="card hover:border-[var(--color-primary)]/40 transition-colors">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-3">
              <BarChart2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-1">
              Statistical Language Proxies
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              Computes sentence-length burstiness, Type-Token Ratio, Hapax Legomena, and n-gram repetition purely in local serverless memory.
            </p>
          </div>

          <div className="card hover:border-[var(--color-primary)]/40 transition-colors">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-3">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-1">
              Per-Paragraph Heat-Map
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              Provides granular paragraph-level highlighting with individual proxy scores rather than an opaque or single binary verdict.
            </p>
          </div>

          <div className="card hover:border-[var(--color-primary)]/40 transition-colors">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-3">
              <Download className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mb-1">
              Structured JSON & Report Export
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              Export comprehensive JSON audit logs or copy formatted Markdown summaries with persistent methodological disclaimers.
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
