import path from 'node:path';
import { existsSync } from 'node:fs';
import { verifyJwt } from '@/lib/auth-utils';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export class WorkspaceAuthError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'WorkspaceAuthError';
    this.statusCode = statusCode;
  }
}

export function getWorkspacesRoot(): string {
  return path.resolve(process.env.WORKSPACES_ROOT || path.join(process.cwd(), '.workspaces'));
}

export function authenticateRequest(authHeader: string | null): { userId: string } {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new WorkspaceAuthError('Authentication required.', 401);
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyJwt(token);
  if (!payload || typeof payload.sub !== 'string' || !SAFE_ID_REGEX.test(payload.sub)) {
    throw new WorkspaceAuthError('Invalid or expired authentication token.', 401);
  }
  return { userId: payload.sub };
}

export function resolveAuthorizedWorkspacePath(userId: string, workspaceId: string | null): string {
  if (!workspaceId || !SAFE_ID_REGEX.test(workspaceId)) {
    throw new WorkspaceAuthError('Invalid workspaceId.', 400);
  }

  const root = getWorkspacesRoot();
  const userRoot = path.resolve(root, userId);
  const workspacePath = path.resolve(userRoot, workspaceId);

  if (!workspacePath.startsWith(userRoot + path.sep)) {
    throw new WorkspaceAuthError('Forbidden workspace path.', 403);
  }

  if (!existsSync(workspacePath)) {
    throw new WorkspaceAuthError('Workspace not found.', 404);
  }

  return workspacePath;
}
