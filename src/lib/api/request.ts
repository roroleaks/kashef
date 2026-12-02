import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { extractFromDocx } from '@/lib/extractors/docx';
import { extractFromPdf } from '@/lib/extractors/pdf';
import { extractFromUrl } from '@/lib/extractors/url';
import { MAX_FILE_SIZE_BYTES, countWords } from '@/lib/extractors/utils';
import { extractRateLimiter, getClientIp } from '@/lib/rate-limiter';

/** JSON bodies (pasted text or URL) are capped at 2 MB. */
export const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;
/** Multipart bodies carry a file of up to 10 MB plus form overhead. */
export const MAX_MULTIPART_BODY_BYTES = MAX_FILE_SIZE_BYTES + 256 * 1024;
/** Upper bounds on analysed text. Keep CPU time (≈1 s at the limit) and any LLM cost bounded. */
export const MAX_ANALYSIS_WORDS = 50_000;
/** Safety cap on raw characters, checked before counting words (guards pathological input). */
export const MAX_ANALYSIS_CHARS = 600_000;

/** Engine identifiers accepted from clients. */
export const ENGINE_CHOICES = ['statistical', 'engine-a-statistical', 'llm', 'engine-b-llm', 'combined'] as const;

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

const JsonPayloadSchema = z.object({
  text: z.string().optional(),
  url: z.string().optional(),
  engine: z.string().optional(),
});

export interface ParsedInput {
  text: string;
  source: string;
  engine?: string;
}

/**
 * Reads a request body as a stream and aborts once `maxBytes` is exceeded.
 * Unlike a Content-Length check, this also bounds chunked (Transfer-Encoding) uploads.
 */
export async function readBodyWithLimit(req: Request, maxBytes: number): Promise<Buffer> {
  const declared = parseInt(req.headers.get('content-length') || '', 10);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new ApiError('PAYLOAD_TOO_LARGE', 413, tooLargeMessage(maxBytes));
  }
  if (!req.body) return Buffer.alloc(0);

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new ApiError('PAYLOAD_TOO_LARGE', 413, tooLargeMessage(maxBytes));
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function tooLargeMessage(maxBytes: number): string {
  return `The request is too large. The maximum is ${Math.round(maxBytes / (1024 * 1024))} MB.`;
}

/** Applies the per-IP limiter. Returns headers to attach, or throws a 429 ApiError. */
export function applyRateLimit(req: NextRequest): Record<string, string> {
  const result = extractRateLimiter.check(getClientIp(req));
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(result.reset),
  };
  if (!result.success) {
    const err = new ApiError(
      'RATE_LIMIT_EXCEEDED',
      429,
      `Too many requests. Please wait ${result.retryAfter} seconds and try again.`
    );
    (err as ApiError & { headers?: Record<string, string> }).headers = {
      ...headers,
      'Retry-After': String(result.retryAfter || 60),
    };
    throw err;
  }
  return headers;
}

/**
 * Parses a JSON ({text}|{url}) or multipart ({file}) request into plain text.
 * Shared by /api/analyze and /api/extract.
 */
