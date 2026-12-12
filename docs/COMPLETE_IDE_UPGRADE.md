# CODE IDE — Complete Web/Mobile IDE Upgrade

> Product target: a professional, modular, AI-assisted browser IDE installable as a PWA.
> Delivery model: incremental vertical slices on top of the existing Next.js 15 / React 19 / TypeScript / Zustand codebase. Do not replace the current UI or rewrite working modules without evidence.

## Product principles

1. Preserve the current VS Code-inspired interface, keyboard workflows, module docking and existing project data.
2. Make every visible control perform a real operation; do not ship decorative or simulated functionality as complete.
3. Separate browser capabilities from server capabilities. Explain unsupported operations rather than silently emulating them.
4. Treat workspace files and secrets as user data: transactional persistence, explicit permissions, recoverable failures and no secret leakage.
5. Keep AI optional. The IDE must remain useful without an AI provider or network connection.
6. Build mobile-first adaptations for narrow screens while retaining desktop multi-pane workflows on larger screens.
7. Implement in tested vertical slices; each slice includes migrations, tests, documentation and acceptance criteria.

## Existing baseline found in repository

- Next.js App Router, React 19, TypeScript, Tailwind CSS 4 and Zustand.
- Monaco editor, file explorer, IndexedDB storage, File System Access integration and WebContainer runtime.
- xterm terminal, live preview, AI chat/agent, Gemini integration, remote execution endpoint, sharing endpoint, PWA assets, docking/layout stores and Vitest/Playwright tests.
- Existing code is a foundation, not proof that every workflow is production-ready. Build, lint, tests and real browser/device checks remain required.

## Target capability map

### 1. Workspace and project management
- Create, import, open, rename, duplicate, archive, export and delete projects.
- Templates: vanilla HTML/CSS/JS, React, Next.js, Vue, Svelte, Node API, PWA, React Native/Expo and static sites.
- Nested files/folders, multi-select, drag/drop, context menus, breadcrumbs, recent projects and workspace search.
- Import/export ZIP with path traversal protection, size limits and progress.
- Local browser workspace backed by IndexedDB; optional cloud workspace with account sync, versioning and conflict resolution.
- File System Access API adapter on supported desktop browsers; explicit fallback on browsers/mobile that do not expose directory handles.

### 2. Professional editor
- Monaco with language detection, syntax highlighting, IntelliSense/LSP adapter, diagnostics, formatting, snippets, code folding, minimap, rulers and bracket matching.
- Tabs, pinned/preview tabs, dirty state, split editors, diff editor, multi-cursor, find/replace, go-to-symbol/definition/line and breadcrumbs.
- Autosave with debounce, manual save, recovery snapshots, undo/redo and conflict detection.
- Extension points for language services and formatters; lazy-load heavy language features.
- Mobile editor mode with touch-friendly tabs, command palette, navigation drawer and configurable compact toolbars.

### 3. Runtime, terminal and preview
- Runtime adapter contract: WebContainer for supported browser Node.js workflows; remote isolated workspace runner for workloads unsupported by browser sandbox.
- xterm sessions, shell lifecycle, resize, input/output streaming, process termination, environment variables and port forwarding.
- Dependency install, dev/build/test scripts, task runner and launch configurations.
- Live preview with device viewport presets, reload, console capture and preview error reporting.
- Never claim native Android/iOS compilation from the browser alone. Native builds require configured remote build workers or external toolchains.

### 4. Mobile development
- First-class Expo / React Native project templates and workflows.
- Web preview for React Native Web/Expo web where supported.
- QR/deep-link handoff to Expo Go or development builds when the project runtime supports it.
- Device preview presets, responsive inspector and mobile browser testing.
- Remote Android build worker integration (SDK/Gradle) as a separately deployed, authenticated service.
- iOS builds/signing require macOS build infrastructure and Apple credentials managed outside browser storage.
- Document physical-device debugging and platform-specific limitations; do not present browser emulation as a native simulator.

