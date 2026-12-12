import type { Breakpoint } from './DebuggerTypes';

export class BreakpointManager {
  private breakpoints = new Map<string, Breakpoint>();

  private static key(filePath: string, line: number): string {
    return `${filePath}::${line}`;
  }

  add(filePath: string, line: number, condition?: string): Breakpoint {
    if (!filePath || line < 1) {
      throw new Error('Invalid breakpoint location.');
    }
    const id = BreakpointManager.key(filePath, line);
    const bp: Breakpoint = {
      id,
      filePath,
      line,
      enabled: true,
      condition,
    };
    this.breakpoints.set(id, bp);
    return bp;
  }

  remove(filePath: string, line: number): boolean {
    return this.breakpoints.delete(BreakpointManager.key(filePath, line));
  }

  toggle(filePath: string, line: number): Breakpoint | null {
    const id = BreakpointManager.key(filePath, line);
    if (this.breakpoints.has(id)) {
      this.breakpoints.delete(id);
      return null;
    }
    return this.add(filePath, line);
  }

  getForFile(filePath: string): Breakpoint[] {
    return Array.from(this.breakpoints.values())
      .filter((bp) => bp.filePath === filePath)
      .sort((a, b) => a.line - b.line);
  }

  listAll(): Breakpoint[] {
    return Array.from(this.breakpoints.values());
  }

  clearFile(filePath: string): void {
    for (const [key, bp] of this.breakpoints.entries()) {
      if (bp.filePath === filePath) {
        this.breakpoints.delete(key);
      }
    }
  }

  clearAll(): void {
    this.breakpoints.clear();
  }
}
