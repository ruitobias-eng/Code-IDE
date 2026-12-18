# Project Architecture — CODE IDE

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../architecture.md) · [Español](../es/architecture.md)

**CODE IDE** is built with **Next.js 15 (App Router)**, **React 19**, **TypeScript 5.9**, **Tailwind CSS 4**, and **Zustand 5**, combining client-side execution (IndexedDB + WebContainers) with server-side REST API routes (`/api/*`).

![CODE IDE Project Structure](../../public/assets/project-structure.jpg)

---

## 1. Core Layers

### A) UI Shell & Modular Docking (`components/`, `core/docking/`, `features/`)
- **`components/layout/` & `components/menus/`:** Main IDE chrome (Menu Bar, Activity Bar, Primary/Secondary Sidebars, Editor Area, Bottom Panel, and Status Bar).
- **`core/docking/` (`DockRegionHost.tsx`, `ModuleRenderer.tsx`):** Dynamically renders each `DockModuleId` in its assigned dock region while preserving component state across `Move To` moves.
- **`features/` (16 Feature Panels):**
  - `editor/` — Monaco Editor (`@monaco-editor/react`), tabs, Split View, and Inline Diff (`Keep` / `Undo`).
  - `explorer/` — File tree backed by local IndexedDB/FS or Cloud Workspaces.
  - `source-control/` — Git panel wired to `useGitStore`.
  - `terminal/` — Interactive terminal powered by `@xterm/xterm` and `@xterm/addon-fit`.
  - `preview/` & `ports/` — Live iframe preview and exposed WebContainer ports.
  - `debugger/` — Debugger controls, breakpoints, and Debug Console.
  - `ai-assistant/`, `prompt-engineering/`, `model-manager/` — Gemini chat/agent loop, Prompt Studio, and local/cloud model settings.
  - `project-manager/`, `search/`, `problems/`, `output/`, `extensions/`, `settings/`.

### B) State Management (`stores/`)
The application uses **9 Zustand stores**:

| Store | Responsibility |
| --- | --- |
| `editor.store.ts` | Open tabs, active file, Split View, live buffers, pending inline diffs |
| `filesystem.store.ts` | Local file tree (IndexedDB + File System Access) and starter workspace |
| `git.store.ts` | Git connection and repository state synced with `/api/git` |
| `workspace.store.ts` | Cloud Workspaces listing, opening, file locks, presence, snapshots, and audit logs |
| `layout.store.ts` | Dock region assignments, panel visibility, and active theme |
| `terminal.store.ts` | Terminal sessions, diagnostics, output logs, and runtime I/O |
| `ai.store.ts` | Chat history, active mode (`ASK`/`AGENT`), model selection, local endpoints, token usage |
| `prompt.store.ts` | Versioned prompt library and Prompt Engineering playground |
| `settings.store.ts` | Editor settings, theme (`Dark Modern`, `Light Modern`, `High Contrast`), and `agentPermissions` |

### C) Domain Services (`services/` & `core/agent/`)
- **`services/storage/indexeddb.ts` & `services/filesystem/`:** Browser persistence via `idb`, starter template generation (`starter-project.ts`), and local folder import (`local-fs.ts`).
- **`services/runtime/` & `services/webcontainer/`:** `RuntimeManager`, `ProcessManager`, `RuntimeEvents`, and `WebContainerAdapter` (`@webcontainer/api`) for in-browser Node.js execution.
- **`services/debugger/`:** `DebuggerManager` and `BreakpointManager`.
- **`services/workspace/`:** Multi-tenant backend engine (`WorkspaceManager`, `WorkspaceStorage` with `LocalFileSystemStorageProvider`, `WorkspaceLifecycle` with anti-resurrection tombstone, append-only JSONL `WorkspaceAudit`, and `workspace-client.ts`).
- **`services/git/`:** `GitManager`, `NodeGitAdapter`, `workspace-resolver.ts`, and `git-client.ts` (detailed in [Git Overview](git/overview.md)).
- **`core/agent/`:** Client-side permission-checked tools (`readFile`, `searchWorkspace`, `validateJson`, `proposeDiff`).

---

## 2. Security & Isolation Headers

In `next.config.ts`:
- **`Cross-Origin-Opener-Policy: same-origin`** and **`Cross-Origin-Embedder-Policy: credentialless`** enable `SharedArrayBuffer` required by `@webcontainer/api`.
- **`output: 'standalone'`** produces portable Node.js server builds.
- **`lib/auth-utils.ts` & `lib/rate-limit.ts`:** HS256 JWT signing/verification, Have I Been Pwned password checks, and sliding-window in-memory rate limiting.

---

## 3. PWA & Offline Capabilities

- **`app/manifest.ts`**, **`public/sw.js`**, **`hooks/use-pwa.ts`**, and icon assets in `public/` enable desktop and mobile installation.

---

## 4. Test Suites (`tests/` & `e2e/`)

- **Vitest (`npm test`):** 19 test files covering stores (`editor`, `filesystem`, `git`, `docking`), engines (`runtime.manager`, `debugger.manager`, `webcontainer.tree`, `agent.tools`), security, and integration (`git.*`, `workspace.*`, `integration`).
- **Playwright (`npm run test:e2e`):** End-to-end browser tests in `e2e/code-ide.spec.ts` configured via `playwright.config.ts`.
