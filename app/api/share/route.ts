import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { saveSharedSnippet } from '@/lib/share-store';
import type { ShareRequest, ShareResponse, SharedSnippet } from '@/types/integration';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ShareRequest>;

    if (!body.language || typeof body.code !== 'string') {
      return NextResponse.json(
        { error: 'Missing required fields: language and code' },
        { status: 400 }
      );
    }

    const id = randomUUID().slice(0, 8);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const snippet: SharedSnippet = {
      id,
      title: body.title?.trim() || `untitled.${body.language}`,
      language: body.language,
      code: body.code,
      createdAt: now.toISOString(),
      expiresAt,
    };

    await saveSharedSnippet(snippet);

    const baseUrl = process.env.APP_URL || req.nextUrl.origin;
    const url = `${baseUrl.replace(/\/$/, '')}/?share=${id}`;

    return NextResponse.json({
      id,
      url,
      expiresAt,
    } satisfies ShareResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to share snippet';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
