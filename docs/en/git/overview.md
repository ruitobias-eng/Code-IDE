# Git Module — Overview & Architecture

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../../git/overview.md) · [Español](../../es/git/overview.md)

This documentation describes the architecture, contracts, security, and real operations of the **Git** module in **CODE IDE**, audited directly against the current codebase (`5ccbc06e27de2d441d3cd8dc014d8c13feaa084e`).

> **Real Scope:** The module implements local Git repository operations executed server-side inside the physical directory of an authorized workspace (`NodeGitAdapter` running the `git` binary). Remote operations (`push`, `pull`, `fetch`) and advanced history operations (`stash`, `merge`, `rebase`, user `reset`) are marked as **`Planned / Not Implemented`**.

---

## 1. Layered Architecture

| Layer | Main File | Responsibility |
| :--- | :--- | :--- |
| **Interface (UI)** | `features/source-control/SourceControlPanel.tsx` | Connection form (`workspaceId` + token), staged/unstaged lists, `branch` selector & creation, `commit` box, history (`log`), remotes, and inline `diff` in Monaco Editor. |
| **Client Store** | `stores/git.store.ts` | Manages in-memory session (`connection`), repository status, loading/submitting states, errors, and selected `diff` via Zustand (`useGitStore`). Automatically wired by `stores/workspace.store.ts` when opening a Cloud Workspace. |
| **HTTP Client** | `services/git/git-client.ts` | Wraps `GET /api/git` (`fetchGitStatus`) and `POST /api/git` (`postGitAction`) with `Authorization: Bearer <token>` and `cache: 'no-store'`. |
| **API Route** | `app/api/git/route.ts` | Authenticates JWT, applies rate limit (`300 req/min`), checks RBAC (`viewer` / `editor`), validates payloads, and dispatches actions to `GitManager`. |
| **Auth & Isolation** | `services/git/workspace-resolver.ts`, `lib/auth-utils.ts`, `lib/rate-limit.ts` | Verifies HS256 JWT, resolves physical workspace path (Cloud Workspace RBAC + FASE 1.5 legacy fallback), blocks traversal/symlinks, and sanitizes error messages. |
| **Domain & Adapter** | `services/git/GitManager.ts`, `services/git/NodeGitAdapter.ts`, `services/git/GitTypes.ts` | Validates paths (`isSafeRepoPath`) and `branch` names (`isSafeBranchName`), emits status events, and executes `git` via `execFile` without a shell. |

> **Note on local projects (IndexedDB):** `stores/filesystem.store.ts` keeps simple UI status flags (`stageFile`, `unstageFile`, `commitStaged`, `switchBranch`) in IndexedDB for offline virtual projects. Those local actions do **not** run commands on a server Git repository.

---

## 2. End-to-End Flow

```mermaid
flowchart LR
  UI["SourceControlPanel (UI)"] -->|"useGitStore actions"| Store["useGitStore (Zustand)"]
  WS["useWorkspaceStore.openWorkspace()"] -->|"setConnection + refresh"| Store
  Store -->|"fetchGitStatus / postGitAction"| Client["git-client.ts (HTTP)"]
  Client -->|"GET / POST /api/git + Bearer JWT"| API["app/api/git/route.ts"]
  API -->|"authenticateRequest + checkRateLimit"| Auth["auth-utils.ts & rate-limit.ts"]
  API -->|"resolveAuthorizedWorkspacePath"| Resolver["workspace-resolver.ts"]
  Resolver -->|"RBAC (viewer/editor)"| WSM["WorkspaceManager / Legacy Root"]
  API -->|"GitManager"| Adapter["NodeGitAdapter (execFile git)"]
  Adapter -->|"resolveContainedRepoPath"| Repo["Workspace Directory"]
```

---

## 3. Detailed Guides

- [Git Operations (`operations.md`)](./operations.md) — what exists across UI, API, and CLI vs. what is planned.
- [REST API `/api/git` (`api.md`)](./api.md) — endpoints, parameters, payloads, responses, and HTTP codes.
- [Authentication, Permissions & Isolation (`auth.md`)](./auth.md) — JWT, RBAC, rate limiting, and traversal/symlink protection.
- [Error Catalog (`errors.md`)](./errors.md) — real error codes, root causes, displayed messages, and recommended actions.
