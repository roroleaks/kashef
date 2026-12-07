import React from 'react';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { ArrowLeft, Shield, Lock, Server, Bot } from 'lucide-react';

export default function PrivacyPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-8 w-full">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-primary)] hover:underline transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Kashef</span>
          </Link>
        </div>

        <article className="card p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3 border-b border-[var(--color-border)] pb-4 mb-6">
            <div className="w-10 h-10 rounded-xl bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center">
              <Shield className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="pill border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-muted)] text-xs">
                Privacy
              </span>
              <h1 className="text-xl font-bold text-[var(--color-text)] mt-1">How Kashef handles your text</h1>
            </div>
          </div>

          <div className="space-y-6 text-sm text-[var(--color-text-muted)] leading-relaxed">
            <p className="text-[var(--color-text)]">
              This page states only what Kashef&apos;s own code does. Where a third party (the hosting platform or an AI
              model provider) is involved, their terms apply and Kashef cannot guarantee them.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-6">
              <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
                <div className="w-8 h-8 rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-2">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="font-bold text-[var(--color-text)] text-sm mb-1">Not stored by Kashef</h2>
                <p className="text-sm">
                  Uploaded files, fetched pages and pasted text are processed in memory. Kashef has no database and does
                  not write your text to disk or to its logs.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
                <div className="w-8 h-8 rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-2">
                  <Server className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="font-bold text-[var(--color-text)] text-sm mb-1">Hosting platform</h2>
                <p className="text-sm">
                  Kashef runs on a hosting platform that may keep request metadata (such as IP address, time and URL
                  path) under its own terms.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
                <div className="w-8 h-8 rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center mb-2">
                  <Bot className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="font-bold text-[var(--color-text)] text-sm mb-1">Optional AI provider</h2>
                <p className="text-sm">
                  Only if the operator turns on Engine B, up to 3,000 words of your text are sent to an AI model
                  provider. Whether that provider keeps or trains on it depends on the operator&apos;s account terms.
                </p>
              </div>
            </div>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[var(--color-text)]">1. Storage</h2>
              <p>
                Kashef does not operate a document store, database or cache for submitted content. The analysis result is
                returned to your browser and is not kept on the server. Rate limiting keeps a short-lived, in-memory count
                of requests per IP address (one minute) and nothing else.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[var(--color-text)]">2. Analysis engines</h2>
              <p>
                By default Kashef uses Engine A, which measures writing style entirely on the server with no external
                calls. Engine B is optional and off unless the operator configures an API key for Google Gemini or an
                OpenAI-compatible service. When it is on, the first 3,000 words of your text are sent to that provider.
                Kashef does not set or verify any zero-retention option, so retention and model-training terms are those
                of the operator&apos;s provider account. If you need a guarantee, ask the operator which provider and terms
                are in use, or use a deployment with Engine B switched off.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[var(--color-text)]">3. Fetching URLs</h2>
              <p>
                When you analyze a URL, the server fetches that page. It refuses private, internal and loopback addresses
                (including 127.0.0.1, 10.0.0.0/8, 192.168.0.0/16 and cloud metadata services), pins the checked IP
                address for the connection, and limits each fetch to 3 redirects, 8 seconds and 10 MB.
              </p>
            </section>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
