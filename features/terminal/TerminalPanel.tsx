'use client';

import React, { useEffect, useState } from 'react';
import { Columns2, Cpu, Eraser, Loader2, Plus, TerminalSquare, Trash2 } from 'lucide-react';
import { useTerminalStore } from '@/stores/terminal.store';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';
import { isWebContainerSupported } from '@/services/webcontainer/runtime';
import { runtimeManager } from '@/services/runtime/WebContainerAdapter';
import { TerminalInstance } from './TerminalInstance';

export const TerminalPanel: React.FC = () => {
  const {
    sessions,
    activeSessionId,
    splitSessionId,
    runtimeStatus,
    runtimeError,
    createSession,
    closeSession,
    setActiveSession,
    toggleSplitTerminal,
    setRuntimeStatus,
    registerPort,
    appendOutput,
  } = useTerminalStore();

  const { nodes } = useFileSystemStore();
  const { showLivePreview, toggleLivePreview } = useEditorStore();

  const [clearCounters, setClearCounters] = useState<Record<string, number>>({});

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  const splitSession = splitSessionId ? sessions.find((s) => s.id === splitSessionId) ?? null : null;

  useEffect(() => {
    const unsubServerReady = runtimeManager.events.on('server-ready', ({ port, url }) => {
      registerPort({
        port,
        label: 'WebContainer Dev Server',
        protocol: url.startsWith('https') ? 'https' : 'http',
        url,
        status: 'listening',
      });
      appendOutput('Build', 'info', `Dev server ready on port ${port}: ${url}`);
      if (!showLivePreview) {
        toggleLivePreview();
      }
    });

    const unsubError = runtimeManager.events.on('error', (err) => {
      setRuntimeStatus('error', err);
      appendOutput('Build', 'error', `WebContainer error: ${err}`);
    });

    return () => {
      unsubServerReady();
      unsubError();
    };
  }, [appendOutput, registerPort, setRuntimeStatus, showLivePreview, toggleLivePreview]);

  const handleBootWebContainer = async () => {
    if (runtimeStatus === 'booting' || runtimeStatus === 'ready') return;
    if (!isWebContainerSupported()) {
      const msg =
        'WebContainers require crossOriginIsolated (COOP/COEP). Open CODE IDE in a standalone browser window or installed PWA.';
      setRuntimeStatus('unsupported', msg);
      appendOutput('Build', 'warn', msg);
      return;
    }

    setRuntimeStatus('booting', null);
    appendOutput('Build', 'info', 'Booting WebContainer runtime and mounting IndexedDB files...');

    try {
      await runtimeManager.boot(nodes);
      setRuntimeStatus('ready', null);
      appendOutput('Build', 'info', 'WebContainer jsh runtime ready.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to boot WebContainer.';
      setRuntimeStatus('error', msg);
      appendOutput('Build', 'error', msg);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Terminal Toolbar & Session Tabs */}
      <div
        className="flex items-center justify-between gap-2 px-2 py-1 border-b text-xs shrink-0"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {sessions.map((sess) => {
            const active = sess.id === activeSession?.id;
            return (
              <div
                key={sess.id}
                onClick={() => setActiveSession(sess.id)}
                className={`flex items-center gap-1.5 px-2 py-0.5 cursor-pointer border text-[11px] whitespace-nowrap shrink-0 ${
                  active ? 'border-[var(--ide-accent)]' : 'border-transparent opacity-70 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: active ? 'var(--ide-elevated)' : 'transparent',
                }}
              >
                <TerminalSquare className="w-3 h-3" />
                <span>{runtimeStatus === 'ready' ? `${sess.name} [jsh]` : sess.name}</span>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    title="Kill Terminal"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeSession(sess.id);
                    }}
                    className="opacity-65 hover:opacity-100"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleBootWebContainer}
            disabled={runtimeStatus === 'booting'}
            title={runtimeError ?? 'Boot WebContainer Node.js runtime'}
            className={`flex items-center gap-1 px-2 py-0.5 border text-[11px] whitespace-nowrap ${
              runtimeStatus === 'ready'
                ? 'border-emerald-500/40 text-emerald-400'
                : runtimeStatus === 'unsupported' || runtimeStatus === 'error'
                ? 'border-amber-500/40 text-amber-300'
                : 'border-[var(--ide-border)] hover:bg-[var(--ide-hover)]'
            }`}
          >
            {runtimeStatus === 'booting' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Cpu className="w-3 h-3" />
            )}
            <span>
              {runtimeStatus === 'ready'
                ? 'WebContainer Ready'
                : runtimeStatus === 'booting'
                ? 'Booting...'
                : 'Boot WebContainer'}
            </span>
          </button>

          <button
            type="button"
            title="New Terminal"
            onClick={() => createSession('code-sh')}
            className="p-1 hover:bg-[var(--ide-hover)]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Split Terminal"
            onClick={toggleSplitTerminal}
            className={`p-1 hover:bg-[var(--ide-hover)] ${splitSession ? 'text-[var(--ide-accent)]' : ''}`}
          >
            <Columns2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Clear Active Terminal"
            onClick={() =>
              activeSession &&
              setClearCounters((prev) => ({
                ...prev,
                [activeSession.id]: (prev[activeSession.id] ?? 0) + 1,
              }))
            }
            className="p-1 hover:bg-[var(--ide-hover)]"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {runtimeError && (
        <div className="px-3 py-1 border-b text-[11px] text-amber-300 bg-amber-500/10" style={{ borderColor: 'var(--ide-border)' }}>
          {runtimeError}
        </div>
      )}

      {/* Terminal Viewports */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {activeSession && (
          <div className="flex-1 min-w-0 min-h-0 h-full">
            <TerminalInstance
              key={`${activeSession.id}-${runtimeStatus === 'ready' ? 'wc' : 'vfs'}`}
              sessionId={activeSession.id}
              sessionName={activeSession.name}
              clearSignal={clearCounters[activeSession.id] ?? 0}
            />
          </div>
        )}
        {splitSession && splitSession.id !== activeSession?.id && (
          <div
            className="flex-1 min-w-0 min-h-0 h-full border-l"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <TerminalInstance
              key={`${splitSession.id}-${runtimeStatus === 'ready' ? 'wc' : 'vfs'}`}
              sessionId={splitSession.id}
              sessionName={splitSession.name}
              clearSignal={clearCounters[splitSession.id] ?? 0}
            />
          </div>
        )}
      </div>
    </div>
  );
};
