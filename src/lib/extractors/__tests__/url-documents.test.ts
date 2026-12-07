import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

// Let the extractor reach a local test server: the real SSRF guard (tested elsewhere) blocks loopback.
vi.mock('../ssrf', () => ({
  validateUrlForSSRF: async (u: string) => ({ url: new URL(u), pinnedIp: '127.0.0.1', family: 4 }),
}));

import { extractFromUrl } from '../url';
import { countWords } from '../utils';

const pdf = fs.readFileSync(path.resolve('test/fixtures/sample_long.pdf'));
const docx = fs.readFileSync(path.resolve('test/fixtures/sample_long.docx'));

let server: http.Server;
let base = '';

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const routes: Record<string, [string, Buffer | string]> = {
      '/paper.pdf': ['application/pdf', pdf],
      '/download?id=1': ['application/octet-stream', pdf], // mislabelled PDF, no extension
      '/report.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', docx],
      '/file.docx': ['application/octet-stream', docx],
      '/notes.txt': ['text/plain; charset=utf-8', 'Plain text line one.\n\nPlain text line two.'],
      '/image.png': ['image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47])],
    };
    const r = routes[req.url || ''];
    if (!r) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': r[0] }).end(r[1]);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(() => server.close());

describe('URL ingestion of PDF and Word documents', () => {
  it('extracts text from a URL that returns a PDF', async () => {
    const text = await extractFromUrl(`${base}/paper.pdf`);
    expect(countWords(text)).toBeGreaterThan(200);
  });

  it('detects a PDF served as application/octet-stream from its magic bytes', async () => {
    const text = await extractFromUrl(`${base}/download?id=1`);
    expect(countWords(text)).toBeGreaterThan(200);
  });

  it('extracts text from a URL that returns a .docx (typed or octet-stream)', async () => {
    expect(countWords(await extractFromUrl(`${base}/report.docx`))).toBeGreaterThan(200);
    expect(countWords(await extractFromUrl(`${base}/file.docx`))).toBeGreaterThan(200);
  });

  it('returns plain text files as-is', async () => {
    expect(await extractFromUrl(`${base}/notes.txt`)).toBe('Plain text line one.\n\nPlain text line two.');
  });

  it('still rejects other binary types', async () => {
    await expect(extractFromUrl(`${base}/image.png`)).rejects.toThrow('UNSUPPORTED_CONTENT_TYPE');
  });
});
