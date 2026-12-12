'use client';

import React, { useMemo, useState } from 'react';
import { CaseSensitive, Regex, Replace } from 'lucide-react';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';

interface SearchMatch {
  path: string;
  line: number;
  column: number;
  preview: string;
}

export const SearchPanel: React.FC = () => {
  const { nodes, saveFileContent } = useFileSystemStore();
  const { openFile, navigateTo, updateBuffer } = useEditorStore();

  const [query, setQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [showReplace, setShowReplace] = useState(false);

  const matches = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const results: SearchMatch[] = [];

    let regex: RegExp | null = null;
    if (useRegex) {
      try {
        regex = new RegExp(trimmed, caseSensitive ? 'g' : 'gi');
      } catch {
        return [];
      }
    }

    for (const node of nodes) {
      if (node.type !== 'file' || !node.content) continue;
      const lines = node.content.split('\n');
      lines.forEach((lineText, idx) => {
        if (regex) {
          regex.lastIndex = 0;
          const m = regex.exec(lineText);
          if (m) {
            results.push({
              path: node.path,
              line: idx + 1,
              column: m.index + 1,
              preview: lineText.trim(),
            });
          }
        } else {
          const hay = caseSensitive ? lineText : lineText.toLowerCase();
          const needle = caseSensitive ? trimmed : trimmed.toLowerCase();
          const colIdx = hay.indexOf(needle);
          if (colIdx !== -1) {
            results.push({
              path: node.path,
              line: idx + 1,
              column: colIdx + 1,
              preview: lineText.trim(),
            });
          }
        }
      });
    }
    return results.slice(0, 200);
  }, [nodes, query, caseSensitive, useRegex]);

  const handleReplaceAll = async () => {
    if (!query.trim()) return;
    const filesWithMatches = new Set(matches.map((m) => m.path));
    for (const filePath of filesWithMatches) {
      const node = nodes.find((n) => n.path === filePath);
      if (!node || !node.content) continue;
      let updated = node.content;
      if (useRegex) {
        try {
          const r = new RegExp(query, caseSensitive ? 'g' : 'gi');
          updated = node.content.replace(r, replaceText);
        } catch {
          continue;
        }
      } else {
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const r = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
        updated = node.content.replace(r, replaceText);
      }
      await saveFileContent(filePath, updated, 'user', 'Search & Replace');
      updateBuffer(filePath, updated, updated);
    }
  };

  return (
    <div className="flex flex-col h-full p-2.5 gap-2.5 text-xs">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowReplace((s) => !s)}
            title="Toggle Replace"
            className="p-1 hover:bg-[var(--ide-hover)] shrink-0"
          >
            <Replace className="w-3.5 h-3.5" />
          </button>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across files..."
            className="w-full px-2 py-1 border outline-none text-xs"
            style={{
              backgroundColor: 'var(--ide-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />
          <button
            type="button"
            title="Match Case"
            onClick={() => setCaseSensitive((v) => !v)}
            className={`p-1 border ${caseSensitive ? 'border-[var(--ide-accent)] text-[var(--ide-accent)]' : 'border-transparent'}`}
          >
            <CaseSensitive className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Use Regular Expression"
            onClick={() => setUseRegex((v) => !v)}
            className={`p-1 border ${useRegex ? 'border-[var(--ide-accent)] text-[var(--ide-accent)]' : 'border-transparent'}`}
          >
            <Regex className="w-3.5 h-3.5" />
          </button>
        </div>

        {showReplace && (
          <div className="flex items-center gap-1 pl-6">
            <input
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Replace with..."
              className="w-full px-2 py-1 border outline-none text-xs"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <button
              type="button"
              disabled={matches.length === 0}
              onClick={handleReplaceAll}
              className="px-2 py-1 text-white disabled:opacity-40 whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--ide-accent)' }}
            >
              Replace All
            </button>
          </div>
        )}
      </div>

      <div className="text-[11px] opacity-70 font-mono-tabular">
        {query.trim() ? `${matches.length} result${matches.length === 1 ? '' : 's'}` : 'Type to search workspace files'}
      </div>

      <div className="flex-1 overflow-y-auto space-y-0.5">
        {matches.map((m, idx) => (
          <button
            key={`${m.path}-${m.line}-${idx}`}
            type="button"
            onClick={() => {
              const node = nodes.find((n) => n.path === m.path);
              if (node) {
                openFile(node.path, node.content ?? '', node.language);
                navigateTo(node.path, m.line, m.column);
              }
            }}
            className="w-full text-left px-2 py-1.5 hover:bg-[var(--ide-hover)] border-b border-transparent"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] opacity-75">
              <span className="truncate font-medium">{m.path}</span>
              <span className="font-mono-tabular shrink-0">:{m.line}</span>
            </div>
            <div className="truncate font-mono-tabular text-[11px] opacity-90 mt-0.5">{m.preview}</div>
          </button>
        ))}
      </div>
    </div>
  );
};
