import { NextRequest } from 'next/server';
import { z } from 'zod';
import { extractFromDocx } from '@/lib/extractors/docx';
import { extractFromPdf } from '@/lib/extractors/pdf';
import { extractFromUrl } from '@/lib/extractors/url';
import { MAX_FILE_SIZE_BYTES } from '@/lib/extractors/utils';
import { MAX_JSON_BODY_BYTES, MAX_MULTIPART_BODY_BYTES, parseMultipart, readBodyWithLimit } from './http';

export type SourceKind = 'text' | 'file' | 'url';

export interface ExtractedInput {
  text: string;
  source: string; // human-readable label, e.g. "Pasted text", "report.pdf", "https://…"
  sourceKind: SourceKind;
}

export interface InputError {
  status: number;
  error: string;
  message: string;
}

// `.strict()` rejects unknown keys such as the removed client-side `engine` override (audit S3/S8)
const PayloadSchema = z
  .object({
    text: z.string().optional(),
    url: z.string().optional(),
  })
  .strict();

/**
 * Reads the request (JSON `{ text }` / `{ url }`, or multipart `file`) with streaming size limits and
 * returns the extracted text. Throws extractor errors (mapped by the caller via mapError).
 */
export async function readInput(
  req: NextRequest,
  options: { allowText: boolean }
): Promise<ExtractedInput | InputError> {
  const contentType = req.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    const raw = await readBodyWithLimit(req, MAX_JSON_BODY_BYTES);
    let body: unknown;
    try {
      body = JSON.parse(raw.toString('utf-8'));
    } catch {
      return { status: 400, error: 'INVALID_REQUEST', message: 'The request body is not valid JSON.' };
    }
    const parsed = PayloadSchema.safeParse(body);
    if (!parsed.success) {
      return {
        status: 400,
        error: 'INVALID_REQUEST',
        message: options.allowText
          ? 'JSON body must contain only a "text" or a "url" string.'
          : 'JSON body must contain only a "url" string.',
      };
    }
    if (parsed.data.url) {
      return { text: await extractFromUrl(parsed.data.url), source: parsed.data.url, sourceKind: 'url' };
    }
    if (options.allowText && parsed.data.text) {
      return { text: parsed.data.text, source: 'Pasted text', sourceKind: 'text' };
    }
    return {
      status: 400,
      error: 'EMPTY_PAYLOAD',
      message: options.allowText ? 'Provide either "url" or "text".' : 'Provide a "url".',
    };
  }

  if (contentType.includes('multipart/form-data')) {
    const raw = await readBodyWithLimit(req, MAX_MULTIPART_BODY_BYTES);
    const formData = await parseMultipart(raw, contentType);
    if (!formData) {
      return { status: 400, error: 'INVALID_REQUEST', message: 'Malformed multipart form data.' };
    }
    const file = formData.get('file');
    if (!file || !(file instanceof File)) {
      return { status: 400, error: 'NO_FILE', message: 'No file found in the "file" form field.' };
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        status: 413,
        error: 'FILE_TOO_LARGE',
        message: `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 10 MB limit.`,
      };
    }
    const name = file.name.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());
    if (name.endsWith('.docx') || file.type.includes('wordprocessingml')) {
      return { text: await extractFromDocx(buffer), source: file.name, sourceKind: 'file' };
    }
    if (name.endsWith('.pdf') || file.type.includes('pdf')) {
      return { text: await extractFromPdf(buffer), source: file.name, sourceKind: 'file' };
    }
    return {
      status: 400,
      error: 'UNSUPPORTED_FORMAT',
      message: 'Unsupported document format. Only .docx and .pdf files are accepted.',
    };
  }

  return {
    status: 415,
    error: 'UNSUPPORTED_MEDIA_TYPE',
    message: 'Content-Type must be multipart/form-data or application/json.',
  };
}

export function isInputError(x: ExtractedInput | InputError): x is InputError {
  return 'status' in x;
}
