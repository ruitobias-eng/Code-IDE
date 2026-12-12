import { create } from 'zustand';
import type {
  GitCommitInfo,
  GitDiffContent,
  GitFileStatus,
  GitRemoteInfo,
} from '@/services/git/GitTypes';
import {
  fetchGitStatus,
  postGitAction,
  type GitClientOptions,
  type GitDiffResponse,
} from '@/services/git/git-client';
import { isSafeBranchName } from '@/services/git/GitManager';

export interface SelectedGitFile {
  path: string;
  staged: boolean;
}

interface GitState {
  // Held strictly in memory (never written to localStorage/sessionStorage)
  connection: GitClientOptions | null;
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  isRepository: boolean;
  branch: string | null;
  branches: string[];
  files: GitFileStatus[];
  log: GitCommitInfo[];
  remotes: GitRemoteInfo[];
  selectedFile: SelectedGitFile | null;
  selectedDiff: GitDiffContent | null;
  lastCommit: GitCommitInfo | null;

  setConnection: (opts: GitClientOptions | null) => void;
  clearConnection: () => void;
  setSelectedFile: (file: SelectedGitFile | null) => void;
  clearDiff: () => void;
  refresh: (opts: GitClientOptions) => Promise<boolean>;
  stage: (opts: GitClientOptions, path: string) => Promise<boolean>;
  stageAll: (opts: GitClientOptions) => Promise<boolean>;
  unstage: (opts: GitClientOptions, path: string) => Promise<boolean>;
  unstageAll: (opts: GitClientOptions) => Promise<boolean>;
  commit: (opts: GitClientOptions, message: string) => Promise<GitCommitInfo | null>;
  createBranch: (opts: GitClientOptions, branch: string) => Promise<boolean>;
  checkout: (opts: GitClientOptions, branch: string) => Promise<boolean>;
  fetchDiff: (
    opts: GitClientOptions,
    path: string,
    staged?: boolean
  ) => Promise<GitDiffContent | null>;
  clearError: () => void;
}

