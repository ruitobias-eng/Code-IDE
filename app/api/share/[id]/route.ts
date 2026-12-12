import { NextRequest, NextResponse } from 'next/server';
import { deleteSharedSnippet, getSharedSnippet } from '@/lib/share-store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const snippet = await getSharedSnippet(id);

    if (!snippet) {
      return NextResponse.json({ error: 'Shared snippet not found or expired' }, { status: 404 });
    }

    return NextResponse.json(snippet);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch snippet';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = await deleteSharedSnippet(id);

    if (!deleted) {
      return NextResponse.json({ error: 'Shared snippet not found' }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete snippet';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
