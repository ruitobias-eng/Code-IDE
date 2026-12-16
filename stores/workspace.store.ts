import { create } from 'zustand';
import type {
  WorkspaceAuditEntry,
  WorkspaceCollaborator,
  WorkspaceCreateOptions,
  WorkspaceMetadata,
  WorkspaceRole,
  WorkspaceSnapshot,
  WorkspaceUsage,
  WorkspaceUserPresence,
} from '@/services/workspace/WorkspaceTypes';
import { workspaceClient, WorkspaceClientError } from '@/services/workspace/workspace-client';
import { useFileSystemStore } from './filesystem.store';
import { useGitStore } from './git.store';
import { inferLanguageFromFilename } from '@/services/filesystem/local-fs';
import type { FSNode } from '@/types/ide';

interface WorkspaceState {
  authToken: string | null;
  workspaces: Array<WorkspaceMetadata & { userRole: WorkspaceRole }>;
  activeWorkspaceId: string | null;
  activeWorkspace: (WorkspaceMetadata & { userRole: WorkspaceRole }) | null;
  activeUsage: WorkspaceUsage | null;
  collaborators: WorkspaceCollaborator[];
  presence: WorkspaceUserPresence[];
  snapshots: WorkspaceSnapshot[];
  auditLogs: WorkspaceAuditEntry[];
  isLoading: boolean;
  isSyncing: boolean;
  error: string | null;

  fileRevisions: Record<string, string>; // relativePath -> SHA-256 revision

  setAuthToken: (token: string | null) => void;
  clearSession: () => void;

  loadWorkspaces: (includeArchived?: boolean) => Promise<void>;
  createWorkspace: (options: WorkspaceCreateOptions) => Promise<WorkspaceMetadata>;
  openWorkspace: (workspaceId: string) => Promise<void>;
  closeWorkspace: () => Promise<void>;
  renameWorkspace: (workspaceId: string, newName: string) => Promise<void>;
  archiveWorkspace: (workspaceId: string) => Promise<void>;
  unarchiveWorkspace: (workspaceId: string) => Promise<void>;
  deleteWorkspace: (workspaceId: string, confirmName: string) => Promise<void>;

  refreshUsage: () => Promise<void>;
  syncActiveFiles: () => Promise<void>;
  saveCloudFile: (path: string, content: string) => Promise<void>;
  renameCloudFile: (oldPath: string, newPath: string) => Promise<void>;
  deleteCloudFile: (path: string) => Promise<void>;

  loadSnapshots: () => Promise<void>;
  createSnapshot: (label: string, description?: string) => Promise<WorkspaceSnapshot>;
  restoreSnapshot: (snapshotId: string) => Promise<void>;

  loadCollaborators: () => Promise<void>;
  addCollaborator: (userId: string, role: WorkspaceRole, email?: string) => Promise<void>;
  removeCollaborator: (userId: string) => Promise<void>;

  loadAuditLogs: (limit?: number) => Promise<void>;
  sendHeartbeat: (activeFilePath?: string) => Promise<void>;
  clearError: () => void;
}

const ACTIVE_WS_KEY = 'code-ide-active-cloud-workspace-id';

