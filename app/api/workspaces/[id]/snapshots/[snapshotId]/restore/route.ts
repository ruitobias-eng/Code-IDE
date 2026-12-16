import { NextRequest } from 'next/server';
import { getWorkspaceManager } from '@/services/workspace/WorkspaceProvider';
import { authenticateRequest } from '@/services/git/workspace-resolver';
import {
  handleWorkspaceApiError,
  jsonResponse,
} from '@/services/workspace/workspace-api-helpers';

export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string; snapshotId: string }> }
) {
  try {
    const { id: workspaceId, snapshotId } = await props.params;
    const { userId } = authenticateRequest(req.headers.get('authorization'));

    const manager = getWorkspaceManager();
    await manager.restoreSnapshot(userId, workspaceId, snapshotId);

    return jsonResponse({ success: true, restoredSnapshotId: snapshotId });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
