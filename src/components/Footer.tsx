import React from 'react';
import Link from 'next/link';

export const Footer: React.FC = () => {
  return (
    <footer className="footer">
      <div className="container space-y-2">
        <p className="text-sm text-[var(--color-text-muted)] max-w-3xl mx-auto leading-relaxed">
          Kashef gives a statistical estimate, not proof. Never use it as the only basis for academic, disciplinary or employment decisions.
        </p>
        <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm no-print">
          <Link href="/method" className="inline-block py-1 font-medium">
            How it works
          </Link>
          <Link href="/privacy" className="inline-block py-1 font-medium">
            Privacy
          </Link>
          <a href="https://github.com/roroleaks/kashef" target="_blank" rel="noopener noreferrer" className="inline-block py-1 font-medium">
            Source code<span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        </p>
        <p className="credit text-sm">Created by Dr. Raouf Roshdy</p>
      </div>
    </footer>
  );
};
