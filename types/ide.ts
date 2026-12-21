export type DockRegion = 'primarySidebar' | 'secondarySidebar' | 'bottomPanel';

export type DockModuleId =
  | 'explorer'
  | 'search'
  | 'sourceControl'
  | 'debug'
  | 'extensions'
  | 'aiAssistant'
  | 'promptLibrary'
  | 'projectManager'
  | 'modelManager'
  | 'settings'
  | 'problems'
  | 'output'
  | 'debugConsole'
  | 'terminal'
  | 'ports';

export interface DockModuleMetadata {
  id: DockModuleId;
  label: string;
  shortLabel: string;
  defaultRegion: DockRegion;
  activityBarGroup?: 'top' | 'bottom';
}

export type IDEThemeId = 'dark-modern' | 'light-modern' | 'high-contrast';

export type FileNodeType = 'file' | 'folder';

export interface FSNode {
  id: string;
  projectId: string;
  name: string;
  path: string; // e.g. 'src/App.tsx'
  parentPath: string; // '' for root items, 'src' for items inside src
  type: FileNodeType;
  content?: string;
  language?: string;
  updatedAt: number;
  gitStatus?: 'M' | 'A' | 'U' | 'D' | null;
}

export interface IDEProject {
  id: string;
  name: string;
  framework: 'react-vite' | 'nextjs' | 'typescript' | 'mobile-expo' | 'flutter' | 'html';
  description: string;
  createdAt: number;
  updatedAt: number;
  favorite?: boolean;
  archived?: boolean;
  branch: string;
  source: 'virtual' | 'local-fs';
}

export interface TimelineEntry {
  id: string;
  filePath: string;
  timestamp: number;
  label: string;
  source: 'user' | 'ai' | 'git';
  snapshotContent: string;
}

export interface EditorTab {
  path: string;
  name: string;
  language: string;
  isDirty: boolean;
  isPinned: boolean;
  isReadOnly?: boolean;
}

export interface InlineDiffProposal {
  id: string;
  filePath: string;
  originalContent: string;
  proposedContent: string;
  summary: string;
  createdAt: number;
  mode?: 'ai-proposal' | 'git-diff';
  originalLabel?: string;
  modifiedLabel?: string;
  staged?: boolean;
  isBinary?: boolean;
  truncated?: boolean;
}

export type SplitDirection = 'none' | 'horizontal' | 'vertical';

export interface DiagnosticItem {
  id: string;
  filePath: string;
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  source: string;
}

export interface OutputLogEntry {
  id: string;
  channel: 'Build' | 'Application' | 'AI' | 'Extensions' | 'Tasks';
  timestamp: number;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface TerminalSession {
  id: string;
  name: string;
  cwd: string;
  createdAt: number;
  profile: 'code-sh' | 'bash';
}

export interface ActivePort {
  port: number;
  label: string;
  protocol: 'http' | 'https';
  url: string;
  status: 'listening' | 'stopped';
}

export type AIMode =
  | 'ASK'
  | 'AGENT'
  | 'EDIT'
  | 'PLAN'
  | 'DEBUG'
  | 'REVIEW'
  | 'REFACTOR'
  | 'EXPLAIN'
  | 'GENERATE'
  | 'TEST'
  | 'DOCUMENT';

export type AIProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'openrouter'
  | 'nvidia'
  | 'groq'
  | 'kilo'
  | 'custom'
  | 'ollama'
  | 'lmstudio';

export interface AIModelConfig {
  id: string;
  provider: AIProviderId;
  name: string;
  displayName: string;
  connectionType: 'cloud' | 'local';
  contextWindow: number;
  supportsTools: boolean;
  supportsVision: boolean;
  inputCostPer1M?: number;
  outputCostPer1M?: number;
}

export interface AgentActivityStep {
  id: string;
  label: string;
  detail?: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  mode: AIMode;
  modelId: string;
  mentions?: string[];
  steps?: AgentActivityStep[];
  proposedFilePath?: string;
  proposedContent?: string;
  tokenUsage?: {
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    source: 'estimated' | 'provider';
  };
}

export interface AgentPermissions {
  readFiles: boolean;
  editFiles: boolean;
  deleteFiles: boolean;
  runCommands: boolean;
  installPackages: boolean;
  accessNetwork: boolean;
  gitOperations: boolean;
}

export interface PromptVersion {
  version: number;
  content: string;
  systemPrompt: string;
  updatedAt: number;
  note: string;
}

export interface PromptItem {
  id: string;
  title: string;
  description: string;
  category: 'Web' | 'Mobile' | 'React' | 'TypeScript' | 'Debugging' | 'Refactoring' | 'Architecture' | 'Testing';
  content: string;
  systemPrompt: string;
  recommendedModel: string;
  variables: string[];
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  versions: PromptVersion[];
}

export interface IDEExtension {
  id: string;
  name: string;
  publisher: string;
  version: string;
  category: 'Languages' | 'Themes' | 'Formatting' | 'AI' | 'Web' | 'Mobile' | 'Git';
  description: string;
  enabled: boolean;
  installed: boolean;
  permissions: string[];
}
