import { create } from 'zustand';
import type { FSNode, IDEProject, TimelineEntry } from '@/types/ide';
import {
  dbAddTimelineEntry,
  dbBatchUpdateFiles,
  dbDeleteFileNode,
  dbDeleteProject,
  dbGetProjectFiles,
  dbGetProjects,
  dbGetTimelineEntries,
  dbPutFileNode,
  dbPutProject,
  normalizeStorageError,
} from '@/services/storage/indexeddb';
import { createStarterProject } from '@/services/filesystem/starter-project';
import { inferLanguageFromFilename } from '@/services/filesystem/local-fs';

interface FileSystemState {
  isHydrated: boolean;
  projects: IDEProject[];
  activeProjectId: string;
  nodes: FSNode[];
  expandedFolders: Record<string, boolean>;
  selectedPath: string | null;
  timelineByFile: Record<string, TimelineEntry[]>;
  lastPersistenceError: string | null;

  hydrate: () => Promise<void>;
  clearPersistenceError: () => void;
  selectPath: (path: string | null) => void;
  toggleFolder: (path: string) => void;
  expandFolder: (path: string) => void;

  createNode: (parentPath: string, name: string, type: 'file' | 'folder', initialContent?: string) => Promise<FSNode | null>;
  renameNode: (oldPath: string, newName: string) => Promise<string | null>;
  deleteNode: (path: string) => Promise<void>;
  duplicateNode: (path: string) => Promise<FSNode | null>;
  moveNode: (sourcePath: string, targetFolderPath: string) => Promise<void>;
  saveFileContent: (path: string, content: string, source?: 'user' | 'ai' | 'git', label?: string) => Promise<void>;
  loadTimelineForFile: (path: string) => Promise<void>;

  createProject: (name: string, framework: IDEProject['framework']) => Promise<IDEProject>;
  importLocalDirectoryProject: (name: string, nodes: FSNode[]) => Promise<IDEProject>;
  switchProject: (projectId: string) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  toggleProjectFavorite: (projectId: string) => Promise<void>;
  toggleProjectArchive: (projectId: string) => Promise<void>;
  stageFile: (path: string) => Promise<void>;
  unstageFile: (path: string) => Promise<void>;
  commitStaged: (message: string) => Promise<number>;
  switchBranch: (branchName: string) => Promise<void>;
}

const ACTIVE_PROJECT_KEY = 'code-ide-active-project-id';

