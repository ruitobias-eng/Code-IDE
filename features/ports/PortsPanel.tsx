'use client';

import React from 'react';
import { ExternalLink, Globe, X } from 'lucide-react';
import { useTerminalStore } from '@/stores/terminal.store';
import { useEditorStore } from '@/stores/editor.store';

export const PortsPanel: React.FC = () => {
  const { ports, removePort } = useTerminalStore();
  const { toggleLivePreview, showLivePreview } = useEditorStore();

  return (
    <div className="flex flex-col h-full text-xs overflow-y-auto">
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b text-[11px]"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <span className="opacity-75">Active Workspace Ports &amp; Previews</span>
        <button
          type="button"
          onClick={() => {
            if (!showLivePreview) toggleLivePreview();
          }}
          className="px-2 py-0.5 border hover:bg-[var(--ide-hover)] flex items-center gap-1"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <Globe className="w-3 h-3" />
          Open Built-in Preview
        </button>
      </div>

      {ports.length === 0 ? (
        <div className="p-3 text-xs opacity-65">
          No active forwarded ports detected. Use the built-in Live Preview for HTML/CSS/JS workspaces.
        </div>
      ) : (
        <table className="w-full text-left font-mono-tabular text-[11px]">
          <thead>
            <tr className="border-b opacity-65" style={{ borderColor: 'var(--ide-border)' }}>
              <th className="px-3 py-1.5 font-medium">Port</th>
              <th className="px-3 py-1.5 font-medium">Label</th>
              <th className="px-3 py-1.5 font-medium">Address</th>
              <th className="px-3 py-1.5 font-medium">Status</th>
              <th className="px-3 py-1.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {ports.map((p) => (
              <tr key={p.port} className="border-b hover:bg-[var(--ide-hover)]" style={{ borderColor: 'var(--ide-border)' }}>
                <td className="px-3 py-1.5">{p.port}</td>
                <td className="px-3 py-1.5">{p.label}</td>
                <td className="px-3 py-1.5">{p.url}</td>
                <td className="px-3 py-1.5 text-emerald-400">{p.status}</td>
                <td className="px-3 py-1.5 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-0.5 hover:text-sky-400"
                      title="Open in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button type="button" onClick={() => removePort(p.port)} title="Close">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};
