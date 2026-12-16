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
    const rate = checkRateLimit(`ws:get:${userId}`, 300, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429);
    }

    const manager = getWorkspaceManager();
    const workspace = await manager.getWorkspace(userId, workspaceId);
    const usage = await manager.getWorkspaceUsage(userId, workspaceId);

    return jsonResponse({ workspace, usage });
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
    const rate = checkRateLimit(`ws:patch:${userId}`, 200, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429);
    }

    const body = await req.json().catch(() => ({}));
    const { action, name } = (body && typeof body === 'object' ? body : {}) as {
      action?: unknown;
      name?: unknown;
    };

    const manager = getWorkspaceManager();

    if (action === 'rename') {
      if (!name || typeof name !== 'string') {
        return jsonResponse({ error: 'Name is required to rename.', code: 'INVALID_NAME' }, 400);
      }
      const updated = await manager.renameWorkspace(userId, workspaceId, name);
      return jsonResponse({ workspace: updated });
    }

    if (action === 'archive') {
      const updated = await manager.archiveWorkspace(userId, workspaceId);
      return jsonResponse({ workspace: updated });
    }

    if (action === 'unarchive') {
      const updated = await manager.unarchiveWorkspace(userId, workspaceId);
      return jsonResponse({ workspace: updated });
    }

    if (action === 'open') {
      const updated = await manager.openWorkspace(userId, workspaceId);
      return jsonResponse({ workspace: updated });
    }

    if (action === 'close') {
      await manager.closeWorkspace(userId, workspaceId);
      return jsonResponse({ success: true, workspaceId });
    }

    return jsonResponse({ error: 'Invalid PATCH action.', code: 'INVALID_ACTION' }, 400);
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
    const rate = checkRateLimit(`ws:delete:${userId}`, 60, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429);
    }

    const body = await req.json().catch(() => ({}));
    const { confirmName } = (body && typeof body === 'object' ? body : {}) as {
      confirmName?: unknown;
    };

    const manager = getWorkspaceManager();
    await manager.deleteWorkspace(
      userId,
      workspaceId,
      typeof confirmName === 'string' ? confirmName : undefined
    );

    return jsonResponse({ success: true, workspaceId });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
