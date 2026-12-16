import path from 'node:path';
import { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import type {
  WorkspaceAuditAction,
  WorkspaceAuditEntry,
  WorkspaceAuditReadResult,
} from './WorkspaceTypes';
import { WorkspaceError } from './WorkspaceTypes';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * Append-only JSONL Audit Logger for Cloud Workspaces.
 *
 * RECOVERY & INTEGRITY POLICY (`skip-and-report`):
 * - Each event is appended synchronously as a single newline-delimited JSON line.
 * - Write failures are NEVER swallowed silently: `log()` throws `AUDIT_WRITE_FAILED`
 *   so callers do not mistakenly report un-audited critical operations as succeeded.
 * - On read (`listDetailed`), corrupted or truncated JSONL lines are skipped so healthy
 *   historical records remain readable, AND corrupted line count + line numbers are
 *   explicitly counted and returned in metadata (`corruptedLines`, `corruptedLineNumbers`).
 */
export class WorkspaceAuditLogger {
  private readonly auditDir: string;

  constructor(auditDir: string) {
    this.auditDir = path.resolve(auditDir);
    if (!existsSync(this.auditDir)) {
      mkdirSync(this.auditDir, { recursive: true });
    }
  }

  private getLogFile(workspaceId: string): string {
    const safeId = workspaceId.replace(/[^a-zA-Z0-9_-]/g, '');
    return path.join(this.auditDir, `${safeId}.jsonl`);
  }

  log(entry: Omit<WorkspaceAuditEntry, 'id' | 'timestamp'>): WorkspaceAuditEntry {
    if (!SAFE_ID_REGEX.test(entry.workspaceId)) {
      throw new WorkspaceError('Invalid workspaceId for audit log.', 400, 'INVALID_ID');
    }
    if (!entry.userId || !SAFE_ID_REGEX.test(entry.userId)) {
      throw new WorkspaceError('Authenticated userId is required for audit log.', 400, 'INVALID_ID');
    }

    const fullEntry: WorkspaceAuditEntry = {
      id: `aud_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`,
      workspaceId: entry.workspaceId,
      userId: entry.userId,
      action: entry.action,
      target: entry.target,
      detail: entry.detail ? entry.detail.slice(0, 300) : undefined,
      timestamp: Date.now(),
    };

    try {
      if (!existsSync(this.auditDir)) {
        mkdirSync(this.auditDir, { recursive: true });
      }
      appendFileSync(this.getLogFile(entry.workspaceId), `${JSON.stringify(fullEntry)}\n`, 'utf8');
      return fullEntry;
    } catch (err) {
      throw new WorkspaceError(
        `Audit logging failed; operation aborted (${err instanceof Error ? err.message : 'I/O error'}).`,
        500,
        'AUDIT_WRITE_FAILED'
      );
    }
  }

  listDetailed(workspaceId: string, limit = 50): WorkspaceAuditReadResult {
    if (!SAFE_ID_REGEX.test(workspaceId)) {
      return {
        entries: [],
        corruptedLines: 0,
        corruptedLineNumbers: [],
        totalLines: 0,
        policy: 'skip-and-report',
      };
    }

    const logFile = this.getLogFile(workspaceId);
    if (!existsSync(logFile)) {
      return {
        entries: [],
        corruptedLines: 0,
        corruptedLineNumbers: [],
        totalLines: 0,
        policy: 'skip-and-report',
      };
    }

    let content: string;
    try {
      content = readFileSync(logFile, 'utf8');
    } catch (err) {
      throw new WorkspaceError(
        `Failed to read audit log (${err instanceof Error ? err.message : 'I/O error'}).`,
        500,
        'AUDIT_READ_FAILED'
      );
    }

    const lines = content.split(/\r?\n/).filter((l) => l.length > 0);
    const parsed: WorkspaceAuditEntry[] = [];
    const corruptedLineNumbers: number[] = [];

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      try {
        const obj = JSON.parse(line) as Partial<WorkspaceAuditEntry>;
        if (
          !obj ||
          typeof obj.id !== 'string' ||
          typeof obj.workspaceId !== 'string' ||
          typeof obj.userId !== 'string' ||
          typeof obj.action !== 'string' ||
          typeof obj.timestamp !== 'number'
        ) {
          corruptedLineNumbers.push(i + 1);
          continue;
        }
        parsed.push(obj as WorkspaceAuditEntry);
      } catch {
        corruptedLineNumbers.push(i + 1);
      }
    }

    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 200);
    const entries = parsed.sort((a, b) => b.timestamp - a.timestamp).slice(0, safeLimit);

    return {
      entries,
      corruptedLines: corruptedLineNumbers.length,
      corruptedLineNumbers,
      totalLines: lines.length,
      policy: 'skip-and-report',
    };
  }

  list(workspaceId: string, limit = 50): WorkspaceAuditEntry[] {
    return this.listDetailed(workspaceId, limit).entries;
  }

  purge(workspaceId: string): void {
    if (!SAFE_ID_REGEX.test(workspaceId)) return;
    const logFile = this.getLogFile(workspaceId);
    if (existsSync(logFile)) {
      try {
        unlinkSync(logFile);
      } catch {
        // ignore
      }
    }
  }
}

export type { WorkspaceAuditAction, WorkspaceAuditEntry, WorkspaceAuditReadResult };
