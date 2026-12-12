import type {
  GitAdapter,
  GitCommitInfo,
  GitDiffContent,
  GitFileStatus,
  GitRemoteInfo,
} from './GitTypes';

type StatusListener = (files: GitFileStatus[]) => void;

const MAX_LOG_LIMIT = 50;
const CONTROL_CHAR_REGEX = /[\x00-\x1f\x7f]/;
const WINDOWS_DRIVE_REGEX = /^[a-zA-Z]:/;
const INVALID_BRANCH_CHARS_REGEX = /[\s~^:?*[\]\\]|\.\.|@\{|\/\//;

export function sanitizeGitRemoteUrl(rawUrl: string): string {
  if (rawUrl.includes('://')) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.username || parsed.password) {
        parsed.username = '';
        parsed.password = '';
      }
      return parsed.toString();
    } catch {
      return rawUrl.replace(/\/\/[^@/\s]+@/g, '//');
    }
  }
  return rawUrl
    .replace(/\/\/[^@/\s]+@/g, '//')
    .replace(/^([^:/\s]+):[^@/\s]+@/g, '$1@');
}

export function isSafeRepoPath(filePath: string): boolean {
  if (typeof filePath !== 'string') return false;
  const trimmed = filePath.trim();
  if (
    !trimmed ||
    trimmed.startsWith('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    WINDOWS_DRIVE_REGEX.test(trimmed) ||
    CONTROL_CHAR_REGEX.test(filePath)
  ) {
    return false;
  }
  const segments = trimmed.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg === '.git') {
      return false;
    }
  }
  return true;
}

export function isSafeBranchName(name: string): boolean {
  if (typeof name !== 'string') return false;
  const clean = name.trim();
  if (
    !clean ||
    clean.length > 128 ||
    clean === '@' ||
    clean.startsWith('-') ||
    clean.startsWith('/') ||
    clean.endsWith('/') ||
    clean.startsWith('.') ||
    clean.endsWith('.') ||
    clean.endsWith('.lock') ||
    CONTROL_CHAR_REGEX.test(name) ||
    INVALID_BRANCH_CHARS_REGEX.test(clean)
  ) {
    return false;
  }
  return clean.split('/').every((part) => part.length > 0 && !part.startsWith('.') && !part.endsWith('.lock'));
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

  async stageAll(): Promise<void> {
    await this.adapter.stageAll();
    await this.refreshStatus();
  }

  async unstage(path: string): Promise<void> {
    if (!isSafeRepoPath(path)) {
      throw new Error(`Invalid repository path: "${path}"`);
    }
    await this.adapter.unstage(path);
    await this.refreshStatus();
  }

  async unstageAll(): Promise<void> {
    await this.adapter.unstageAll();
    await this.refreshStatus();
  }

  async getDiff(path: string, staged = false): Promise<string> {
    if (!isSafeRepoPath(path)) {
      throw new Error(`Invalid repository path: "${path}"`);
    }
    return this.adapter.getDiff(path, staged);
  }

  async getFileDiff(path: string, staged = false): Promise<GitDiffContent> {
    if (!isSafeRepoPath(path)) {
      throw new Error(`Invalid repository path: "${path}"`);
    }
    if (this.adapter.getFileDiff) {
      return this.adapter.getFileDiff(path, staged);
    }
    const diff = await this.adapter.getDiff(path, staged);
    return {
      path,
      staged,
      diff,
      originalContent: '',
      modifiedContent: diff,
      originalLabel: staged ? 'HEAD' : 'Index',
      modifiedLabel: staged ? 'Index (Staged)' : 'Working Tree',
      isBinary: false,
      truncated: false,
    };
  }

  async commit(message: string): Promise<GitCommitInfo> {
    if (typeof message !== 'string') {
      throw new Error('Commit message must be a string.');
    }
    const trimmed = message.replace(/\0/g, '').trim();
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
    const clean = typeof name === 'string' ? name.trim() : '';
    if (!isSafeBranchName(clean)) {
      throw new Error(`Invalid branch name: "${name}"`);
    }
    await this.adapter.createBranch(clean);
  }

  async checkout(branch: string): Promise<void> {
    const clean = typeof branch === 'string' ? branch.trim() : '';
    if (!isSafeBranchName(clean)) {
      throw new Error(`Invalid branch name: "${branch}"`);
    }
    await this.adapter.checkout(clean);
    await this.refreshStatus();
  }

  async getLog(limit = 20): Promise<GitCommitInfo[]> {
    const safeLimit = Number.isFinite(limit)
      ? Math.min(Math.max(1, Math.floor(limit)), MAX_LOG_LIMIT)
      : 20;
    return this.adapter.getLog(safeLimit);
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
