import { NextRequest, NextResponse } from 'next/server';
import { validateExtractedText } from '@/lib/extractors/utils';
import { applyRateLimit, errorResponse, mapError } from '@/lib/api/http';
import { isInputError, readInput } from '@/lib/api/input';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limit = applyRateLimit(req);
  if (limit.blocked) return limit.blocked;
  const headers = limit.headers;

  try {
    const input = await readInput(req, { allowText: false });
    if (isInputError(input)) {
      return NextResponse.json({ error: input.error, message: input.message }, { status: input.status, headers });
    }

    const validation = validateExtractedText(input.text);
    if (!validation.valid) {
      return NextResponse.json(
        { error: 'INSUFFICIENT_TEXT', message: validation.message, wordCount: validation.wordCount },
        { status: 422, headers }
      );
    }

    return NextResponse.json(
      {
        success: true,
        source: input.source,
        sourceKind: input.sourceKind,
        text: input.text,
        wordCount: validation.wordCount,
        language: validation.language,
        isEnglish: validation.isEnglish,
        warning: validation.message,
      },
      { headers }
    );
  } catch (err: unknown) {
    return errorResponse(mapError(err, 'EXTRACTION_FAILED'), headers);
  }
}
