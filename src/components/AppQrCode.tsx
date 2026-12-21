import React from 'react';
import QRCode from 'qrcode';

/** Public address of the app. Override with NEXT_PUBLIC_APP_URL (e.g. a custom domain). */
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://kashef-psi.vercel.app';

/**
 * QR code linking to the app, rendered as inline SVG on the server at build time:
 * no client JavaScript and no third-party QR service.
 */
export async function AppQrCode({ className = '' }: { className?: string }) {
  const svg = await QRCode.toString(APP_URL, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    color: { dark: '#1a5c8a', light: '#ffffff' },
  });
  const label = APP_URL.replace(/^https?:\/\//, '');

  return (
    <figure
      className={`items-center gap-3 shrink-0 bg-[var(--color-bg)] p-4 rounded-2xl border border-[var(--color-border)] shadow-xs ${className}`}
    >
      {/* White background keeps the code scannable in dark mode. */}
      <div
        role="img"
        aria-label={`QR code linking to ${label}`}
        className="size-24 rounded-lg bg-white p-1 [&>svg]:w-full [&>svg]:h-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <figcaption className="text-sm leading-snug">
        <span className="block font-bold text-[var(--color-text)]">Open on your phone</span>
        <span className="block text-[var(--color-text-muted)]">Scan to use Kashef</span>
        <a href={APP_URL} className="block mt-1 text-xs font-medium text-[var(--color-primary)] hover:underline break-all">
          {label}
        </a>
      </figcaption>
    </figure>
  );
}
