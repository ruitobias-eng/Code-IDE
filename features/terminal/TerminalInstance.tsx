'use client';

import React, { useEffect, useRef } from 'react';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';
import { useSettingsStore } from '@/stores/settings.store';
import { useTerminalStore } from '@/stores/terminal.store';
import {
  getBootedWebContainer,
  isWebContainerSupported,
  spawnWebContainerShell,
} from '@/services/webcontainer/runtime';

interface TerminalInstanceProps {
  sessionId: string;
  sessionName: string;
  clearSignal: number;
}

export const TerminalInstance: React.FC<TerminalInstanceProps> = ({
  sessionId,
  sessionName,
  clearSignal,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<{
    clear: () => void;
    writeln: (s: string) => void;
    write: (s: string) => void;
    cols: number;
    rows: number;
  } | null>(null);
  const cwdRef = useRef<string>('');
  const theme = useSettingsStore((s) => s.theme);
  const runtimeStatus = useTerminalStore((s) => s.runtimeStatus);

  useEffect(() => {
    if (clearSignal > 0 && termRef.current) {
      termRef.current.clear();
      if (runtimeStatus !== 'ready') {
        termRef.current.write(`\x1b[36mcode-ide\x1b[0m:\x1b[34m/${cwdRef.current}\x1b[0m$ `);
      }
    }
  }, [clearSignal, runtimeStatus]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let disposed = false;
    let cleanupFns: Array<() => void> = [];

    (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
      ]);
      if (disposed || !el) return;

      const isLight = theme === 'light-modern';
      const term = new Terminal({
        cursorBlink: true,
        fontSize: 12,
        fontFamily: 'var(--font-mono), ui-monospace, SFMono-Regular, monospace',
        theme: isLight
          ? {
              background: '#f8fafc',
              foreground: '#0f172a',
              cursor: '#0066b8',
              selectionBackground: '#bfdbfe',
            }
          : {
              background: '#18181b',
              foreground: '#e4e4e7',
              cursor: '#38bdf8',
              selectionBackground: '#264f78',
            },
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(el);
      fitAddon.fit();
      termRef.current = term;

      // If WebContainer is already booted, attach directly to jsh PTY
      if (runtimeStatus === 'ready' && getBootedWebContainer()) {
        term.writeln(`\x1b[32mConnected to WebContainer jsh\x1b[0m (${sessionName})`);
        try {
          const shellProcess = await spawnWebContainerShell(term.cols, term.rows, (chunk) => {
            term.write(chunk);
          });
          const writer = shellProcess.input.getWriter();
          const dataDisp = term.onData((data) => {
            void writer.write(data);
          });
          const ro = new ResizeObserver(() => {
            try {
              fitAddon.fit();
              shellProcess.resize({ cols: term.cols, rows: term.rows });
            } catch {
              // Ignore resize during unmount
            }
          });
          ro.observe(el);

          cleanupFns = [
            () => dataDisp.dispose(),
            () => ro.disconnect(),
            () => {
              writer.releaseLock();
              shellProcess.kill();
            },
            () => term.dispose(),
          ];
          return;
        } catch (err) {
          term.writeln(
            `\x1b[31mFailed to attach WebContainer jsh:\x1b[0m ${
              err instanceof Error ? err.message : 'Unknown error'
            }`
          );
        }
      }

      // Fallback / Virtual IndexedDB Workspace Shell
      const history: string[] = [];
      let historyIdx = -1;
      let currentLine = '';

      const promptStr = () => `\x1b[36mcode-ide\x1b[0m:\x1b[34m/${cwdRef.current}\x1b[0m$ `;

      term.writeln(`\x1b[1mCODE IDE Terminal\x1b[0m (${sessionName})`);
      term.writeln('Type \x1b[33mhelp\x1b[0m for workspace commands or click Boot WebContainer for Node/npm.');
      term.write(promptStr());

      const executeCommand = async (rawCmd: string) => {
        const trimmed = rawCmd.trim();
        if (!trimmed) {
          term.write(promptStr());
          return;
        }
        history.unshift(trimmed);
        historyIdx = -1;

        const parts = trimmed.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
        const cmd = (parts[0] ?? '').toLowerCase();
        const args = parts.slice(1).map((a) => a.replace(/^"|"$/g, ''));
        const fs = useFileSystemStore.getState();

        const resolvePath = (target: string) => {
          if (!target || target === '.') return cwdRef.current;
          if (target === '/') return '';
          if (target === '..') {
            const segs = cwdRef.current.split('/').filter(Boolean);
            segs.pop();
            return segs.join('/');
          }
          const clean = target.replace(/^\/+|\/+$/g, '');
          return cwdRef.current ? `${cwdRef.current}/${clean}` : clean;
        };

        if (cmd === 'help') {
          term.writeln('Available workspace commands:');
          term.writeln('  ls [path]        List files and folders in IndexedDB');
          term.writeln('  cd <dir>         Change directory');
          term.writeln('  pwd              Print working directory');
          term.writeln('  cat <file>       Print file contents');
          term.writeln('  touch <file>     Create an empty file');
          term.writeln('  mkdir <dir>      Create a folder');
          term.writeln('  rm <path>        Remove file or folder');
          term.writeln('  open <file>      Open file in Monaco Editor');
          term.writeln('  preview          Toggle Live Preview pane');
          term.writeln('  git status       Show modified/staged workspace files');
          term.writeln('  env              Show browser runtime & WebContainer status');
          term.writeln('  clear            Clear terminal screen');
        } else if (cmd === 'clear') {
          term.clear();
        } else if (cmd === 'pwd') {
          term.writeln(`/${cwdRef.current}`);
        } else if (cmd === 'ls') {
          const targetDir = args[0] ? resolvePath(args[0]) : cwdRef.current;
          const entries = fs.nodes
            .filter((n) => n.parentPath === targetDir)
            .sort((a, b) => a.name.localeCompare(b.name));
          if (entries.length === 0) {
            term.writeln('(empty)');
          } else {
            for (const entry of entries) {
              term.writeln(entry.type === 'folder' ? `\x1b[34m${entry.name}/\x1b[0m` : entry.name);
            }
          }
        } else if (cmd === 'cd') {
          const target = resolvePath(args[0] ?? '');
          if (target === '' || fs.nodes.some((n) => n.type === 'folder' && n.path === target)) {
            cwdRef.current = target;
          } else {
            term.writeln(`\x1b[31mcd: no such directory: ${args[0]}\x1b[0m`);
          }
        } else if (cmd === 'cat') {
          const target = resolvePath(args[0] ?? '');
          const node = fs.nodes.find((n) => n.type === 'file' && n.path === target);
          if (!node) {
            term.writeln(`\x1b[31mcat: file not found: ${args[0] ?? ''}\x1b[0m`);
          } else {
            (node.content ?? '').split('\n').forEach((line) => term.writeln(line));
          }
        } else if (cmd === 'touch') {
          if (!args[0]) {
            term.writeln('usage: touch <filename>');
          } else {
            await fs.createNode(cwdRef.current, args[0], 'file', '');
            term.writeln(`Created ${args[0]}`);
          }
        } else if (cmd === 'mkdir') {
          if (!args[0]) {
            term.writeln('usage: mkdir <folder>');
          } else {
            await fs.createNode(cwdRef.current, args[0], 'folder');
            term.writeln(`Created directory ${args[0]}`);
          }
        } else if (cmd === 'rm') {
          const target = resolvePath(args[0] ?? '');
          if (!target || !fs.nodes.some((n) => n.path === target)) {
            term.writeln(`\x1b[31mrm: not found: ${args[0] ?? ''}\x1b[0m`);
          } else {
            await fs.deleteNode(target);
            useEditorStore.getState().closeTab(target);
            term.writeln(`Removed ${target}`);
          }
        } else if (cmd === 'open') {
          const target = resolvePath(args[0] ?? '');
          const node = fs.nodes.find((n) => n.type === 'file' && n.path === target);
          if (!node) {
            term.writeln(`\x1b[31mopen: file not found: ${args[0] ?? ''}\x1b[0m`);
          } else {
            useEditorStore.getState().openFile(node.path, node.content ?? '', node.language);
            term.writeln(`Opened ${node.path}`);
          }
        } else if (cmd === 'preview') {
          useEditorStore.getState().toggleLivePreview();
          term.writeln('Toggled Live Preview pane.');
        } else if (cmd === 'git' && args[0] === 'status') {
          const proj = fs.projects.find((p) => p.id === fs.activeProjectId);
          const changed = fs.nodes.filter((n) => n.gitStatus);
          term.writeln(`On branch ${proj?.branch ?? 'main'}`);
          if (changed.length === 0) {
            term.writeln('nothing to commit, working tree clean');
          } else {
            changed.forEach((c) => term.writeln(`  ${c.gitStatus}  ${c.path}`));
          }
        } else if (cmd === 'env') {
          const isolated = isWebContainerSupported();
          term.writeln(`Cross-Origin Isolated (SharedArrayBuffer): ${isolated ? 'yes' : 'no'}`);
          term.writeln(`WebContainer Runtime: ${useTerminalStore.getState().runtimeStatus}`);
          term.writeln(`Storage: IndexedDB (code-ide-vfs)`);
          term.writeln(`Online: ${navigator.onLine ? 'yes' : 'no'}`);
        } else if (cmd === 'npm' || cmd === 'node' || cmd === 'npx' || cmd === 'yarn' || cmd === 'pnpm') {
          if (!isWebContainerSupported()) {
            term.writeln(
              `\x1b[33mRuntime notice:\x1b[0m "${cmd}" requires crossOriginIsolated (COOP/COEP) in the top-level window.`
            );
            term.writeln('Open CODE IDE in a dedicated browser tab or standalone PWA, then click Boot WebContainer.');
          } else {
            term.writeln('Click "Boot WebContainer" in the terminal toolbar to start the Node.js jsh runtime.');
          }
        } else {
          term.writeln(`\x1b[31mcode-sh: command not found: ${cmd}\x1b[0m (type "help")`);
        }

        term.write(promptStr());
      };

      const dataDisp = term.onData((data) => {
        if (data === '\r') {
          term.writeln('');
          const toRun = currentLine;
          currentLine = '';
          void executeCommand(toRun);
        } else if (data === '\x7f') {
          if (currentLine.length > 0) {
            currentLine = currentLine.slice(0, -1);
            term.write('\b \b');
          }
        } else if (data === '\x1b[A') {
          if (history.length > 0 && historyIdx < history.length - 1) {
            historyIdx += 1;
            const entry = history[historyIdx];
            while (currentLine.length > 0) {
              term.write('\b \b');
              currentLine = currentLine.slice(0, -1);
            }
            currentLine = entry;
            term.write(entry);
          }
        } else if (data === '\x03') {
          currentLine = '';
          term.writeln('^C');
          term.write(promptStr());
        } else if (data >= ' ' && data !== '\x7f') {
          currentLine += data;
          term.write(data);
        }
      });

      const ro = new ResizeObserver(() => {
        try {
          fitAddon.fit();
        } catch {
          // Ignore transient resize errors
        }
      });
      ro.observe(el);

      cleanupFns = [
        () => dataDisp.dispose(),
        () => ro.disconnect(),
        () => term.dispose(),
      ];
    })();

    return () => {
      disposed = true;
      cleanupFns.forEach((fn) => fn());
    };
  }, [sessionId, sessionName, theme, runtimeStatus]);

  return <div ref={containerRef} className="w-full h-full overflow-hidden" />;
};
