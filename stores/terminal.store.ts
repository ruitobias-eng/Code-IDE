import { create } from 'zustand';
import type { ActivePort, DiagnosticItem, OutputLogEntry, TerminalSession } from '@/types/ide';

export type WebRuntimeStatus = 'idle' | 'booting' | 'ready' | 'unsupported' | 'error';

interface TerminalState {
  sessions: TerminalSession[];
  activeSessionId: string;
  splitSessionId: string | null;
  diagnostics: DiagnosticItem[];
  outputLogs: OutputLogEntry[];
  ports: ActivePort[];
  debugLogs: Array<{ id: string; timestamp: number; level: 'info' | 'warn' | 'error'; message: string }>;
  runtimeStatus: WebRuntimeStatus;
  runtimeError: string | null;

  createSession: (profile?: 'code-sh' | 'bash') => string;
  closeSession: (id: string) => void;
  renameSession: (id: string, name: string) => void;
  setActiveSession: (id: string) => void;
  toggleSplitTerminal: () => void;

  setDiagnostics: (items: DiagnosticItem[]) => void;
  appendOutput: (channel: OutputLogEntry['channel'], level: OutputLogEntry['level'], message: string) => void;
  clearOutput: () => void;
  appendDebugLog: (level: 'info' | 'warn' | 'error', message: string) => void;
  clearDebugLogs: () => void;
  registerPort: (port: ActivePort) => void;
  removePort: (portNumber: number) => void;
  setRuntimeStatus: (status: WebRuntimeStatus, error?: string | null) => void;
}

const initialSessionId = 'term-1';
const INITIAL_BOOT_TIMESTAMP = 0;

export const useTerminalStore = create<TerminalState>((set, get) => ({
  sessions: [
    {
      id: initialSessionId,
      name: 'code-sh',
      cwd: '/',
      createdAt: INITIAL_BOOT_TIMESTAMP,
      profile: 'code-sh',
    },
  ],
  activeSessionId: initialSessionId,
  splitSessionId: null,
  diagnostics: [],
  outputLogs: [
    {
      id: 'init-1',
      channel: 'Application',
      timestamp: INITIAL_BOOT_TIMESTAMP,
      level: 'info',
      message: 'CODE IDE initialized. Virtual File System backed by IndexedDB.',
    },
  ],
  ports: [],
  debugLogs: [],
  runtimeStatus: 'idle',
  runtimeError: null,

  createSession: (profile = 'code-sh') => {
    const count = get().sessions.length + 1;
    const id = `term-${Date.now()}`;
    set((s) => ({
      sessions: [
        ...s.sessions,
        {
          id,
          name: `${profile} (${count})`,
          cwd: '/',
          createdAt: Date.now(),
          profile,
        },
      ],
      activeSessionId: id,
    }));
    return id;
  },

  closeSession: (id) => {
    const state = get();
    if (state.sessions.length <= 1) return;
    const next = state.sessions.filter((s) => s.id !== id);
    const nextActive = state.activeSessionId === id ? next[0].id : state.activeSessionId;
    set({
      sessions: next,
      activeSessionId: nextActive,
      splitSessionId: state.splitSessionId === id ? null : state.splitSessionId,
    });
  },

  renameSession: (id, name) =>
    set((s) => ({
      sessions: s.sessions.map((sess) => (sess.id === id ? { ...sess, name } : sess)),
    })),

  setActiveSession: (id) => set({ activeSessionId: id }),

  toggleSplitTerminal: () => {
    const state = get();
    if (state.splitSessionId) {
      set({ splitSessionId: null });
      return;
    }
    const other = state.sessions.find((s) => s.id !== state.activeSessionId);
    if (other) {
      set({ splitSessionId: other.id });
    } else {
      const newId = state.createSession('code-sh');
      set({ splitSessionId: newId, activeSessionId: state.activeSessionId });
    }
  },

  setDiagnostics: (items) => set({ diagnostics: items }),

  appendOutput: (channel, level, message) =>
    set((s) => ({
      outputLogs: [
        ...s.outputLogs.slice(-250),
        {
          id: `out-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          channel,
          timestamp: Date.now(),
          level,
          message,
        },
      ],
    })),

  clearOutput: () => set({ outputLogs: [] }),

  appendDebugLog: (level, message) =>
    set((s) => ({
      debugLogs: [
        ...s.debugLogs.slice(-200),
        {
          id: `dbg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          level,
          message,
        },
      ],
    })),

  clearDebugLogs: () => set({ debugLogs: [] }),

  registerPort: (port) =>
    set((s) => ({
      ports: [...s.ports.filter((p) => p.port !== port.port), port],
    })),

  removePort: (portNumber) =>
    set((s) => ({
      ports: s.ports.filter((p) => p.port !== portNumber),
    })),

  setRuntimeStatus: (runtimeStatus, runtimeError = null) =>
    set({ runtimeStatus, runtimeError }),
}));
