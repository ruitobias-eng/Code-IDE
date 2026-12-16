import { NextRequest, NextResponse } from 'next/server';
import { GitManager, isSafeBranchName, isSafeRepoPath } from '@/services/git/GitManager';
import { MAX_DIFF_CHARS, NodeGitAdapter } from '@/services/git/NodeGitAdapter';
import {
  WorkspaceAuthError,
  authenticateRequest,
  resolveAuthorizedWorkspacePath,
  sanitizeGitErrorMessage,
} from '@/services/git/workspace-resolver';
import { checkRateLimit } from '@/lib/rate-limit';

const MAX_LOG_LIMIT = 50;
const MAX_COMMIT_MESSAGE_CHARS = 4_000;
const PRIVATE_HEADERS = { 'Cache-Control': 'no-store' };

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS });
}

function getAuthorizedGitContext(
  req: NextRequest,
  workspaceId: string | null,
  requiredRole: 'viewer' | 'editor' = 'editor'
): { git: GitManager; workspacePath: string } {
  const { userId } = authenticateRequest(req.headers.get('authorization'));
  const rate = checkRateLimit(`git:${userId}`, 300, 60_000);
  if (!rate.allowed) {
    throw new WorkspaceAuthError('Too many Git requests. Please wait a moment.', 429);
  }
  const workspacePath = resolveAuthorizedWorkspacePath(userId, workspaceId, requiredRole);
  return { git: new GitManager(new NodeGitAdapter(workspacePath)), workspacePath };
}

function handleGitError(error: unknown, fallbackMessage: string, workspacePath?: string) {
  if (error instanceof WorkspaceAuthError) {
    return jsonResponse(
      { error: sanitizeGitErrorMessage(error.message, workspacePath) },
      error.statusCode
    );
  }
  const rawMessage = error instanceof Error ? error.message : fallbackMessage;
  return jsonResponse({ error: sanitizeGitErrorMessage(rawMessage, workspacePath) }, 500);
}

export async function GET(req: NextRequest) {
  let workspacePath: string | undefined;
  try {
    const workspaceId = req.nextUrl.searchParams.get('workspaceId');
    const rawLimit = Number(req.nextUrl.searchParams.get('logLimit') ?? '20');
    const logLimit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(1, Math.floor(rawLimit)), MAX_LOG_LIMIT)
      : 20;

    const ctx = getAuthorizedGitContext(req, workspaceId, 'viewer');
    workspacePath = ctx.workspacePath;
    const { git } = ctx;

    const isRepo = await git.isRepository();
    if (!isRepo) {
      return jsonResponse({
        isRepository: false,
        branch: null,
        branches: [],
        files: [],
        log: [],
        remotes: [],
      });
    }

    const [branch, branches, files, log, remotes] = await Promise.all([
      git.getCurrentBranch(),
      git.listBranches(),
      git.refreshStatus(),
      git.getLog(logLimit),
      git.listRemotes(),
    ]);

    return jsonResponse({
      isRepository: true,
      branch,
      branches,
      files,
      log: log.slice(0, MAX_LOG_LIMIT),
      remotes,
    });
  } catch (error) {
    return handleGitError(error, 'Git status failed', workspacePath);
  }
}

export async function POST(req: NextRequest) {
  let workspacePath: string | undefined;
  try {
    let parsed: unknown;
    try {
      parsed = await req.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'Request body must be a JSON object.' }, 400);
    }

    const body = parsed as {
      workspaceId?: unknown;
      action?: unknown;
      path?: unknown;
      message?: unknown;
      branch?: unknown;
      staged?: unknown;
    };

    const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId : null;
    const requiredRole = body.action === 'diff' ? 'viewer' : 'editor';
    const ctx = getAuthorizedGitContext(req, workspaceId, requiredRole);
    workspacePath = ctx.workspacePath;
    const { git } = ctx;

    if (body.action === 'init') {
      await git.init();
      return jsonResponse({
        ok: true,
        isRepository: true,
        branch: await git.getCurrentBranch(),
        branches: await git.listBranches(),
        files: await git.refreshStatus(),
      });
    }

    const isRepo = await git.isRepository();
    if (!isRepo) {
      return jsonResponse({ error: 'Workspace is not a Git repository.' }, 400);
    }

    switch (body.action) {
      case 'stage': {
        if (typeof body.path !== 'string' || !isSafeRepoPath(body.path)) {
          return jsonResponse({ error: 'Invalid path' }, 400);
        }
        await git.stage(body.path);
        return jsonResponse({ ok: true, files: await git.refreshStatus() });
      }
      case 'stageAll': {
        await git.stageAll();
        return jsonResponse({ ok: true, files: await git.refreshStatus() });
      }
      case 'unstage': {
        if (typeof body.path !== 'string' || !isSafeRepoPath(body.path)) {
          return jsonResponse({ error: 'Invalid path' }, 400);
        }
        await git.unstage(body.path);
        return jsonResponse({ ok: true, files: await git.refreshStatus() });
      }
      case 'unstageAll': {
        await git.unstageAll();
        return jsonResponse({ ok: true, files: await git.refreshStatus() });
      }
      case 'diff': {
        if (typeof body.path !== 'string' || !isSafeRepoPath(body.path)) {
          return jsonResponse({ error: 'Invalid path' }, 400);
        }
        const fileDiff = await git.getFileDiff(body.path, Boolean(body.staged));
        return jsonResponse({
          ...fileDiff,
          diff: fileDiff.diff.slice(0, MAX_DIFF_CHARS),
          truncated: fileDiff.truncated || fileDiff.diff.length > MAX_DIFF_CHARS,
        });
      }
      case 'commit': {
        if (typeof body.message !== 'string' || !body.message.trim()) {
          return jsonResponse({ error: 'Commit message is required' }, 400);
        }
        if (body.message.includes('\0') || body.message.length > MAX_COMMIT_MESSAGE_CHARS) {
          return jsonResponse({ error: 'Commit message is invalid or exceeds maximum length.' }, 400);
        }
        const commit = await git.commit(body.message);
        return jsonResponse({ ok: true, commit });
      }
      case 'createBranch': {
        if (typeof body.branch !== 'string' || !isSafeBranchName(body.branch)) {
          return jsonResponse({ error: 'Invalid branch name' }, 400);
        }
        await git.createBranch(body.branch);
        return jsonResponse({ ok: true, branches: await git.listBranches() });
      }
      case 'checkout': {
        if (typeof body.branch !== 'string' || !isSafeBranchName(body.branch)) {
          return jsonResponse({ error: 'Invalid branch name' }, 400);
        }
        await git.checkout(body.branch);
        return jsonResponse({ ok: true, branch: await git.getCurrentBranch() });
      }
      default:
        return jsonResponse({ error: 'Unsupported Git action' }, 400);
    }
  } catch (error) {
    return handleGitError(error, 'Git operation failed', workspacePath);
  }
}
