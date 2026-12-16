'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Cloud,
  Download,
  GitBranch,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useWorkspaceStore } from '@/stores/workspace.store';
import { useEditorStore } from '@/stores/editor.store';
import { useTerminalStore } from '@/stores/terminal.store';
import { useAIStore } from '@/stores/ai.store';
import { useSettingsStore } from '@/stores/settings.store';
import { useLayoutStore } from '@/stores/layout.store';
import { useGitStore } from '@/stores/git.store';
import { useOnlineStatus, usePWAInstall } from '@/hooks/use-pwa';

export const StatusBar: React.FC = () => {
  const { projects, activeProjectId, nodes } = useFileSystemStore();
  const { tabs, activeTabPath, cursorPosition } = useEditorStore();
  const { diagnostics } = useTerminalStore();
  const { models, selectedModelId, totalSessionInputTokens, totalSessionOutputTokens } = useAIStore();
  const { tabSize } = useSettingsStore();
  const { openModule } = useLayoutStore();
  const gitConnection = useGitStore((s) => s.connection);
  const gitIsRepo = useGitStore((s) => s.isRepository);
  const gitBranch = useGitStore((s) => s.branch);
  const gitFiles = useGitStore((s) => s.files);
  const activeCloudWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const activeUsage = useWorkspaceStore((s) => s.activeUsage);
  const cloudPresence = useWorkspaceStore((s) => s.presence);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const activeProject = projects.find((p) => p.id === activeProjectId);
  const activeTab = tabs.find((t) => t.path === activeTabPath);
  const activeModel = models.find((m) => m.id === selectedModelId);

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const displayBranch =
    gitConnection && gitIsRepo ? (gitBranch ?? 'detached') : (activeProject?.branch ?? 'main');
  const changedCount =
    gitConnection && gitIsRepo
      ? gitFiles.length
      : nodes.filter((n) => n.type === 'file' && Boolean(n.gitStatus)).length;
  const totalTokens = totalSessionInputTokens + totalSessionOutputTokens;

  return (
    <>
      <footer
        className="h-6 px-2.5 flex items-center justify-between border-t text-[11px] shrink-0 font-mono-tabular overflow-x-auto"
        style={{
          backgroundColor: 'var(--ide-statusbar)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-statusbar-text)',
        }}
      >
        {/* Left: Workspace + Git Branch + Problems */}
        <div className="flex items-center gap-3 shrink-0">
          {activeCloudWorkspace ? (
            <button
              type="button"
              onClick={() => openModule('projectManager')}
              className="flex items-center gap-1.5 hover:opacity-100 opacity-90 whitespace-nowrap text-sky-400"
            >
              <Cloud className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">{activeCloudWorkspace.name}</span>
              <span className="text-[9px] uppercase px-1 rounded bg-sky-950 text-sky-300 border border-sky-800">
                {activeCloudWorkspace.userRole}
              </span>
              {activeUsage && (
                <span className="text-[10px] opacity-75">
                  {(activeUsage.totalBytes / 1024 / 1024).toFixed(1)}MB
                </span>
              )}
              {cloudPresence.length > 1 && (
                <span className="text-[10px] text-emerald-400 flex items-center gap-0.5">
                  <Users className="w-3 h-3" />
                  {cloudPresence.length}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openModule('projectManager')}
              className="flex items-center gap-1 hover:opacity-100 opacity-75 whitespace-nowrap"
            >
              <span>{activeProject?.name ?? 'Local'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openModule('sourceControl')}
            className="flex items-center gap-1 hover:opacity-100 opacity-85 whitespace-nowrap"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>{displayBranch}</span>
            {changedCount > 0 && <span>*{changedCount}</span>}
          </button>

          <button
            type="button"
            onClick={() => openModule('problems')}
            className="flex items-center gap-2 hover:opacity-100 opacity-85 whitespace-nowrap"
          >
            <span className="flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {errorCount}
            </span>
            <span className="flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {warningCount}
            </span>
          </button>
        </div>

        {/* Right: Cursor, Language, AI Model, Tokens, Online/PWA */}
        <div className="flex items-center gap-3 shrink-0">
          {activeTab && (
            <>
              <span className="whitespace-nowrap hidden sm:inline">
                Ln {cursorPosition.line}, Col {cursorPosition.column}
              </span>
              <span className="whitespace-nowrap hidden md:inline">Spaces: {tabSize}</span>
              <span className="whitespace-nowrap hidden md:inline">UTF-8</span>
              <span className="whitespace-nowrap uppercase">{activeTab.language}</span>
            </>
          )}

          <button
            type="button"
            onClick={() => openModule('modelManager')}
            className="hover:opacity-100 opacity-85 whitespace-nowrap hidden sm:inline"
          >
            {activeModel?.displayName ?? 'AI'} · {totalTokens.toLocaleString()} tok
          </button>

          <span className="flex items-center gap-1 whitespace-nowrap">
            {isOnline ? (
              <Wifi className="w-3 h-3 text-emerald-400" />
            ) : (
              <WifiOff className="w-3 h-3 text-amber-400" />
            )}
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </span>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="flex items-center gap-1 px-1.5 py-0.5 text-white whitespace-nowrap"
              style={{ backgroundColor: 'var(--ide-accent)' }}
            >
              <Download className="w-3 h-3" />
              Install App
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="flex items-center gap-1 px-1.5 py-0.5 border whitespace-nowrap"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              Install iOS
            </button>
          )}

          {isInstalled && <span className="opacity-75 whitespace-nowrap">PWA</span>}
        </div>
      </footer>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm border p-4 shadow-2xl text-xs space-y-2"
            style={{
              backgroundColor: 'var(--ide-elevated)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Install CODE IDE on iOS</span>
              <button type="button" onClick={() => setShowIOSGuide(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="opacity-85 leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Scroll down and select <strong>Add to Home Screen</strong>.
            </p>
          </div>
        </div>
      )}
    </>
  );
};
