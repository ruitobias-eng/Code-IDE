export type DebuggerStatus =
  | 'idle'
  | 'starting'
  | 'running'
  | 'paused'
  | 'stopped'
  | 'unsupported'
  | 'error';

export interface Breakpoint {
  id: string;
  filePath: string;
  line: number;
  enabled: boolean;
  condition?: string;
}

export interface StackFrame {
  id: string;
  name: string;
  filePath: string;
  line: number;
  column: number;
}

export interface DebugVariable {
  name: string;
  value: string;
  type: string;
}

export interface DebugAdapterCapabilities {
  supportsDAP: boolean;
  supportsEvaluate: boolean;
  supportsConditionalBreakpoints: boolean;
}

export interface DebugAdapter {
  readonly capabilities: DebugAdapterCapabilities;
  isSupported(): boolean;
  start(breakpoints: Breakpoint[]): Promise<void>;
  stop(): Promise<void>;
  pause(): Promise<void>;
  continue(): Promise<void>;
  stepOver(): Promise<void>;
  stepInto(): Promise<void>;
  stepOut(): Promise<void>;
  evaluate?(expression: string): Promise<string>;
}
