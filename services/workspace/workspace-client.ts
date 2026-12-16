import type {
  FileReadResult,
  FileRenameResult,
  FileWriteResult,
  WorkspaceAuditEntry,
  WorkspaceCollaborator,
  WorkspaceCreateOptions,
  WorkspaceFileLock,
  WorkspaceFileStat,
  WorkspaceMetadata,
  WorkspaceRole,
  WorkspaceSnapshot,
  WorkspaceUsage,
  WorkspaceUserPresence,
} from './WorkspaceTypes';

export class WorkspaceClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly currentRevision?: string;
  readonly lockedBy?: string;

  constructor(
    message: string,
    status: number,
    code: string,
    extra?: { currentRevision?: string; lockedBy?: string }
  ) {
    super(message);
    this.name = 'WorkspaceClientError';
    this.status = status;
    this.code = code;
    this.currentRevision = extra?.currentRevision;
    this.lockedBy = extra?.lockedBy;
  }
}

export class WorkspaceClient {
  // Held strictly in memory (never automatically persisted to localStorage)
  private token: string | null = null;
  private baseUrl = '';

  setAuthToken(token: string | null) {
    this.token = token?.trim() || null;
  }

  getAuthToken(): string | null {
    return this.token;
  }

  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = this.getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      cache: 'no-store',
      headers,
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new WorkspaceClientError(
        data.error || `HTTP error ${res.status}`,
        res.status,
        data.code || 'UNKNOWN_ERROR',
        {
          currentRevision: data.currentRevision,
          lockedBy: data.lockedBy,
        }
      );
    }

    return data as T;
  }

  async listWorkspaces(
    includeArchived = false
  ): Promise<Array<WorkspaceMetadata & { userRole: WorkspaceRole }>> {
    const data = await this.request<{
      workspaces: Array<WorkspaceMetadata & { userRole: WorkspaceRole }>;
    }>(`/api/workspaces?includeArchived=${includeArchived}`);
    return data.workspaces;
  }

  async createWorkspace(
    options: WorkspaceCreateOptions,
    customId?: string
  ): Promise<{ workspace: WorkspaceMetadata; userRole: WorkspaceRole }> {
    return this.request<{ workspace: WorkspaceMetadata; userRole: WorkspaceRole }>(
      '/api/workspaces',
      {
        method: 'POST',
        body: JSON.stringify({ ...options, customId }),
      }
    );
  }

  async getWorkspace(
    workspaceId: string
  ): Promise<{ workspace: WorkspaceMetadata & { userRole: WorkspaceRole }; usage: WorkspaceUsage }> {
    return this.request<{
      workspace: WorkspaceMetadata & { userRole: WorkspaceRole };
      usage: WorkspaceUsage;
    }>(`/api/workspaces/${encodeURIComponent(workspaceId)}`);
  }

  async renameWorkspace(workspaceId: string, newName: string): Promise<WorkspaceMetadata> {
    const data = await this.request<{ workspace: WorkspaceMetadata }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action: 'rename', name: newName }),
      }
    );
    return data.workspace;
  }

  async archiveWorkspace(workspaceId: string): Promise<WorkspaceMetadata> {
    const data = await this.request<{ workspace: WorkspaceMetadata }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action: 'archive' }),
      }
    );
    return data.workspace;
  }

  async unarchiveWorkspace(workspaceId: string): Promise<WorkspaceMetadata> {
    const data = await this.request<{ workspace: WorkspaceMetadata }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action: 'unarchive' }),
      }
    );
    return data.workspace;
  }

  async openWorkspace(workspaceId: string): Promise<WorkspaceMetadata> {
    const data = await this.request<{ workspace: WorkspaceMetadata }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action: 'open' }),
      }
    );
    return data.workspace;
  }

  async closeWorkspace(workspaceId: string): Promise<void> {
    await this.request<{ success: boolean }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action: 'close' }),
      }
    );
  }

  async deleteWorkspace(workspaceId: string, confirmName: string): Promise<void> {
    await this.request<{ success: boolean }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ confirmName }),
      }
    );
  }

  async listFiles(workspaceId: string, dir = ''): Promise<WorkspaceFileStat[]> {
    const query = dir ? `?dir=${encodeURIComponent(dir)}` : '';
    const data = await this.request<{ files: WorkspaceFileStat[] }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/files${query}`
    );
    return data.files;
  }

  async readFile(workspaceId: string, filePath: string): Promise<FileReadResult> {
    const query = `?path=${encodeURIComponent(filePath)}`;
    const data = await this.request<{ file: FileReadResult }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/files${query}`
    );
    return data.file;
  }

  async writeFile(
    workspaceId: string,
    filePath: string,
    content: string,
    options?: { expectedRevision?: string; lockToken?: string; createOnly?: boolean }
  ): Promise<FileWriteResult> {
    const data = await this.request<{ file: FileWriteResult }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/files`,
      {
        method: 'POST',
        body: JSON.stringify({
          path: filePath,
          content,
          expectedRevision: options?.expectedRevision,
          lockToken: options?.lockToken,
          createOnly: options?.createOnly,
        }),
      }
    );
    return data.file;
  }

  async renameFile(
    workspaceId: string,
    oldPath: string,
    newPath: string,
    options?: { overwrite?: boolean; expectedRevision?: string; lockToken?: string }
  ): Promise<FileRenameResult> {
    const data = await this.request<{ renamed: FileRenameResult }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/files`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          oldPath,
          newPath,
          overwrite: options?.overwrite,
          expectedRevision: options?.expectedRevision,
          lockToken: options?.lockToken,
        }),
      }
    );
    return data.renamed;
  }

  async deleteFile(workspaceId: string, filePath: string, lockToken?: string): Promise<void> {
    const query = `?path=${encodeURIComponent(filePath)}${
      lockToken ? `&lockToken=${encodeURIComponent(lockToken)}` : ''
    }`;
    await this.request<{ success: boolean }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/files${query}`,
      {
        method: 'DELETE',
      }
    );
  }

  async listSnapshots(workspaceId: string): Promise<WorkspaceSnapshot[]> {
    const data = await this.request<{ snapshots: WorkspaceSnapshot[] }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/snapshots`
    );
    return data.snapshots;
  }

  async createSnapshot(
    workspaceId: string,
    label: string,
    description?: string
  ): Promise<WorkspaceSnapshot> {
    const data = await this.request<{ snapshot: WorkspaceSnapshot }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/snapshots`,
      {
        method: 'POST',
        body: JSON.stringify({ label, description }),
      }
    );
    return data.snapshot;
  }

  async restoreSnapshot(workspaceId: string, snapshotId: string): Promise<void> {
    await this.request<{ success: boolean }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/snapshots/${encodeURIComponent(snapshotId)}/restore`,
      {
        method: 'POST',
      }
    );
  }

  async listCollaborators(
    workspaceId: string
  ): Promise<{ ownerId: string; collaborators: WorkspaceCollaborator[] }> {
    return this.request<{ ownerId: string; collaborators: WorkspaceCollaborator[] }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/collaborators`
    );
  }

  async addCollaborator(
    workspaceId: string,
    collaboratorUserId: string,
    role: WorkspaceRole,
    email?: string
  ): Promise<WorkspaceCollaborator> {
    const data = await this.request<{ collaborator: WorkspaceCollaborator }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/collaborators`,
      {
        method: 'POST',
        body: JSON.stringify({ collaboratorUserId, role, email }),
      }
    );
    return data.collaborator;
  }

  async removeCollaborator(workspaceId: string, collaboratorUserId: string): Promise<void> {
    const query = `?collaboratorUserId=${encodeURIComponent(collaboratorUserId)}`;
    await this.request<{ success: boolean }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/collaborators${query}`,
      {
        method: 'DELETE',
      }
    );
  }

  async sendHeartbeat(
    workspaceId: string,
    activeFilePath?: string,
    email?: string
  ): Promise<WorkspaceUserPresence[]> {
    const data = await this.request<{ presence: WorkspaceUserPresence[] }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/presence`,
      {
        method: 'POST',
        body: JSON.stringify({ activeFilePath, email }),
      }
    );
    return data.presence;
  }

  async getPresence(workspaceId: string): Promise<WorkspaceUserPresence[]> {
    const data = await this.request<{ presence: WorkspaceUserPresence[] }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/presence`
    );
    return data.presence;
  }

  async acquireFileLock(
    workspaceId: string,
    filePath: string,
    ttlMs?: number
  ): Promise<WorkspaceFileLock> {
    const data = await this.request<{ lock: WorkspaceFileLock }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/locks`,
      {
        method: 'POST',
        body: JSON.stringify({ path: filePath, ttlMs }),
      }
    );
    return data.lock;
  }

  async releaseFileLock(workspaceId: string, filePath: string, lockToken?: string): Promise<void> {
    const query = `?path=${encodeURIComponent(filePath)}${
      lockToken ? `&lockToken=${encodeURIComponent(lockToken)}` : ''
    }`;
    await this.request<{ success: boolean }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/locks${query}`,
      {
        method: 'DELETE',
      }
    );
  }

  async listAuditLogs(workspaceId: string, limit = 50): Promise<WorkspaceAuditEntry[]> {
    const data = await this.request<{ logs: WorkspaceAuditEntry[] }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/audit?limit=${limit}`
    );
    return data.logs;
  }
}

export const workspaceClient = new WorkspaceClient();
