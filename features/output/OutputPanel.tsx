'use client';

import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useTerminalStore } from '@/stores/terminal.store';
import type { OutputLogEntry } from '@/types/ide';

const CHANNELS: Array<'All' | OutputLogEntry['channel']> = [
  'All',
  'Application',
  'Build',
  'AI',
  'Extensions',
  'Tasks',
];

export const OutputPanel: React.FC = () => {
  const { outputLogs, clearOutput } = useTerminalStore();
  const [channel, setChannel] = useState<'All' | OutputLogEntry['channel']>('All');

  const filtered =
    channel === 'All' ? outputLogs : outputLogs.filter((entry) => entry.channel === channel);

  return (
    <div className="flex flex-col h-full text-xs">
      <div
        className="flex items-center justify-between px-3 py-1 border-b shrink-0"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value as typeof channel)}
          className="px-1.5 py-0.5 border text-[11px] outline-none"
          style={{
            backgroundColor: 'var(--ide-input)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text)',
          }}
        >
          {CHANNELS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="button"
          title="Clear Output"
          onClick={clearOutput}
          className="p-1 opacity-70 hover:opacity-100"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 font-mono-tabular text-[11px] space-y-1 select-text">
        {filtered.length === 0 ? (
          <div className="opacity-60 p-1">No output logs recorded.</div>
        ) : (
          filtered.map((log) => (
            <div key={log.id} className="flex items-start gap-2 leading-relaxed">
              <span className="opacity-45 shrink-0">
                {log.timestamp === 0 ? 'boot' : new Date(log.timestamp).toLocaleTimeString()}
              </span>
              <span className="opacity-65 shrink-0">[{log.channel}]</span>
              <span
                className={
                  log.level === 'error'
                    ? 'text-red-400'
                    : log.level === 'warn'
                    ? 'text-amber-400'
                    : ''
                }
              >
                {log.message}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
