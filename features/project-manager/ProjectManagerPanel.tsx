'use client';

import React, { useEffect, useState } from 'react';
import {
  Archive,
  Camera,
  Cloud,
  Download,
  Folder,
  FolderPlus,
  HardDrive,
  History,
  KeyRound,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useWorkspaceStore } from '@/stores/workspace.store';
import type { IDEProject } from '@/types/ide';
import type { WorkspaceFramework, WorkspaceRole } from '@/services/workspace/WorkspaceTypes';

const FRAMEWORKS: Array<{ value: WorkspaceFramework; label: string }> = [
  { value: 'react-vite', label: 'React + Vite' },
  { value: 'nextjs', label: 'Next.js App Router' },
  { value: 'typescript', label: 'TypeScript Library' },
  { value: 'mobile-expo', label: 'Expo / React Native' },
  { value: 'flutter', label: 'Flutter (Dart)' },
  { value: 'html', label: 'HTML / CSS / JS' },
];

export const ProjectManagerPanel: React.FC = () => {
  const {
    projects,
    activeProjectId,
    nodes,
    createProject,
    switchProject,
    deleteProject,
    toggleProjectFavorite,
    toggleProjectArchive,
  } = useFileSystemStore();

  const {
    authToken,
    workspaces,
    activeWorkspaceId,
    activeWorkspace,
    activeUsage,
    snapshots,
    collaborators,
    presence,
    auditLogs,
    isLoading,
    isSyncing,
    error,
    setAuthToken,
    clearSession,
    loadWorkspaces,
    createWorkspace,
    openWorkspace,
    closeWorkspace,
    renameWorkspace,
    archiveWorkspace,
    unarchiveWorkspace,
    deleteWorkspace,
    createSnapshot,
    restoreSnapshot,
    addCollaborator,
    removeCollaborator,
    loadAuditLogs,
    clearError,
  } = useWorkspaceStore();

  const [activeTab, setActiveTab] = useState<'cloud' | 'local'>('cloud');
  const [showArchived, setShowArchived] = useState(false);

  const [tokenDraft, setTokenDraft] = useState(authToken ?? '');
  const [newName, setNewName] = useState('');
  const [framework, setFramework] = useState<WorkspaceFramework>('react-vite');
  const [description, setDescription] = useState('');

  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState('');
  const [deleteConfirmWsId, setDeleteConfirmWsId] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const [activeSnapshotsWsId, setActiveSnapshotsWsId] = useState<string | null>(null);
  const [newSnapshotLabel, setNewSnapshotLabel] = useState('');

  const [activeCollabWsId, setActiveCollabWsId] = useState<string | null>(null);
  const [newCollabUserId, setNewCollabUserId] = useState('');
  const [newCollabRole, setNewCollabRole] = useState<WorkspaceRole>('editor');

  const [showAuditLog, setShowAuditLog] = useState(false);

  useEffect(() => {
    if (authToken) {
      loadWorkspaces(showArchived);
    }
  }, [authToken, loadWorkspaces, showArchived]);

  const handleConnectToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenDraft.trim()) return;
    setAuthToken(tokenDraft.trim());
    await loadWorkspaces(showArchived);
  };

  const handleCreateCloudWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await createWorkspace({
        name: newName.trim(),
        framework,
        description: description.trim(),
      });
      setNewName('');
      setDescription('');
    } catch {
      // handled in store
    }
  };

  const handleCreateLocalProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createProject(newName, framework as IDEProject['framework']);
    setNewName('');
  };

  const handleExportProject = () => {
    const active = projects.find((p) => p.id === activeProjectId);
    const exportName = activeWorkspace?.name ?? active?.name ?? 'workspace';
    const payload = {
      exportedAt: new Date().toISOString(),
      project: activeWorkspace ?? active ?? { id: activeProjectId, name: exportName },
      files: nodes.map((n) => ({
        path: n.path,
        type: n.type,
        language: n.language,
        content: n.content,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportName}.code-ide.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmDelete = async (wsId: string) => {
    try {
      await deleteWorkspace(wsId, deleteConfirmText);
      setDeleteConfirmWsId(null);
      setDeleteConfirmText('');
    } catch {
      // handled in store
    }
  };

  const handleSaveRename = async (wsId: string) => {
    if (!editNameValue.trim()) return;
    try {
      await renameWorkspace(wsId, editNameValue.trim());
      setEditingWsId(null);
      setEditNameValue('');
    } catch {
      // handled in store
    }
  };

  const handleCreateSnapshot = async () => {
    if (!newSnapshotLabel.trim()) return;
    try {
      await createSnapshot(newSnapshotLabel.trim());
      setNewSnapshotLabel('');
    } catch {
      // handled in store
    }
  };

  const handleAddCollaborator = async () => {
    if (!newCollabUserId.trim()) return;
    try {
      await addCollaborator(newCollabUserId.trim(), newCollabRole);
      setNewCollabUserId('');
    } catch {
      // handled in store
    }
  };

  const visibleLocalProjects = projects.filter((p) => (showArchived ? true : !p.archived));
  const visibleCloudWorkspaces = workspaces.filter((w) =>
    showArchived ? true : w.status !== 'archived'
  );

  return (
    <div className="flex flex-col h-full p-2.5 gap-2.5 text-xs overflow-y-auto">
      {/* Scope Selector Tabs */}
      <div className="flex border-b" style={{ borderColor: 'var(--ide-border)' }}>
        <button
          type="button"
          onClick={() => setActiveTab('cloud')}
          className={`flex-1 py-1.5 flex items-center justify-center gap-1.5 font-medium border-b-2 transition-colors ${
            activeTab === 'cloud'
              ? 'border-[var(--ide-accent)] text-[var(--ide-text)]'
              : 'border-transparent opacity-60 hover:opacity-100'
          }`}
        >
          <Cloud className="w-3.5 h-3.5 text-sky-400" />
          <span>Cloud Workspaces</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('local')}
          className={`flex-1 py-1.5 flex items-center justify-center gap-1.5 font-medium border-b-2 transition-colors ${
            activeTab === 'local'
              ? 'border-[var(--ide-accent)] text-[var(--ide-text)]'
              : 'border-transparent opacity-60 hover:opacity-100'
          }`}
        >
          <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
          <span>Local Projects</span>
        </button>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div className="p-2 border rounded bg-red-950/40 border-red-800 text-red-200 text-[11px] flex items-center justify-between gap-2">
          <span className="truncate">{error}</span>
          <button type="button" onClick={clearError} className="p-0.5 hover:text-white shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'cloud' && (
        <>
          {!authToken ? (
            <form
              onSubmit={handleConnectToken}
              className="flex flex-col gap-1.5 p-2 border"
              style={{ borderColor: 'var(--ide-border)', backgroundColor: 'var(--ide-elevated)' }}
            >
              <div className="flex items-center gap-1.5 font-semibold text-[11px]">
                <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                <span>Authenticate Session (JWT)</span>
              </div>
              <p className="text-[10px] opacity-70 leading-relaxed">
                Enter your session JWT (held strictly in memory) to access persistent server
                workspaces.
              </p>
              <input
                type="password"
                value={tokenDraft}
                onChange={(e) => setTokenDraft(e.target.value)}
                placeholder="Bearer JWT token"
                className="w-full px-2 py-1 border outline-none text-xs"
                style={{
                  backgroundColor: 'var(--ide-input)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
              <button
                type="submit"
                disabled={!tokenDraft.trim() || isLoading}
                className="w-full py-1.5 text-white font-medium disabled:opacity-40"
                style={{ backgroundColor: 'var(--ide-accent)' }}
              >
                Connect Session
              </button>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between text-[11px] opacity-80 pb-1 border-b" style={{ borderColor: 'var(--ide-border)' }}>
                <span className="text-emerald-400 font-medium">Session Authenticated</span>
                <button
                  type="button"
                  onClick={() => {
                    clearSession();
                    setTokenDraft('');
                  }}
                  className="flex items-center gap-1 opacity-75 hover:opacity-100 hover:text-red-400"
                >
                  <LogOut className="w-3 h-3" />
                  Sign Out
                </button>
              </div>

              {/* New Cloud Workspace Form */}
              <form
                onSubmit={handleCreateCloudWorkspace}
                className="flex flex-col gap-1.5 pb-2.5 border-b"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
                    New Cloud Workspace
                  </span>
                  <button
                    type="button"
                    onClick={() => loadWorkspaces(showArchived)}
                    title="Refresh workspaces"
                    className="p-1 opacity-70 hover:opacity-100"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="workspace-name (e.g. backend-api)"
                  className="w-full px-2 py-1 border outline-none text-xs"
                  style={{
                    backgroundColor: 'var(--ide-input)',
                    borderColor: 'var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                />
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Description (optional)"
                  className="w-full px-2 py-1 border outline-none text-xs"
                  style={{
                    backgroundColor: 'var(--ide-input)',
                    borderColor: 'var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                />
                <select
                  value={framework}
                  onChange={(e) => setFramework(e.target.value as WorkspaceFramework)}
                  className="w-full px-2 py-1 border outline-none text-xs"
                  style={{
                    backgroundColor: 'var(--ide-input)',
                    borderColor: 'var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                >
                  {FRAMEWORKS.map((fw) => (
                    <option key={fw.value} value={fw.value}>
                      {fw.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    disabled={!newName.trim() || isLoading}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-white disabled:opacity-40"
                    style={{ backgroundColor: 'var(--ide-accent)' }}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Provision
                  </button>
                  <button
                    type="button"
                    onClick={handleExportProject}
                    title="Export active workspace as JSON"
                    className="px-2.5 py-1.5 border hover:bg-[var(--ide-hover)] flex items-center gap-1"
                    style={{ borderColor: 'var(--ide-border)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>
                </div>
              </form>

              {/* Active Cloud Workspace Card */}
              {activeWorkspace && activeUsage && (
                <div
                  className="p-2 border space-y-1.5"
                  style={{
                    borderColor: 'var(--ide-accent)',
                    backgroundColor: 'var(--ide-elevated)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs flex items-center gap-1.5 text-sky-400 truncate">
                      <Cloud className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{activeWorkspace.name}</span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="px-1.5 py-0.5 text-[9px] rounded uppercase font-bold tracking-wider bg-sky-950 text-sky-300 border border-sky-800">
                        {activeWorkspace.userRole}
                      </span>
                      {activeWorkspace.userRole === 'owner' && (
                        <button
                          type="button"
                          title="Audit Log"
                          onClick={() => {
                            const next = !showAuditLog;
                            setShowAuditLog(next);
                            if (next) loadAuditLogs();
                          }}
                          className="p-0.5 opacity-70 hover:opacity-100"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        title="Close Cloud Workspace"
                        onClick={() => closeWorkspace()}
                        className="p-0.5 opacity-70 hover:opacity-100"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Storage Quota */}
                  <div className="space-y-1 text-[11px] opacity-80 font-mono-tabular">
                    <div className="flex justify-between">
                      <span>Quota:</span>
                      <span>
                        {(activeUsage.totalBytes / 1024 / 1024).toFixed(2)} MB /{' '}
                        {(activeUsage.quota.maxBytes / 1024 / 1024).toFixed(0)} MB (
                        {activeUsage.percentBytesUsed}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-neutral-800 rounded overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          activeUsage.percentBytesUsed > 80 ? 'bg-amber-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${Math.min(100, activeUsage.percentBytesUsed)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] opacity-75">
                      <span>
                        Files: {activeUsage.fileCount} / {activeUsage.quota.maxFiles}
                      </span>
                      {isSyncing && <span className="text-amber-400 animate-pulse">Syncing...</span>}
                    </div>
                  </div>

                  {/* Presence (polling heartbeat based, no WebSocket) */}
                  {presence.length > 0 && (
                    <div
                      className="pt-1 border-t flex items-center gap-1.5 text-[10px] opacity-75"
                      style={{ borderColor: 'var(--ide-border)' }}
                    >
                      <Users className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate">
                        Active ({presence.length}): {presence.map((p) => p.userId).join(', ')}
                      </span>
                    </div>
                  )}

                  {/* Audit Trail Drawer */}
                  {showAuditLog && (
                    <div
                      className="pt-1.5 border-t space-y-1 text-[10px]"
                      style={{ borderColor: 'var(--ide-border)' }}
                    >
                      <div className="font-semibold opacity-80">Recent Audit Trail</div>
                      <div className="max-h-28 overflow-y-auto space-y-0.5 font-mono-tabular">
                        {auditLogs.length === 0 ? (
                          <div className="opacity-50 italic">No audit records.</div>
                        ) : (
                          auditLogs.slice(0, 15).map((entry) => (
                            <div key={entry.id} className="truncate opacity-80">
                              <span className="text-sky-400">{entry.action}</span>{' '}
                              {entry.target ? `(${entry.target})` : ''} · {entry.userId}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Cloud Workspaces Header */}
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
                  Cloud Workspaces ({visibleCloudWorkspaces.length})
                </span>
                <label className="flex items-center gap-1 text-[11px] opacity-75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                  />
                  Show Archived
                </label>
              </div>

              {/* Workspace List */}
              <div className="space-y-1.5">
                {visibleCloudWorkspaces.length === 0 && (
                  <div className="text-center py-4 opacity-50 text-[11px]">
                    No cloud workspaces found.
                  </div>
                )}
                {visibleCloudWorkspaces.map((ws) => {
                  const isActive = ws.id === activeWorkspaceId;
                  const isArchived = ws.status === 'archived';
                  const isOwner = ws.userRole === 'owner';
                  const canEdit = ws.userRole === 'owner' || ws.userRole === 'editor';

                  return (
                    <div
                      key={ws.id}
                      className="p-2 border transition-colors space-y-1.5"
                      style={{
                        borderColor: isActive ? 'var(--ide-accent)' : 'var(--ide-border)',
                        backgroundColor: isActive ? 'var(--ide-hover)' : 'transparent',
                        opacity: isArchived ? 0.75 : 1,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openWorkspace(ws.id)}
                          className="font-semibold text-left truncate flex-1 hover:underline flex items-center gap-1.5"
                        >
                          <Folder className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span className="truncate">{ws.name}</span>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className="px-1 py-0.5 text-[9px] rounded font-mono font-bold uppercase tracking-wider"
                            style={{
                              backgroundColor:
                                ws.userRole === 'owner'
                                  ? 'rgba(56, 189, 248, 0.15)'
                                  : 'rgba(52, 211, 153, 0.15)',
                              color: ws.userRole === 'owner' ? '#38bdf8' : '#34d399',
                            }}
                          >
                            {ws.userRole}
                          </span>

                          {isOwner && (
                            <button
                              type="button"
                              title="Rename"
                              onClick={() => {
                                setEditingWsId(ws.id);
                                setEditNameValue(ws.name);
                              }}
                              className="p-0.5 opacity-60 hover:opacity-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            title="Snapshots"
                            onClick={() =>
                              setActiveSnapshotsWsId(activeSnapshotsWsId === ws.id ? null : ws.id)
                            }
                            className="p-0.5 opacity-60 hover:opacity-100"
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>

                          {isOwner && (
                            <button
                              type="button"
                              title="Collaborators"
                              onClick={() =>
                                setActiveCollabWsId(activeCollabWsId === ws.id ? null : ws.id)
                              }
                              className="p-0.5 opacity-60 hover:opacity-100"
                            >
                              <Users className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isOwner && (
                            <button
                              type="button"
                              title={isArchived ? 'Unarchive' : 'Archive'}
                              onClick={() =>
                                isArchived ? unarchiveWorkspace(ws.id) : archiveWorkspace(ws.id)
                              }
                              className="p-0.5 opacity-60 hover:opacity-100"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isOwner && (
                            <button
                              type="button"
                              title="Delete Workspace"
                              onClick={() => {
                                setDeleteConfirmWsId(ws.id);
                                setDeleteConfirmText('');
                              }}
                              className="p-0.5 opacity-60 hover:text-red-400 hover:opacity-100"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {editingWsId === ws.id && (
                        <div className="flex items-center gap-1 pt-1">
                          <input
                            value={editNameValue}
                            onChange={(e) => setEditNameValue(e.target.value)}
                            className="flex-1 px-1.5 py-0.5 border text-xs"
                            style={{
                              backgroundColor: 'var(--ide-input)',
                              borderColor: 'var(--ide-border)',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRename(ws.id)}
                            className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[11px]"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingWsId(null)}
                            className="px-1.5 py-0.5 border text-[11px]"
                            style={{ borderColor: 'var(--ide-border)' }}
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {deleteConfirmWsId === ws.id && (
                        <div className="p-2 border border-red-800 bg-red-950/50 space-y-1.5 rounded">
                          <div className="text-[11px] text-red-200 font-semibold">
                            Confirm Deletion: Type &quot;{ws.name}&quot;
                          </div>
                          <input
                            value={deleteConfirmText}
                            onChange={(e) => setDeleteConfirmText(e.target.value)}
                            placeholder={ws.name}
                            className="w-full px-2 py-1 border text-xs bg-black text-white"
                            style={{ borderColor: 'var(--ide-border)' }}
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deleteConfirmText !== ws.name}
                              onClick={() => handleConfirmDelete(ws.id)}
                              className="flex-1 py-1 bg-red-600 text-white rounded text-xs font-bold disabled:opacity-40"
                            >
                              Delete Permanently
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmWsId(null)}
                              className="px-2 py-1 border rounded text-xs"
                              style={{ borderColor: 'var(--ide-border)' }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {activeSnapshotsWsId === ws.id && (
                        <div
                          className="p-2 border space-y-2 rounded text-[11px]"
                          style={{
                            backgroundColor: 'var(--ide-elevated)',
                            borderColor: 'var(--ide-border)',
                          }}
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span className="flex items-center gap-1">
                              <Camera className="w-3 h-3 text-sky-400" />
                              Snapshots
                            </span>
                            <button type="button" onClick={() => setActiveSnapshotsWsId(null)}>
                              <X className="w-3 h-3" />
                            </button>
                          </div>

                          {canEdit && !isArchived && (
                            <div className="flex items-center gap-1">
                              <input
                                value={newSnapshotLabel}
                                onChange={(e) => setNewSnapshotLabel(e.target.value)}
                                placeholder="Snapshot label"
                                className="flex-1 px-1.5 py-0.5 border text-xs"
                                style={{
                                  backgroundColor: 'var(--ide-input)',
                                  borderColor: 'var(--ide-border)',
                                }}
                              />
                              <button
                                type="button"
                                onClick={handleCreateSnapshot}
                                disabled={!newSnapshotLabel.trim()}
                                className="px-2 py-0.5 bg-sky-600 text-white rounded disabled:opacity-40"
                              >
                                Capture
                              </button>
                            </div>
                          )}

                          <div className="space-y-1 max-h-32 overflow-y-auto">
                            {snapshots.length === 0 ? (
                              <div className="opacity-50 italic">No snapshots yet.</div>
                            ) : (
                              snapshots.map((s) => (
                                <div
                                  key={s.id}
                                  className="p-1 border flex items-center justify-between"
                                  style={{ borderColor: 'var(--ide-border)' }}
                                >
                                  <div className="truncate">
                                    <span className="font-semibold">{s.label}</span>
                                    <div className="text-[10px] opacity-60">
                                      {new Date(s.createdAt).toLocaleDateString()} · {s.fileCount}{' '}
                                      files
                                    </div>
                                  </div>
                                  {isOwner && (
                                    <button
                                      type="button"
                                      onClick={() => restoreSnapshot(s.id)}
                                      className="px-1.5 py-0.5 bg-amber-600 text-white rounded text-[10px] flex items-center gap-1"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      Restore
                                    </button>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}

                      {activeCollabWsId === ws.id && isOwner && (
                        <div
                          className="p-2 border space-y-2 rounded text-[11px]"
                          style={{
                            backgroundColor: 'var(--ide-elevated)',
                            borderColor: 'var(--ide-border)',
                          }}
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span className="flex items-center gap-1">
                              <Users className="w-3 h-3 text-sky-400" />
                              Collaborators (RBAC)
                            </span>
                            <button type="button" onClick={() => setActiveCollabWsId(null)}>
                              <X className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <input
                              value={newCollabUserId}
                              onChange={(e) => setNewCollabUserId(e.target.value)}
                              placeholder="User ID"
                              className="flex-1 px-1.5 py-0.5 border text-xs"
                              style={{
                                backgroundColor: 'var(--ide-input)',
                                borderColor: 'var(--ide-border)',
                              }}
                            />
                            <select
                              value={newCollabRole}
                              onChange={(e) => setNewCollabRole(e.target.value as WorkspaceRole)}
                              className="px-1 py-0.5 border text-xs"
                              style={{
                                backgroundColor: 'var(--ide-input)',
                                borderColor: 'var(--ide-border)',
                              }}
                            >
                              <option value="editor">Editor</option>
                              <option value="viewer">Viewer</option>
                            </select>
                            <button
                              type="button"
                              onClick={handleAddCollaborator}
                              disabled={!newCollabUserId.trim()}
                              className="px-2 py-0.5 bg-sky-600 text-white rounded disabled:opacity-40"
                            >
                              Add
                            </button>
                          </div>

                          <div className="space-y-1">
                            <div
                              className="p-1 border flex items-center justify-between"
                              style={{ borderColor: 'var(--ide-border)' }}
                            >
                              <span>Owner: {ws.ownerId}</span>
                              <span className="text-[10px] opacity-75 font-bold">Owner</span>
                            </div>
                            {collaborators.map((c) => (
                              <div
                                key={c.userId}
                                className="p-1 border flex items-center justify-between"
                                style={{ borderColor: 'var(--ide-border)' }}
                              >
                                <span>{c.userId}</span>
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] uppercase font-bold text-sky-400">
                                    {c.role}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeCollaborator(c.userId)}
                                    className="text-red-400 hover:text-red-300 p-0.5"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="text-[10px] opacity-65 flex items-center gap-1.5 font-mono-tabular">
                        <span>{ws.framework}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ws.currentBranch || 'main'}</span>
                        <span aria-hidden="true">·</span>
                        <span className={isArchived ? 'text-amber-400' : 'text-emerald-400'}>
                          {ws.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {activeTab === 'local' && (
        <>
          <form
            onSubmit={handleCreateLocalProject}
            className="flex flex-col gap-1.5 pb-2.5 border-b"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
              New Local Project (IndexedDB)
            </div>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="project-name"
              className="w-full px-2 py-1 border outline-none text-xs"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <select
              value={framework}
              onChange={(e) => setFramework(e.target.value as WorkspaceFramework)}
              className="w-full px-2 py-1 border outline-none text-xs"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            >
              {FRAMEWORKS.map((fw) => (
                <option key={fw.value} value={fw.value}>
                  {fw.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                disabled={!newName.trim()}
                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-white disabled:opacity-40"
                style={{ backgroundColor: 'var(--ide-accent)' }}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Create
              </button>
              <button
                type="button"
                onClick={handleExportProject}
                title="Export active project as JSON"
                className="px-2.5 py-1.5 border hover:bg-[var(--ide-hover)] flex items-center gap-1"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                <Download className="w-3.5 h-3.5" />
                Export
              </button>
            </div>
          </form>

          <div className="space-y-1">
            {visibleLocalProjects.map((proj) => {
              const isActive = proj.id === activeProjectId;
              return (
                <div
                  key={proj.id}
                  className="p-2 border transition-colors"
                  style={{
                    borderColor: isActive ? 'var(--ide-accent)' : 'var(--ide-border)',
                    backgroundColor: isActive ? 'var(--ide-hover)' : 'transparent',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => switchProject(proj.id)}
                      className="font-semibold text-left truncate flex-1 hover:underline"
                    >
                      {proj.name}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Favorite"
                        onClick={() => toggleProjectFavorite(proj.id)}
                        className={`p-0.5 ${
                          proj.favorite ? 'text-amber-400' : 'opacity-45 hover:opacity-100'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Archive"
                        onClick={() => toggleProjectArchive(proj.id)}
                        className="p-0.5 opacity-55 hover:opacity-100"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          title="Delete Project"
                          onClick={() => deleteProject(proj.id)}
                          className="p-0.5 opacity-55 hover:text-red-400 hover:opacity-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-1 text-[11px] opacity-65 flex items-center gap-1.5 font-mono-tabular">
                    <span>{proj.framework}</span>
                    <span aria-hidden="true">·</span>
                    <span>{proj.branch}</span>
                    <span aria-hidden="true">·</span>
                    <span>{proj.source}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
