'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Moon, Sun, Shield, Sparkles } from 'lucide-react';
import { GithubIcon } from '@/components/GithubIcon';
import { useTheme } from '@/hooks/use-theme';

export const Header: React.FC = () => {
  const { theme, toggle } = useTheme();

  return (
    <header className="header" role="banner">
      <div className="container header-content">
        {/* Left Side: Logo Link with App Icon */}
        <Link 
          href="/" 
          className="logo-link flex items-center gap-2.5 group select-none"
          title="Kashef Home"
          aria-label="Kashef Home, AI text authorship estimation"
        >
          <div className="relative">
            <Image
              src="/app-icon.jpg"
              alt="Kashef Logo"
              width={40}
              height={40}
              className="w-10 h-10 rounded-xl object-cover shadow-sm ring-1 ring-[var(--color-border)] transition-transform group-hover:scale-105"
              priority
            />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-[var(--color-surface)]" title="Active Engine" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-base tracking-tight text-[var(--color-text)]">
                Kashef
              </span>
              <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                v2.3
              </span>
            </div>
            <span className="text-[11px] text-[var(--color-text-muted)] font-medium">
              Authorship Analysis
            </span>
          </div>
        </Link>

        {/* Center: Engine Status Pill */}
        <div className="header-center hidden lg:inline-flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)]" />
          <span>Dual-Engine Stylometry & LLM</span>
          <span className="text-[10px] opacity-75 font-normal">| RAM-Only</span>
        </div>

        {/* Right Side: Quick Links & Theme Toggle */}
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/privacy"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg)] transition-colors border border-transparent hover:border-[var(--color-border)]"
          >
            <Shield className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            <span>Zero-Retention</span>
          </Link>

          <a
            href="https://github.com/roroleaks/kashef"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg)] transition-colors"
            title="GitHub Repository"
          >
            <GithubIcon className="w-3.5 h-3.5" />
            <span>Code</span>
          </a>

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={toggle}
            className="w-9 h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] flex items-center justify-center hover:bg-[var(--color-primary-light)] transition-colors cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
