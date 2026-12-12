'use client';

import React, { useState } from 'react';
import { Check, GitBranch, Minus, Plus, RefreshCw } from 'lucide-react';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';
import { useTerminalStore } from '@/stores/terminal.store';
import { useGitStore } from '@/stores/git.store';

export const SourceControlPanel: React.FC = () => {
  const {
    nodes,
    projects,
    activeProjectId,
    stageFile,
    unstageFile,
    commitStaged,
    switchBranch,
  } = useFileSystemStore();
  const { openFile } = useEditorStore();
  const { appendOutput } = useTerminalStore();
  const {
    isLoading: gitLoading,
    error: gitError,
    branch: remoteBranch,
    files: remoteFiles,
    selectedDiff,
    clearError: clearGitError,
  } = useGitStore();

  const [commitMessage, setCommitMessage] = useState('');
  const [branchInput, setBranchInput] = useState('');
  const [commitHistory, setCommitHistory] = useState<Array<{ id: string; message: string; branch: string; count: number; timestamp: number }>>([]);

  const activeProject = projects.find((p) => p.id === activeProjectId);
  const changedFiles = nodes.filter((n) => n.type === 'file' && (n.gitStatus === 'M' || n.gitStatus === 'A'));
  const stagedFiles = changedFiles.filter((n) => n.gitStatus === 'A');
  const modifiedFiles = changedFiles.filter((n) => n.gitStatus === 'M');

  const handleCommit = async () => {
    if (!commitMessage.trim() || changedFiles.length === 0) return;
    const count = await commitStaged(commitMessage);
    if (count > 0) {
      setCommitHistory((prev) => [
        {
          id: `c-${Date.now()}`,
          message: commitMessage.trim(),
          branch: activeProject?.branch ?? 'main',
          count,
          timestamp: Date.now(),
        },
        ...prev,
      ]);
      appendOutput('Application', 'info', `Committed ${count} file(s) on branch "${activeProject?.branch ?? 'main'}": ${commitMessage.trim()}`);
      setCommitMessage('');
    }
  };

  return (
    <div className="flex flex-col h-full p-2.5 gap-3 text-xs overflow-y-auto">
      {/* Branch Bar */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--ide-border)' }}>
        <div className="flex items-center gap-1.5 font-mono-tabular">
          <GitBranch className="w-3.5 h-3.5 text-sky-400" />
          <span>{activeProject?.branch ?? 'main'}</span>
        </div>
        <div className="flex items-center gap-1">
          <input
            value={branchInput}
            onChange={(e) => setBranchInput(e.target.value)}
            placeholder="new-branch"
            className="w-24 px-1.5 py-0.5 border text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--ide-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (branchInput.trim()) {
                switchBranch(branchInput);
                setBranchInput('');
              }
            }}
            className="px-2 py-0.5 border hover:bg-[var(--ide-hover)] whitespace-nowrap"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            Switch
          </button>
        </div>
      </div>

      {/* Commit Box */}
      <div className="flex flex-col gap-1.5">
        <textarea
          rows={2}
          value={commitMessage}
          onChange={(e) => setCommitMessage(e.target.value)}
          placeholder="Commit message (e.g. feat: add workspace header)"
          className="w-full p-2 border outline-none resize-none text-xs"
          style={{
            backgroundColor: 'var(--ide-input)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text)',
          }}
        />
        <button
          type="button"
          disabled={!commitMessage.trim() || changedFiles.length === 0}
          onClick={handleCommit}
          className="flex items-center justify-center gap-1.5 py-1.5 text-white font-medium disabled:opacity-40"
          style={{ backgroundColor: 'var(--ide-accent)' }}
        >
          <Check className="w-3.5 h-3.5" />
          Commit Changes ({changedFiles.length})
        </button>
      </div>

      {/* Staged */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wide opacity-70 mb-1">
          Staged Changes ({stagedFiles.length})
        </div>
        {stagedFiles.map((file) => (
          <div
            key={file.id}
            className="flex items-center justify-between gap-2 px-1.5 py-1 hover:bg-[var(--ide-hover)]"
          >
            <button
              type="button"
              onClick={() => openFile(file.path, file.content ?? '', file.language)}
              className="truncate text-left flex-1"
            >
              {file.path}
            </button>
            <div className="flex items-center gap-1.5 shrink-0 font-mono-tabular">
              <span className="text-emerald-400">A</span>
              <button type="button" title="Unstage" onClick={() => unstageFile(file.path)}>
                <Minus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modified */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wide opacity-70 mb-1">
          Changes ({modifiedFiles.length})
        </div>
        {modifiedFiles.length === 0 && stagedFiles.length === 0 ? (
          <div className="text-[11px] opacity-55">Working tree clean.</div>
        ) : (
          modifiedFiles.map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between gap-2 px-1.5 py-1 hover:bg-[var(--ide-hover)]"
            >
              <button
                type="button"
                onClick={() => openFile(file.path, file.content ?? '', file.language)}
                className="truncate text-left flex-1"
              >
                {file.path}
              </button>
              <div className="flex items-center gap-1.5 shrink-0 font-mono-tabular">
                <span className="text-amber-400">M</span>
                <button type="button" title="Stage" onClick={() => stageFile(file.path)}>
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Local Commit History */}
      {commitHistory.length > 0 && (
        <div className="pt-2 border-t" style={{ borderColor: 'var(--ide-border)' }}>
          <div className="text-[11px] font-semibold uppercase tracking-wide opacity-70 mb-1">
            Recent Commits
          </div>
          <div className="space-y-1">
            {commitHistory.map((c) => (
              <div key={c.id} className="px-1.5 py-1 border-b" style={{ borderColor: 'var(--ide-border)' }}>
                <div className="truncate font-medium">{c.message}</div>
                <div className="text-[10px] opacity-60 font-mono-tabular">
                  {c.branch} · {c.count} file(s) · {new Date(c.timestamp).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
