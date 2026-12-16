import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface SymlinkSupportInfo {
  supported: boolean;
  reason?: string;
}

export function probeSymlinkSupport(): SymlinkSupportInfo {
  const dir = mkdtempSync(join(tmpdir(), 'code-ide-symlink-probe-'));
  try {
    const target = join(dir, 'target.txt');
    const link = join(dir, 'link.txt');
    writeFileSync(target, 'probe', 'utf8');
    symlinkSync(target, link);
    return { supported: true };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code ?? 'UNKNOWN';
    return {
      supported: false,
      reason: `Symlink creation not supported on ${process.platform}: ${code} (${
        err instanceof Error ? err.message : String(err)
      })`,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
