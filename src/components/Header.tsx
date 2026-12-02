'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Moon, Sun, BookOpen, Shield } from 'lucide-react';
import { GithubIcon } from '@/components/GithubIcon';
import { useTheme } from '@/hooks/use-theme';

const navLink =
  'inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-sm font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg)] transition-colors';

export const Header: React.FC = () => {
  const { theme, toggle } = useTheme();

  return (
    <header className="header no-print">
      <div className="container header-content">
        <Link href="/" className="flex items-center gap-2.5 group" aria-label="Kashef home">
          <Image src="/icon.svg" alt="" width={40} height={40} unoptimized priority className="w-10 h-10 rounded-xl" />
          <span className="flex flex-col leading-tight">
            <span className="font-bold text-lg tracking-tight text-[var(--color-text)]">Kashef</span>
            <span className="text-xs text-[var(--color-text-muted)] font-medium">AI text detector</span>
          </span>
        </Link>

        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <Link href="/method" className={navLink}>
            <BookOpen className="w-4 h-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span className="hidden sm:inline">How it works</span>
            <span className="sm:hidden">Method</span>
          </Link>
          <Link href="/privacy" className={`${navLink} hidden sm:inline-flex`}>
            <Shield className="w-4 h-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>Privacy</span>
          </Link>
          <a href="https://github.com/roroleaks/kashef" target="_blank" rel="noopener noreferrer" className={`${navLink} hidden md:inline-flex`}>
            <GithubIcon className="w-4 h-4" />
            <span>Source</span>
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
          <button
            type="button"
            onClick={toggle}
            className="w-10 h-10 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] flex items-center justify-center hover:bg-[var(--color-primary-light)] transition-colors cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
          </button>
        </nav>
      </div>
    </header>
  );
};
