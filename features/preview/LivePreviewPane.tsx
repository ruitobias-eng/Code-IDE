'use client';

import React, { useMemo, useState } from 'react';
import { Monitor, RefreshCw, Smartphone, Tablet, X } from 'lucide-react';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';
import { useTerminalStore } from '@/stores/terminal.store';

type ViewportPreset = 'desktop' | 'laptop' | 'tablet' | 'mobile' | 'custom';

const PRESETS: Record<Exclude<ViewportPreset, 'custom'>, { width: string; height: string }> = {
  desktop: { width: '100%', height: '100%' },
  laptop: { width: '1024px', height: '100%' },
  tablet: { width: '768px', height: '100%' },
  mobile: { width: '390px', height: '780px' },
};

export const LivePreviewPane: React.FC = () => {
  const { nodes } = useFileSystemStore();
  const { buffers, toggleLivePreview } = useEditorStore();
  const { ports } = useTerminalStore();

  const [preset, setPreset] = useState<ViewportPreset>('desktop');
  const [customWidth, setCustomWidth] = useState(480);
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedPort, setSelectedPort] = useState<number | 'local'>('local');

  const activeServer = useMemo(() => {
    if (ports.length === 0) return null;
    if (selectedPort === 'local') return ports[0];
    return ports.find((p) => p.port === selectedPort) ?? ports[0];
  }, [ports, selectedPort]);

  const srcDoc = useMemo(() => {
    const htmlNode = nodes.find((n) => n.path === 'index.html' && n.type === 'file');
    const htmlContent =
      (htmlNode ? buffers[htmlNode.path] ?? htmlNode.content : null) ??
      `<!DOCTYPE html><html><body style="font-family:system-ui;padding:24px;background:#0f172a;color:#f8fafc;"><h2>No index.html found</h2><p>Create an <code>index.html</code> file in the root folder to preview it here.</p></body></html>`;

    const cssNodes = nodes.filter((n) => n.type === 'file' && n.path.endsWith('.css'));
    const extraCss = cssNodes
      .map((n) => `<style>${buffers[n.path] ?? n.content ?? ''}</style>`)
      .join('\n');

    if (htmlContent.includes('</head>')) {
      return htmlContent.replace('</head>', `${extraCss}</head>`);
    }
    return `${extraCss}\n${htmlContent}`;
  }, [nodes, buffers]);

  const frameSize =
    preset === 'custom'
      ? { width: `${customWidth}px`, height: '100%' }
      : PRESETS[preset];

  return (
    <div className="flex flex-col h-full min-h-0" style={{ backgroundColor: 'var(--ide-bg)' }}>
      {/* Preview Toolbar */}
      <div
        className="flex items-center justify-between gap-2 px-2.5 py-1 border-b text-xs shrink-0"
        style={{ borderColor: 'var(--ide-border)', backgroundColor: 'var(--ide-sidebar)' }}
      >
        <div className="flex items-center gap-1 min-w-0">
          <span className="font-semibold text-[11px] uppercase tracking-wide mr-1 opacity-80 shrink-0">
            Live Preview
          </span>
          {ports.length > 0 && (
            <select
              value={activeServer?.port ?? 'local'}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedPort(v === 'local' ? 'local' : Number(v));
              }}
              className="px-1.5 py-0.5 border text-[10px] font-mono-tabular outline-none mr-1"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            >
              {ports.map((p) => (
                <option key={p.port} value={p.port}>
                  :{p.port} ({p.label})
                </option>
              ))}
              <option value="local">Static HTML</option>
            </select>
          )}
          <button
            type="button"
            title="Desktop"
            onClick={() => setPreset('desktop')}
            className={`p-1 ${preset === 'desktop' ? 'text-[var(--ide-accent)]' : 'opacity-65 hover:opacity-100'}`}
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Tablet (768px)"
            onClick={() => setPreset('tablet')}
            className={`p-1 ${preset === 'tablet' ? 'text-[var(--ide-accent)]' : 'opacity-65 hover:opacity-100'}`}
          >
            <Tablet className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Mobile (390px)"
            onClick={() => setPreset('mobile')}
            className={`p-1 ${preset === 'mobile' ? 'text-[var(--ide-accent)]' : 'opacity-65 hover:opacity-100'}`}
          >
            <Smartphone className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPreset('custom')}
            className={`px-1.5 py-0.5 text-[10px] border ${
              preset === 'custom' ? 'border-[var(--ide-accent)] text-[var(--ide-accent)]' : 'border-transparent opacity-65'
            }`}
          >
            Custom
          </button>
          {preset === 'custom' && (
            <input
              type="number"
              min={240}
              max={1920}
              value={customWidth}
              onChange={(e) => setCustomWidth(Number(e.target.value) || 480)}
              className="w-16 px-1 py-0.5 border text-[11px] font-mono-tabular outline-none"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Reload Preview"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="p-1 opacity-75 hover:opacity-100"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Close Preview"
            onClick={toggleLivePreview}
            className="p-1 opacity-75 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sandboxed Iframe Container */}
      <div className="flex-1 overflow-auto flex justify-center items-start p-2 min-h-0">
        {activeServer && selectedPort !== 'local' ? (
          <iframe
            key={`${activeServer.url}-${refreshTick}`}
            title="CODE IDE WebContainer Preview"
            src={activeServer.url}
            style={{
              width: frameSize.width,
              height: frameSize.height,
              maxWidth: '100%',
              backgroundColor: '#ffffff',
            }}
            className="border border-zinc-700 shadow-sm"
          />
        ) : (
          <iframe
            key={`static-${refreshTick}`}
            title="CODE IDE Live Preview"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            style={{
              width: frameSize.width,
              height: frameSize.height,
              maxWidth: '100%',
              backgroundColor: '#ffffff',
            }}
            className="border border-zinc-700 shadow-sm"
          />
        )}
      </div>
    </div>
  );
};
