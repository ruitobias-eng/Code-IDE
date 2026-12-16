import { NextRequest } from 'next/server';
import { getWorkspaceManager } from '@/services/workspace/WorkspaceProvider';
import type { WorkspaceRole } from '@/services/workspace/WorkspaceTypes';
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

    const manager = getWorkspaceManager();
    const ws = await manager.getWorkspace(userId, workspaceId);

    return jsonResponse({
      ownerId: ws.ownerId,
      collaborators: Object.values(ws.collaborators),
    });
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
    const { collaboratorUserId, role, email } = (body && typeof body === 'object' ? body : {}) as {
      collaboratorUserId?: unknown;
      role?: unknown;
      email?: unknown;
    };

    if (!collaboratorUserId || typeof collaboratorUserId !== 'string') {
      return jsonResponse({ error: 'collaboratorUserId is required.', code: 'INVALID_ID' }, 400);
    }
    if (role !== 'editor' && role !== 'viewer') {
      return jsonResponse({ error: 'Role must be "editor" or "viewer".', code: 'INVALID_ROLE' }, 400);
    }

    const manager = getWorkspaceManager();
    const added = await manager.addCollaborator(
      userId,
      workspaceId,
      collaboratorUserId,
      role as WorkspaceRole,
      typeof email === 'string' ? email : undefined
    );

    return jsonResponse({ collaborator: added }, 201);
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

    const body = await req.json().catch(() => ({}));
    const { collaboratorUserId, role } = (body && typeof body === 'object' ? body : {}) as {
      collaboratorUserId?: unknown;
      role?: unknown;
    };

    if (typeof collaboratorUserId !== 'string' || (role !== 'editor' && role !== 'viewer')) {
      return jsonResponse(
        { error: 'collaboratorUserId and valid role ("editor" | "viewer") are required.', code: 'INVALID_INPUT' },
        400
      );
    }

    const manager = getWorkspaceManager();
    const updated = await manager.updateCollaboratorRole(
      userId,
      workspaceId,
      collaboratorUserId,
      role as WorkspaceRole
    );

    return jsonResponse({ collaborator: updated });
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

    const collaboratorUserId = req.nextUrl.searchParams.get('collaboratorUserId');
    if (!collaboratorUserId) {
      return jsonResponse({ error: 'collaboratorUserId is required.', code: 'INVALID_ID' }, 400);
    }

    const manager = getWorkspaceManager();
    await manager.removeCollaborator(userId, workspaceId, collaboratorUserId);

    return jsonResponse({ success: true, removedUserId: collaboratorUserId });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
