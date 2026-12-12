'use client';

import React, { useState } from 'react';
import { Download, Play, Plus, Star, Trash2 } from 'lucide-react';
import { usePromptStore } from '@/stores/prompt.store';
import type { PromptItem } from '@/types/ide';

export const PromptEngineeringPanel: React.FC = () => {
  const { prompts, activePromptId, selectPrompt, createPrompt, updatePrompt, deletePrompt, toggleFavorite } =
    usePromptStore();

  const activePrompt = prompts.find((p) => p.id === activePromptId) ?? prompts[0] ?? null;

  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<PromptItem['category']>('Web');

  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [exportFormat, setExportFormat] = useState<'markdown' | 'json' | 'typescript' | 'curl'>('markdown');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createPrompt({
      title: newTitle.trim(),
      description: 'Custom engineering prompt template',
      category: newCategory,
      content: 'Analyze the following code and propose clean improvements.',
      systemPrompt: 'You are a senior software engineer.',
      recommendedModel: 'gemini-4-hydrogen',
      variables: [],
      favorite: false,
    });
    setNewTitle('');
    setCreating(false);
  };

  const handleRunPlayground = async () => {
    if (!activePrompt || testing) return;
    setTesting(true);
    setTestOutput(null);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: activePrompt.content,
          model: activePrompt.recommendedModel,
          mode: 'ASK',
          context: `System Prompt:\n${activePrompt.systemPrompt}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Prompt test failed.');
      setTestOutput(data.text || '');
    } catch (err) {
      setTestOutput(`Error: ${err instanceof Error ? err.message : 'Unable to run prompt'}`);
    } finally {
      setTesting(false);
    }
  };

  const handleExport = () => {
    if (!activePrompt) return;
    let body = '';
    let ext = 'md';
    if (exportFormat === 'markdown') {
      body = `# ${activePrompt.title}\n\nCategory: ${activePrompt.category}\nModel: ${activePrompt.recommendedModel}\n\n## System Prompt\n${activePrompt.systemPrompt}\n\n## Prompt\n${activePrompt.content}\n`;
      ext = 'md';
    } else if (exportFormat === 'json') {
      body = JSON.stringify(activePrompt, null, 2);
      ext = 'json';
    } else if (exportFormat === 'typescript') {
      body = `export const promptConfig = {\n  title: ${JSON.stringify(activePrompt.title)},\n  model: ${JSON.stringify(activePrompt.recommendedModel)},\n  systemInstruction: ${JSON.stringify(activePrompt.systemPrompt)},\n  contents: ${JSON.stringify(activePrompt.content)},\n};\n`;
      ext = 'ts';
    } else {
      body = `curl -X POST http://localhost:3000/api/ai/chat \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ model: activePrompt.recommendedModel, prompt: activePrompt.content })}'\n`;
      ext = 'sh';
    }

    const blob = new Blob([body], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePrompt.title.toLowerCase().replace(/\s+/g, '-')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full p-2.5 gap-2.5 text-xs overflow-y-auto">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
          Prompt Library ({prompts.length})
        </span>
        <button
          type="button"
          onClick={() => setCreating((c) => !c)}
          className="flex items-center gap-1 px-2 py-0.5 border hover:bg-[var(--ide-hover)]"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <Plus className="w-3 h-3" />
          New
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreate} className="p-2 border space-y-1.5" style={{ borderColor: 'var(--ide-border)' }}>
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Prompt title..."
            className="w-full px-2 py-1 border outline-none text-xs"
            style={{
              backgroundColor: 'var(--ide-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as PromptItem['category'])}
            className="w-full px-2 py-1 border outline-none text-xs"
            style={{
              backgroundColor: 'var(--ide-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            {(['Web', 'Mobile', 'React', 'TypeScript', 'Debugging', 'Refactoring', 'Architecture', 'Testing'] as const).map(
              (cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              )
            )}
          </select>
          <button
            type="submit"
            className="w-full py-1 text-white"
            style={{ backgroundColor: 'var(--ide-accent)' }}
          >
            Save Prompt
          </button>
        </form>
      )}

      {/* List */}
      <div className="space-y-1 max-h-36 overflow-y-auto border-b pb-2" style={{ borderColor: 'var(--ide-border)' }}>
        {prompts.map((p) => (
          <div
            key={p.id}
            onClick={() => selectPrompt(p.id)}
            className="flex items-center justify-between gap-2 px-2 py-1 cursor-pointer hover:bg-[var(--ide-hover)]"
            style={{
              backgroundColor: p.id === activePrompt?.id ? 'var(--ide-hover)' : 'transparent',
            }}
          >
            <div className="min-w-0">
              <div className="truncate font-medium">{p.title}</div>
              <div className="text-[10px] opacity-60">
                {p.category} · v{p.versions.length}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(p.id);
                }}
                className={p.favorite ? 'text-amber-400' : 'opacity-45 hover:opacity-100'}
              >
                <Star className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deletePrompt(p.id);
                }}
                className="opacity-45 hover:text-red-400 hover:opacity-100"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Active Prompt Editor & Playground */}
      {activePrompt && (
        <div className="space-y-2">
          <div>
            <div className="text-[10px] uppercase opacity-65 mb-1">System Prompt</div>
            <textarea
              rows={2}
              value={activePrompt.systemPrompt}
              onChange={(e) => updatePrompt(activePrompt.id, { systemPrompt: e.target.value })}
              className="w-full p-1.5 border outline-none text-xs resize-none"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
          </div>

          <div>
            <div className="text-[10px] uppercase opacity-65 mb-1">User Prompt</div>
            <textarea
              rows={4}
              value={activePrompt.content}
              onChange={(e) => updatePrompt(activePrompt.id, { content: e.target.value })}
              className="w-full p-1.5 border outline-none text-xs resize-none font-mono-tabular"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={testing}
              onClick={handleRunPlayground}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--ide-accent)' }}
            >
              <Play className="w-3 h-3" />
              {testing ? 'Running...' : 'Test Prompt'}
            </button>
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as typeof exportFormat)}
              className="px-1.5 py-1 border outline-none text-[11px]"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            >
              <option value="markdown">MD</option>
              <option value="json">JSON</option>
              <option value="typescript">TS</option>
              <option value="curl">cURL</option>
            </select>
            <button
              type="button"
              title="Export Prompt"
              onClick={handleExport}
              className="p-1.5 border hover:bg-[var(--ide-hover)]"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>

          {testOutput !== null && (
            <div
              className="p-2 border max-h-40 overflow-y-auto whitespace-pre-wrap text-[11px] select-text"
              style={{
                borderColor: 'var(--ide-border)',
                backgroundColor: 'var(--ide-input)',
              }}
            >
              {testOutput}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
