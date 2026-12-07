import { NextRequest, NextResponse } from 'next/server';
import { validateExtractedText } from '@/lib/extractors/utils';
import { analyze } from '@/lib/detectors';
import { applyRateLimit, errorResponse, mapError } from '@/lib/api/http';
import { isInputError, readInput } from '@/lib/api/input';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limit = applyRateLimit(req);
  if (limit.blocked) return limit.blocked;
  const headers = limit.headers;

  try {
    // The engine is chosen on the server only. Clients can no longer force the paid LLM engine.
    if (req.nextUrl.searchParams.has('engine')) {
      return NextResponse.json(
        { error: 'INVALID_REQUEST', message: 'The "engine" parameter is not supported.' },
        { status: 400, headers }
      );
    }

    const input = await readInput(req, { allowText: true });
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

    const analysis = await analyze(input.text);

    // Nothing is stored: the result is returned and discarded
    return NextResponse.json(
      {
        success: true,
        source: input.source,
        sourceKind: input.sourceKind,
        wordCount: validation.wordCount,
        language: validation.language,
        isEnglish: validation.isEnglish,
        warning: validation.message,
        analysis,
      },
      { headers }
    );
  } catch (err: unknown) {
    return errorResponse(mapError(err, 'ANALYSIS_FAILED'), headers);
  }
}
