import type { FSNode } from '@/types/ide';
import { ProcessManager } from './ProcessManager';
import { RuntimeEvents } from './RuntimeEvents';
import type { RunCommandOptions, RunCommandResult, RuntimeStatus } from './RuntimeTypes';

export interface RuntimeAdapter {
  isSupported(): boolean;
  boot(
    nodes: FSNode[],
    callbacks: {
      onServerReady: (port: number, url: string) => void;
      onError: (message: string) => void;
    }
  ): Promise<void>;
  spawn(
    command: string,
    args: string[]
  ): Promise<{
    output: ReadableStream<string>;
    exit: Promise<number>;
    kill: () => void;
  }>;
  writeFile(path: string, content: string): Promise<void>;
  removeFile(path: string): Promise<void>;
}

export class RuntimeManager {
  private status: RuntimeStatus = 'idle';
  private bootPromise: Promise<void> | null = null;
  readonly events = new RuntimeEvents();
  readonly processes = new ProcessManager();

  constructor(private readonly adapter: RuntimeAdapter) {}

  getStatus(): RuntimeStatus {
    return this.status;
  }

  private setStatus(next: RuntimeStatus): void {
    this.status = next;
    this.events.emit('status', next);
  }

  async boot(nodes: FSNode[]): Promise<void> {
    if (this.status === 'ready' || this.status === 'running') return;
    if (this.bootPromise) return this.bootPromise;

    if (!this.adapter.isSupported()) {
      const msg = 'WebContainer is not supported in this browser context (COOP/COEP missing).';
      this.setStatus('error');
      this.events.emit('error', msg);
      throw new Error(msg);
    }

    this.setStatus('initializing');
    this.bootPromise = this.adapter
      .boot(nodes, {
        onServerReady: (port, url) => this.events.emit('server-ready', { port, url }),
        onError: (msg) => {
          this.setStatus('error');
          this.events.emit('error', msg);
        },
      })
      .then(() => {
        this.setStatus('ready');
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Failed to initialize runtime';
        this.setStatus('error');
        this.events.emit('error', msg);
        throw err;
      })
      .finally(() => {
        this.bootPromise = null;
      });

    return this.bootPromise;
  }

  async runCommand(
    command: string,
    args: string[] = [],
    options: RunCommandOptions = {}
  ): Promise<RunCommandResult> {
    if (this.status !== 'ready' && this.status !== 'running') {
      throw new Error(`Cannot run command while runtime is "${this.status}".`);
    }

    const procId = `proc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const procName = options.name || command;
    const spawned = await this.adapter.spawn(command, args);

    let timedOut = false;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    this.processes.register(
      {
        id: procId,
        name: procName,
        command,
        args,
        startedAt: Date.now(),
        kill: () => {
          cancelled = true;
          spawned.kill();
        },
      },
      options.allowDuplicate ?? false
    );

    this.setStatus('running');
    this.events.emit('process-start', { id: procId, name: procName, command });

    if (options.timeoutMs && options.timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        spawned.kill();
      }, options.timeoutMs);
    }

    let stdout = '';
    const reader = spawned.output.getReader();
    const readLoop = (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            stdout += value;
            options.onStdout?.(value);
          }
        }
      } finally {
        reader.releaseLock();
      }
    })();

    const exitCode = await spawned.exit;
    await readLoop;

    if (timer) clearTimeout(timer);
    this.processes.unregister(procId);
    this.events.emit('process-exit', { id: procId, exitCode });

    if (this.processes.list().length === 0 && this.status === 'running') {
      this.setStatus('ready');
    }

    return {
      exitCode,
      stdout,
      stderr: '',
      timedOut,
      cancelled,
    };
  }

  async syncFile(path: string, content: string): Promise<void> {
    await this.adapter.writeFile(path, content);
  }

  async removeFile(path: string): Promise<void> {
    await this.adapter.removeFile(path);
  }

  async dispose(): Promise<void> {
    this.setStatus('stopping');
    await this.processes.killAll();
    this.events.clear();
    this.setStatus('stopped');
  }
}
