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
    const presence = manager.getPresence(userId, workspaceId);

    return jsonResponse({ presence });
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
    const { activeFilePath, email } = (body && typeof body === 'object' ? body : {}) as {
      activeFilePath?: unknown;
      email?: unknown;
    };

    const manager = getWorkspaceManager();
    const presence = manager.recordHeartbeat(
      userId,
      workspaceId,
      typeof activeFilePath === 'string' ? activeFilePath : undefined,
      typeof email === 'string' ? email : undefined
    );

    return jsonResponse({ presence });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
