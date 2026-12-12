import type {
  GitCommitInfo,
  GitDiffContent,
  GitFileStatus,
  GitRemoteInfo,
} from './GitTypes';

export interface GitStatusResponse {
  isRepository: boolean;
  branch: string | null;
  branches: string[];
  files: GitFileStatus[];
  log: GitCommitInfo[];
  remotes: GitRemoteInfo[];
}

export type GitDiffResponse = GitDiffContent;

export interface GitClientOptions {
  workspaceId: string;
  token: string;
  baseUrl?: string;
}

function buildApiUrl(baseUrl: string | undefined, pathWithQuery: string): string {
  if (!baseUrl) return pathWithQuery;
  return `${baseUrl.replace(/\/$/, '')}${pathWithQuery}`;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Git API error (${res.status})`);
  }
  return data;
}

export async function fetchGitStatus(
  opts: GitClientOptions,
  logLimit = 20
): Promise<GitStatusResponse> {
  const query = `workspaceId=${encodeURIComponent(opts.workspaceId)}&logLimit=${encodeURIComponent(String(logLimit))}`;
  const res = await fetch(buildApiUrl(opts.baseUrl, `/api/git?${query}`), {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${opts.token}` },
  });
  return parseJsonOrThrow<GitStatusResponse>(res);
}

export async function postGitAction<T>(
  opts: GitClientOptions,
  payload: Record<string, unknown>
): Promise<T> {
  const res = await fetch(buildApiUrl(opts.baseUrl, '/api/git'), {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${opts.token}`,
    },
    body: JSON.stringify({ ...payload, workspaceId: opts.workspaceId }),
  });
  return parseJsonOrThrow<T>(res);
}
