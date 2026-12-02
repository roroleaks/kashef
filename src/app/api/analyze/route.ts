import { NextRequest, NextResponse } from 'next/server';
import { validateExtractedText } from '@/lib/extractors/utils';
import { analyze } from '@/lib/detectors';
import { applyRateLimit, errorResponse, parseInput } from '@/lib/api/request';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let headers: Record<string, string> = {};
  try {
    headers = applyRateLimit(req);
    const { text, source, engine } = await parseInput(req, { allowText: true });

    const validation = validateExtractedText(text);
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.code, message: validation.message, wordCount: validation.wordCount, language: validation.language },
        { status: 422, headers }
      );
    }

    // In-memory only: the text is never written to disk or logs.
    const analysis = await analyze(text, engine);

    return NextResponse.json(
      {
        success: true,
        source,
        wordCount: validation.wordCount,
        language: validation.language,
        isEnglish: validation.isEnglish,
        warning: validation.message,
        analysis,
      },
      { headers }
    );
  } catch (err: unknown) {
    return errorResponse(err, headers);
  }
}
