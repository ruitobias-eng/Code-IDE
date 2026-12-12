'use client';

import React from 'react';
import { Eye, Play, RefreshCw } from 'lucide-react';
import { useEditorStore } from '@/stores/editor.store';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useTerminalStore } from '@/stores/terminal.store';

export const DebugPanel: React.FC = () => {
  const { toggleLivePreview, showLivePreview } = useEditorStore();
  const { nodes } = useFileSystemStore();
  const { appendDebugLog, appendOutput, setDiagnostics } = useTerminalStore();

  const handleRunPreview = () => {
    if (!showLivePreview) {
      toggleLivePreview();
    }
    appendDebugLog('info', 'Live Preview session attached to workspace index.html.');
    appendOutput('Build', 'info', 'Mounted workspace HTML/CSS/JS bundle into Live Preview.');
  };

  const handleValidateWorkspace = () => {
    const issues = [];
    for (const node of nodes) {
      if (node.type !== 'file' || !node.content) continue;
      if (node.path.endsWith('.json')) {
        try {
          JSON.parse(node.content);
        } catch (err) {
          issues.push({
            id: `json-${node.path}`,
            filePath: node.path,
            line: 1,
            column: 1,
            severity: 'error' as const,
            message: err instanceof Error ? err.message : 'Invalid JSON syntax',
            source: 'JSON Validator',
          });
        }
      }
    }
    setDiagnostics(issues);
    appendDebugLog(
      issues.length > 0 ? 'warn' : 'info',
      `Workspace check finished: ${issues.length} diagnostic(s) found.`
    );
  };

  return (
    <div className="flex flex-col h-full p-2.5 gap-3 text-xs overflow-y-auto">
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
          Run &amp; Preview
        </div>
        <button
          type="button"
          onClick={handleRunPreview}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 text-white"
          style={{ backgroundColor: 'var(--ide-accent)' }}
        >
          <Play className="w-3.5 h-3.5" />
          Launch Live Preview
        </button>
        <button
          type="button"
          onClick={handleValidateWorkspace}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 border hover:bg-[var(--ide-hover)]"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Validate Workspace Files
        </button>
      </div>

      <div className="p-2.5 border space-y-1.5 text-[11px]" style={{ borderColor: 'var(--ide-border)' }}>
        <div className="flex items-center gap-1.5 font-semibold">
          <Eye className="w-3.5 h-3.5 text-sky-400" />
          Browser Execution Scope
        </div>
        <p className="opacity-75 leading-relaxed">
          HTML/CSS/JS previews run directly inside a sandboxed iframe. Native OS emulators (Android Studio / Xcode) require external CLI tooling and cannot be spawned directly inside a browser PWA.
        </p>
      </div>
    </div>
  );
};
