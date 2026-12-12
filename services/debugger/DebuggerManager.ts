import { BreakpointManager } from './BreakpointManager';
import type { DebugAdapter, DebuggerStatus } from './DebuggerTypes';

type StatusListener = (status: DebuggerStatus) => void;
type ErrorListener = (message: string) => void;

export class DebuggerManager {
  private status: DebuggerStatus = 'idle';
  private statusListeners = new Set<StatusListener>();
  private errorListeners = new Set<ErrorListener>();
  readonly breakpoints = new BreakpointManager();

  constructor(private readonly adapter: DebugAdapter) {}

  getStatus(): DebuggerStatus {
    return this.status;
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  onError(listener: ErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  private setStatus(next: DebuggerStatus): void {
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }

  private emitError(message: string): void {
    for (const listener of this.errorListeners) {
      listener(message);
    }
  }

  async startSession(): Promise<void> {
    if (!this.adapter.isSupported()) {
      const msg = 'Debug Adapter Protocol (DAP) is not supported by the current browser runtime.';
      this.setStatus('unsupported');
      this.emitError(msg);
      throw new Error(msg);
    }

    this.setStatus('starting');
    try {
      await this.adapter.start(this.breakpoints.listAll());
      this.setStatus('running');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start debug session';
      this.setStatus('error');
      this.emitError(msg);
      throw err;
    }
  }

  async pause(): Promise<void> {
    if (this.status !== 'running') return;
    await this.adapter.pause();
    this.setStatus('paused');
  }

  async continue(): Promise<void> {
    if (this.status !== 'paused') return;
    await this.adapter.continue();
    this.setStatus('running');
  }

  async stepOver(): Promise<void> {
    if (this.status !== 'paused') return;
    await this.adapter.stepOver();
  }

  async stepInto(): Promise<void> {
    if (this.status !== 'paused') return;
    await this.adapter.stepInto();
  }

  async stepOut(): Promise<void> {
    if (this.status !== 'paused') return;
    await this.adapter.stepOut();
  }

  async evaluate(expression: string): Promise<string> {
    if (!expression.trim()) {
      throw new Error('Expression cannot be empty.');
    }
    if (!this.adapter.capabilities.supportsEvaluate || !this.adapter.evaluate) {
      throw new Error('Expression evaluation is not supported by this debug adapter.');
    }
    return this.adapter.evaluate(expression);
  }

  async stopSession(): Promise<void> {
    if (this.status === 'idle' || this.status === 'stopped') return;
    await this.adapter.stop();
    this.setStatus('stopped');
  }

  dispose(): void {
    this.statusListeners.clear();
    this.errorListeners.clear();
  }
}
