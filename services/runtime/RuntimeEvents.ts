import type { RuntimeEventMap } from './RuntimeTypes';

type Listener<T> = (payload: T) => void;

export class RuntimeEvents {
  private listeners = new Map<keyof RuntimeEventMap, Set<Listener<never>>>();

  on<K extends keyof RuntimeEventMap>(event: K, listener: Listener<RuntimeEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<never>);
    return () => this.off(event, listener);
  }

  off<K extends keyof RuntimeEventMap>(event: K, listener: Listener<RuntimeEventMap[K]>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(listener as Listener<never>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends keyof RuntimeEventMap>(event: K, payload: RuntimeEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      (listener as Listener<RuntimeEventMap[K]>)(payload);
    }
  }

  listenerCount<K extends keyof RuntimeEventMap>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  clear(): void {
    this.listeners.clear();
  }
}
