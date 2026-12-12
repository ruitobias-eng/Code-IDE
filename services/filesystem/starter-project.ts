import type { FSNode, IDEProject } from '@/types/ide';

export function createStarterProject(): { project: IDEProject; nodes: FSNode[] } {
  const now = Date.now();
  const projectId = 'starter-web-app';

  const project: IDEProject = {
    id: projectId,
    name: 'code-ide-starter',
    framework: 'react-vite',
    description: 'Starter TypeScript + React workspace persisted locally in IndexedDB.',
    createdAt: now,
    updatedAt: now,
    favorite: true,
    archived: false,
    branch: 'main',
    source: 'virtual',
  };

  const rawFiles: Array<{ path: string; type: 'file' | 'folder'; content?: string; language?: string; gitStatus?: 'M' | 'A' | null }> = [
    { path: 'src', type: 'folder' },
    { path: 'src/components', type: 'folder' },
    { path: 'src/utils', type: 'folder' },
    {
      path: 'package.json',
      type: 'file',
      language: 'json',
      content: JSON.stringify(
        {
          name: 'code-ide-starter',
          version: '1.0.0',
          private: true,
          scripts: {
            dev: 'vite',
            build: 'tsc && vite build',
            preview: 'vite preview',
          },
          dependencies: {
            react: '^19.0.0',
            'react-dom': '^19.0.0',
          },
          devDependencies: {
            typescript: '^5.8.0',
            vite: '^6.0.0',
          },
        },
        null,
        2
      ),
    },
    {
      path: 'index.html',
      type: 'file',
      language: 'html',
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CODE IDE Live Preview</title>
  <style>
    body {
      margin: 0;
      font-family: system-ui, -apple-system, sans-serif;
      background: #0f172a;
      color: #f8fafc;
      display: grid;
      place-items: center;
      min-height: 100vh;
    }
    .card {
      padding: 2rem;
      border: 1px solid #334155;
      background: #1e293b;
      max-width: 440px;
    }
    button {
      margin-top: 1rem;
      padding: 0.5rem 1rem;
      background: #0284c7;
      color: #fff;
      border: none;
      cursor: pointer;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>CODE IDE Workspace</h1>
    <p>Edit <code>index.html</code> or <code>src/App.tsx</code> and open Split Preview to see live updates.</p>
    <button onclick="document.getElementById('count').textContent = Number(document.getElementById('count').textContent) + 1">
      Clicks: <span id="count">0</span>
    </button>
  </div>
</body>
</html>
`,
    },
    {
      path: 'src/App.tsx',
      type: 'file',
      language: 'typescript',
      gitStatus: 'M',
      content: `import { useState } from 'react';
import { formatMetric } from './utils/format';

export interface WorkspaceStats {
  filesCount: number;
  activeBranch: string;
}

export function App() {
  const [counter, setCounter] = useState<number>(1);

  const increment = () => {
    setCounter((prev) => prev + 1);
  };

  return (
    <main className="app-shell">
      <header>
        <h1>Workspace Overview</h1>
        <p>Active build counter: {formatMetric(counter)}</p>
      </header>
      <button type="button" onClick={increment}>
        Increment Counter
      </button>
    </main>
  );
}

export default App;
`,
    },
    {
      path: 'src/components/PanelHeader.tsx',
      type: 'file',
      language: 'typescript',
      content: `import React from 'react';

interface PanelHeaderProps {
  title: string;
  subtitle?: string;
}

export function PanelHeader({ title, subtitle }: PanelHeaderProps) {
  return (
    <div className="panel-header">
      <h2>{title}</h2>
      {subtitle ? <span>{subtitle}</span> : null}
    </div>
  );
}
`,
    },
    {
      path: 'src/utils/format.ts',
      type: 'file',
      language: 'typescript',
      content: `export function formatMetric(value: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(value);
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}
`,
    },
    {
      path: 'src/styles.css',
      type: 'file',
      language: 'css',
      content: `.app-shell {
  padding: 24px;
  color: #e4e4e7;
  background: #18181b;
}

.panel-header {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
`,
    },
    {
      path: 'README.md',
      type: 'file',
      language: 'markdown',
      content: `# code-ide-starter

Welcome to **CODE IDE**.

## Available Workflows
- **Explorer**: Create, rename, duplicate, and organize files persisted in IndexedDB.
- **Docking System**: Right-click any module tab or header to move it between Primary Side Bar, Secondary Side Bar, and Bottom Panel.
- **Editor**: Monaco Editor with tabs, breadcrumbs, minimap, split view, and Inline Diff (\`Keep\` / \`Undo\`).
- **Terminal**: Interactive shell wired to your virtual project files.
- **AI Assistant**: Context-aware assistant (\`@App.tsx\`, \`@project\`) supporting Gemini and multi-model adapters.
`,
    },
  ];

  const nodes: FSNode[] = rawFiles.map((item) => {
    const parts = item.path.split('/');
    const name = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join('/');
    return {
      id: `${projectId}::${item.path}`,
      projectId,
      name,
      path: item.path,
      parentPath,
      type: item.type,
      content: item.content,
      language: item.language,
      updatedAt: now,
      gitStatus: item.gitStatus ?? null,
    };
  });

  return { project, nodes };
}
