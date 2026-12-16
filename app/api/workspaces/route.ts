import { NextRequest } from 'next/server';
import { getWorkspaceManager } from '@/services/workspace/WorkspaceProvider';
import { authenticateRequest } from '@/services/git/workspace-resolver';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  handleWorkspaceApiError,
  jsonResponse,
} from '@/services/workspace/workspace-api-helpers';

export async function GET(req: NextRequest) {
  try {
    const { userId } = authenticateRequest(req.headers.get('authorization'));
    const rate = checkRateLimit(`ws:list:${userId}`, 300, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429);
    }

    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';
    const manager = getWorkspaceManager();
    const workspaces = await manager.listWorkspaces(userId, { includeArchived });

    return jsonResponse({ workspaces });
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { userId } = authenticateRequest(req.headers.get('authorization'));
    const rate = checkRateLimit(`ws:create:${userId}`, 100, 60_000);
    if (!rate.allowed) {
      return jsonResponse({ error: 'Too many requests.', code: 'RATE_LIMITED' }, 429);
    }

    const body = await req.json().catch(() => ({}));
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Invalid request body.', code: 'INVALID_BODY' }, 400);
    }
    const { name, framework, description, template, quota, customId } = body as Record<string, unknown>;

    if (!name || typeof name !== 'string') {
      return jsonResponse({ error: 'Workspace name is required.', code: 'INVALID_NAME' }, 400);
    }

    const manager = getWorkspaceManager();
    const workspace = await manager.createWorkspace(
      userId,
      {
        name,
        framework: typeof framework === 'string' ? (framework as never) : undefined,
        description: typeof description === 'string' ? description : undefined,
        template: typeof template === 'string' ? (template as never) : undefined,
        quota: quota && typeof quota === 'object' ? (quota as never) : undefined,
      },
      typeof customId === 'string' ? customId : undefined
    );

    return jsonResponse({ workspace, userRole: 'owner' }, 201);
  } catch (err) {
    return handleWorkspaceApiError(err);
  }
}
