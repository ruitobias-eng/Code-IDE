import type { GitAdapter, GitCommitInfo, GitFileStatus, GitRemoteInfo } from './GitTypes';

type StatusListener = (files: GitFileStatus[]) => void;

export function sanitizeGitRemoteUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username || parsed.password) {
      parsed.username = '';
      parsed.password = '';
    }
    return parsed.toString();
  } catch {
    return rawUrl.replace(/\/\/[^@/]+@/g, '//');
  }
}

export function isSafeRepoPath(path: string): boolean {
  const trimmed = path.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.includes('..') || trimmed.includes('\0')) {
    return false;
  }
  return true;
}

export class GitManager {
  private listeners = new Set<StatusListener>();

  constructor(private readonly adapter: GitAdapter) {}

  onStatusChange(listener: StatusListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitStatus(files: GitFileStatus[]): void {
    for (const listener of this.listeners) {
      listener(files);
    }
  }

  async isRepository(): Promise<boolean> {
    return this.adapter.isRepository();
  }

  async init(): Promise<void> {
    await this.adapter.init();
    await this.refreshStatus();
  }

  async refreshStatus(): Promise<GitFileStatus[]> {
    const files = await this.adapter.getStatus();
    this.emitStatus(files);
    return files;
  }

  async stage(path: string): Promise<void> {
    if (!isSafeRepoPath(path)) {
      throw new Error(`Invalid repository path: "${path}"`);
    }
    await this.adapter.stage(path);
    await this.refreshStatus();
  }

  async unstage(path: string): Promise<void> {
    if (!isSafeRepoPath(path)) {
      throw new Error(`Invalid repository path: "${path}"`);
    }
    await this.adapter.unstage(path);
    await this.refreshStatus();
  }

  async getDiff(path: string, staged = false): Promise<string> {
    if (!isSafeRepoPath(path)) {
      throw new Error(`Invalid repository path: "${path}"`);
    }
    return this.adapter.getDiff(path, staged);
  }

  async commit(message: string): Promise<GitCommitInfo> {
    const trimmed = message.trim();
    if (!trimmed) {
      throw new Error('Commit message cannot be empty.');
    }
    const info = await this.adapter.commit(trimmed);
    await this.refreshStatus();
    return info;
  }

  async getCurrentBranch(): Promise<string | null> {
    return this.adapter.getCurrentBranch();
  }

  async listBranches(): Promise<string[]> {
    return this.adapter.listBranches();
  }

  async createBranch(name: string): Promise<void> {
    const clean = name.trim();
    if (!clean || /\s|\.\./.test(clean)) {
      throw new Error(`Invalid branch name: "${name}"`);
    }
    await this.adapter.createBranch(clean);
  }

  async checkout(branch: string): Promise<void> {
    await this.adapter.checkout(branch);
    await this.refreshStatus();
  }

  async getLog(limit = 20): Promise<GitCommitInfo[]> {
    return this.adapter.getLog(limit);
  }

  async listRemotes(): Promise<GitRemoteInfo[]> {
    const remotes = await this.adapter.listRemotes();
    return remotes.map((r) => ({
      name: r.name,
      url: sanitizeGitRemoteUrl(r.url),
    }));
  }

  async push(remote = 'origin', branch?: string): Promise<void> {
    if (!this.adapter.capabilities.supportsRemote || !this.adapter.push) {
      throw new Error('Remote Git push is not supported in this browser environment.');
    }
    await this.adapter.push(remote, branch);
  }

  async pull(remote = 'origin', branch?: string): Promise<void> {
    if (!this.adapter.capabilities.supportsRemote || !this.adapter.pull) {
      throw new Error('Remote Git pull is not supported in this browser environment.');
    }
    await this.adapter.pull(remote, branch);
  }

  dispose(): void {
    this.listeners.clear();
  }
}
