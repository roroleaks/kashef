'use client';

import React from 'react';

/** Error boundary for unexpected rendering failures: shows a recoverable message instead of a blank page. */
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="container py-16 text-center space-y-4">
      <h1 className="text-2xl font-bold text-[var(--color-text)]">Something went wrong</h1>
      <p className="text-[var(--color-text-muted)]">The page hit an unexpected error. Your text was not stored.</p>
      <button
        type="button"
        onClick={reset}
        className="px-5 py-2.5 rounded-xl bg-[var(--color-primary)] text-white dark:text-[#0f1720] font-bold cursor-pointer"
      >
        Try again
      </button>
    </main>
  );
}
