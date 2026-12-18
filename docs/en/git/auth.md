# Git Authentication, Permissions & Security

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../../git/auth.md) · [Español](../../es/git/auth.md)

This document details the real authentication, Role-Based Access Control (RBAC), rate limiting, and filesystem confinement enforced on `/api/git`.

---

## 1. Authentication Flow (JWT Bearer)

1. **Client Storage (`stores/git.store.ts` & `features/source-control/SourceControlPanel.tsx`):**
   - The token is kept **strictly in tab memory** (`connection.token`), never in `localStorage` or `sessionStorage`.
   - Opening a Cloud Workspace via `useWorkspaceStore.openWorkspace()` automatically propagates `workspaceId` and the in-memory token to `useGitStore.setConnection()`.
2. **Server Validation (`services/git/workspace-resolver.ts` -> `authenticateRequest`):**
   - Requires header `Authorization: Bearer <token>`.
   - Validates via `verifyJwt()` (`lib/auth-utils.ts`):
     - Required header algorithm: `HS256`.
     - Signature verified with `timingSafeEqual` over HMAC-SHA256.
     - Requires finite numeric `exp` claim that is not expired (`exp > now`).
     - Requires `payload.sub` matching `SAFE_ID_REGEX` (`^[a-zA-Z0-9_-]{1,64}$`).
3. **`JWT_SECRET` Configuration (Known Limitation in `5ccbc06`):**
   - In `lib/auth-utils.ts`, if `process.env.JWT_SECRET` is missing/empty, `getJwtSecret()` generates an ephemeral secret on `globalThis`. Across restarts or multiple instances this invalidates sessions — set a strong `JWT_SECRET` in production.

---

## 2. Role-Based Authorization (RBAC) & Multi-Tenancy

Path resolution in `app/api/git/route.ts` calls `resolveAuthorizedWorkspacePath(userId, workspaceId, requiredRole)`:

| Operation | Minimum Required Role | Notes |
| :--- | :--- | :--- |
| `GET /api/git` | `viewer` | Read status, branches, log, and remotes. |
| `POST /api/git` (`action: "diff"`) | `viewer` | Read file diff. |
| `POST /api/git` (`init`, `stage`, `stageAll`, `unstage`, `unstageAll`, `commit`, `createBranch`, `checkout`) | `editor` | Any mutation to index, working tree, or branches requires `editor` or `owner`. |

### Workspace Resolution Order (`resolveAuthorizedWorkspacePath`)
1. **Cloud Workspace Manager (FASE 1.6):**
   - Checks `WorkspaceManager.getPhysicalRoot(userId, workspaceId, requiredRole)` against metadata and tombstones.
   - Walks each path segment verifying `lstatSync` (forbids symlinks and non-directories) and asserts post-`realpathSync` containment under `manager.rootDir`.
2. **Legacy Fallback (FASE 1.5):**
   - Triggered **only** when `WorkspaceManager` throws `WorkspaceNotFoundError` (`WorkspaceAccessDeniedError` and `WorkspaceCorruptedError` abort immediately with no fallback).
   - Resolves `WORKSPACES_ROOT/<userId>/<workspaceId>` with the same `lstatSync` and post-`realpathSync` checks.

> **Note:** Since deleted Cloud Workspaces (`status === 'deleted'`) also throw `WorkspaceNotFoundError`, Phase 2 plans dedicated hardening to block falling back to a homonymous legacy directory after deletion.

---

## 3. Rate Limiting

- Applied at the entry of `GET /api/git` and `POST /api/git` in `app/api/git/route.ts` via `checkRateLimit(\`git:${userId}\`, 300, 60_000)`:
  - Limit: **300 requests per user per 60 seconds**.
  - When exceeded, returns **HTTP `429`** (`Too many Git requests. Please wait a moment.`).
  - **Current limitation (`lib/rate-limit.ts`):** Uses a single-process in-memory `Map` (not shared across multiple serverless/container instances).

---

## 4. Execution & Filesystem Hardening (`NodeGitAdapter`)

- **No shell invocation:** All commands run via `execFile('git', ...)` with argument arrays and `--` separating dynamic paths/branches.
- **Isolated environment (`buildGitEnv`):**
  - `GIT_TERMINAL_PROMPT=0` (prevents interactive credential prompts).
  - `GIT_CONFIG_NOSYSTEM=1` (ignores global system config).
  - `GIT_CEILING_DIRECTORIES=path.dirname(this.rootDir)` (prevents Git from traversing up to parent repositories).
- **Execution caps:** `10,000 ms` timeout and `2 MiB` `maxBuffer`.
- **Strict path validation (`isSafeRepoPath` + `resolveContainedRepoPath`):**
  - Rejects empty paths, leading `/`, `..`, `\`, Windows drive prefixes (`C:`), control chars (`\x00-\x1f`, `\x7f`), and `.git` segments.
  - Traverses every disk segment rejecting intermediate symlinks, out-of-root symlink targets, and broken symlinks. `getFileDiff` also rejects leaf symlinks (`rejectLeafSymlink: true`).
- **Secret and path sanitization (`sanitizeGitRemoteUrl`, `sanitizeGitErrorMessage`):**
  - Embedded URL credentials (`https://user:pass@...`, `ssh://user:pass@...`) are stripped before returning `remotes` or errors.
  - Server paths (`workspacePath`, `WORKSPACES_ROOT`) are masked as `<workspace>` and `<workspaces>`, and `Command failed: git...` prefixes are removed.
