import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';

export const metadata: Metadata = {
  title: 'Privacy — Kashef',
  description: 'What happens to the documents and text you analyse with Kashef.',
};

export default function PrivacyPage() {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main id="main" className="flex-1 container py-8 w-full max-w-3xl">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-primary)] hover:underline mb-5">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to Kashef
        </Link>

        <article className="card space-y-6 text-[15px] leading-relaxed text-[var(--color-text)]">
          <header>
            <h1 className="text-2xl font-extrabold tracking-tight">Privacy</h1>
            <p className="mt-2 text-[var(--color-text-muted)]">In short: what you analyse is processed in memory and then discarded. Kashef has no database, no accounts and no analytics.</p>
          </header>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">Your documents and text</h2>
            <p>
              Uploaded files (.docx, .pdf), text you paste and articles fetched from a URL are processed in the server’s memory only. Kashef does not write them to disk, store them in a database, or include them in its logs. Once the result has been sent to your browser, the server keeps nothing.
            </p>
            <p>The result you see, including the downloadable JSON report, stays in your browser. The JSON report contains the text you analysed.</p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">How the analysis runs</h2>
            <p>
              By default, all analysis happens inside Kashef’s own server code. Your text is not sent to any AI company or other third party.
            </p>
            <p>
              The server operator can optionally enable an “LLM second opinion” by configuring a Google Gemini or OpenAI-compatible API key. When that is enabled, up to the first 24,000 characters of the text are also sent to that provider. How long the provider keeps it, and whether it may be used for training, then depends on the provider’s terms for that account. Results produced this way say “Includes an LLM second opinion”.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">Technical data</h2>
            <p>
              To limit abuse, Kashef keeps your IP address in memory for up to one minute to count requests (20 per minute). The hosting provider (Vercel) records standard request logs — such as IP address, time and page requested — but not the content you submit.
            </p>
            <p>Your light/dark theme choice is saved in your browser’s local storage. Kashef sets no cookies.</p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">Web addresses you submit</h2>
            <p>
              When you analyse a URL, Kashef’s server fetches that page. It refuses addresses that point at private or internal networks, follows at most 3 redirects, and gives up after 8 seconds or 10 MB.
            </p>
          </section>
        </article>
      </main>
      <Footer />
    </div>
  );
}
