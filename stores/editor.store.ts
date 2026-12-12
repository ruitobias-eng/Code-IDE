import { create } from 'zustand';
import type { EditorTab, InlineDiffProposal, SplitDirection } from '@/types/ide';
import { inferLanguageFromFilename } from '@/services/filesystem/local-fs';

interface NavigateRequest {
  path: string;
  line: number;
  column: number;
  nonce: number;
}

interface EditorState {
  tabs: EditorTab[];
  activeTabPath: string | null;
  secondaryTabPath: string | null;
  splitDirection: SplitDirection;
  showLivePreview: boolean;
  buffers: Record<string, string>;
  closedHistory: EditorTab[];
  cursorPosition: { line: number; column: number };
  activeDiff: InlineDiffProposal | null;
  navigateRequest: NavigateRequest | null;

  openFile: (path: string, content: string, language?: string) => void;
  closeTab: (path: string) => void;
  closeOtherTabs: (path: string) => void;
  closeTabsToRight: (path: string) => void;
  reopenLastClosed: () => void;
  setActiveTab: (path: string) => void;
  togglePinTab: (path: string) => void;
  toggleReadOnlyTab: (path: string) => void;
  reorderTabs: (fromPath: string, toPath: string) => void;

  updateBuffer: (path: string, content: string, savedContent?: string) => void;
  markSaved: (path: string) => void;
  renameTabPath: (oldPath: string, newPath: string) => void;

  setSplitDirection: (dir: SplitDirection, secondaryPath?: string | null) => void;
  toggleLivePreview: () => void;
  setCursorPosition: (line: number, column: number) => void;
  navigateTo: (path: string, line: number, column?: number) => void;

  proposeInlineDiff: (proposal: InlineDiffProposal) => void;
  clearInlineDiff: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  tabs: [],
  activeTabPath: null,
  secondaryTabPath: null,
  splitDirection: 'none',
  showLivePreview: false,
  buffers: {},
  closedHistory: [],
  cursorPosition: { line: 1, column: 1 },
  activeDiff: null,
  navigateRequest: null,

  openFile: (path, content, language) => {
    const state = get();
    const existing = state.tabs.find((t) => t.path === path);
    const name = path.split('/').pop() ?? path;
    const resolvedLang = language ?? inferLanguageFromFilename(name);

    if (existing) {
      set({
        activeTabPath: path,
        buffers: state.buffers[path] !== undefined ? state.buffers : { ...state.buffers, [path]: content },
      });
      return;
    }

    const newTab: EditorTab = {
      path,
      name,
      language: resolvedLang,
      isDirty: false,
      isPinned: false,
    };

    set({
      tabs: [...state.tabs, newTab],
      activeTabPath: path,
      buffers: { ...state.buffers, [path]: content },
    });
  },

  closeTab: (path) => {
    const state = get();
    const target = state.tabs.find((t) => t.path === path);
    if (!target) return;
    const idx = state.tabs.findIndex((t) => t.path === path);
    const nextTabs = state.tabs.filter((t) => t.path !== path);

    let nextActive = state.activeTabPath;
    if (state.activeTabPath === path) {
      nextActive = nextTabs[idx]?.path ?? nextTabs[idx - 1]?.path ?? null;
    }

    const nextBuffers = { ...state.buffers };
    delete nextBuffers[path];

    set({
      tabs: nextTabs,
      activeTabPath: nextActive,
      secondaryTabPath: state.secondaryTabPath === path ? null : state.secondaryTabPath,
      buffers: nextBuffers,
      closedHistory: [target, ...state.closedHistory].slice(0, 15),
    });
  },

  closeOtherTabs: (path) => {
    const state = get();
    const kept = state.tabs.filter((t) => t.path === path || t.isPinned);
    set({
      tabs: kept,
      activeTabPath: path,
    });
  },

  closeTabsToRight: (path) => {
    const state = get();
    const idx = state.tabs.findIndex((t) => t.path === path);
    if (idx === -1) return;
    const kept = state.tabs.filter((t, i) => i <= idx || t.isPinned);
    const activeStillExists = kept.some((t) => t.path === state.activeTabPath);
    set({
      tabs: kept,
      activeTabPath: activeStillExists ? state.activeTabPath : path,
    });
  },

  reopenLastClosed: () => {
    const state = get();
    const [last, ...rest] = state.closedHistory;
    if (!last) return;
    if (state.tabs.some((t) => t.path === last.path)) {
      set({ activeTabPath: last.path, closedHistory: rest });
      return;
    }
    set({
      tabs: [...state.tabs, last],
      activeTabPath: last.path,
      closedHistory: rest,
    });
  },

  setActiveTab: (path) => set({ activeTabPath: path }),

  togglePinTab: (path) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.path === path ? { ...t, isPinned: !t.isPinned } : t)),
    })),

  toggleReadOnlyTab: (path) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.path === path ? { ...t, isReadOnly: !t.isReadOnly } : t)),
    })),

  reorderTabs: (fromPath, toPath) => {
    if (fromPath === toPath) return;
    set((s) => {
      const list = [...s.tabs];
      const fromIdx = list.findIndex((t) => t.path === fromPath);
      const toIdx = list.findIndex((t) => t.path === toPath);
      if (fromIdx === -1 || toIdx === -1) return s;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { tabs: list };
    });
  },

  updateBuffer: (path, content, savedContent) =>
    set((s) => ({
      buffers: { ...s.buffers, [path]: content },
      tabs: s.tabs.map((t) =>
        t.path === path
          ? { ...t, isDirty: savedContent !== undefined ? content !== savedContent : true }
          : t
      ),
    })),

  markSaved: (path) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.path === path ? { ...t, isDirty: false } : t)),
    })),

  renameTabPath: (oldPath, newPath) =>
    set((s) => {
      const newName = newPath.split('/').pop() ?? newPath;
      const nextBuffers = { ...s.buffers };
      if (nextBuffers[oldPath] !== undefined) {
        nextBuffers[newPath] = nextBuffers[oldPath];
        delete nextBuffers[oldPath];
      }
      return {
        tabs: s.tabs.map((t) =>
          t.path === oldPath
            ? { ...t, path: newPath, name: newName, language: inferLanguageFromFilename(newName) }
            : t
        ),
        activeTabPath: s.activeTabPath === oldPath ? newPath : s.activeTabPath,
        secondaryTabPath: s.secondaryTabPath === oldPath ? newPath : s.secondaryTabPath,
        buffers: nextBuffers,
      };
    }),

  setSplitDirection: (dir, secondaryPath) =>
    set((s) => ({
      splitDirection: dir,
      secondaryTabPath:
        dir === 'none'
          ? null
          : secondaryPath ?? s.secondaryTabPath ?? s.tabs.find((t) => t.path !== s.activeTabPath)?.path ?? s.activeTabPath,
    })),

  toggleLivePreview: () =>
    set((s) => ({
      showLivePreview: !s.showLivePreview,
      splitDirection: !s.showLivePreview && s.splitDirection === 'none' ? 'vertical' : s.splitDirection,
    })),

  setCursorPosition: (line, column) => set({ cursorPosition: { line, column } }),

  navigateTo: (path, line, column = 1) =>
    set({
      activeTabPath: path,
      navigateRequest: { path, line, column, nonce: Date.now() },
    }),

  proposeInlineDiff: (proposal) => set({ activeDiff: proposal }),
  clearInlineDiff: () => set({ activeDiff: null }),
}));
