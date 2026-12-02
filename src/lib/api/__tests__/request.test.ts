import { describe, it, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { readBodyWithLimit, parseInput, errorResponse, ApiError, MAX_ANALYSIS_WORDS } from '../request';
import { getClientIp } from '../../rate-limiter';

/** A request whose body arrives as a stream with no Content-Length (like Transfer-Encoding: chunked). */
function chunkedRequest(totalBytes: number, contentType = 'application/json'): NextRequest {
  const chunk = new Uint8Array(64 * 1024).fill(0x61);
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) return controller.close();
      const n = Math.min(chunk.length, totalBytes - sent);
      controller.enqueue(chunk.subarray(0, n));
      sent += n;
    },
  });
  return new NextRequest('http://localhost/api/analyze', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
    duplex: 'half', // required by undici for streaming request bodies
  });
}

function jsonRequest(body: unknown, url = 'http://localhost/api/analyze'): NextRequest {
  return new NextRequest(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

describe('Request body limits', () => {
  it('rejects a streamed (chunked) body over the limit even without Content-Length', async () => {
    await expect(readBodyWithLimit(chunkedRequest(3 * 1024 * 1024), 2 * 1024 * 1024)).rejects.toMatchObject({
      code: 'PAYLOAD_TOO_LARGE',
      status: 413,
    });
  });

  it('accepts a streamed body under the limit', async () => {
    const buf = await readBodyWithLimit(chunkedRequest(100_000), 2 * 1024 * 1024);
    expect(buf.length).toBe(100_000);
  });

  it('rejects early when Content-Length declares an oversize body', async () => {
    const req = new NextRequest('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(5 * 1024 * 1024) },
      body: '{}',
    });
    await expect(readBodyWithLimit(req, 2 * 1024 * 1024)).rejects.toBeInstanceOf(ApiError);
  });

  it('rejects text over the word cap and accepts text just under it', async () => {
    await expect(parseInput(jsonRequest({ text: 'word '.repeat(MAX_ANALYSIS_WORDS + 1) }), { allowText: true })).rejects.toMatchObject({
      code: 'TEXT_TOO_LONG',
    });
    const ok = await parseInput(jsonRequest({ text: 'word '.repeat(MAX_ANALYSIS_WORDS - 1) }), { allowText: true });
    expect(ok.text.length).toBeGreaterThan(0);
  });
});

describe('Input parsing', () => {
  it('rejects an unknown engine instead of silently ignoring it', async () => {
    await expect(parseInput(jsonRequest({ text: 'hello', engine: 'nope' }), { allowText: true })).rejects.toMatchObject({
      code: 'INVALID_ENGINE',
      status: 400,
    });
  });

  it('accepts the documented engine choices', async () => {
    for (const engine of ['statistical', 'combined', 'llm']) {
      const parsed = await parseInput(jsonRequest({ text: 'hello', engine }), { allowText: true });
      expect(parsed.engine).toBe(engine);
    }
  });

  it('reports invalid JSON clearly', async () => {
    const req = new NextRequest('http://localhost/api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"text": "abc' });
    await expect(parseInput(req, { allowText: true })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
  });

  it('maps internal extractor errors to friendly messages without leaking internals', async () => {
    const res = errorResponse(new Error('DNS_RESOLUTION_ERROR: Failed to resolve host: internal.example'));
    const body = await res.json();
    expect(res.status).toBe(422);
    expect(body.message).not.toContain('internal.example');
    const generic = await errorResponse(new Error('ZodError: [{"path":["score"]}]')).json();
    expect(generic.message).not.toMatch(/Zod|path/);
  });
});

describe('Client IP for rate limiting', () => {
  afterEach(() => {
    delete process.env.KASHEF_CLIENT_IP_HEADER;
    delete process.env.KASHEF_TRUST_PROXY_HEADERS;
  });

  it('ignores client-supplied cf-connecting-ip by default (audit finding K-06)', () => {
    const req = new NextRequest('http://localhost/', { headers: { 'cf-connecting-ip': '198.51.100.7', 'x-real-ip': '203.0.113.9' } });
    expect(getClientIp(req)).toBe('203.0.113.9');
  });

  it('honours an explicitly configured trusted header', () => {
    process.env.KASHEF_CLIENT_IP_HEADER = 'cf-connecting-ip';
    const req = new NextRequest('http://localhost/', { headers: { 'cf-connecting-ip': '198.51.100.7', 'x-real-ip': '203.0.113.9' } });
    expect(getClientIp(req)).toBe('198.51.100.7');
  });
});
