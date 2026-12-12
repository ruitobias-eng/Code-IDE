'use client';

import React, { useState } from 'react';
import { Archive, Download, FolderPlus, Star, Trash2 } from 'lucide-react';
import { useFileSystemStore } from '@/stores/filesystem.store';
import type { IDEProject } from '@/types/ide';

const FRAMEWORKS: Array<{ value: IDEProject['framework']; label: string }> = [
  { value: 'react-vite', label: 'React + Vite' },
  { value: 'nextjs', label: 'Next.js App Router' },
  { value: 'typescript', label: 'TypeScript Library' },
  { value: 'mobile-expo', label: 'Expo / React Native' },
  { value: 'flutter', label: 'Flutter (Dart)' },
  { value: 'html', label: 'HTML / CSS / JS' },
];

export const ProjectManagerPanel: React.FC = () => {
  const {
    projects,
    activeProjectId,
    nodes,
    createProject,
    switchProject,
    deleteProject,
    toggleProjectFavorite,
    toggleProjectArchive,
  } = useFileSystemStore();

  const [newName, setNewName] = useState('');
  const [framework, setFramework] = useState<IDEProject['framework']>('react-vite');
  const [showArchived, setShowArchived] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createProject(newName, framework);
    setNewName('');
  };

  const handleExportProject = () => {
    const active = projects.find((p) => p.id === activeProjectId);
    if (!active) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      project: active,
      files: nodes.map((n) => ({
        path: n.path,
        type: n.type,
        language: n.language,
        content: n.content,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${active.name}.code-ide.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visibleProjects = projects.filter((p) => (showArchived ? true : !p.archived));

  return (
    <div className="flex flex-col h-full p-2.5 gap-3 text-xs overflow-y-auto">
      <form onSubmit={handleCreate} className="flex flex-col gap-1.5 pb-2.5 border-b" style={{ borderColor: 'var(--ide-border)' }}>
        <div className="text-[11px] font-semibold uppercase tracking-wide opacity-75">New Project</div>
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="project-name"
          className="w-full px-2 py-1 border outline-none text-xs"
          style={{
            backgroundColor: 'var(--ide-input)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text)',
          }}
        />
        <select
          value={framework}
          onChange={(e) => setFramework(e.target.value as IDEProject['framework'])}
          className="w-full px-2 py-1 border outline-none text-xs"
          style={{
            backgroundColor: 'var(--ide-input)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text)',
          }}
        >
          {FRAMEWORKS.map((fw) => (
            <option key={fw.value} value={fw.value}>
              {fw.label}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5">
          <button
            type="submit"
            disabled={!newName.trim()}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-white disabled:opacity-40"
            style={{ backgroundColor: 'var(--ide-accent)' }}
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Create
          </button>
          <button
            type="button"
            onClick={handleExportProject}
            title="Export active project as JSON"
            className="px-2.5 py-1.5 border hover:bg-[var(--ide-hover)] flex items-center gap-1"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </form>

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
          Workspaces ({visibleProjects.length})
        </span>
        <label className="flex items-center gap-1 text-[11px] opacity-75 cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Archived
        </label>
      </div>

      <div className="space-y-1">
        {visibleProjects.map((proj) => {
          const isActive = proj.id === activeProjectId;
          return (
            <div
              key={proj.id}
              className="p-2 border transition-colors"
              style={{
                borderColor: isActive ? 'var(--ide-accent)' : 'var(--ide-border)',
                backgroundColor: isActive ? 'var(--ide-hover)' : 'transparent',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => switchProject(proj.id)}
                  className="font-semibold text-left truncate flex-1 hover:underline"
                >
                  {proj.name}
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Favorite"
                    onClick={() => toggleProjectFavorite(proj.id)}
                    className={`p-0.5 ${proj.favorite ? 'text-amber-400' : 'opacity-45 hover:opacity-100'}`}
                  >
                    <Star className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Archive"
                    onClick={() => toggleProjectArchive(proj.id)}
                    className="p-0.5 opacity-55 hover:opacity-100"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      title="Delete Project"
                      onClick={() => deleteProject(proj.id)}
                      className="p-0.5 opacity-55 hover:text-red-400 hover:opacity-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-1 text-[11px] opacity-65 flex items-center gap-1.5 font-mono-tabular">
                <span>{proj.framework}</span>
                <span aria-hidden="true">·</span>
                <span>{proj.branch}</span>
                <span aria-hidden="true">·</span>
                <span>{proj.source}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