### 5. Git and collaboration
- Git status, stage/unstage, diff, commit, branches, checkout, merge/rebase with conflict UI, stash, history and blame.
- Remote providers through OAuth and least-privilege scopes; no passwords or personal access tokens in client localStorage.
- Push/pull/fetch and repository clone via supported browser Git adapter or backend worker.
- Pull request review, code review comments and collaboration presence as later increments.
- Optional live collaboration using CRDT (Yjs) with authenticated rooms, permissions and persistence.

### 6. Debugging and quality
- Problems panel, diagnostics aggregation, test explorer, coverage display and task output.
- Debug adapter protocol integration where the runtime supports it; breakpoints, variables, call stack, watch and step controls.
- Browser preview console/network inspection within browser security constraints.
- Formatter/linter/type-checker adapters and configurable tasks.
- CI checks for typecheck, lint, unit, integration, E2E and dependency/security audit.

### 7. AI assistant and agents
- Provider adapter interface for Gemini, OpenAI-compatible APIs, Anthropic and local endpoints (Ollama/LM Studio); WebLLM only where device memory/GPU/browser support is adequate.
- Model catalog, user-managed credentials, provider health, context budget, token/cost telemetry and cancellation.
- Context sources: active file, selection, project files, diagnostics, terminal output, Git diff and documentation.
- Modes: Ask, Agent, Edit, Refactor, Debug, Explain, Test generation and Code Review.
- Tool registry with JSON schemas, per-tool permission checks, path allowlists, command confirmation, output limits and audit trail.
- Multi-file change plans, patch preview, per-file diff, accept/reject/undo and rollback.
- AI must never execute destructive commands or publish/deploy without explicit user confirmation.

### 8. Docking, navigation and personalization
- Persisted layout with Activity Bar, Primary/Secondary Sidebars, Editor Groups, Bottom Panel and Status Bar.
- Drag/drop docking, move-to menu, resize constraints, hide/show, reset layout and restore last session.
- Command Palette, keyboard shortcut manager, menus, quick open and global search.
- Themes, font settings, editor preferences, accessibility, reduced motion and per-device layout profiles.

### 9. Extensions and integrations
- Versioned extension manifest, capability permissions, compatibility checks, install/update/disable/uninstall.
- Sandboxed extension host; extensions cannot access filesystem, network, secrets or terminal without declared grants.
- Extension registry/marketplace with signatures and provenance checks.
- Integrations for GitHub/GitLab, issue trackers, cloud storage and deployment providers through explicit OAuth/connectors.

### 10. PWA, mobile UX and offline
- Installable manifest, icons, service worker, update prompt and safe cache strategy.
- Offline shell and local workspace editing; queue sync operations and reconcile conflicts after reconnect.
- Do not cache secrets, authenticated API responses or private project content in shared caches.
- Touch targets, responsive navigation, keyboard/accessibility support and tablet split-view.
- Data export, storage quota warnings, IndexedDB migration and backup/restore.

### 11. Backend, identity and operations
- Durable identity/session system, verified email and account recovery if accounts are enabled.
- Persistent database for users, projects metadata, shares, settings and collaboration state.
- Object storage for project snapshots/artifacts; Redis or equivalent for distributed rate limiting and ephemeral coordination.
- Server-side secret vault or encrypted credential storage; redact secrets from logs.
- Authorization, CSRF protections where applicable, input validation, quotas, request timeouts and abuse controls.
- Isolated remote execution workers with resource limits, network policy, ephemeral containers and cleanup.
- Observability: structured logs, metrics, traces, error reporting, audit events and service health.

## Target architecture boundaries

- `app/`: routes, layouts and thin API route handlers.
- `features/`: user-facing vertical modules (editor, explorer, terminal, Git, AI, debugger, preview, mobile, extensions).
- `core/`: domain contracts, event bus, command registry, permissions and docking abstractions.
- `stores/`: UI/domain state only; no direct database or provider SDK logic.
- `services/`: adapters for IndexedDB, File System Access, WebContainer, remote runtime, Git, AI providers and cloud APIs.
- `server/`: authentication, persistence, execution orchestration, rate limiting and secret management.
- `workers/`: indexing, language services, archive processing and other CPU-heavy browser work.
- `types/`: shared contracts and schema types.
- `tests/`: unit, integration, security and E2E suites.

Do not move every file immediately. Introduce boundaries when touching a feature and maintain compatibility adapters until callers migrate.

