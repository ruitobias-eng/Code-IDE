'use client';

import React from 'react';
import {
  Braces,
  Code2,
  Database,
  File,
  FileCode,
  FileCog,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Hash,
  Settings2,
} from 'lucide-react';

interface FileIconProps {
  name: string;
  type: 'file' | 'folder';
  expanded?: boolean;
  className?: string;
}

export const FileIcon: React.FC<FileIconProps> = ({
  name,
  type,
  expanded = false,
  className = 'w-4 h-4 shrink-0',
}) => {
  if (type === 'folder') {
    return expanded ? (
      <FolderOpen className={`${className} text-sky-400`} />
    ) : (
      <Folder className={`${className} text-sky-500/80`} />
    );
  }

  const lower = name.toLowerCase();
  if (lower.endsWith('.tsx') || lower.endsWith('.jsx')) {
    return <Code2 className={`${className} text-cyan-400`} />;
  }
  if (lower.endsWith('.ts') || lower.endsWith('.js') || lower.endsWith('.mjs')) {
    return <FileCode className={`${className} text-amber-400`} />;
  }
  if (lower.endsWith('.json')) {
    return <Braces className={`${className} text-yellow-400`} />;
  }
  if (lower.endsWith('.css') || lower.endsWith('.scss')) {
    return <Hash className={`${className} text-sky-400`} />;
  }
  if (lower.endsWith('.html')) {
    return <Globe className={`${className} text-orange-400`} />;
  }
  if (lower.endsWith('.md')) {
    return <FileText className={`${className} text-slate-300`} />;
  }
  if (lower.endsWith('.py') || lower.endsWith('.dart') || lower.endsWith('.kt')) {
    return <FileCode className={`${className} text-emerald-400`} />;
  }
  if (lower.endsWith('.sql')) {
    return <Database className={`${className} text-rose-400`} />;
  }
  if (lower.endsWith('.svg') || lower.endsWith('.png') || lower.endsWith('.jpg')) {
    return <FileImage className={`${className} text-teal-400`} />;
  }
  if (lower.startsWith('.env') || lower.endsWith('.yaml') || lower.endsWith('.yml')) {
    return <Settings2 className={`${className} text-zinc-400`} />;
  }
  if (lower.includes('config')) {
    return <FileCog className={`${className} text-zinc-400`} />;
  }

  return <File className={`${className} text-zinc-400`} />;
};
