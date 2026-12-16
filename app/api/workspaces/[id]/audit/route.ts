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
    const limitParam = Number(req.nextUrl.searchParams.get('limit') ?? '50');
    const limit = Number.isFinite(limitParam) ? limitParam : 50;

    const manager = getWorkspaceManager();
    const report = manager.getAuditReport(userId, workspaceId, limit);

    return jsonResponse({
      logs: report.entries,
      meta: {
        corruptedLines: report.corruptedLines,
        corruptedLineNumbers: report.corruptedLineNumbers,
        totalLines: report.totalLines,
        policy: report.policy,
      },
    });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