## Delivery phases and exit gates

### Phase 0 — Baseline and safety
- [ ] Record current branch/commit and create a feature branch.
- [ ] Install from lockfile; record build, lint, typecheck, unit and E2E results.
- [ ] Inventory routes, stores, runtime capabilities and browser support.
- [ ] Add CI workflow and required checks.
- [ ] Fix critical security defaults before public production deployment.

Exit gate: reproducible baseline and a passing CI pipeline, with known failures documented.

### Phase 1 — Workspace integrity
- [ ] Make IndexedDB writes fail visibly and atomically where multiple records are affected.
- [ ] Fix create/rename/move/delete/duplicate consistency across nested paths.
- [ ] Synchronize open tabs, editor buffers, timeline and runtime after filesystem operations.
- [ ] Add schema versioning, migrations, backup/export and restore.
- [ ] Test quota exceeded, private browsing, reload, interrupted writes and large projects.

Exit gate: no silent data loss in tested workspace operations.

### Phase 2 — Editor and runtime reliability
- [ ] Verify Monaco diagnostics, language workers and editor lifecycle.
- [ ] Stabilize WebContainer boot/mount/sync/teardown and concurrent boot requests.
- [ ] Add runtime capability detection and a clear unsupported-state UX.
- [ ] Complete terminal session management and preview lifecycle.
- [ ] Add integration tests for create → edit → install → run → preview → save → reload.

Exit gate: supported Node/Web projects run repeatably in supported browsers.

### Phase 3 — Git and debugging
- [ ] Implement Git adapter and safe credential flow.
- [ ] Add branch/history/diff/commit and conflict resolution.
- [ ] Add task runner, test explorer and diagnostics.
- [ ] Integrate debug adapters for supported runtimes.

Exit gate: a user can develop, test and version a project without leaving the IDE for common workflows.

### Phase 4 — AI platform
- [ ] Introduce provider/model adapter contracts.
- [ ] Add credential vault, quotas, cancellation and telemetry.
- [ ] Enforce agent tool permissions and confirmation policies.
- [ ] Implement multi-file patch review and rollback.
- [ ] Test prompt injection from repository files and terminal output.

Exit gate: AI changes are reviewable, permissioned and reversible.

### Phase 5 — Web/mobile PWA
- [ ] Add mobile/tablet navigation and touch editor mode.
- [ ] Add PWA installation, update lifecycle and offline workspace.
- [ ] Add Expo/React Native templates and supported preview handoff.
- [ ] Add remote Android/iOS build adapters only after secure workers exist.
- [ ] Test on desktop Chrome/Edge/Firefox/Safari and Android/iOS browsers.

Exit gate: desktop and mobile workflows are usable, with platform constraints clearly surfaced.

### Phase 6 — Cloud, collaboration and extensions
- [ ] Add durable accounts and cloud project sync.
- [ ] Add conflict resolution, snapshots and artifact storage.
- [ ] Add collaboration rooms and presence.
- [ ] Add sandboxed extension host and signed registry.
- [ ] Add deployment integrations and operational dashboards.

Exit gate: multi-device and multi-user operation with isolation, auditability and recovery.

## Definition of done for every feature

- Real behavior is implemented; no placeholder success states.
- Typed contracts and input validation are present.
- Loading, empty, error, offline and unsupported states are designed.
- Permission boundaries and data ownership are explicit.
- Unit and integration tests cover normal and failure paths.
- E2E test covers the user journey when the feature is user-facing.
- Mobile/responsive behavior is tested where applicable.
- Documentation, migration notes and release notes are updated.
- Existing visual design and saved user data remain compatible.

## Non-goals / important constraints

- A browser PWA cannot independently provide a full native iOS simulator or sign iOS apps without macOS build infrastructure.
- WebContainers are not a general-purpose replacement for unrestricted Linux/Windows servers and have browser, isolation and licensing constraints.
- Mobile browsers may not expose the File System Access API or desktop-grade keyboard/drag interactions.
- "Offline" means local editing and locally stored project access; cloud AI, remote Git and remote builds require connectivity.
- Never label a capability production-ready until it passes its exit gate.
