'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileDiff,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { buildBYOKHeaders, estimateTokens, useAIStore } from '@/stores/ai.store';
import {
  AI_PROVIDER_PRESETS,
  type AIProviderPresetId,
  getPresetById,
  isLocalhostUrl,
  resolveEffectiveBaseUrl,
  resolveEffectiveModel,
} from '@/lib/ai/presets';
import { callOpenAICompat } from '@/services/ai/openaiCompatProvider';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';
import { useTerminalStore } from '@/stores/terminal.store';
import { useSettingsStore } from '@/stores/settings.store';
import { executeAgentTool, type AgentToolName } from '@/core/agent/tools';
import type { AgentActivityStep, AIMode } from '@/types/ide';

const AI_MODES: AIMode[] = [
  'ASK',
  'AGENT',
  'EDIT',
  'PLAN',
  'DEBUG',
  'REVIEW',
  'REFACTOR',
  'EXPLAIN',
  'GENERATE',
  'TEST',
  'DOCUMENT',
];

const TOOL_ENABLED_MODES = new Set<AIMode>(['AGENT', 'EDIT', 'DEBUG', 'REFACTOR', 'REVIEW', 'GENERATE']);

export const AIAssistantPanel: React.FC = () => {
  const {
    models,
    selectedModelId,
    mode,
    messages,
    isGenerating,
    ollamaEndpoint,
    lmStudioEndpoint,
    totalSessionInputTokens,
    totalSessionOutputTokens,
    totalSessionCostUsd,
    selectedPreset,
    customBaseUrl,
    userApiKey,
    selectedModel: configuredModel,
    setSelectedModel,
    setMode,
    addMessage,
    setGenerating,
    clearMessages,
    recordTokenUsage,
    setSelectedPreset,
    setCustomBaseUrl,
    setUserApiKey,
    setCustomModel,
    clearUserApiKey,
    resetBYOKConfig,
  } = useAIStore();

  const { nodes } = useFileSystemStore();
  const { activeTabPath, buffers, proposeInlineDiff, openFile } = useEditorStore();
  const { diagnostics, appendOutput, setDiagnostics } = useTerminalStore();
  const { agentPermissions } = useSettingsStore();

  const [input, setInput] = useState('');
  const [attachedMentions, setAttachedMentions] = useState<string[]>([]);
  const [liveSteps, setLiveSteps] = useState<AgentActivityStep[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [revealKey, setRevealKey] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const activePreset = getPresetById(selectedPreset);
  const effectiveModelName = resolveEffectiveModel(selectedPreset, configuredModel);
  const effectiveCustomBaseUrl = resolveEffectiveBaseUrl(selectedPreset, customBaseUrl);
  const isDirectLocalPreset =
    selectedPreset === 'custom' && isLocalhostUrl(effectiveCustomBaseUrl);
  const selectedModel = models.find((m) => m.id === selectedModelId) ?? models[0];
  const isLegacyLocalConnector =
    selectedModel.provider === 'ollama' || selectedModel.provider === 'lmstudio';
  const activeRouteLabel = isLegacyLocalConnector
    ? selectedModel.displayName
    : userApiKey.trim()
      ? `${activePreset.label} · BYOK`
      : selectedPreset === 'kilo'
        ? 'Kilo Gateway · Keyless'
        : isDirectLocalPreset
          ? 'Custom · Local'
          : `${activePreset.label} · Auto`;

  const availableFiles = useMemo(
    () => nodes.filter((n) => n.type === 'file').map((n) => n.path),
    [nodes]
  );

  const buildAuthorizedContext = (): string => {
    if (!agentPermissions.readFiles) {
      return 'Read Files permission is currently disabled by user settings.';
    }
    const sections: string[] = [];
    const targetPaths = new Set<string>(attachedMentions.filter((m) => m !== '@project' && m !== '@problems'));
    if (activeTabPath && targetPaths.size === 0) {
      targetPaths.add(activeTabPath);
    }

    for (const filePath of targetPaths) {
      const node = nodes.find((n) => n.path === filePath);
      const content = buffers[filePath] ?? node?.content;
      if (content !== undefined) {
        sections.push(`--- File: ${filePath} ---\n${content}`);
      }
    }

    if (attachedMentions.includes('@project')) {
      sections.push(`--- Project Files ---\n${availableFiles.join('\n')}`);
    }

    if (attachedMentions.includes('@problems') && diagnostics.length > 0) {
      sections.push(
        `--- Problems (${diagnostics.length}) ---\n${diagnostics
          .map((d) => `${d.filePath}:${d.line}:${d.column} [${d.severity}] ${d.message}`)
          .join('\n')}`
      );
    }

    return sections.join('\n\n');
  };

  const previewContext = buildAuthorizedContext();
  const estimatedInputTokens = estimateTokens(`${previewContext}\n${input}`);
  const isGeminiRoute = !isLegacyLocalConnector && selectedPreset === 'gemini';
  const estimatedCost =
    isGeminiRoute && selectedModel.inputCostPer1M !== undefined
      ? (estimatedInputTokens / 1_000_000) * selectedModel.inputCostPer1M
      : 0;

  const toggleMention = (tag: string) => {
    setAttachedMentions((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const prompt = input.trim();
    if (!prompt || isGenerating) return;

    setErrorBanner(null);
    const contextText = buildAuthorizedContext();

    const userMsgId = `msg-${Date.now()}`;
    addMessage({
      id: userMsgId,
      role: 'user',
      content: prompt,
      timestamp: Date.now(),
      mode,
      modelId: selectedModel.id,
      mentions: attachedMentions.length > 0 ? [...attachedMentions] : activeTabPath ? [activeTabPath] : [],
    });

    setInput('');
    setGenerating(true);

    const stepsProgress: AgentActivityStep[] = [
      { id: 's-ctx', label: 'Analyzing authorized workspace context', status: 'completed' },
    ];
    setLiveSteps([...stepsProgress]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let responseText = '';
      let proposedEdit: { filePath: string; content: string } | null = null;
      let totalIn = 0;
      let totalOut = 0;
      let usageSource: 'estimated' | 'provider' = 'estimated';

      const byokHeaders = buildBYOKHeaders({
        selectedPreset,
        customBaseUrl,
        userApiKey,
        selectedModel: configuredModel,
      });

      if (!isLegacyLocalConnector && isDirectLocalPreset) {
        stepsProgress.push({
          id: 's-local-custom',
          label: `Querying local endpoint (${effectiveModelName})`,
          status: 'running',
        });
        setLiveSteps([...stepsProgress]);

        const completion = await callOpenAICompat({
          baseUrl: effectiveCustomBaseUrl,
          apiKey: userApiKey || undefined,
          model: effectiveModelName,
          signal: controller.signal,
          messages: [
            { role: 'system', content: `You are CODE IDE assistant in ${mode} mode.\n${contextText}` },
            { role: 'user', content: prompt },
          ],
        });
        responseText = completion.text;
        if (completion.usage) {
          totalIn = completion.usage.inputTokens;
          totalOut = completion.usage.outputTokens;
          usageSource = 'provider';
        } else {
          totalIn = estimatedInputTokens;
          totalOut = estimateTokens(responseText);
        }
        stepsProgress[stepsProgress.length - 1] = {
          ...stepsProgress[stepsProgress.length - 1],
          status: 'completed',
        };
      } else if (!isLegacyLocalConnector && TOOL_ENABLED_MODES.has(mode)) {
        // Multi-turn hybrid Function Calling loop (Gemini + OpenAI-compat providers)
        const initialUserText = contextText
          ? `Authorized Context:\n${contextText}\n\nTask:\n${prompt}`
          : prompt;

        const conversation: Array<Record<string, unknown>> = [
          { role: 'user', parts: [{ text: initialUserText }] },
        ];

        for (let turn = 0; turn < 6; turn += 1) {
          const stepId = `turn-${turn}`;
          stepsProgress.push({
            id: stepId,
            label: `Step ${turn + 1}: Consulting ${activePreset.label} (${effectiveModelName})`,
            status: 'running',
          });
          setLiveSteps([...stepsProgress]);

          const res = await fetch('/api/ai/agent', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...byokHeaders,
            },
            signal: controller.signal,
            body: JSON.stringify({
              model: effectiveModelName,
              mode,
              contents: conversation,
              permissions: agentPermissions,
              workspaceFiles: availableFiles,
              activeFilePath: activeTabPath ?? '',
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || `Agent request failed with HTTP ${res.status}`);
          }

          if (data.usage) {
            totalIn += data.usage.inputTokens ?? 0;
            totalOut += data.usage.outputTokens ?? 0;
            usageSource = 'provider';
          }

          const runningIdx = stepsProgress.findIndex((s) => s.id === stepId);
          if (runningIdx !== -1) {
            const fallbackSuffix =
              Array.isArray(data.fallbackAttempts) && data.fallbackAttempts.length > 0
                ? ` · fallback → ${data.provider}`
                : '';
            stepsProgress[runningIdx] = {
              ...stepsProgress[runningIdx],
              label: `Step ${turn + 1}: ${data.provider ?? activePreset.id} (${data.model ?? effectiveModelName})${fallbackSuffix}`,
              status: 'completed',
            };
          }

          if (data.status === 'tool_calls' && Array.isArray(data.functionCalls) && data.modelContent) {
            conversation.push(data.modelContent);
            const responseParts: Array<Record<string, unknown>> = [];

            for (let i = 0; i < data.functionCalls.length; i += 1) {
              const fc = data.functionCalls[i] as {
                id?: string;
                name: AgentToolName;
                args?: Record<string, unknown>;
              };
              const liveNodes = useFileSystemStore.getState().nodes;
              const liveBuffers = useEditorStore.getState().buffers;

              const execResult = executeAgentTool(
                { id: fc.id, name: fc.name, args: fc.args ?? {} },
                {
                  nodes: liveNodes,
                  buffers: liveBuffers,
                  permissions: agentPermissions,
                  onProposeDiff: (proposal) => {
                    const existingNode = liveNodes.find((n) => n.path === proposal.filePath);
                    openFile(proposal.filePath, proposal.originalContent, existingNode?.language);
                    proposeInlineDiff(proposal);
                  },
                  onSetDiagnostics: (items) => {
                    setDiagnostics(items);
                  },
                }
              );

              if (execResult.proposedDiff) {
                proposedEdit = {
                  filePath: execResult.proposedDiff.filePath,
                  content: execResult.proposedDiff.proposedContent,
                };
              }

              stepsProgress.push({
                id: `tool-${turn}-${i}`,
                label: execResult.summary,
                status: execResult.ok ? 'completed' : 'failed',
              });
              setLiveSteps([...stepsProgress]);

              responseParts.push({
                functionResponse: {
                  ...(fc.id ? { id: fc.id } : {}),
                  name: fc.name,
                  response: execResult.data,
                },
              });
            }

            conversation.push({ role: 'user', parts: responseParts });
          } else {
            responseText = data.text || 'Completed.';
            break;
          }
        }

        if (!responseText) {
          responseText = proposedEdit
            ? `Prepared Inline Diff for ${proposedEdit.filePath}. Review and choose Keep or Undo in the editor.`
            : 'Agent execution finished.';
        }
      } else if (!isLegacyLocalConnector) {
        stepsProgress.push({
          id: 's-query',
          label: `Querying ${activePreset.label} (${effectiveModelName})`,
          status: 'running',
        });
        setLiveSteps([...stepsProgress]);

        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...byokHeaders,
          },
          signal: controller.signal,
          body: JSON.stringify({
            prompt,
            model: effectiveModelName,
            mode,
            context: contextText,
            activeFilePath: activeTabPath ?? '',
            requestCodeEdit: false,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Request failed with status ${res.status}`);
        }
        responseText = data.text || '';
        if (data.usage) {
          totalIn = data.usage.inputTokens ?? estimatedInputTokens;
          totalOut = data.usage.outputTokens ?? estimateTokens(responseText);
          usageSource = 'provider';
        } else {
          totalIn = estimatedInputTokens;
          totalOut = estimateTokens(responseText);
        }
        const fallbackSuffix =
          Array.isArray(data.fallbackAttempts) && data.fallbackAttempts.length > 0
            ? ` · fallback → ${data.provider}`
            : '';
        stepsProgress[stepsProgress.length - 1] = {
          ...stepsProgress[stepsProgress.length - 1],
          label: `${data.provider ?? activePreset.id} (${data.model ?? effectiveModelName})${fallbackSuffix}`,
          status: 'completed',
        };
      } else if (selectedModel.provider === 'ollama') {
        const res = await fetch(`${ollamaEndpoint.replace(/\/$/, '')}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: selectedModel.name,
            stream: false,
            messages: [
              { role: 'system', content: `You are CODE IDE assistant in ${mode} mode.\n${contextText}` },
              { role: 'user', content: prompt },
            ],
          }),
        });
        if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
        const data = await res.json();
        responseText = data.message?.content ?? '';
        totalIn = estimatedInputTokens;
        totalOut = estimateTokens(responseText);
      } else {
        const res = await fetch(`${lmStudioEndpoint.replace(/\/$/, '')}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: selectedModel.name,
            messages: [
              { role: 'system', content: `You are CODE IDE assistant in ${mode} mode.\n${contextText}` },
              { role: 'user', content: prompt },
            ],
          }),
        });
        if (!res.ok) throw new Error(`LM Studio returned HTTP ${res.status}`);
        const data = await res.json();
        responseText = data.choices?.[0]?.message?.content ?? '';
        totalIn = estimatedInputTokens;
        totalOut = estimateTokens(responseText);
      }

      const costUsd =
        (totalIn / 1_000_000) * (selectedModel.inputCostPer1M ?? 0) +
        (totalOut / 1_000_000) * (selectedModel.outputCostPer1M ?? 0);

      recordTokenUsage(totalIn, totalOut, costUsd);
      appendOutput(
        'AI',
        'info',
        `${selectedModel.displayName} (${mode}) responded (${totalIn} in / ${totalOut} out tokens).`
      );

      addMessage({
        id: `msg-${Date.now()}-ai`,
        role: 'assistant',
        content: responseText,
        timestamp: Date.now(),
        mode,
        modelId: selectedModel.id,
        steps: [...stepsProgress],
        proposedFilePath: proposedEdit?.filePath,
        proposedContent: proposedEdit?.content,
        tokenUsage: {
          inputTokens: totalIn,
          outputTokens: totalOut,
          estimatedCostUsd: costUsd,
          source: usageSource,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request cancelled or failed.';
      setErrorBanner(msg);
      appendOutput('AI', 'error', msg);
      addMessage({
        id: `msg-${Date.now()}-err`,
        role: 'assistant',
        content: `Error: ${msg}`,
        timestamp: Date.now(),
        mode,
        modelId: selectedModel.id,
        steps: [
          ...stepsProgress.map((s) => (s.status === 'running' ? { ...s, status: 'failed' as const } : s)),
        ],
      });
    } finally {
      setLiveSteps([]);
      setGenerating(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 text-xs">
      {/* Header Controls: Mode + Clear */}
      <div
        className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b shrink-0"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as AIMode)}
            className="px-1.5 py-0.5 border text-[11px] font-medium outline-none"
            style={{
              backgroundColor: 'var(--ide-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            {AI_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono-tabular text-[10px] opacity-65">
            {(totalSessionInputTokens + totalSessionOutputTokens).toLocaleString()} tok
            {totalSessionCostUsd > 0 ? ` · $${totalSessionCostUsd.toFixed(4)}` : ''}
          </span>
          <button
            type="button"
            title="Configuração de Provedor / BYOK"
            aria-label="Configuração de Provedor e BYOK"
            aria-expanded={showConfig}
            onClick={() => setShowConfig((v) => !v)}
            className={`p-1 transition-colors hover:bg-[var(--ide-hover)] ${
              showConfig || userApiKey.trim()
                ? 'text-[var(--ide-accent)] opacity-100'
                : 'opacity-65 hover:opacity-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Clear conversation"
            onClick={clearMessages}
            className="p-1 opacity-65 hover:opacity-100"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Hybrid BYOK / Provider Settings Drawer */}
      {showConfig && (
        <div
          className="p-2.5 border-b space-y-2 shrink-0"
          style={{
            borderColor: 'var(--ide-border)',
            backgroundColor: 'var(--ide-elevated)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold">
              <KeyRound className="w-3.5 h-3.5 text-sky-400" />
              Provedor & BYOK
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Restaurar padrão"
                onClick={resetBYOKConfig}
                className="p-0.5 opacity-65 hover:opacity-100"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Fechar configurações"
                onClick={() => setShowConfig(false)}
                className="p-0.5 opacity-65 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="ai-preset-select" className="block text-[10px] opacity-70">
              Provedor / Preset
            </label>
            <select
              id="ai-preset-select"
              value={selectedPreset}
              onChange={(e) => setSelectedPreset(e.target.value as AIProviderPresetId)}
              className="w-full px-2 py-1 border text-[11px] outline-none"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            >
              {AI_PROVIDER_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
            <p className="text-[10px] opacity-60 leading-snug">{activePreset.description}</p>
          </div>

          {activePreset.editableBaseUrl && (
            <div className="space-y-1">
              <label htmlFor="ai-base-url" className="block text-[10px] opacity-70">
                Base URL (OpenAI-compatible)
              </label>
              <input
                id="ai-base-url"
                type="url"
                value={customBaseUrl}
                onChange={(e) => setCustomBaseUrl(e.target.value)}
                placeholder={activePreset.baseUrl}
                className="w-full px-2 py-1 border text-[11px] font-mono-tabular outline-none"
                style={{
                  backgroundColor: 'var(--ide-input)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="ai-model-id" className="block text-[10px] opacity-70">
              Model ID
            </label>
            <input
              id="ai-model-id"
              list="ai-preset-models-list"
              value={configuredModel}
              onChange={(e) => setCustomModel(e.target.value)}
              placeholder={activePreset.defaultModel}
              className="w-full px-2 py-1 border text-[11px] font-mono-tabular outline-none"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <datalist id="ai-preset-models-list">
              {activePreset.suggestedModels.map((modelId) => (
                <option key={modelId} value={modelId} />
              ))}
            </datalist>
            <div className="flex flex-wrap gap-1 pt-0.5">
              {activePreset.suggestedModels.map((modelId) => (
                <button
                  key={modelId}
                  type="button"
                  onClick={() => setCustomModel(modelId)}
                  className={`px-1.5 py-0.5 border text-[9px] font-mono-tabular truncate max-w-full ${
                    configuredModel === modelId
                      ? 'border-[var(--ide-accent)] text-[var(--ide-accent)]'
                      : 'border-[var(--ide-border)] opacity-70 hover:opacity-100'
                  }`}
                >
                  {modelId}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="ai-byok-key" className="text-[10px] opacity-70">
                API Key (Opcional - BYOK)
              </label>
              {userApiKey && (
                <button
                  type="button"
                  onClick={clearUserApiKey}
                  className="text-[10px] opacity-65 hover:opacity-100 underline"
                >
                  Limpar
                </button>
              )}
            </div>
            <div className="flex items-center gap-1">
              <input
                id="ai-byok-key"
                type={revealKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={userApiKey}
                onChange={(e) => setUserApiKey(e.target.value)}
                placeholder={
                  selectedPreset === 'kilo'
                    ? 'Opcional — Kilo Gateway não exige chave'
                    : 'Deixe vazio para usar o fallback do servidor'
                }
                className="flex-1 min-w-0 px-2 py-1 border text-[11px] font-mono-tabular outline-none"
                style={{
                  backgroundColor: 'var(--ide-input)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
              <button
                type="button"
                title={revealKey ? 'Ocultar chave' : 'Mostrar chave'}
                onClick={() => setRevealKey((v) => !v)}
                className="p-1 border hover:bg-[var(--ide-hover)]"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                {revealKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[9px] opacity-55 leading-snug">
              Salva exclusivamente no <span className="font-mono-tabular">localStorage</span> do navegador. Nunca persistida no banco ou logs do servidor.
            </p>
          </div>
        </div>
      )}

      {/* Active Route Summary */}
      <div
        className="flex items-center justify-between gap-2 px-2.5 py-1 border-b text-[10px] opacity-75 shrink-0"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <span className="truncate font-mono-tabular">{activeRouteLabel}</span>
        <button
          type="button"
          onClick={() => setShowConfig(true)}
          className="text-[10px] hover:underline shrink-0"
          style={{ color: 'var(--ide-accent)' }}
        >
          Configure
        </button>
      </div>

      {/* Authorized Context Mentions */}
      <div
        className="flex items-center gap-1 px-2.5 py-1.5 border-b overflow-x-auto shrink-0"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <span className="text-[10px] opacity-60 shrink-0 mr-1">Context:</span>
        {activeTabPath && (
          <button
            type="button"
            onClick={() => toggleMention(activeTabPath)}
            className={`px-1.5 py-0.5 border text-[10px] whitespace-nowrap shrink-0 ${
              attachedMentions.includes(activeTabPath) || attachedMentions.length === 0
                ? 'border-[var(--ide-accent)] text-sky-300'
                : 'border-[var(--ide-border)] opacity-65'
            }`}
          >
            @{activeTabPath.split('/').pop()}
          </button>
        )}
        <button
          type="button"
          onClick={() => toggleMention('@project')}
          className={`px-1.5 py-0.5 border text-[10px] whitespace-nowrap shrink-0 ${
            attachedMentions.includes('@project')
              ? 'border-[var(--ide-accent)] text-sky-300'
              : 'border-[var(--ide-border)] opacity-65'
          }`}
        >
          @project
        </button>
        <button
          type="button"
          onClick={() => toggleMention('@problems')}
          className={`px-1.5 py-0.5 border text-[10px] whitespace-nowrap shrink-0 ${
            attachedMentions.includes('@problems')
              ? 'border-[var(--ide-accent)] text-sky-300'
              : 'border-[var(--ide-border)] opacity-65'
          }`}
        >
          @problems ({diagnostics.length})
        </button>
      </div>

      {errorBanner && (
        <div className="px-2.5 py-1.5 bg-red-500/10 border-b border-red-500/30 text-red-300 text-[11px]">
          {errorBanner}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3 min-h-0">
        {messages.length === 0 && liveSteps.length === 0 ? (
          <div className="py-6 px-2 text-center space-y-2 opacity-70">
            <div className="font-medium">Contextual AI Assistant</div>
            <p className="text-[11px] leading-relaxed">
              Use ASK for answers or AGENT / EDIT / REFACTOR / DEBUG to run workspace tools (readFile, searchWorkspace, validateJson, proposeDiff) with Inline Diff approval.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className="border p-2.5 space-y-2"
              style={{
                borderColor: 'var(--ide-border)',
                backgroundColor: msg.role === 'user' ? 'var(--ide-elevated)' : 'transparent',
              }}
            >
              <div className="flex items-center justify-between text-[10px] opacity-65 font-mono-tabular">
                <span>
                  {msg.role === 'user' ? 'You' : msg.modelId} · {msg.mode}
                </span>
                <button
                  type="button"
                  title="Copy message"
                  onClick={() => navigator.clipboard.writeText(msg.content).catch(() => undefined)}
                  className="hover:opacity-100"
                >
                  <Copy className="w-3 h-3" />
                </button>
              </div>

              {msg.steps && msg.steps.length > 0 && (
                <div className="space-y-1 py-1 border-y" style={{ borderColor: 'var(--ide-border)' }}>
                  {msg.steps.map((step) => (
                    <div key={step.id} className="flex items-center gap-1.5 text-[11px] opacity-80">
                      {step.status === 'completed' ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : step.status === 'failed' ? (
                        <XCircle className="w-3 h-3 text-red-400 shrink-0" />
                      ) : (
                        <Loader2 className="w-3 h-3 animate-spin text-sky-400 shrink-0" />
                      )}
                      <span className="truncate">{step.label}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="whitespace-pre-wrap break-words leading-relaxed select-text">
                {msg.content}
              </div>

              {msg.proposedFilePath && msg.proposedContent && (
                <button
                  type="button"
                  onClick={() => {
                    const original =
                      buffers[msg.proposedFilePath!] ??
                      nodes.find((n) => n.path === msg.proposedFilePath)?.content ??
                      '';
                    openFile(msg.proposedFilePath!, original);
                    proposeInlineDiff({
                      id: `diff-${msg.id}`,
                      filePath: msg.proposedFilePath!,
                      originalContent: original,
                      proposedContent: msg.proposedContent!,
                      summary: msg.content.slice(0, 140),
                      createdAt: Date.now(),
                    });
                  }}
                  className="flex items-center gap-1.5 px-2 py-1 text-[11px] text-white"
                  style={{ backgroundColor: 'var(--ide-accent)' }}
                >
                  <FileDiff className="w-3.5 h-3.5" />
                  Review Inline Diff ({msg.proposedFilePath})
                </button>
              )}

              {msg.tokenUsage && (
                <div className="text-[10px] opacity-55 font-mono-tabular">
                  {msg.tokenUsage.inputTokens} in / {msg.tokenUsage.outputTokens} out ({msg.tokenUsage.source})
                  {msg.tokenUsage.estimatedCostUsd > 0
                    ? ` · ~$${msg.tokenUsage.estimatedCostUsd.toFixed(5)}`
                    : ''}
                </div>
              )}
            </div>
          ))
        )}

        {isGenerating && liveSteps.length > 0 && (
          <div
            className="border p-2.5 space-y-1.5"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            {liveSteps.map((step) => (
              <div key={step.id} className="flex items-center gap-1.5 text-[11px] opacity-85">
                {step.status === 'completed' ? (
                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                ) : step.status === 'failed' ? (
                  <XCircle className="w-3 h-3 text-red-400 shrink-0" />
                ) : (
                  <Loader2 className="w-3 h-3 animate-spin text-sky-400 shrink-0" />
                )}
                <span className="truncate">{step.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="p-2.5 border-t space-y-2 shrink-0"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <textarea
          rows={3}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Ask AI or run AGENT tools (Ctrl+Enter to send)..."
          className="w-full p-2 border outline-none resize-none text-xs"
          style={{
            backgroundColor: 'var(--ide-input)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text)',
          }}
        />

        <div className="flex items-center justify-between gap-2 min-w-0">
          <select
            value={isLegacyLocalConnector ? selectedModelId : `preset:${selectedPreset}`}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith('preset:')) {
                const presetId = val.slice(7) as AIProviderPresetId;
                setSelectedPreset(presetId);
                if (selectedModelId === 'ollama-local' || selectedModelId === 'lmstudio-local') {
                  setSelectedModel('gemini-4-hydrogen');
                }
              } else {
                setSelectedModel(val);
              }
            }}
            className="flex-1 min-w-0 px-1.5 py-1 border text-[11px] outline-none truncate"
            style={{
              backgroundColor: 'var(--ide-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            <optgroup label="Hybrid Providers (BYOK / Fallback)">
              {AI_PROVIDER_PRESETS.map((preset) => (
                <option key={preset.id} value={`preset:${preset.id}`}>
                  {preset.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Local Models (Direct)">
              {models
                .filter((m) => m.connectionType === 'local')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
            </optgroup>
          </select>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-mono-tabular text-[10px] opacity-60 whitespace-nowrap">
              ~{estimatedInputTokens} tok{estimatedCost > 0 ? ` · $${estimatedCost.toFixed(4)}` : ''}
            </span>
            {isGenerating ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="px-2.5 py-1 bg-red-600 text-white text-[11px] shrink-0"
              >
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="flex items-center gap-1 px-2.5 py-1 text-white disabled:opacity-40 text-[11px] shrink-0"
                style={{ backgroundColor: 'var(--ide-accent)' }}
              >
                <Send className="w-3 h-3" />
                Send
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
