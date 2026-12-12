'use client';

import React from 'react';
import type { DockModuleId } from '@/types/ide';
import { ExplorerPanel } from '@/features/explorer/ExplorerPanel';
import { SearchPanel } from '@/features/search/SearchPanel';
import { SourceControlPanel } from '@/features/source-control/SourceControlPanel';
import { DebugPanel } from '@/features/debugger/DebugPanel';
import { ExtensionsPanel } from '@/features/extensions/ExtensionsPanel';
import { AIAssistantPanel } from '@/features/ai-assistant/AIAssistantPanel';
import { PromptEngineeringPanel } from '@/features/prompt-engineering/PromptEngineeringPanel';
import { ProjectManagerPanel } from '@/features/project-manager/ProjectManagerPanel';
import { ModelManagerPanel } from '@/features/model-manager/ModelManagerPanel';
import { SettingsPanel } from '@/features/settings/SettingsPanel';
import { ProblemsPanel } from '@/features/problems/ProblemsPanel';
import { OutputPanel } from '@/features/output/OutputPanel';
import { DebugConsolePanel } from '@/features/debugger/DebugConsolePanel';
import { TerminalPanel } from '@/features/terminal/TerminalPanel';
import { PortsPanel } from '@/features/ports/PortsPanel';

interface ModuleRendererProps {
  moduleId: DockModuleId;
}

export const ModuleRenderer: React.FC<ModuleRendererProps> = ({ moduleId }) => {
  switch (moduleId) {
    case 'explorer':
      return <ExplorerPanel />;
    case 'search':
      return <SearchPanel />;
    case 'sourceControl':
      return <SourceControlPanel />;
    case 'debug':
      return <DebugPanel />;
    case 'extensions':
      return <ExtensionsPanel />;
    case 'aiAssistant':
      return <AIAssistantPanel />;
    case 'promptLibrary':
      return <PromptEngineeringPanel />;
    case 'projectManager':
      return <ProjectManagerPanel />;
    case 'modelManager':
      return <ModelManagerPanel />;
    case 'settings':
      return <SettingsPanel />;
    case 'problems':
      return <ProblemsPanel />;
    case 'output':
      return <OutputPanel />;
    case 'debugConsole':
      return <DebugConsolePanel />;
    case 'terminal':
      return <TerminalPanel />;
    case 'ports':
      return <PortsPanel />;
  }
};
