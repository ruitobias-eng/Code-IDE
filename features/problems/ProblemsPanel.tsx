'use client';

import React from 'react';
import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { useTerminalStore } from '@/stores/terminal.store';
import { useEditorStore } from '@/stores/editor.store';
import { useFileSystemStore } from '@/stores/filesystem.store';

export const ProblemsPanel: React.FC = () => {
  const { diagnostics } = useTerminalStore();
  const { openFile, navigateTo } = useEditorStore();
  const { nodes } = useFileSystemStore();

  if (diagnostics.length === 0) {
    return (
      <div className="p-3 text-xs opacity-65">
        No problems have been detected in the workspace.
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto text-xs">
      {diagnostics.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            const node = nodes.find((n) => n.path === item.filePath);
            if (node) {
              openFile(node.path, node.content ?? '', node.language);
              navigateTo(node.path, item.line, item.column);
            }
          }}
          className="w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left border-b hover:bg-[var(--ide-hover)]"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {item.severity === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            ) : item.severity === 'warning' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            )}
            <span className="truncate">{item.message}</span>
            <span className="opacity-55 shrink-0 font-mono-tabular">[{item.source}]</span>
          </div>
          <div className="font-mono-tabular text-[11px] opacity-65 shrink-0">
            {item.filePath}:{item.line}:{item.column}
          </div>
        </button>
      ))}
    </div>
  );
};