export const useFileSystemStore = create<FileSystemState>((set, get) => ({
  isHydrated: false,
  projects: [],
  activeProjectId: '',
  nodes: [],
  expandedFolders: { src: true, 'src/components': true, 'src/utils': true },
  selectedPath: null,
  timelineByFile: {},
  lastPersistenceError: null,

  clearPersistenceError: () => set({ lastPersistenceError: null }),

  hydrate: async () => {
    if (get().isHydrated) return;
    try {
      let projects = await dbGetProjects();
      if (projects.length === 0) {
        const starter = createStarterProject();
        await dbPutProject(starter.project);
        for (const node of starter.nodes) {
          await dbPutFileNode(node);
        }
        projects = [starter.project];
      }

      const savedId = typeof window !== 'undefined' ? localStorage.getItem(ACTIVE_PROJECT_KEY) : null;
      const activeProject = projects.find((p) => p.id === savedId) ?? projects[0];
      const files = await dbGetProjectFiles(activeProject.id);

      set({
        isHydrated: true,
        projects,
        activeProjectId: activeProject.id,
        nodes: files,
      });
    } catch {
      // Fallback in-memory starter if IndexedDB is unavailable in restricted context
      const starter = createStarterProject();
      set({
        isHydrated: true,
        projects: [starter.project],
        activeProjectId: starter.project.id,
        nodes: starter.nodes,
      });
    }
  },

  selectPath: (path) => set({ selectedPath: path }),

  toggleFolder: (path) =>
    set((s) => ({
      expandedFolders: {
        ...s.expandedFolders,
        [path]: !s.expandedFolders[path],
      },
    })),

  expandFolder: (path) =>
    set((s) => ({
      expandedFolders: {
        ...s.expandedFolders,
        [path]: true,
      },
    })),

  createNode: async (parentPath, name, type, initialContent = '') => {
    const cleanName = name.trim().replace(/^\/+|\/+$/g, '');
    if (!cleanName || cleanName === '.' || cleanName === '..' || cleanName.includes('..') || cleanName.includes('\0')) {
      return null;
    }
    const { activeProjectId, nodes } = get();
    const path = parentPath ? `${parentPath}/${cleanName}` : cleanName;
    if (nodes.some((n) => n.path === path)) return null;

    const now = Date.now();
    const newNode: FSNode = {
      id: `${activeProjectId}::${path}`,
      projectId: activeProjectId,
      name: cleanName,
      path,
      parentPath,
      type,
      content: type === 'file' ? initialContent : undefined,
      language: type === 'file' ? inferLanguageFromFilename(cleanName) : undefined,
      updatedAt: now,
      gitStatus: type === 'file' ? 'A' : null,
    };

    try {
      await dbPutFileNode(newNode);
      set((s) => ({
        nodes: [...s.nodes, newNode],
        expandedFolders: parentPath ? { ...s.expandedFolders, [parentPath]: true } : s.expandedFolders,
        selectedPath: path,
        lastPersistenceError: null,
      }));
    } catch (err) {
      if (typeof window !== 'undefined') {
        set({ lastPersistenceError: normalizeStorageError(err).message });
      } else {
        set((s) => ({
          nodes: [...s.nodes, newNode],
          expandedFolders: parentPath ? { ...s.expandedFolders, [parentPath]: true } : s.expandedFolders,
          selectedPath: path,
        }));
      }
    }
    if (type === 'file' && typeof window !== 'undefined') {
      import('./workspace.store')
        .then(({ useWorkspaceStore }) => {
          const ws = useWorkspaceStore.getState();
          if (ws.activeWorkspaceId) {
            return ws.saveCloudFile(path, initialContent);
          }
          return undefined;
        })
        .catch(() => undefined);
    }
    return newNode;
  },

  renameNode: async (oldPath, newName) => {
    const cleanName = newName.trim().replace(/^\/+|\/+$/g, '');
    if (!cleanName || cleanName === '.' || cleanName === '..' || cleanName.includes('..') || cleanName.includes('\0')) {
      return null;
    }
    const { activeProjectId, nodes } = get();
    const target = nodes.find((n) => n.path === oldPath);
    if (!target) return null;

    const newPath = target.parentPath ? `${target.parentPath}/${cleanName}` : cleanName;
    if (newPath === oldPath || nodes.some((n) => n.path === newPath)) return null;

    const updatedNodes: FSNode[] = [];
    const deletedIds: string[] = [];

    for (const node of nodes) {
      if (node.path === oldPath) {
        deletedIds.push(node.id);
        updatedNodes.push({
          ...node,
          id: `${activeProjectId}::${newPath}`,
          name: cleanName,
          path: newPath,
          language: node.type === 'file' ? inferLanguageFromFilename(cleanName) : undefined,
          updatedAt: Date.now(),
        });
      } else if (target.type === 'folder' && node.path.startsWith(`${oldPath}/`)) {
        deletedIds.push(node.id);
        const suffix = node.path.slice(oldPath.length);
        const childNewPath = `${newPath}${suffix}`;
        const parts = childNewPath.split('/');
        updatedNodes.push({
          ...node,
          id: `${activeProjectId}::${childNewPath}`,
          path: childNewPath,
          parentPath: parts.slice(0, -1).join('/'),
          updatedAt: Date.now(),
        });
      } else {
        updatedNodes.push(node);
      }
    }

    const nodesToPut = updatedNodes.filter(
      (node) => node.path === newPath || node.path.startsWith(`${newPath}/`)
    );
    try {
      await dbBatchUpdateFiles(deletedIds, nodesToPut);
      set({ nodes: updatedNodes, selectedPath: newPath, lastPersistenceError: null });
    } catch (err) {
      if (typeof window !== 'undefined') {
        set({ lastPersistenceError: normalizeStorageError(err).message });
        return null;
      }
      set({ nodes: updatedNodes, selectedPath: newPath });
    }
    if (typeof window !== 'undefined') {
      import('./workspace.store')
        .then(({ useWorkspaceStore }) => {
          const ws = useWorkspaceStore.getState();
          if (ws.activeWorkspaceId) {
            return ws.renameCloudFile(oldPath, newPath);
          }
          return undefined;
        })
        .catch(() => undefined);
    }
    return newPath;
  },

  deleteNode: async (path) => {
    const { nodes } = get();
    const target = nodes.find((n) => n.path === path);
    if (!target) return;

    const toDelete = nodes.filter(
      (n) => n.path === path || (target.type === 'folder' && n.path.startsWith(`${path}/`))
    );
    try {
      await dbBatchUpdateFiles(
        toDelete.map((n) => n.id),
        []
      );
      set((s) => ({
        nodes: s.nodes.filter((n) => !toDelete.some((d) => d.id === n.id)),
        selectedPath: s.selectedPath === path ? null : s.selectedPath,
        lastPersistenceError: null,
      }));
    } catch (err) {
      if (typeof window !== 'undefined') {
        set({ lastPersistenceError: normalizeStorageError(err).message });
      } else {
        set((s) => ({
          nodes: s.nodes.filter((n) => !toDelete.some((d) => d.id === n.id)),
          selectedPath: s.selectedPath === path ? null : s.selectedPath,
        }));
      }
    }

    if (typeof window !== 'undefined') {
      import('./workspace.store')
        .then(({ useWorkspaceStore }) => {
          const ws = useWorkspaceStore.getState();
          if (ws.activeWorkspaceId) {
            return ws.deleteCloudFile(path);
          }
          return undefined;
        })
        .catch(() => undefined);
    }
  },

  duplicateNode: async (path) => {
    const { nodes } = get();
    const target = nodes.find((n) => n.path === path);
    if (!target || target.type !== 'file') return null;

    const dotIdx = target.name.lastIndexOf('.');
    const base = dotIdx > 0 ? target.name.slice(0, dotIdx) : target.name;
    const ext = dotIdx > 0 ? target.name.slice(dotIdx) : '';

    let counter = 1;
    let candidateName = `${base}.copy${ext}`;
    let candidatePath = target.parentPath ? `${target.parentPath}/${candidateName}` : candidateName;
    while (nodes.some((n) => n.path === candidatePath)) {
      counter += 1;
      candidateName = `${base}.copy${counter}${ext}`;
      candidatePath = target.parentPath ? `${target.parentPath}/${candidateName}` : candidateName;
    }

    return get().createNode(target.parentPath, candidateName, 'file', target.content ?? '');
  },

  moveNode: async (sourcePath, targetFolderPath) => {
    const { activeProjectId, nodes } = get();
    const source = nodes.find((n) => n.path === sourcePath);
    if (!source || source.parentPath === targetFolderPath) return;
    if (source.type === 'folder' && (targetFolderPath === sourcePath || targetFolderPath.startsWith(`${sourcePath}/`))) {
      return;
    }

    const newPath = targetFolderPath ? `${targetFolderPath}/${source.name}` : source.name;
    if (nodes.some((n) => n.path === newPath)) return;

    const deletedIds: string[] = [];
    const updatedNodes = nodes.map((node) => {
      if (node.path === sourcePath) {
        deletedIds.push(node.id);
        return {
          ...node,
          id: `${activeProjectId}::${newPath}`,
          path: newPath,
          parentPath: targetFolderPath,
          updatedAt: Date.now(),
        };
      }
      if (source.type === 'folder' && node.path.startsWith(`${sourcePath}/`)) {
        deletedIds.push(node.id);
        const suffix = node.path.slice(sourcePath.length);
        const childNewPath = `${newPath}${suffix}`;
        const parts = childNewPath.split('/');
        return {
          ...node,
          id: `${activeProjectId}::${childNewPath}`,
          path: childNewPath,
          parentPath: parts.slice(0, -1).join('/'),
          updatedAt: Date.now(),
        };
      }
      return node;
    });

    for (const id of deletedIds) {
      await dbDeleteFileNode(id).catch(() => undefined);
    }
    for (const node of updatedNodes) {
      if (node.path === newPath || node.path.startsWith(`${newPath}/`)) {
        await dbPutFileNode(node).catch(() => undefined);
      }
    }

    set({ nodes: updatedNodes, selectedPath: newPath });
  },

  saveFileContent: async (path, content, source = 'user', label) => {
    const { activeProjectId, nodes } = get();
    const existing = nodes.find((n) => n.path === path && n.type === 'file');
    if (!existing) return;

    const now = Date.now();
    const updated: FSNode = {
      ...existing,
      content,
      updatedAt: now,
      gitStatus: existing.gitStatus === 'A' ? 'A' : 'M',
    };

    await dbPutFileNode(updated).catch(() => undefined);

    const timelineEntry: TimelineEntry & { projectId: string } = {
      id: `tl-${now}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: activeProjectId,
      filePath: path,
      timestamp: now,
      label: label ?? (source === 'ai' ? 'Applied AI Diff' : 'Saved file'),
      source,
      snapshotContent: content,
    };
    await dbAddTimelineEntry(timelineEntry).catch(() => undefined);

    if (typeof window !== 'undefined') {
      import('./workspace.store')
        .then(({ useWorkspaceStore }) => {
          const ws = useWorkspaceStore.getState();
          if (ws.activeWorkspaceId) {
            return ws.saveCloudFile(path, content);
          }
          return undefined;
        })
        .catch(() => undefined);
    }

    set((s) => ({
      nodes: s.nodes.map((n) => (n.path === path ? updated : n)),
      timelineByFile: {
        ...s.timelineByFile,
        [path]: [timelineEntry, ...(s.timelineByFile[path] ?? [])].slice(0, 30),
      },
    }));
  },

  loadTimelineForFile: async (path) => {
    const { activeProjectId } = get();
    const entries = await dbGetTimelineEntries(activeProjectId, path).catch(() => []);
    set((s) => ({
      timelineByFile: { ...s.timelineByFile, [path]: entries },
    }));
  },

  createProject: async (name, framework) => {
    const now = Date.now();
    const id = `proj-${now}`;
    const project: IDEProject = {
      id,
      name: name.trim() || 'untitled-project',
      framework,
      description: `${framework} project created in CODE IDE`,
      createdAt: now,
      updatedAt: now,
      favorite: false,
      archived: false,
      branch: 'main',
      source: 'virtual',
    };

    const defaultFiles: FSNode[] = [
      {
        id: `${id}::src`,
        projectId: id,
        name: 'src',
        path: 'src',
        parentPath: '',
        type: 'folder',
        updatedAt: now,
      },
      {
        id: `${id}::package.json`,
        projectId: id,
        name: 'package.json',
        path: 'package.json',
        parentPath: '',
        type: 'file',
        language: 'json',
        content: JSON.stringify({ name: project.name, version: '0.1.0', framework }, null, 2),
        updatedAt: now,
        gitStatus: 'A',
      },
      {
        id: `${id}::src/index.ts`,
        projectId: id,
        name: 'index.ts',
        path: 'src/index.ts',
        parentPath: 'src',
        type: 'file',
        language: 'typescript',
        content: `export function bootstrap() {\n  return '${project.name} ready';\n}\n`,
        updatedAt: now,
        gitStatus: 'A',
      },
    ];

    await dbPutProject(project).catch(() => undefined);
    for (const f of defaultFiles) {
      await dbPutFileNode(f).catch(() => undefined);
    }
    if (typeof window !== 'undefined') localStorage.setItem(ACTIVE_PROJECT_KEY, id);

    set((s) => ({
      projects: [...s.projects, project],
      activeProjectId: id,
      nodes: defaultFiles,
      expandedFolders: { src: true },
      selectedPath: 'src/index.ts',
    }));
    return project;
  },

  importLocalDirectoryProject: async (name, importedNodes) => {
    const now = Date.now();
    const id = `local-${now}`;
    const project: IDEProject = {
      id,
      name,
      framework: 'typescript',
      description: 'Imported from local filesystem via File System Access API',
      createdAt: now,
      updatedAt: now,
      favorite: false,
      archived: false,
      branch: 'main',
      source: 'local-fs',
    };

    const normalized = importedNodes.map((n) => ({
      ...n,
      id: `${id}::${n.path}`,
      projectId: id,
    }));

    await dbPutProject(project).catch(() => undefined);
    for (const f of normalized) {
      await dbPutFileNode(f).catch(() => undefined);
    }
    if (typeof window !== 'undefined') localStorage.setItem(ACTIVE_PROJECT_KEY, id);

    set((s) => ({
      projects: [...s.projects, project],
      activeProjectId: id,
      nodes: normalized,
      expandedFolders: {},
      selectedPath: null,
    }));
    return project;
  },

  switchProject: async (projectId) => {
    const files = await dbGetProjectFiles(projectId).catch(() => []);
    if (typeof window !== 'undefined') localStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
    set({
      activeProjectId: projectId,
      nodes: files,
      selectedPath: null,
    });
  },

  deleteProject: async (projectId) => {
    const { projects, activeProjectId } = get();
    if (projects.length <= 1) return;
    await dbDeleteProject(projectId).catch(() => undefined);
    const remaining = projects.filter((p) => p.id !== projectId);
    const nextActive = activeProjectId === projectId ? remaining[0].id : activeProjectId;
    const files = await dbGetProjectFiles(nextActive).catch(() => []);
    if (typeof window !== 'undefined') localStorage.setItem(ACTIVE_PROJECT_KEY, nextActive);
    set({
      projects: remaining,
      activeProjectId: nextActive,
      nodes: files,
      selectedPath: null,
    });
  },

  toggleProjectFavorite: async (projectId) => {
    const target = get().projects.find((p) => p.id === projectId);
    if (!target) return;
    const updated = { ...target, favorite: !target.favorite };
    await dbPutProject(updated).catch(() => undefined);
    set((s) => ({
      projects: s.projects.map((p) => (p.id === projectId ? updated : p)),
    }));
  },

  toggleProjectArchive: async (projectId) => {
    const target = get().projects.find((p) => p.id === projectId);
    if (!target) return;
    const updated = { ...target, archived: !target.archived };
    await dbPutProject(updated).catch(() => undefined);
    set((s) => ({
      projects: s.projects.map((p) => (p.id === projectId ? updated : p)),
    }));
  },

  stageFile: async (path) => {
    const node = get().nodes.find((n) => n.path === path);
    if (!node) return;
    const updated: FSNode = { ...node, gitStatus: 'A' };
    await dbPutFileNode(updated).catch(() => undefined);
    set((s) => ({
      nodes: s.nodes.map((n) => (n.path === path ? updated : n)),
    }));
  },

  unstageFile: async (path) => {
    const node = get().nodes.find((n) => n.path === path);
    if (!node) return;
    const updated: FSNode = { ...node, gitStatus: 'M' };
    await dbPutFileNode(updated).catch(() => undefined);
    set((s) => ({
      nodes: s.nodes.map((n) => (n.path === path ? updated : n)),
    }));
  },

  commitStaged: async (message) => {
    if (!message.trim()) return 0;
    const { nodes } = get();
    let count = 0;
    const nextNodes: FSNode[] = [];
    for (const n of nodes) {
      if (n.gitStatus === 'A' || n.gitStatus === 'M') {
        count += 1;
        const cleanNode: FSNode = { ...n, gitStatus: null };
        await dbPutFileNode(cleanNode).catch(() => undefined);
        nextNodes.push(cleanNode);
      } else {
        nextNodes.push(n);
      }
    }
    set({ nodes: nextNodes });
    return count;
  },

  switchBranch: async (branchName) => {
    const { activeProjectId, projects } = get();
    const proj = projects.find((p) => p.id === activeProjectId);
    if (!proj || !branchName.trim()) return;
    const updated = { ...proj, branch: branchName.trim(), updatedAt: Date.now() };
    await dbPutProject(updated).catch(() => undefined);
    set((s) => ({
      projects: s.projects.map((p) => (p.id === activeProjectId ? updated : p)),
    }));
  },
}));
