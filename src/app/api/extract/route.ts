import { NextRequest, NextResponse } from 'next/server';
import { validateExtractedText } from '@/lib/extractors/utils';
import { applyRateLimit, errorResponse, parseInput } from '@/lib/api/request';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Text extraction only (no detection). Public API for clients that want to preview
 * the text Kashef would analyse from a .docx, .pdf or URL.
 */
export async function POST(req: NextRequest) {
  let headers: Record<string, string> = {};
  try {
    headers = applyRateLimit(req);
    const { text, source } = await parseInput(req, { allowText: false });

    const validation = validateExtractedText(text);
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.code, message: validation.message, wordCount: validation.wordCount, language: validation.language },
        { status: 422, headers }
      );
    }

    return NextResponse.json(
      {
        success: true,
        source,
        text,
        wordCount: validation.wordCount,
        language: validation.language,
        isEnglish: validation.isEnglish,
        warning: validation.message,
      },
      { status: 200, headers }
    );
  } catch (err: unknown) {
    return errorResponse(err, headers);
  }
}
