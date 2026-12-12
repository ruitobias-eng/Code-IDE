'use client';

import React from 'react';
import { RotateCcw } from 'lucide-react';
import { useSettingsStore } from '@/stores/settings.store';
import { useLayoutStore } from '@/stores/layout.store';
import type { AgentPermissions, IDEThemeId } from '@/types/ide';

const PERMISSION_LABELS: Array<{ key: keyof AgentPermissions; label: string }> = [
  { key: 'readFiles', label: 'Read Files' },
  { key: 'editFiles', label: 'Edit Files (Inline Diff)' },
  { key: 'deleteFiles', label: 'Delete Files' },
  { key: 'runCommands', label: 'Run Commands' },
  { key: 'installPackages', label: 'Install Packages' },
  { key: 'accessNetwork', label: 'Access Network' },
  { key: 'gitOperations', label: 'Git Operations' },
];

export const SettingsPanel: React.FC = () => {
  const {
    theme,
    fontSize,
    tabSize,
    wordWrap,
    minimap,
    lineNumbers,
    autoSave,
    formatOnSave,
    agentPermissions,
    setTheme,
    updateEditorSetting,
    toggleAgentPermission,
    resetSettings,
  } = useSettingsStore();

  const { resetLayout } = useLayoutStore();

  return (
    <div className="flex flex-col h-full p-2.5 gap-4 text-xs overflow-y-auto">
      {/* Appearance */}
      <section className="space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wide opacity-75">Appearance</div>
        <select
          value={theme}
          onChange={(e) => setTheme(e.target.value as IDEThemeId)}
          className="w-full px-2 py-1 border outline-none text-xs"
          style={{
            backgroundColor: 'var(--ide-input)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text)',
          }}
        >
          <option value="dark-modern">Dark Modern</option>
          <option value="light-modern">Light Modern</option>
          <option value="high-contrast">High Contrast</option>
        </select>
      </section>

      {/* Editor */}
      <section className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--ide-border)' }}>
        <div className="text-[11px] font-semibold uppercase tracking-wide opacity-75">Editor</div>

        <label className="flex items-center justify-between gap-2">
          <span>Font Size</span>
          <input
            type="number"
            min={10}
            max={24}
            value={fontSize}
            onChange={(e) => updateEditorSetting('fontSize', Number(e.target.value) || 13)}
            className="w-16 px-1.5 py-0.5 border text-right font-mono-tabular outline-none"
            style={{
              backgroundColor: 'var(--ide-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />
        </label>

        <label className="flex items-center justify-between gap-2">
          <span>Tab Size</span>
          <select
            value={tabSize}
            onChange={(e) => updateEditorSetting('tabSize', Number(e.target.value))}
            className="w-16 px-1.5 py-0.5 border font-mono-tabular outline-none"
            style={{
              backgroundColor: 'var(--ide-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            <option value={2}>2</option>
            <option value={4}>4</option>
          </select>
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>Word Wrap</span>
          <input
            type="checkbox"
            checked={wordWrap === 'on'}
            onChange={(e) => updateEditorSetting('wordWrap', e.target.checked ? 'on' : 'off')}
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>Minimap</span>
          <input
            type="checkbox"
            checked={minimap}
            onChange={(e) => updateEditorSetting('minimap', e.target.checked)}
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>Line Numbers</span>
          <input
            type="checkbox"
            checked={lineNumbers === 'on'}
            onChange={(e) => updateEditorSetting('lineNumbers', e.target.checked ? 'on' : 'off')}
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>Auto Save</span>
          <input
            type="checkbox"
            checked={autoSave}
            onChange={(e) => updateEditorSetting('autoSave', e.target.checked)}
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>Format on Save</span>
          <input
            type="checkbox"
            checked={formatOnSave}
            onChange={(e) => updateEditorSetting('formatOnSave', e.target.checked)}
          />
        </label>
      </section>

      {/* AI Agent Permissions */}
      <section className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--ide-border)' }}>
        <div className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
          AI Agent Permissions
        </div>
        {PERMISSION_LABELS.map((item) => (
          <label key={item.key} className="flex items-center justify-between gap-2 cursor-pointer">
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={agentPermissions[item.key]}
              onChange={() => toggleAgentPermission(item.key)}
            />
          </label>
        ))}
      </section>

      {/* Reset Actions */}
      <section className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--ide-border)' }}>
        <button
          type="button"
          onClick={resetLayout}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 border hover:bg-[var(--ide-hover)]"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Panel Layout
        </button>
        <button
          type="button"
          onClick={resetSettings}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 border hover:bg-[var(--ide-hover)] opacity-80"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          Restore Default Settings
        </button>
      </section>
    </div>
  );
};
