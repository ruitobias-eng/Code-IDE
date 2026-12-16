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

    const manager = getWorkspaceManager();
    const snapshots = await manager.listSnapshots(userId, workspaceId);

    return jsonResponse({ snapshots });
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
    const { label, description } = (body && typeof body === 'object' ? body : {}) as {
      label?: unknown;
      description?: unknown;
    };

    const manager = getWorkspaceManager();
    const snapshot = await manager.createSnapshot(
      userId,
      workspaceId,
      typeof label === 'string' ? label : 'Snapshot',
      typeof description === 'string' ? description : undefined
    );

    return jsonResponse({ snapshot }, 201);
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