export const useGitStore = create<GitState>((set, get) => ({
  connection: null,
  isLoading: false,
  isSubmitting: false,
  error: null,
  isRepository: false,
  branch: null,
  branches: [],
  files: [],
  log: [],
  remotes: [],
  selectedFile: null,
  selectedDiff: null,
  lastCommit: null,

  setConnection: (opts) =>
    set({
      connection: opts
        ? {
            workspaceId: opts.workspaceId.trim(),
            token: opts.token.trim(),
            ...(opts.baseUrl ? { baseUrl: opts.baseUrl } : {}),
          }
        : null,
      error: null,
    }),

  clearConnection: () =>
    set({
      connection: null,
      isLoading: false,
      isSubmitting: false,
      error: null,
      isRepository: false,
      branch: null,
      branches: [],
      files: [],
      log: [],
      remotes: [],
      selectedFile: null,
      selectedDiff: null,
      lastCommit: null,
    }),

  setSelectedFile: (file) => set({ selectedFile: file }),
  clearDiff: () => set({ selectedDiff: null, selectedFile: null }),
  clearError: () => set({ error: null }),

  refresh: async (opts) => {
    set({ isLoading: true, error: null });
    try {
      const data = await fetchGitStatus(opts);
      const currentSelected = get().selectedFile;
      const stillPresent = currentSelected
        ? data.files.some(
            (f) => f.path === currentSelected.path && f.staged === currentSelected.staged
          )
        : false;
      set({
        isRepository: data.isRepository,
        branch: data.branch,
        branches: data.branches,
        files: data.files,
        log: data.log,
        remotes: data.remotes,
        selectedFile: stillPresent ? currentSelected : null,
        selectedDiff: stillPresent ? get().selectedDiff : null,
        isLoading: false,
      });
      return true;
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to load Git status',
      });
      return false;
    }
  },

  stage: async (opts, path) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ files: GitFileStatus[] }>(opts, { action: 'stage', path });
      const cur = get().selectedDiff;
      set({
        files: res.files,
        selectedDiff: cur && cur.path === path && !cur.staged ? null : cur,
        isSubmitting: false,
      });
      return true;
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Stage failed' });
      return false;
    }
  },

  stageAll: async (opts) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ files: GitFileStatus[] }>(opts, { action: 'stageAll' });
      const cur = get().selectedDiff;
      set({
        files: res.files,
        selectedDiff: cur && !cur.staged ? null : cur,
        isSubmitting: false,
      });
      return true;
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Stage all failed' });
      return false;
    }
  },

  unstage: async (opts, path) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ files: GitFileStatus[] }>(opts, {
        action: 'unstage',
        path,
      });
      const cur = get().selectedDiff;
      set({
        files: res.files,
        selectedDiff: cur && cur.path === path && cur.staged ? null : cur,
        isSubmitting: false,
      });
      return true;
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Unstage failed' });
      return false;
    }
  },

  unstageAll: async (opts) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ files: GitFileStatus[] }>(opts, { action: 'unstageAll' });
      const cur = get().selectedDiff;
      set({
        files: res.files,
        selectedDiff: cur && cur.staged ? null : cur,
        isSubmitting: false,
      });
      return true;
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Unstage all failed',
      });
      return false;
    }
  },

  commit: async (opts, message) => {
    if (!message.trim()) {
      set({ error: 'Commit message cannot be empty.' });
      return null;
    }
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ ok: boolean; commit?: GitCommitInfo }>(opts, {
        action: 'commit',
        message: message.trim(),
      });
      set({ selectedDiff: null, selectedFile: null, lastCommit: res.commit ?? null });
      await get().refresh(opts);
      set({ isSubmitting: false });
      return (
        res.commit ?? {
          hash: 'HEAD',
          message: message.trim(),
          author: '',
          date: new Date().toISOString(),
        }
      );
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Commit failed' });
      return null;
    }
  },

  createBranch: async (opts, branch) => {
    const clean = branch.trim();
    if (!isSafeBranchName(clean)) {
      set({ error: `Invalid branch name: "${branch}"` });
      return false;
    }
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ branches: string[] }>(opts, {
        action: 'createBranch',
        branch: clean,
      });
      set({ branches: res.branches, isSubmitting: false });
      return true;
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Create branch failed',
      });
      return false;
    }
  },

  checkout: async (opts, branch) => {
    const clean = branch.trim();
    if (!isSafeBranchName(clean)) {
      set({ error: `Invalid branch name: "${branch}"` });
      return false;
    }
    set({ isSubmitting: true, error: null });
    try {
      await postGitAction(opts, { action: 'checkout', branch: clean });
      set({ selectedDiff: null, selectedFile: null });
      await get().refresh(opts);
      set({ isSubmitting: false });
      return true;
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Checkout failed' });
      return false;
    }
  },

  fetchDiff: async (opts, path, staged = false) => {
    set({ isLoading: true, error: null, selectedFile: { path, staged } });
    try {
      const res = await postGitAction<Partial<GitDiffResponse>>(opts, {
        action: 'diff',
        path,
        staged,
      });
      const diffContent: GitDiffContent = {
        path: res.path ?? path,
        staged: res.staged ?? staged,
        diff: res.diff ?? '',
        originalContent: res.originalContent ?? '',
        modifiedContent: res.modifiedContent ?? '',
        originalLabel: res.originalLabel ?? (staged ? 'HEAD' : 'Index'),
        modifiedLabel: res.modifiedLabel ?? (staged ? 'Index (Staged)' : 'Working Tree'),
        isBinary: Boolean(res.isBinary),
        truncated: Boolean(res.truncated),
      };
      set({
        selectedDiff: diffContent,
        isLoading: false,
      });
      return diffContent;
    } catch (err) {
      set({
        isLoading: false,
        selectedDiff: null,
        error: err instanceof Error ? err.message : 'Diff failed',
      });
      return null;
    }
  },
}));
