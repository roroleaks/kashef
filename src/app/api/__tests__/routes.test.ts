import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as analyzePOST } from '../analyze/route';
import { POST as extractPOST } from '../extract/route';
import { extractRateLimiter } from '@/lib/rate-limiter';

const LONG_TEXT = Array(300)
  .fill('The committee reviewed the proposal carefully. Several members raised concerns; others did not.')
  .join(' ');

function jsonRequest(url: string, body: unknown) {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function streamRequest(url: string, totalBytes: number, contentType: string) {
  const chunk = new Uint8Array(64 * 1024).fill(0x61);
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) return controller.close();
      sent += chunk.byteLength;
      controller.enqueue(chunk);
    },
  });
  // No Content-Length: equivalent to Transfer-Encoding: chunked
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: stream,
    // @ts-expect-error Node's fetch needs duplex for streaming bodies
    duplex: 'half',
  });
}

function fileRequest(url: string, name: string, bytes: Uint8Array, type: string) {
  const form = new FormData();
  form.append('file', new File([bytes], name, { type }));
  return new NextRequest(url, { method: 'POST', body: form });
}

describe('API routes (audit S2, S3, S5, S8)', () => {
  beforeEach(() => extractRateLimiter.reset());

  it('analyzes pasted text and returns a descriptive, unclassified result', async () => {
    const res = await analyzePOST(jsonRequest('http://localhost/api/analyze', { text: LONG_TEXT }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.analysis.label).toBe('Not classified');
    expect(body.source).toBe('Pasted text');
    expect(body.sourceKind).toBe('text');
  });

  it('S2: rejects a chunked JSON body over 2 MB while streaming, without Content-Length', async () => {
    const res = await analyzePOST(streamRequest('http://localhost/api/analyze', 3.5 * 1024 * 1024, 'application/json'));
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe('PAYLOAD_TOO_LARGE');
  });

  it('S9: rejects a chunked multipart body over the upload cap', async () => {
    const res = await extractPOST(
      streamRequest('http://localhost/api/extract', 11 * 1024 * 1024, 'multipart/form-data; boundary=x')
    );
    expect(res.status).toBe(413);
  });

  it('S3/S8: clients cannot pick the engine', async () => {
    const viaBody = await analyzePOST(jsonRequest('http://localhost/api/analyze', { text: LONG_TEXT, engine: 'llm' }));
    expect(viaBody.status).toBe(400);
    const viaQuery = await analyzePOST(jsonRequest('http://localhost/api/analyze?engine=bogus', { text: LONG_TEXT }));
    expect(viaQuery.status).toBe(400);
  });

  it('S5: a corrupt PDF returns 422 with a generic message, not a 500 with internals', async () => {
    const res = await analyzePOST(
      fileRequest('http://localhost/api/analyze', 'broken.pdf', new TextEncoder().encode('%PDF-1.7 garbage'), 'application/pdf')
    );
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe('PDF_PARSE_ERROR');
    expect(body.message).not.toMatch(/at |Error:|stack/i);
  });

  it('S5: a .txt renamed to .docx returns 422 without the zip library error', async () => {
    const res = await extractPOST(
      fileRequest('http://localhost/api/extract', 'notes.docx', new TextEncoder().encode('plain text'), '')
    );
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe('DOCX_PARSE_ERROR');
    expect(body.message).not.toMatch(/zip|central directory/i);
  });

  it('S5: a private address is blocked with 403 on both routes', async () => {
    for (const [handler, url] of [
      [analyzePOST, 'http://localhost/api/analyze'],
      [extractPOST, 'http://localhost/api/extract'],
    ] as const) {
      const res = await handler(jsonRequest(url, { url: 'http://127.0.0.1/admin' }));
      expect(res.status).toBe(403);
    }
  });

  it('returns 415 for unsupported content types and 400 for malformed JSON', async () => {
    const plain = new NextRequest('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'hello',
    });
    expect((await analyzePOST(plain)).status).toBe(415);
    const bad = new NextRequest('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not json',
    });
    expect((await analyzePOST(bad)).status).toBe(400);
  });
});
