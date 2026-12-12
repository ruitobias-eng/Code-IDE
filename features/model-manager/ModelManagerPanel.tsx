'use client';

import React, { useState } from 'react';
import { Activity, Cloud, Cpu, RefreshCw } from 'lucide-react';
import { useAIStore } from '@/stores/ai.store';

export const ModelManagerPanel: React.FC = () => {
  const {
    models,
    selectedModelId,
    ollamaEndpoint,
    lmStudioEndpoint,
    localStatus,
    totalSessionInputTokens,
    totalSessionOutputTokens,
    totalSessionCostUsd,
    setSelectedModel,
    setLocalEndpoint,
    setLocalStatus,
  } = useAIStore();

  const [checking, setChecking] = useState<'ollama' | 'lmstudio' | null>(null);

  const testLocalEndpoint = async (provider: 'ollama' | 'lmstudio') => {
    setChecking(provider);
    try {
      const url =
        provider === 'ollama'
          ? `${ollamaEndpoint.replace(/\/$/, '')}/api/tags`
          : `${lmStudioEndpoint.replace(/\/$/, '')}/v1/models`;
      const res = await fetch(url, { method: 'GET' });
      setLocalStatus(provider, res.ok ? 'connected' : 'unreachable');
    } catch {
      setLocalStatus(provider, 'unreachable');
    } finally {
      setChecking(null);
    }
  };

  const cloudModels = models.filter((m) => m.connectionType === 'cloud');
  const localModels = models.filter((m) => m.connectionType === 'local');

  return (
    <div className="flex flex-col h-full p-2.5 gap-3 text-xs overflow-y-auto">
      {/* Session Token & Cost Summary */}
      <div className="p-2.5 border space-y-1.5" style={{ borderColor: 'var(--ide-border)' }}>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide opacity-80">
          <Activity className="w-3.5 h-3.5 text-sky-400" />
          Session Token Usage
        </div>
        <div className="grid grid-cols-2 gap-2 font-mono-tabular text-[11px] pt-1">
          <div>
            <div className="opacity-60 text-[10px]">Input Tokens</div>
            <div className="font-semibold">{totalSessionInputTokens.toLocaleString()}</div>
          </div>
          <div>
            <div className="opacity-60 text-[10px]">Output Tokens</div>
            <div className="font-semibold">{totalSessionOutputTokens.toLocaleString()}</div>
          </div>
          <div>
            <div className="opacity-60 text-[10px]">Total Tokens</div>
            <div className="font-semibold">
              {(totalSessionInputTokens + totalSessionOutputTokens).toLocaleString()}
            </div>
          </div>
          <div>
            <div className="opacity-60 text-[10px]">Estimated Cost</div>
            <div className="font-semibold">${totalSessionCostUsd.toFixed(5)}</div>
          </div>
        </div>
      </div>

      {/* Cloud Models */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide opacity-75">
          <Cloud className="w-3.5 h-3.5" />
          Cloud Models
        </div>
        <div className="space-y-1">
          {cloudModels.map((m) => {
            const active = m.id === selectedModelId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModel(m.id)}
                className="w-full text-left p-2 border transition-colors"
                style={{
                  borderColor: active ? 'var(--ide-accent)' : 'var(--ide-border)',
                  backgroundColor: active ? 'var(--ide-hover)' : 'transparent',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{m.displayName}</span>
                  <span className="font-mono-tabular text-[10px] opacity-70">{m.provider}</span>
                </div>
                <div className="mt-1 text-[10px] opacity-65 font-mono-tabular">
                  {(m.contextWindow / 1000).toLocaleString()}k ctx · ${m.inputCostPer1M}/${m.outputCostPer1M} per 1M
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Local Models */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide opacity-75">
          <Cpu className="w-3.5 h-3.5" />
          Local Models
        </div>

        {localModels.map((m) => {
          const isOllama = m.provider === 'ollama';
          const endpoint = isOllama ? ollamaEndpoint : lmStudioEndpoint;
          const status = isOllama ? localStatus.ollama : localStatus.lmstudio;
          const active = m.id === selectedModelId;

          return (
            <div
              key={m.id}
              className="p-2 border space-y-1.5"
              style={{
                borderColor: active ? 'var(--ide-accent)' : 'var(--ide-border)',
                backgroundColor: active ? 'var(--ide-hover)' : 'transparent',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedModel(m.id)}
                  className="font-medium text-left hover:underline"
                >
                  {m.displayName}
                </button>
                <span className="font-mono-tabular text-[10px] opacity-75">{status}</span>
              </div>

              <div className="flex items-center gap-1">
                <input
                  value={endpoint}
                  onChange={(e) =>
                    setLocalEndpoint(isOllama ? 'ollama' : 'lmstudio', e.target.value)
                  }
                  className="flex-1 px-1.5 py-0.5 border text-[11px] font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--ide-input)',
                    borderColor: 'var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                />
                <button
                  type="button"
                  disabled={checking === m.provider}
                  onClick={() => testLocalEndpoint(isOllama ? 'ollama' : 'lmstudio')}
                  className="px-2 py-0.5 border hover:bg-[var(--ide-hover)] flex items-center gap-1"
                  style={{ borderColor: 'var(--ide-border)' }}
                >
                  <RefreshCw className={`w-3 h-3 ${checking === m.provider ? 'animate-spin' : ''}`} />
                  Test
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
