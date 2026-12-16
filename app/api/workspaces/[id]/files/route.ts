import { NextRequest } from 'next/server';
import { getWorkspaceManager } from '@/services/workspace/WorkspaceProvider';
import { authenticateRequest } from '@/services/git/workspace-resolver';
import { checkRateLimit } from '@/lib/rate-limit';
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
    const rate = checkRateLimit(`ws:read:${userId}`, 600, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429);
    }

    const filePath = req.nextUrl.searchParams.get('path');
    const dirPath = req.nextUrl.searchParams.get('dir') ?? '';

    const manager = getWorkspaceManager();

    if (filePath) {
      const result = await manager.readFile(userId, workspaceId, filePath);
      return jsonResponse({ file: result });
    }

    const files = await manager.listFiles(userId, workspaceId, dirPath);
    return jsonResponse({ files });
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

    const rate = checkRateLimit(`ws:write:${userId}`, 300, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many write requests.', code: 'RATE_LIMITED' }, 429);
    }

    const body = await req.json().catch(() => ({}));
    const { path: filePath, content, expectedRevision, lockToken, createOnly } = (
      body && typeof body === 'object' ? body : {}
    ) as {
      path?: unknown;
      content?: unknown;
      expectedRevision?: unknown;
      lockToken?: unknown;
      createOnly?: unknown;
    };

    if (!filePath || typeof filePath !== 'string') {
      return jsonResponse({ error: 'Path is required.', code: 'INVALID_PATH' }, 400);
    }
    if (typeof content !== 'string') {
      return jsonResponse({ error: 'Content must be a string.', code: 'INVALID_CONTENT' }, 400);
    }

    const manager = getWorkspaceManager();
    const result = await manager.writeFile(userId, workspaceId, filePath, content, {
      expectedRevision: typeof expectedRevision === 'string' ? expectedRevision : undefined,
      lockToken: typeof lockToken === 'string' ? lockToken : undefined,
      createOnly: Boolean(createOnly),
    });

    return jsonResponse({ file: result }, 200);
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: workspaceId } = await props.params;
    const { userId } = authenticateRequest(req.headers.get('authorization'));

    const rate = checkRateLimit(`ws:rename:${userId}`, 200, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429);
    }

    const body = await req.json().catch(() => ({}));
    const { oldPath, newPath, overwrite, expectedRevision, lockToken } = (
      body && typeof body === 'object' ? body : {}
    ) as {
      oldPath?: unknown;
      newPath?: unknown;
      overwrite?: unknown;
      expectedRevision?: unknown;
      lockToken?: unknown;
    };

    if (typeof oldPath !== 'string' || typeof newPath !== 'string') {
      return jsonResponse(
        { error: 'oldPath and newPath strings are required.', code: 'INVALID_PATH' },
        400
      );
    }

    const manager = getWorkspaceManager();
    const renamed = await manager.renameFile(userId, workspaceId, oldPath, newPath, {
      overwrite: Boolean(overwrite),
      expectedRevision: typeof expectedRevision === 'string' ? expectedRevision : undefined,
      lockToken: typeof lockToken === 'string' ? lockToken : undefined,
    });

    return jsonResponse({ renamed }, 200);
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
    const rate = checkRateLimit(`ws:delfile:${userId}`, 200, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429);
    }

    const filePath = req.nextUrl.searchParams.get('path');
    const lockToken = req.nextUrl.searchParams.get('lockToken') ?? undefined;
    if (!filePath) {
      return jsonResponse({ error: 'Path is required.', code: 'INVALID_PATH' }, 400);
    }

    const manager = getWorkspaceManager();
    await manager.deleteFile(userId, workspaceId, filePath, lockToken);

    return jsonResponse({ success: true, path: filePath });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
