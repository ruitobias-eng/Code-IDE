'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  Link2,
  Minus,
  Plus,
  RefreshCw,
  Undo2,
  Unlink2,
  X,
} from 'lucide-react';
import { useEditorStore } from '@/stores/editor.store';
import { useTerminalStore } from '@/stores/terminal.store';
import { useGitStore } from '@/stores/git.store';
import type { GitDiffContent, GitFileState } from '@/services/git/GitTypes';

function getStateBadge(state: GitFileState): { code: string; className: string } {
  switch (state) {
    case 'added':
      return { code: 'A', className: 'text-emerald-400' };
    case 'deleted':
      return { code: 'D', className: 'text-rose-400' };
    case 'renamed':
      return { code: 'R', className: 'text-sky-400' };
    case 'untracked':
      return { code: 'U', className: 'text-emerald-300' };
    case 'modified':
    default:
      return { code: 'M', className: 'text-amber-400' };
  }
}

export const SourceControlPanel: React.FC = () => {
  const { openFile, proposeInlineDiff, clearInlineDiff } = useEditorStore();
  const { appendOutput } = useTerminalStore();
  const {
    connection,
    isLoading,
    isSubmitting,
    error,
    isRepository,
    branch,
    branches,
    files,
    log,
    remotes,
    selectedFile,
    selectedDiff,
    setConnection,
    clearConnection,
    clearDiff,
    refresh,
    stage,
    stageAll,
    unstage,
    unstageAll,
    commit,
    createBranch,
    checkout,
    fetchDiff,
    clearError,
  } = useGitStore();

  const [workspaceInput, setWorkspaceInput] = useState(connection?.workspaceId ?? '');
  const [tokenInput, setTokenInput] = useState(connection?.token ?? '');
  const [commitMessage, setCommitMessage] = useState('');
  const [newBranchInput, setNewBranchInput] = useState('');
  const [checkoutTarget, setCheckoutTarget] = useState(branch ?? '');

  const effectiveCheckoutTarget = branches.includes(checkoutTarget)
    ? checkoutTarget
    : branch && branches.includes(branch)
      ? branch
      : (branches[0] ?? '');

  const stagedFiles = files.filter((f) => f.staged);
  const unstagedFiles = files.filter((f) => !f.staged);
  const busy = isLoading || isSubmitting;

  const openDiffInMonaco = (diff: GitDiffContent, createdAt = 0) => {
    const previewContent = diff.isBinary
      ? ''
      : diff.modifiedContent || diff.originalContent;
    openFile(diff.path, previewContent);
    proposeInlineDiff({
      id: `git-diff-${diff.staged ? 'staged' : 'unstaged'}-${diff.path}-${createdAt}`,
      mode: 'git-diff',
      filePath: diff.path,
      originalContent: diff.originalContent,
      proposedContent: diff.modifiedContent,
      originalLabel: diff.originalLabel,
      modifiedLabel: diff.modifiedLabel,
      staged: diff.staged,
      isBinary: diff.isBinary,
      truncated: diff.truncated,
      summary: `${diff.originalLabel} → ${diff.modifiedLabel}`,
      createdAt,
    });
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const workspaceId = workspaceInput.trim();
    const token = tokenInput.trim();
    if (!workspaceId || !token) return;
    const nextConn = { workspaceId, token };
    setConnection(nextConn);
    await refresh(nextConn);
  };

  const handleDisconnect = () => {
    clearConnection();
    clearInlineDiff();
    setTokenInput('');
  };

  const handleRefresh = async () => {
    if (!connection) return;
    await refresh(connection);
  };

  const handleSelectFileDiff = async (path: string, staged: boolean) => {
    if (!connection) return;
    const diff = await fetchDiff(connection, path, staged);
    if (diff) {
      openDiffInMonaco(diff);
    }
  };

  const handleStage = async (path: string) => {
    if (!connection) return;
    const ok = await stage(connection, path);
    if (ok && selectedDiff?.path === path && !selectedDiff.staged) {
      clearInlineDiff();
    }
  };

  const handleStageAll = async () => {
    if (!connection || unstagedFiles.length === 0) return;
    const ok = await stageAll(connection);
    if (ok && selectedDiff && !selectedDiff.staged) {
      clearInlineDiff();
    }
  };

  const handleUnstage = async (path: string) => {
    if (!connection) return;
    const ok = await unstage(connection, path);
    if (ok && selectedDiff?.path === path && selectedDiff.staged) {
      clearInlineDiff();
    }
  };

  const handleUnstageAll = async () => {
    if (!connection || stagedFiles.length === 0) return;
    const ok = await unstageAll(connection);
    if (ok && selectedDiff && selectedDiff.staged) {
      clearInlineDiff();
    }
  };

  const handleCommit = async () => {
    if (!connection || !commitMessage.trim() || stagedFiles.length === 0) return;
    const created = await commit(connection, commitMessage);
    if (created) {
      appendOutput(
        'Application',
        'info',
        `[Git] Committed ${created.hash.slice(0, 7)} on "${branch ?? 'HEAD'}": ${created.message}`
      );
      setCommitMessage('');
      clearInlineDiff();
    }
  };

  const handleCreateBranch = async () => {
    if (!connection || !newBranchInput.trim()) return;
    const name = newBranchInput.trim();
    const ok = await createBranch(connection, name);
    if (ok) {
      setCheckoutTarget(name);
      setNewBranchInput('');
      appendOutput('Application', 'info', `[Git] Created branch "${name}".`);
    }
  };

  const handleCheckout = async () => {
    if (!connection || !effectiveCheckoutTarget || effectiveCheckoutTarget === branch) return;
    const target = effectiveCheckoutTarget;
    const ok = await checkout(connection, target);
    if (ok) {
      clearInlineDiff();
      appendOutput('Application', 'info', `[Git] Checked out branch "${target}".`);
    }
  };

  if (!connection) {
    return (
      <div className="flex flex-col h-full p-2.5 gap-3 text-xs overflow-y-auto">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-[11px] uppercase tracking-wide opacity-80">
            <GitBranch className="w-3.5 h-3.5 text-sky-400" />
            Git Workspace Connection
          </div>
          <p className="text-[11px] opacity-65 leading-relaxed">
            Connect an authorized server workspace to run real Git status, staging, diff, commit,
            and branch operations. The session token stays in memory for this tab only.
          </p>
        </div>

        <form onSubmit={handleConnect} className="flex flex-col gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] opacity-75">Workspace ID</span>
            <input
              aria-label="Workspace ID"
              value={workspaceInput}
              onChange={(e) => setWorkspaceInput(e.target.value)}
              placeholder="e.g. my-app"
              className="w-full px-2 py-1 border text-xs outline-none font-mono-tabular"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] opacity-75">Session Token (Bearer JWT)</span>
            <input
              type="password"
              aria-label="Session Token"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste signed session token"
              autoComplete="off"
              className="w-full px-2 py-1 border text-xs outline-none font-mono-tabular"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
          </label>
          <button
            type="submit"
            disabled={!workspaceInput.trim() || !tokenInput.trim() || busy}
            className="flex items-center justify-center gap-1.5 py-1.5 text-white font-medium disabled:opacity-40"
            style={{ backgroundColor: 'var(--ide-accent)' }}
          >
            <Link2 className="w-3.5 h-3.5" />
            Connect Workspace
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full p-2.5 gap-3 text-xs overflow-y-auto">
      {/* Workspace Header & Refresh */}
      <div
        className="flex items-center justify-between gap-2 pb-2 border-b"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0 font-mono-tabular">
          <GitBranch className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="truncate font-medium" title={branch ?? 'No branch'}>
            {branch ?? 'no-branch'}
          </span>
          <span className="text-[10px] opacity-55 truncate">({connection.workspaceId})</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Refresh"
            aria-label="Refresh"
            disabled={busy}
            onClick={() => void handleRefresh()}
            className="p-1 border hover:bg-[var(--ide-hover)] disabled:opacity-40"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            title="Disconnect Workspace"
            aria-label="Disconnect Workspace"
            onClick={handleDisconnect}
            className="p-1 border hover:bg-[var(--ide-hover)]"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <Unlink2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 p-2 border border-rose-500/50 bg-rose-500/10 text-rose-300 text-[11px]"
        >
          <div className="flex items-start gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="break-words">{error}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss Git error"
            onClick={clearError}
            className="p-0.5 hover:opacity-100 opacity-75 shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {!isRepository ? (
        <div className="text-[11px] opacity-70 space-y-2">
          <div>
            {isLoading
              ? 'Loading Git repository status...'
              : 'This workspace is not a Git repository or could not be loaded.'}
          </div>
        </div>
      ) : (
        <>
          {/* Branch Switch & Create */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1">
              <select
                aria-label="Select branch"
                value={effectiveCheckoutTarget}
                onChange={(e) => setCheckoutTarget(e.target.value)}
                disabled={busy || branches.length === 0}
                className="flex-1 min-w-0 px-1.5 py-1 border text-[11px] outline-none font-mono-tabular"
                style={{
                  backgroundColor: 'var(--ide-input)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              >
                {branches.length === 0 ? (
                  <option value="">No committed branches</option>
                ) : (
                  branches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                disabled={busy || !effectiveCheckoutTarget || effectiveCheckoutTarget === branch}
                onClick={() => void handleCheckout()}
                className="px-2 py-1 border hover:bg-[var(--ide-hover)] whitespace-nowrap text-[11px] disabled:opacity-40"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                Checkout
              </button>
            </div>

            <div className="flex items-center gap-1">
              <input
                aria-label="New branch name"
                value={newBranchInput}
                onChange={(e) => setNewBranchInput(e.target.value)}
                placeholder="feat/new-branch"
                disabled={busy}
                className="flex-1 min-w-0 px-1.5 py-1 border text-[11px] outline-none font-mono-tabular"
                style={{
                  backgroundColor: 'var(--ide-input)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
              <button
                type="button"
                disabled={busy || !newBranchInput.trim()}
                onClick={() => void handleCreateBranch()}
                className="px-2 py-1 border hover:bg-[var(--ide-hover)] whitespace-nowrap text-[11px] disabled:opacity-40"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                Create Branch
              </button>
            </div>
          </div>

          {/* Commit Box */}
          <div className="flex flex-col gap-1.5">
            <textarea
              aria-label="Commit message"
              rows={2}
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder="Commit message (stages required)"
              disabled={busy}
              className="w-full p-2 border outline-none resize-none text-xs"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <button
              type="button"
              disabled={!commitMessage.trim() || stagedFiles.length === 0 || busy}
              onClick={() => void handleCommit()}
              className="flex items-center justify-center gap-1.5 py-1.5 text-white font-medium disabled:opacity-40"
              style={{ backgroundColor: 'var(--ide-accent)' }}
            >
              <Check className="w-3.5 h-3.5" />
              Commit Staged ({stagedFiles.length})
            </button>
          </div>

          {/* Staged Changes */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide opacity-70">
                Staged Changes ({stagedFiles.length})
              </span>
              <button
                type="button"
                title="Unstage All"
                aria-label="Unstage All"
                disabled={stagedFiles.length === 0 || busy}
                onClick={() => void handleUnstageAll()}
                className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] hover:bg-[var(--ide-hover)] disabled:opacity-35"
              >
                <Undo2 className="w-3 h-3" />
                Unstage All
              </button>
            </div>
            {stagedFiles.map((file) => {
              const badge = getStateBadge(file.state);
              const isSelected = selectedFile?.path === file.path && selectedFile.staged;
              return (
                <div
                  key={`staged:${file.path}`}
                  className="flex items-center justify-between gap-1.5 px-1.5 py-1 hover:bg-[var(--ide-hover)]"
                  style={isSelected ? { backgroundColor: 'var(--ide-selection)' } : undefined}
                >
                  <button
                    type="button"
                    onClick={() => void handleSelectFileDiff(file.path, true)}
                    className="truncate text-left flex-1 font-mono-tabular text-[11px]"
                    title={`View staged diff for ${file.path}`}
                  >
                    {file.path}
                  </button>
                  <div className="flex items-center gap-1 shrink-0 font-mono-tabular">
                    <span className={badge.className} title={file.state}>
                      {badge.code}
                    </span>
                    <button
                      type="button"
                      title="View Diff"
                      aria-label={`View staged diff ${file.path}`}
                      disabled={busy}
                      onClick={() => void handleSelectFileDiff(file.path, true)}
                      className="p-0.5 hover:opacity-100 opacity-75 disabled:opacity-35"
                    >
                      <FileDiff className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Unstage"
                      aria-label={`Unstage ${file.path}`}
                      disabled={busy}
                      onClick={() => void handleUnstage(file.path)}
                      className="p-0.5 hover:opacity-100 opacity-75 disabled:opacity-35"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Unstaged / Untracked Changes */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide opacity-70">
                Changes ({unstagedFiles.length})
              </span>
              <button
                type="button"
                title="Stage All"
                aria-label="Stage All"
                disabled={unstagedFiles.length === 0 || busy}
                onClick={() => void handleStageAll()}
                className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] hover:bg-[var(--ide-hover)] disabled:opacity-35"
              >
                <CheckCheck className="w-3 h-3" />
                Stage All
              </button>
            </div>
            {unstagedFiles.length === 0 && stagedFiles.length === 0 ? (
              <div className="text-[11px] opacity-55">Working tree clean.</div>
            ) : (
              unstagedFiles.map((file) => {
                const badge = getStateBadge(file.state);
                const isSelected = selectedFile?.path === file.path && !selectedFile.staged;
                return (
                  <div
                    key={`unstaged:${file.path}`}
                    className="flex items-center justify-between gap-1.5 px-1.5 py-1 hover:bg-[var(--ide-hover)]"
                    style={isSelected ? { backgroundColor: 'var(--ide-selection)' } : undefined}
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelectFileDiff(file.path, false)}
                      className="truncate text-left flex-1 font-mono-tabular text-[11px]"
                      title={`View diff for ${file.path}`}
                    >
                      {file.path}
                    </button>
                    <div className="flex items-center gap-1 shrink-0 font-mono-tabular">
                      <span className={badge.className} title={file.state}>
                        {badge.code}
                      </span>
                      <button
                        type="button"
                        title="View Diff"
                        aria-label={`View diff ${file.path}`}
                        disabled={busy}
                        onClick={() => void handleSelectFileDiff(file.path, false)}
                        className="p-0.5 hover:opacity-100 opacity-75 disabled:opacity-35"
                      >
                        <FileDiff className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Stage"
                        aria-label={`Stage ${file.path}`}
                        disabled={busy}
                        onClick={() => void handleStage(file.path)}
                        className="p-0.5 hover:opacity-100 opacity-75 disabled:opacity-35"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Selected Diff Summary */}
          {selectedDiff && (
            <div
              className="p-2 border space-y-1.5"
              style={{
                borderColor: 'var(--ide-border)',
                backgroundColor: 'var(--ide-input)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[11px] truncate font-medium">
                  {selectedDiff.path} ({selectedDiff.staged ? 'staged' : 'unstaged'})
                </span>
                <button
                  type="button"
                  aria-label="Clear selected diff"
                  onClick={() => {
                    clearDiff();
                    clearInlineDiff();
                  }}
                  className="opacity-70 hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <div className="text-[10px] opacity-65 font-mono-tabular">
                {selectedDiff.originalLabel} → {selectedDiff.modifiedLabel}
                {selectedDiff.isBinary ? ' · binary' : ''}
                {selectedDiff.truncated ? ' · truncated' : ''}
              </div>
              <button
                type="button"
                onClick={() => openDiffInMonaco(selectedDiff)}
                className="w-full py-1 border text-[11px] hover:bg-[var(--ide-hover)]"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                Open in Diff Editor
              </button>
            </div>
          )}

          {/* Commit History */}
          <div className="pt-2 border-t" style={{ borderColor: 'var(--ide-border)' }}>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide opacity-70 mb-1">
              <GitCommitHorizontal className="w-3.5 h-3.5" />
              Commits ({log.length})
            </div>
            {log.length === 0 ? (
              <div className="text-[11px] opacity-55">No commits yet.</div>
            ) : (
              <div className="space-y-1">
                {log.map((entry) => (
                  <div
                    key={entry.hash}
                    className="px-1.5 py-1 border-b"
                    style={{ borderColor: 'var(--ide-border)' }}
                  >
                    <div className="truncate font-medium">{entry.message}</div>
                    <div className="text-[10px] opacity-60 font-mono-tabular truncate">
                      {entry.hash.slice(0, 7)} · {entry.author} ·{' '}
                      {new Date(entry.date).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Remotes (sanitized URLs only) */}
          {remotes.length > 0 && (
            <div className="pt-2 border-t" style={{ borderColor: 'var(--ide-border)' }}>
              <div className="text-[11px] font-semibold uppercase tracking-wide opacity-70 mb-1">
                Remotes ({remotes.length})
              </div>
              <div className="space-y-1 font-mono-tabular text-[10px]">
                {remotes.map((remote) => (
                  <div key={remote.name} className="truncate opacity-75" title={remote.url}>
                    <span className="font-semibold opacity-100">{remote.name}:</span> {remote.url}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