export async function parseInput(req: NextRequest, opts: { allowText: boolean }): Promise<ParsedInput> {
  const contentType = req.headers.get('content-type') || '';
  let engine: string | undefined = req.nextUrl.searchParams.get('engine') || undefined;
  let text = '';
  let source = '';

  if (contentType.includes('application/json')) {
    const raw = await readBodyWithLimit(req, MAX_JSON_BODY_BYTES);
    let json: unknown;
    try {
      json = JSON.parse(raw.toString('utf-8'));
    } catch {
      throw new ApiError('INVALID_REQUEST', 400, 'The request body is not valid JSON.');
    }
    const parsed = JsonPayloadSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiError('INVALID_REQUEST', 400, 'Expected a JSON object with a "text" or "url" string field.');
    }
    if (parsed.data.engine) engine = parsed.data.engine;

    if (parsed.data.url) {
      source = `url:${parsed.data.url}`;
      text = await extractFromUrl(parsed.data.url);
    } else if (parsed.data.text && opts.allowText) {
      source = 'pasted_text';
      text = parsed.data.text;
    } else {
      throw new ApiError(
        'EMPTY_PAYLOAD',
        400,
        opts.allowText ? 'Please provide either "text" or "url" in the request.' : 'Please provide a "url" in the request.'
      );
    }
  } else if (contentType.includes('multipart/form-data')) {
    const raw = await readBodyWithLimit(req, MAX_MULTIPART_BODY_BYTES);
    let formData: FormData;
    try {
      formData = await new Request(req.url, { method: 'POST', headers: { 'content-type': contentType }, body: new Uint8Array(raw) }).formData();
    } catch {
      throw new ApiError('INVALID_REQUEST', 400, 'The uploaded form data is malformed.');
    }
    const file = formData.get('file');
    if (!file || !(file instanceof File)) {
      throw new ApiError('NO_FILE', 400, 'No file was found in the "file" form field.');
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new ApiError('FILE_TOO_LARGE', 413, `The file is ${(file.size / (1024 * 1024)).toFixed(1)} MB; the limit is 10 MB.`);
    }
    source = `file:${file.name}`;
    const nameLower = file.name.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());
    if (nameLower.endsWith('.docx') || file.type.includes('wordprocessingml')) {
      text = await extractFromDocx(buffer);
    } else if (nameLower.endsWith('.pdf') || file.type.includes('pdf')) {
      text = await extractFromPdf(buffer);
    } else {
      throw new ApiError('UNSUPPORTED_FORMAT', 400, 'Only Word (.docx) and PDF (.pdf) files are supported.');
    }
  } else {
    throw new ApiError('UNSUPPORTED_MEDIA_TYPE', 415, 'Send JSON (text or URL) or a multipart file upload.');
  }

  if (engine !== undefined && !(ENGINE_CHOICES as readonly string[]).includes(engine)) {
    throw new ApiError('INVALID_ENGINE', 400, `Unknown engine "${engine}". Use one of: ${ENGINE_CHOICES.join(', ')}.`);
  }

  if (text.length > MAX_ANALYSIS_CHARS || countWords(text) > MAX_ANALYSIS_WORDS) {
    throw new ApiError(
      'TEXT_TOO_LONG',
      413,
      `This document is longer than Kashef can analyse in one request (${MAX_ANALYSIS_WORDS.toLocaleString('en-US')} words). Please split it into parts.`
    );
  }

  return { text, source, engine };
}

/**
 * Maps internal error prefixes thrown by extractors to user-facing messages and HTTP statuses.
 * Raw internal detail is never echoed to clients.
 */
const KNOWN_ERRORS: Array<[prefix: string, code: string, status: number, message: string]> = [
  ['SSRF_BLOCKED', 'SSRF_BLOCKED', 403, 'That address points to a private or internal network and cannot be fetched.'],
  ['INVALID_URL', 'INVALID_URL', 400, 'That does not look like a valid web address.'],
  ['UNSUPPORTED_PROTOCOL', 'INVALID_URL', 400, 'Only http:// and https:// links are supported.'],
  ['DNS_', 'URL_UNREACHABLE', 422, 'The website could not be found. Please check the address.'],
  ['FETCH_FAILED', 'URL_UNREACHABLE', 422, 'The website could not be reached. Please check the address or try again later.'],
  ['HTTP_ERROR', 'URL_UNREACHABLE', 422, 'The website returned an error page instead of an article.'],
  ['TIMEOUT', 'TIMEOUT', 504, 'The website took too long to respond.'],
  ['SIZE_EXCEEDED', 'SIZE_EXCEEDED', 413, 'The web page is larger than the 10 MB limit.'],
  ['REDIRECT_LIMIT_EXCEEDED', 'REDIRECT_LIMIT_EXCEEDED', 422, 'The link redirects too many times.'],
  ['INVALID_REDIRECT', 'URL_UNREACHABLE', 422, 'The website returned an invalid redirect.'],
  ['UNSUPPORTED_CONTENT_TYPE', 'UNSUPPORTED_CONTENT_TYPE', 422, 'That link is not a web page (HTML or plain text).'],
  ['NO_TEXT_FOUND', 'NO_TEXT_FOUND', 422, 'No readable text was found.'],
  ['NO_TEXT_LAYER', 'NO_TEXT_LAYER', 422, 'This PDF has no text layer (it looks like a scanned image). Please run OCR first.'],
  ['PDF_PARSE_ERROR', 'PARSE_ERROR', 422, 'The PDF could not be read. It may be damaged or password-protected.'],
  ['DOCX_PARSE_ERROR', 'PARSE_ERROR', 422, 'The Word document could not be read. It may be damaged.'],
];

export function errorResponse(err: unknown, headers: Record<string, string> = {}): NextResponse {
  if (err instanceof ApiError) {
    const extra = (err as ApiError & { headers?: Record<string, string> }).headers || {};
    return NextResponse.json({ error: err.code, message: err.message }, { status: err.status, headers: { ...headers, ...extra } });
  }
  const raw = err instanceof Error ? err.message : String(err);
  for (const [prefix, code, status, message] of KNOWN_ERRORS) {
    if (raw.startsWith(prefix)) {
      return NextResponse.json({ error: code, message }, { status, headers });
    }
  }
  return NextResponse.json(
    { error: 'ANALYSIS_FAILED', message: 'Something went wrong while analysing this document. Please try again.' },
    { status: 500, headers }
  );
}
