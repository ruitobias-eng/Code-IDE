'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { useTerminalStore } from '@/stores/terminal.store';

export const DebugConsolePanel: React.FC = () => {
  const { debugLogs, clearDebugLogs } = useTerminalStore();

  return (
    <div className="flex flex-col h-full text-xs">
      <div
        className="flex items-center justify-between px-3 py-1 border-b shrink-0"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <span className="opacity-75 text-[11px]">Debug Console</span>
        <button
          type="button"
          title="Clear Console"
          onClick={clearDebugLogs}
          className="p-1 opacity-70 hover:opacity-100"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 font-mono-tabular text-[11px] space-y-1 select-text">
        {debugLogs.length === 0 ? (
          <div className="opacity-60">Debug console ready. Run workspace validation or preview from Run and Debug.</div>
        ) : (
          debugLogs.map((entry) => (
            <div key={entry.id} className="flex items-start gap-2">
              <span className="opacity-45 shrink-0">{new Date(entry.timestamp).toLocaleTimeString()}</span>
              <span
                className={
                  entry.level === 'error'
                    ? 'text-red-400'
                    : entry.level === 'warn'
                    ? 'text-amber-400'
                    : ''
                }
              >
                {entry.message}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
