import { NextRequest } from 'next/server';
import { getWorkspaceManager } from '@/services/workspace/WorkspaceProvider';
import { authenticateRequest } from '@/services/git/workspace-resolver';
import {
  handleWorkspaceApiError,
  jsonResponse,
} from '@/services/workspace/workspace-api-helpers';

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: workspaceId } = await props.params;
    const { userId } = authenticateRequest(req.headers.get('authorization'));
    const path = req.nextUrl.searchParams.get('path');
    if (!path) {
      return jsonResponse({ error: 'path query parameter is required.', code: 'INVALID_PATH' }, 400);
    }

    const manager = getWorkspaceManager();
    const lock = manager.getFileLock(userId, workspaceId, path);

    return jsonResponse({ lock });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: workspaceId } = await props.params;
    const { userId } = authenticateRequest(req.headers.get('authorization'));
    const body = await req.json().catch(() => ({}));
    const { path, ttlMs } = (body && typeof body === 'object' ? body : {}) as {
      path?: unknown;
      ttlMs?: unknown;
    };

    if (!path || typeof path !== 'string') {
      return jsonResponse({ error: 'File path is required.', code: 'INVALID_PATH' }, 400);
    }

    const manager = getWorkspaceManager();
    const lock = manager.acquireFileLock(
      userId,
      workspaceId,
      path,
      typeof ttlMs === 'number' ? ttlMs : undefined
    );

    return jsonResponse({ lock }, 200);
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: workspaceId } = await props.params;
    const { userId } = authenticateRequest(req.headers.get('authorization'));
    const path = req.nextUrl.searchParams.get('path');
    const lockToken = req.nextUrl.searchParams.get('lockToken') ?? undefined;

    if (!path) {
      return jsonResponse({ error: 'path query parameter is required.', code: 'INVALID_PATH' }, 400);
    }

    const manager = getWorkspaceManager();
    manager.releaseFileLock(userId, workspaceId, path, lockToken);

    return jsonResponse({ success: true, path });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
