import type { AgentPermissions, DiagnosticItem, FSNode, InlineDiffProposal } from '@/types/ide';

export type AgentToolName = 'readFile' | 'searchWorkspace' | 'proposeDiff' | 'validateJson';

export interface AgentToolCall {
  id?: string;
  name: AgentToolName;
  args: Record<string, unknown>;
}

export interface AgentToolContext {
  nodes: FSNode[];
  buffers: Record<string, string>;
  permissions: AgentPermissions;
  onProposeDiff: (proposal: InlineDiffProposal) => void;
  onSetDiagnostics: (items: DiagnosticItem[]) => void;
}

export interface AgentToolExecutionResult {
  ok: boolean;
  summary: string;
  data: Record<string, unknown>;
  proposedDiff?: InlineDiffProposal;
}

export function executeAgentTool(
  call: AgentToolCall,
  ctx: AgentToolContext
): AgentToolExecutionResult {
  const { name, args } = call;

  if (name === 'readFile') {
    if (!ctx.permissions.readFiles) {
      return {
        ok: false,
        summary: 'Blocked: Read Files permission is disabled.',
        data: { error: 'Permission denied: readFiles is disabled in Settings.' },
      };
    }
    const path = typeof args.path === 'string' ? args.path.trim() : '';
    const node = ctx.nodes.find((n) => n.type === 'file' && n.path === path);
    const content = ctx.buffers[path] ?? node?.content;
    if (content === undefined) {
      return {
        ok: false,
        summary: `File not found: ${path}`,
        data: { error: `File "${path}" does not exist in the workspace.` },
      };
    }
    return {
      ok: true,
      summary: `Read ${path} (${content.length} chars)`,
      data: { path, content },
    };
  }

  if (name === 'searchWorkspace') {
    if (!ctx.permissions.readFiles) {
      return {
        ok: false,
        summary: 'Blocked: Read Files permission is disabled.',
        data: { error: 'Permission denied: readFiles is disabled in Settings.' },
      };
    }
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (!query) {
      return {
        ok: false,
        summary: 'Empty search query.',
        data: { matches: [] },
      };
    }
    const lowerQuery = query.toLowerCase();
    const matches: Array<{ path: string; line: number; preview: string }> = [];

    for (const node of ctx.nodes) {
      if (node.type !== 'file') continue;
      const content = ctx.buffers[node.path] ?? node.content ?? '';
      const lines = content.split('\n');
      lines.forEach((lineText, idx) => {
        if (lineText.toLowerCase().includes(lowerQuery)) {
          matches.push({
            path: node.path,
            line: idx + 1,
            preview: lineText.trim().slice(0, 140),
          });
        }
      });
    }

    return {
      ok: true,
      summary: `Found ${matches.length} match(es) for "${query}"`,
      data: { query, matches: matches.slice(0, 50) },
    };
  }

  if (name === 'proposeDiff') {
    if (!ctx.permissions.editFiles) {
      return {
        ok: false,
        summary: 'Blocked: Edit Files permission is disabled.',
        data: { error: 'Permission denied: editFiles is disabled in Settings.' },
      };
    }
    const filePath = typeof args.filePath === 'string' ? args.filePath.trim() : '';
    const updatedContent = typeof args.updatedContent === 'string' ? args.updatedContent : '';
    const summary =
      typeof args.summary === 'string' && args.summary.trim()
        ? args.summary.trim()
        : `Proposed edit for ${filePath}`;

    if (!filePath) {
      return {
        ok: false,
        summary: 'Missing filePath for proposeDiff.',
        data: { error: 'filePath is required.' },
      };
    }

    const node = ctx.nodes.find((n) => n.type === 'file' && n.path === filePath);
    const originalContent = ctx.buffers[filePath] ?? node?.content ?? '';

    const proposal: InlineDiffProposal = {
      id: `agent-diff-${Date.now()}`,
      filePath,
      originalContent,
      proposedContent: updatedContent,
      summary,
      createdAt: Date.now(),
    };

    ctx.onProposeDiff(proposal);

    return {
      ok: true,
      summary: `Prepared Inline Diff for ${filePath} (awaiting Keep/Undo)`,
      data: {
        status: 'pending_user_approval',
        filePath,
        summary,
      },
      proposedDiff: proposal,
    };
  }

  if (name === 'validateJson') {
    if (!ctx.permissions.readFiles) {
      return {
        ok: false,
        summary: 'Blocked: Read Files permission is disabled.',
        data: { error: 'Permission denied: readFiles is disabled in Settings.' },
      };
    }
    const targetPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : null;
    const jsonFiles = ctx.nodes.filter(
      (n) =>
        n.type === 'file' &&
        (targetPath ? n.path === targetPath : n.path.toLowerCase().endsWith('.json'))
    );

    const diagnostics: DiagnosticItem[] = [];
    for (const file of jsonFiles) {
      const content = ctx.buffers[file.path] ?? file.content ?? '';
      try {
        JSON.parse(content);
      } catch (err) {
        diagnostics.push({
          id: `json-${file.path}`,
          filePath: file.path,
          line: 1,
          column: 1,
          severity: 'error',
          message: err instanceof Error ? err.message : 'Invalid JSON syntax',
          source: 'Agent JSON Validator',
        });
      }
    }

    ctx.onSetDiagnostics(diagnostics);

    return {
      ok: diagnostics.length === 0,
      summary: `Validated ${jsonFiles.length} JSON file(s): ${diagnostics.length} error(s)`,
      data: {
        checkedFiles: jsonFiles.map((f) => f.path),
        errors: diagnostics,
      },
    };
  }

  return {
    ok: false,
    summary: `Unknown tool: ${String(name)}`,
    data: { error: `Unknown tool "${String(name)}".` },
  };
}
