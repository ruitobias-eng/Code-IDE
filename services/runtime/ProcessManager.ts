import type { ManagedProcess } from './RuntimeTypes';

export class ProcessManager {
  private processes = new Map<string, ManagedProcess>();

  register(proc: ManagedProcess, allowDuplicate = false): void {
    if (!allowDuplicate) {
      for (const existing of this.processes.values()) {
        if (existing.name === proc.name) {
          throw new Error(`Process "${proc.name}" is already running.`);
        }
      }
    }
    this.processes.set(proc.id, proc);
  }

  unregister(id: string): void {
    this.processes.delete(id);
  }

  get(id: string): ManagedProcess | undefined {
    return this.processes.get(id);
  }

  list(): ManagedProcess[] {
    return Array.from(this.processes.values());
  }

  async kill(id: string): Promise<boolean> {
    const proc = this.processes.get(id);
    if (!proc) return false;
    try {
      await proc.kill();
    } finally {
      this.processes.delete(id);
    }
    return true;
  }

  async killAll(): Promise<void> {
    const ids = Array.from(this.processes.keys());
    await Promise.all(ids.map((id) => this.kill(id)));
  }
}