async function syncGitIfConnected(workspaceId: string) {
  const gitState = useGitStore.getState();
  if (gitState.connection && gitState.connection.workspaceId === workspaceId) {
    await gitState.refresh(gitState.connection).catch(() => undefined);
  }
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  authToken: null,
  workspaces: [],
  activeWorkspaceId: null,
  activeWorkspace: null,
  activeUsage: null,
  collaborators: [],
  presence: [],
  snapshots: [],
  auditLogs: [],
  isLoading: false,
  isSyncing: false,
  error: null,
  fileRevisions: {},

  clearError: () => set({ error: null }),

  setAuthToken: (token) => {
    const clean = token?.trim() || null;
    workspaceClient.setAuthToken(clean);
    set({ authToken: clean, error: null });
  },

  clearSession: () => {
    workspaceClient.setAuthToken(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(ACTIVE_WS_KEY);
    }
    set({
      authToken: null,
      workspaces: [],
      activeWorkspaceId: null,
      activeWorkspace: null,
      activeUsage: null,
      collaborators: [],
      presence: [],
      snapshots: [],
      auditLogs: [],
      fileRevisions: {},
      error: null,
    });
  },

  loadWorkspaces: async (includeArchived = false) => {
    if (!workspaceClient.getAuthToken()) {
      return;
    }
    set({ isLoading: true, error: null });
    try {
      const list = await workspaceClient.listWorkspaces(includeArchived);
      set({ workspaces: list, isLoading: false });

      const savedActiveId =
        typeof window !== 'undefined' ? localStorage.getItem(ACTIVE_WS_KEY) : null;
      if (savedActiveId && !get().activeWorkspaceId) {
        const found = list.find((w) => w.id === savedActiveId);
        if (found) {
          await get().openWorkspace(found.id);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load workspaces.';
      set({ error: msg, isLoading: false });
    }
  },

  createWorkspace: async (options) => {
    set({ isLoading: true, error: null });
    try {
      const { workspace } = await workspaceClient.createWorkspace(options);
      await get().loadWorkspaces(true);
      await get().openWorkspace(workspace.id);
      set({ isLoading: false });
      return workspace;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create workspace.';
      set({ error: msg, isLoading: false });
      throw err;
    }
  },

  openWorkspace: async (workspaceId: string) => {
    set({ isLoading: true, error: null });
    try {
      const { workspace, usage } = await workspaceClient.getWorkspace(workspaceId);
      await workspaceClient.openWorkspace(workspaceId);

      if (typeof window !== 'undefined') {
        localStorage.setItem(ACTIVE_WS_KEY, workspaceId);
      }

      set({
        activeWorkspaceId: workspaceId,
        activeWorkspace: workspace,
        activeUsage: usage,
        isLoading: false,
      });

      // Automatically sync Git store connection if token is present
      const token = workspaceClient.getAuthToken();
      if (token) {
        useGitStore.getState().setConnection({ workspaceId, token });
        useGitStore.getState().refresh({ workspaceId, token }).catch(() => undefined);
      }

      await get().syncActiveFiles();
      await Promise.all([
        get().loadSnapshots(),
        get().loadCollaborators(),
        get().sendHeartbeat(),
        workspace.userRole === 'owner' ? get().loadAuditLogs() : Promise.resolve(),
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to open workspace.';
      set({ error: msg, isLoading: false });
      throw err;
    }
  },

  closeWorkspace: async () => {
    const wsId = get().activeWorkspaceId;
    if (wsId && workspaceClient.getAuthToken()) {
      await workspaceClient.closeWorkspace(wsId).catch(() => undefined);
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem(ACTIVE_WS_KEY);
    }
    set({
      activeWorkspaceId: null,
      activeWorkspace: null,
      activeUsage: null,
      snapshots: [],
      collaborators: [],
      presence: [],
      auditLogs: [],
      fileRevisions: {},
    });
    // Restore local IndexedDB project nodes cleanly
    useFileSystemStore.setState({ isHydrated: false });
    await useFileSystemStore.getState().hydrate();
  },

  renameWorkspace: async (workspaceId: string, newName: string) => {
    try {
      const updated = await workspaceClient.renameWorkspace(workspaceId, newName);
      set((s) => ({
        workspaces: s.workspaces.map((w) =>
          w.id === workspaceId ? { ...w, name: updated.name, updatedAt: updated.updatedAt } : w
        ),
        activeWorkspace:
          s.activeWorkspaceId === workspaceId && s.activeWorkspace
            ? { ...s.activeWorkspace, name: updated.name, updatedAt: updated.updatedAt }
            : s.activeWorkspace,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Rename failed.';
      set({ error: msg });
      throw err;
    }
  },

  archiveWorkspace: async (workspaceId: string) => {
    try {
      const updated = await workspaceClient.archiveWorkspace(workspaceId);
      set((s) => ({
        workspaces: s.workspaces.map((w) =>
          w.id === workspaceId ? { ...w, status: updated.status } : w
        ),
        activeWorkspace:
          s.activeWorkspaceId === workspaceId && s.activeWorkspace
            ? { ...s.activeWorkspace, status: updated.status }
            : s.activeWorkspace,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Archive failed.';
      set({ error: msg });
      throw err;
    }
  },

  unarchiveWorkspace: async (workspaceId: string) => {
    try {
      const updated = await workspaceClient.unarchiveWorkspace(workspaceId);
      set((s) => ({
        workspaces: s.workspaces.map((w) =>
          w.id === workspaceId ? { ...w, status: updated.status } : w
        ),
        activeWorkspace:
          s.activeWorkspaceId === workspaceId && s.activeWorkspace
            ? { ...s.activeWorkspace, status: updated.status }
            : s.activeWorkspace,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unarchive failed.';
      set({ error: msg });
      throw err;
    }
  },

  deleteWorkspace: async (workspaceId: string, confirmName: string) => {
    try {
      await workspaceClient.deleteWorkspace(workspaceId, confirmName);
      if (get().activeWorkspaceId === workspaceId) {
        await get().closeWorkspace();
      }
      set((s) => ({
        workspaces: s.workspaces.filter((w) => w.id !== workspaceId),
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed.';
      set({ error: msg });
      throw err;
    }
  },

  refreshUsage: async () => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      const { usage } = await workspaceClient.getWorkspace(wsId);
      set({ activeUsage: usage });
    } catch {
      // ignore transient error
    }
  },

  syncActiveFiles: async () => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;

    set({ isSyncing: true });
    try {
      const files = await workspaceClient.listFiles(wsId);
      const revisions: Record<string, string> = {};
      const fsNodes: FSNode[] = [];

      for (const f of files) {
        revisions[f.path] = f.revision;
        const segments = f.path.split('/');
        const name = segments[segments.length - 1];
        const parentPath = segments.slice(0, -1).join('/');

        let content: string | undefined;
        if (f.type === 'file') {
          try {
            const res = await workspaceClient.readFile(wsId, f.path);
            content = res.content;
          } catch {
            content = '';
          }
        }

        fsNodes.push({
          id: `${wsId}::${f.path}`,
          projectId: wsId,
          name,
          path: f.path,
          parentPath,
          type: f.type === 'directory' ? 'folder' : 'file',
          language: f.type === 'file' ? inferLanguageFromFilename(name) : undefined,
          content,
          updatedAt: f.updatedAt,
        });
      }

      set({ fileRevisions: revisions, isSyncing: false });

      useFileSystemStore.setState({
        activeProjectId: wsId,
        nodes: fsNodes,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync files.';
      set({ error: msg, isSyncing: false });
    }
  },

  saveCloudFile: async (path: string, content: string) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;

    const currentRev = get().fileRevisions[path];
    try {
      const res = await workspaceClient.writeFile(wsId, path, content, {
        expectedRevision: currentRev,
      });

      set((s) => ({
        fileRevisions: {
          ...s.fileRevisions,
          [path]: res.revision,
        },
      }));

      await Promise.all([get().refreshUsage(), syncGitIfConnected(wsId)]);
    } catch (err) {
      if (err instanceof WorkspaceClientError && (err.status === 409 || err.status === 423)) {
        set({ error: err.message });
      } else {
        set({ error: err instanceof Error ? err.message : 'Save failed.' });
      }
      throw err;
    }
  },

  renameCloudFile: async (oldPath: string, newPath: string) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;

    try {
      const currentRev = get().fileRevisions[oldPath];
      const res = await workspaceClient.renameFile(wsId, oldPath, newPath, {
        expectedRevision: currentRev,
      });

      set((s) => {
        const next = { ...s.fileRevisions };
        delete next[oldPath];
        next[res.newPath] = res.stat.revision;
        return { fileRevisions: next };
      });

      await Promise.all([get().refreshUsage(), syncGitIfConnected(wsId)]);
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Rename failed.' });
      throw err;
    }
  },

  deleteCloudFile: async (path: string) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;

    try {
      await workspaceClient.deleteFile(wsId, path);
      set((s) => {
        const next = { ...s.fileRevisions };
        delete next[path];
        return { fileRevisions: next };
      });
      await Promise.all([get().refreshUsage(), syncGitIfConnected(wsId)]);
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Delete failed.' });
      throw err;
    }
  },

  loadSnapshots: async () => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      const list = await workspaceClient.listSnapshots(wsId);
      set({ snapshots: list });
    } catch {
      // ignore
    }
  },

  createSnapshot: async (label: string, description?: string) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) throw new Error('No active workspace');
    try {
      const snapshot = await workspaceClient.createSnapshot(wsId, label, description);
      await Promise.all([get().loadSnapshots(), get().loadAuditLogs()]);
      return snapshot;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Snapshot failed.' });
      throw err;
    }
  },

  restoreSnapshot: async (snapshotId: string) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) throw new Error('No active workspace');
    try {
      await workspaceClient.restoreSnapshot(wsId, snapshotId);
      await Promise.all([
        get().syncActiveFiles(),
        get().refreshUsage(),
        get().loadAuditLogs(),
        syncGitIfConnected(wsId),
      ]);
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Restore failed.' });
      throw err;
    }
  },

  loadCollaborators: async () => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      const { collaborators } = await workspaceClient.listCollaborators(wsId);
      set({ collaborators });
    } catch {
      // ignore
    }
  },

  addCollaborator: async (userId: string, role: WorkspaceRole, email?: string) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      await workspaceClient.addCollaborator(wsId, userId, role, email);
      await Promise.all([get().loadCollaborators(), get().loadAuditLogs()]);
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to add collaborator.' });
      throw err;
    }
  },

  removeCollaborator: async (userId: string) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      await workspaceClient.removeCollaborator(wsId, userId);
      await Promise.all([get().loadCollaborators(), get().loadAuditLogs()]);
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to remove collaborator.' });
      throw err;
    }
  },

  loadAuditLogs: async (limit = 50) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      const logs = await workspaceClient.listAuditLogs(wsId, limit);
      set({ auditLogs: logs });
    } catch {
      // Viewers or transient failures don't block UI
    }
  },

  sendHeartbeat: async (activeFilePath?: string) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    try {
      const presence = await workspaceClient.sendHeartbeat(wsId, activeFilePath);
      set({ presence });
    } catch {
      // ignore
    }
  },
}));
