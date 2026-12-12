export type RuntimeStatus =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'running'
  | 'stopping'
  | 'stopped'
  | 'error';

export interface ManagedProcess {
  id: string;
  name: string;
  command: string;
  args: string[];
  startedAt: number;
  kill: () => Promise<void> | void;
}

export interface RunCommandOptions {
  name?: string;
  timeoutMs?: number;
  allowDuplicate?: boolean;
  onStdout?: (chunk: string) => void;
  onStderr?: (chunk: string) => void;
}

export interface RunCommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  cancelled: boolean;
}

export interface RuntimeEventMap {
  status: RuntimeStatus;
  'server-ready': { port: number; url: string };
  error: string;
  'process-start': { id: string; name: string; command: string };
  'process-exit': { id: string; exitCode: number };
}
