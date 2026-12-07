import { NextRequest, NextResponse } from 'next/server';
import { extractRateLimiter, getClientIp } from '@/lib/rate-limiter';

export const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024; // 2 MB for JSON payloads
// 10 MB file plus room for multipart boundaries and headers
export const MAX_MULTIPART_BODY_BYTES = 10 * 1024 * 1024 + 64 * 1024;

/**
 * Reads the request body while counting bytes, aborting as soon as `maxBytes` is exceeded.
 * Unlike a Content-Length check, this also bounds chunked uploads and lying headers (audit S2/S9).
 */
export async function readBodyWithLimit(req: Request, maxBytes: number): Promise<Buffer> {
  const declared = Number(req.headers.get('content-length') || '0');
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new Error('PAYLOAD_TOO_LARGE');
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
      await reader.cancel().catch(() => undefined);
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** Parses a multipart body that has already been read with a byte limit. */
export async function parseMultipart(body: Buffer, contentType: string): Promise<FormData | null> {
  try {
    return await new Response(new Uint8Array(body), { headers: { 'content-type': contentType } }).formData();
  } catch {
    return null;
  }
}

interface MappedError {
  status: number;
  error: string;
  message: string;
}

/**
 * Error codes raised by the extractors and routes, mapped to HTTP status and a client-safe message.
 * Raw internal messages (stack details, library errors, provider bodies) are never sent to clients.
 */
const ERROR_MAP: Record<string, Omit<MappedError, 'error'>> = {
  PAYLOAD_TOO_LARGE: { status: 413, message: 'The request body is larger than the allowed limit.' },
  SIZE_EXCEEDED: { status: 413, message: 'The web page exceeds the 10 MB size limit.' },
  SSRF_BLOCKED: { status: 403, message: 'This address points to a private or reserved network and cannot be fetched.' },
  INVALID_URL: { status: 400, message: 'The URL is not valid.' },
  UNSUPPORTED_PROTOCOL: { status: 400, message: 'Only http:// and https:// URLs are supported.' },
  REDIRECT_LIMIT_EXCEEDED: { status: 422, message: 'The URL redirected too many times (maximum 3).' },
  INVALID_REDIRECT: { status: 502, message: 'The web server sent an invalid redirect.' },
  DNS_LOOKUP_FAILED: { status: 422, message: 'The host name could not be resolved.' },
  DNS_RESOLUTION_ERROR: { status: 422, message: 'The host name could not be resolved.' },
  TIMEOUT: { status: 504, message: 'The web page took too long to respond.' },
  FETCH_FAILED: { status: 502, message: 'The web page could not be fetched.' },
  NO_RESPONSE: { status: 502, message: 'The web server did not respond.' },
  HTTP_ERROR: { status: 502, message: 'The web server returned an error status.' },
  UNSUPPORTED_CONTENT_TYPE: {
    status: 422,
    message: 'The URL did not return a web page, plain text, PDF or Word document.',
  },
  NO_TEXT_FOUND: { status: 422, message: 'No readable text was found in the document.' },
  NO_TEXT_LAYER: {
    status: 422,
    message: 'This PDF has no text layer (it looks like a scanned image). Run OCR on it first.',
  },
  PDF_PARSE_ERROR: { status: 422, message: 'The PDF file could not be read. It may be corrupt or encrypted.' },
  DOCX_PARSE_ERROR: { status: 422, message: 'The .docx file could not be read. It may be corrupt or not a Word document.' },
};

export function mapError(err: unknown, fallbackCode: string): MappedError {
  const message = err instanceof Error ? err.message : String(err);
  const code = message.match(/^([A-Z_]+)(?::|$)/)?.[1];
  if (code && ERROR_MAP[code]) {
    const mapped = ERROR_MAP[code];
    // HTTP_ERROR carries the upstream status, which is safe and useful to show
    const upstream = code === 'HTTP_ERROR' ? message.match(/status (\d{3})/)?.[1] : undefined;
    return {
      status: mapped.status,
      error: code,
      message: upstream ? `${mapped.message} (HTTP ${upstream})` : mapped.message,
    };
  }
  return { status: 500, error: fallbackCode, message: 'An internal error occurred while processing the request.' };
}

export function errorResponse(mapped: MappedError, headers?: Record<string, string>) {
  return NextResponse.json({ error: mapped.error, message: mapped.message }, { status: mapped.status, headers });
}

/**
 * Applies the per-IP rate limit. Returns either a 429 response or the headers to attach to the reply.
 */
export function applyRateLimit(
  req: NextRequest
): { blocked: NextResponse; headers?: undefined } | { blocked?: undefined; headers: Record<string, string> } {
  const result = extractRateLimiter.check(getClientIp(req));
  const headers = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(result.reset),
  };
  if (!result.success) {
    return {
      blocked: NextResponse.json(
        {
          error: 'RATE_LIMIT_EXCEEDED',
          message: `Rate limit exceeded. Maximum ${result.limit} requests per minute. Try again in ${result.retryAfter} seconds.`,
        },
        { status: 429, headers: { ...headers, 'Retry-After': String(result.retryAfter || 60) } }
      ),
    };
  }
  return { headers };
}
