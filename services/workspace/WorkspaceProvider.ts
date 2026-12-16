import path from 'node:path';
import { WorkspaceManager } from './WorkspaceManager';
import { LocalFileSystemStorageProvider } from './WorkspaceStorage';

const globalForWorkspace = globalThis as typeof globalThis & {
  __codeIdeWorkspaceManager?: { root: string; instance: WorkspaceManager };
};

export function resolveCloudWorkspacesRoot(): string {
  return path.resolve(process.env.WORKSPACES_ROOT || path.join(process.cwd(), '.workspaces'));
}

export function getWorkspaceManager(customRootDir?: string): WorkspaceManager {
  if (customRootDir) {
    const resolved = path.resolve(customRootDir);
    return new WorkspaceManager(
      resolved,
      new LocalFileSystemStorageProvider(path.join(resolved, 'workspaces'))
    );
  }

  const root = resolveCloudWorkspacesRoot();
  if (
    !globalForWorkspace.__codeIdeWorkspaceManager ||
    globalForWorkspace.__codeIdeWorkspaceManager.root !== root
  ) {
    globalForWorkspace.__codeIdeWorkspaceManager = {
      root,
      instance: new WorkspaceManager(
        root,
        new LocalFileSystemStorageProvider(path.join(root, 'workspaces'))
      ),
    };
  }

  return globalForWorkspace.__codeIdeWorkspaceManager.instance;
}

export function resetDefaultWorkspaceManager(): void {
  globalForWorkspace.__codeIdeWorkspaceManager = undefined;
}
