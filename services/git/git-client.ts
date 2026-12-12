import type { GitCommitInfo, GitFileStatus, GitRemoteInfo } from './GitTypes';

export interface GitStatusResponse {
  isRepository: boolean;
  branch: string | null;
  branches: string[];
  files: GitFileStatus[];
  log: GitCommitInfo[];
  remotes: GitRemoteInfo[];
}

export interface GitClientOptions {
  workspaceId: string;
  token: string;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Git API error (${res.status})`);
  }
  return data;
}

export async function fetchGitStatus(opts: GitClientOptions): Promise<GitStatusResponse> {
  const res = await fetch(`/api/git?workspaceId=${encodeURIComponent(opts.workspaceId)}`, {
    headers: { Authorization: `Bearer ${opts.token}` },
  });
  return parseJsonOrThrow<GitStatusResponse>(res);
}

export async function postGitAction<T>(
  opts: GitClientOptions,
  payload: Record<string, unknown>
): Promise<T> {
  const res = await fetch('/api/git', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${opts.token}`,
    },
    body: JSON.stringify({ ...payload, workspaceId: opts.workspaceId }),
  });
  return parseJsonOrThrow<T>(res);
}
