'use client';

import React, { useState } from 'react';
import { Check, Puzzle, ShieldCheck } from 'lucide-react';
import type { IDEExtension } from '@/types/ide';

const INITIAL_EXTENSIONS: IDEExtension[] = [
  {
    id: 'ext-ts-lang',
    name: 'TypeScript & TSX Language Support',
    publisher: 'CODE IDE Core',
    version: '1.0.0',
    category: 'Languages',
    description: 'IntelliSense, diagnostics, symbol outline, and syntax highlighting for TS/JS.',
    enabled: true,
    installed: true,
    permissions: ['editor:read', 'diagnostics:publish'],
  },
  {
    id: 'ext-prettier-fmt',
    name: 'Code Formatter',
    publisher: 'CODE IDE Core',
    version: '1.0.0',
    category: 'Formatting',
    description: 'Format on save and document formatting integration in Monaco.',
    enabled: true,
    installed: true,
    permissions: ['editor:format'],
  },
  {
    id: 'ext-mobile-viewports',
    name: 'Mobile Responsive Preview',
    publisher: 'CODE IDE Mobile',
    version: '0.9.0',
    category: 'Mobile',
    description: 'Viewport presets for Expo, Flutter Web, Capacitor, and mobile web testing.',
    enabled: true,
    installed: true,
    permissions: ['preview:viewport'],
  },
  {
    id: 'ext-git-lens',
    name: 'Git Workspace Inspector',
    publisher: 'CODE IDE Source Control',
    version: '1.0.0',
    category: 'Git',
    description: 'File change indicators, staging, branch switching, and commit history.',
    enabled: true,
    installed: true,
    permissions: ['workspace:git'],
  },
];

export const ExtensionsPanel: React.FC = () => {
  const [extensions, setExtensions] = useState<IDEExtension[]>(INITIAL_EXTENSIONS);
  const [filter, setFilter] = useState('');

  const filtered = extensions.filter(
    (e) =>
      e.name.toLowerCase().includes(filter.toLowerCase()) ||
      e.category.toLowerCase().includes(filter.toLowerCase())
  );

  const toggleExtension = (id: string) => {
    setExtensions((prev) =>
      prev.map((ext) => (ext.id === id ? { ...ext, enabled: !ext.enabled } : ext))
    );
  };

  return (
    <div className="flex flex-col h-full p-2.5 gap-2.5 text-xs overflow-y-auto">
      <input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Filter installed extensions..."
        className="w-full px-2 py-1 border outline-none text-xs"
        style={{
          backgroundColor: 'var(--ide-input)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      />

      <div className="space-y-2">
        {filtered.map((ext) => (
          <div
            key={ext.id}
            className="p-2 border space-y-1.5"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Puzzle className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="font-semibold truncate">{ext.name}</span>
              </div>
              <button
                type="button"
                onClick={() => toggleExtension(ext.id)}
                className={`px-2 py-0.5 border text-[11px] shrink-0 ${
                  ext.enabled
                    ? 'border-emerald-500/40 text-emerald-400'
                    : 'border-[var(--ide-border)] opacity-65'
                }`}
              >
                {ext.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <p className="text-[11px] opacity-75 leading-relaxed">{ext.description}</p>
            <div className="flex items-center justify-between text-[10px] opacity-60 font-mono-tabular">
              <span>
                {ext.publisher} · v{ext.version} · {ext.category}
              </span>
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                {ext.permissions.length} perm
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-auto pt-2 border-t text-[11px] opacity-65 flex items-center gap-1.5" style={{ borderColor: 'var(--ide-border)' }}>
        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        Sandboxed permission model active.
      </div>
    </div>
  );
};
