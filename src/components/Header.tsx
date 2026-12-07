'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Moon, Sun, Shield, BarChart2 } from 'lucide-react';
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
          <Image
            src="/icon.svg"
            alt=""
            width={40}
            height={40}
            className="w-10 h-10 rounded-xl shadow-sm transition-transform group-hover:scale-105"
            priority
          />
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-base tracking-tight text-[var(--color-text)]">
                Kashef
              </span>
              <span className="text-xs font-semibold px-1.5 rounded bg-[var(--color-primary-light)] text-[var(--color-primary)]">
                v{process.env.NEXT_PUBLIC_APP_VERSION}
              </span>
            </div>
            <span className="text-xs text-[var(--color-text-muted)] font-medium">
              Writing-style analysis
            </span>
          </div>
        </Link>

        {/* Center: Engine Status Pill */}
        <div className="header-center hidden lg:inline-flex items-center gap-2">
          <BarChart2 className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
          <span>Descriptive stylometry</span>
          <span className="text-xs opacity-75 font-normal">· nothing stored</span>
        </div>

        {/* Right Side: Quick Links & Theme Toggle */}
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/privacy"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg)] transition-colors border border-transparent hover:border-[var(--color-border)]"
          >
            <Shield className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
            <span>Privacy</span>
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
