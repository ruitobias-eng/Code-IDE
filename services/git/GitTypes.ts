export type GitFileState = 'modified' | 'added' | 'deleted' | 'untracked' | 'renamed';

export interface GitFileStatus {
  path: string;
  state: GitFileState;
  staged: boolean;
}

export interface GitCommitInfo {
  hash: string;
  message: string;
  author: string;
  date: string;
}

export interface GitRemoteInfo {
  name: string;
  url: string; // Always sanitized (no embedded credentials)
}

export interface GitDiffContent {
  path: string;
  staged: boolean;
  diff: string;
  originalContent: string;
  modifiedContent: string;
  originalLabel: string;
  modifiedLabel: string;
  isBinary: boolean;
  truncated: boolean;
}

export interface GitAdapterCapabilities {
  supportsLocalRepo: boolean;
  supportsRemote: boolean;
}

export interface GitAdapter {
  readonly capabilities: GitAdapterCapabilities;
  isRepository(): Promise<boolean>;
  init(): Promise<void>;
  getCurrentBranch(): Promise<string | null>;
  listBranches(): Promise<string[]>;
  createBranch(name: string): Promise<void>;
  checkout(branch: string): Promise<void>;
  getStatus(): Promise<GitFileStatus[]>;
  stage(path: string): Promise<void>;
  stageAll(): Promise<void>;
  unstage(path: string): Promise<void>;
  unstageAll(): Promise<void>;
  getDiff(path: string, staged?: boolean): Promise<string>;
  getFileDiff?(path: string, staged?: boolean): Promise<GitDiffContent>;
  commit(message: string): Promise<GitCommitInfo>;
  getLog(limit?: number): Promise<GitCommitInfo[]>;
  listRemotes(): Promise<GitRemoteInfo[]>;
  push?(remote?: string, branch?: string): Promise<void>;
  pull?(remote?: string, branch?: string): Promise<void>;
}
