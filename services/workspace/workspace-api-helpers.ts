import { NextResponse } from 'next/server';
import { WorkspaceCorruptedError, WorkspaceError } from './WorkspaceTypes';
import { WorkspaceAuthError, sanitizeGitErrorMessage } from '@/services/git/workspace-resolver';

export const PRIVATE_HEADERS = { 'Cache-Control': 'no-store' };

export function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS });
}

export function handleWorkspaceApiError(err: unknown) {
  if (err instanceof WorkspaceCorruptedError) {
    return jsonResponse(
      {
        error: 'Workspace integrity failure.',
        code: err.code,
      },
      500
    );
  }

  if (err instanceof WorkspaceError) {
    const sanitized = sanitizeGitErrorMessage(err.message);
    return jsonResponse(
      {
        error: sanitized,
        code: err.code,
        ...(err && 'currentRevision' in err
          ? { currentRevision: (err as { currentRevision?: string }).currentRevision }
          : {}),
        ...(err && 'lockedBy' in err
          ? {
              lockedBy: (err as { lockedBy?: string }).lockedBy,
              expiresAt: (err as { expiresAt?: number }).expiresAt,
            }
          : {}),
      },
      err.statusCode
    );
  }

  if (err instanceof WorkspaceAuthError || (err && typeof (err as { statusCode?: number }).statusCode === 'number')) {
    const statusCode = (err as { statusCode?: number }).statusCode || 401;
    const rawMsg = err instanceof Error ? err.message : 'Authentication or authorization failure.';
    return jsonResponse(
      {
        error: sanitizeGitErrorMessage(rawMsg),
        code: statusCode === 401 ? 'UNAUTHORIZED' : statusCode === 403 ? 'FORBIDDEN' : 'AUTH_ERROR',
      },
      statusCode
    );
  }

  const rawMessage = err instanceof Error ? err.message : 'Workspace operation failed.';
  return jsonResponse(
    {
      error: sanitizeGitErrorMessage(rawMessage),
      code: 'INTERNAL_ERROR',
    },
    500
  );
}
