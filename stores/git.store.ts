import { create } from 'zustand';
import type { GitCommitInfo, GitFileStatus, GitRemoteInfo } from '@/services/git/GitTypes';
import { fetchGitStatus, postGitAction, type GitClientOptions } from '@/services/git/git-client';

interface GitState {
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  isRepository: boolean;
  branch: string | null;
  branches: string[];
  files: GitFileStatus[];
  log: GitCommitInfo[];
  remotes: GitRemoteInfo[];
  selectedDiff: { path: string; staged: boolean; diff: string; truncated: boolean } | null;

  refresh: (opts: GitClientOptions) => Promise<void>;
  stage: (opts: GitClientOptions, path: string) => Promise<void>;
  unstage: (opts: GitClientOptions, path: string) => Promise<void>;
  commit: (opts: GitClientOptions, message: string) => Promise<void>;
  createBranch: (opts: GitClientOptions, branch: string) => Promise<void>;
  checkout: (opts: GitClientOptions, branch: string) => Promise<void>;
  fetchDiff: (opts: GitClientOptions, path: string, staged?: boolean) => Promise<void>;
  clearError: () => void;
}

export const useGitStore = create<GitState>((set, get) => ({
  isLoading: false,
  isSubmitting: false,
  error: null,
  isRepository: false,
  branch: null,
  branches: [],
  files: [],
  log: [],
  remotes: [],
  selectedDiff: null,

  clearError: () => set({ error: null }),

  refresh: async (opts) => {
    set({ isLoading: true, error: null });
    try {
      const data = await fetchGitStatus(opts);
      set({
        isRepository: data.isRepository,
        branch: data.branch,
        branches: data.branches,
        files: data.files,
        log: data.log,
        remotes: data.remotes,
        isLoading: false,
      });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to load Git status',
      });
    }
  },

  stage: async (opts, path) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ files: GitFileStatus[] }>(opts, { action: 'stage', path });
      set({ files: res.files, isSubmitting: false });
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Stage failed' });
    }
  },

  unstage: async (opts, path) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ files: GitFileStatus[] }>(opts, { action: 'unstage', path });
      set({ files: res.files, isSubmitting: false });
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Unstage failed' });
    }
  },

  commit: async (opts, message) => {
    if (!message.trim()) {
      set({ error: 'Commit message cannot be empty.' });
      return;
    }
    set({ isSubmitting: true, error: null });
    try {
      await postGitAction(opts, { action: 'commit', message });
      await get().refresh(opts);
      set({ isSubmitting: false });
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Commit failed' });
    }
  },

  createBranch: async (opts, branch) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await postGitAction<{ branches: string[] }>(opts, {
        action: 'createBranch',
        branch,
      });
      set({ branches: res.branches, isSubmitting: false });
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Create branch failed',
      });
    }
  },

  checkout: async (opts, branch) => {
    set({ isSubmitting: true, error: null });
    try {
      await postGitAction(opts, { action: 'checkout', branch });
      await get().refresh(opts);
      set({ isSubmitting: false });
    } catch (err) {
      set({ isSubmitting: false, error: err instanceof Error ? err.message : 'Checkout failed' });
    }
  },

  fetchDiff: async (opts, path, staged = false) => {
    set({ isLoading: true, error: null });
    try {
      const res = await postGitAction<{ diff: string; truncated: boolean }>(opts, {
        action: 'diff',
        path,
        staged,
      });
      set({
        selectedDiff: { path, staged, diff: res.diff, truncated: res.truncated },
        isLoading: false,
      });
    } catch (err) {
      set({ isLoading: false, error: err instanceof Error ? err.message : 'Diff failed' });
    }
  },
}));
