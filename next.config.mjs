import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));

/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['jsdom', 'mammoth', 'unpdf'],
  // The header shows the real package version instead of a hard-coded one
  env: { NEXT_PUBLIC_APP_VERSION: version },
};

export default nextConfig;
