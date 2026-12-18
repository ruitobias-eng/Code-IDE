# CODE IDE

![Next.js](https://img.shields.io/badge/Next.js-15.4-000000?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19.2-149ECA?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?style=flat-square&logo=tailwindcss)
![Monaco Editor](https://img.shields.io/badge/Monaco_Editor-Integrated-007ACC?style=flat-square)
![WebContainers](https://img.shields.io/badge/WebContainers-Integrated-1389FD?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=flat-square)

> 🌐 **Language / Idioma:** **English** · [Português (BR)](README.pt-BR.md) · [Español](README.es.md)

**CODE IDE** is an open-source, browser-based Integrated Development Environment (IDE) built with Next.js, Monaco Editor, WebContainers, and AI assistance. Designed for speed, modularity, and accessibility, it brings a desktop-class coding experience directly to the browser — installable as a **Progressive Web App (PWA)**.

![CODE IDE Workspace](public/assets/code-ide-preview.jpg)

---

## Key Features

### Modular Workspace & Docking System
- **Full IDE Layout:** Menu Bar, Activity Bar, Primary & Secondary Side Bars, Editor Area, Bottom Panel, and Status Bar.
- **Drag & Drop Docking (`Move To`):** Move any module between sidebars and the bottom panel without losing state.
- **Themes:** `Dark Modern`, `Light Modern`, and `High Contrast`.

### Monaco Editor & Multi-Language Execution
- **VS Code Engine (`@monaco-editor/react`):** Syntax highlighting, IntelliSense, minimap, split view, breadcrumbs, and **Inline Diff (`Keep` / `Undo`)**.
- **In-Browser Runtime (WebContainers):** Run Node.js, JavaScript, and TypeScript projects directly in the browser with `@xterm/xterm` and live port preview.
- **Remote Multi-Language Compiler (`/api/execute`):** Execute **20+ languages** (Python, C, C++, Java, C#, Rust, Go, Ruby, Swift, Kotlin, Dart, Perl, Scala, Julia, PHP, Bash, SQL, Verilog, etc.) via Piston API directly from the editor toolbar.
- **Live Preview:** Responsive `iframe` preview for HTML/CSS/JS and WebContainer dev servers.

### AI Assistant & Prompt Studio
- **Multi-Model AI:** Server-side integration with **Google Gemini** (`@google/genai`) plus local connectors for **Ollama** and **LM Studio**.
- **Agentic Tool Calling (`/api/ai/agent`):** Context-aware file reading, workspace search, JSON validation, and inline diff proposals with granular permission controls.
- **Prompt Engineering Studio:** Versioned prompt library, playground, and export to `Markdown`, `JSON`, `TypeScript`, or `cURL`.

### Link Sharing & Security
- **Instant Code Sharing (`/api/share`):** Generate shareable links for any snippet using Upstash Redis (with in-memory fallback for local development).
- **Authentication & Rate Limiting (`/api/auth/register`):** JWT signing, Have I Been Pwned password breach checks, and sliding-window rate limiting.

### Cloud Workspaces & Collaboration Foundation (`/api/workspaces`)
- **Multi-Tenant Workspace Engine (`services/workspace/`):** Server-side workspace provisioning, lifecycle management, RBAC (`owner` = admin/rename/delete/restore/collaborators/audit; `editor` = file mutations/locks/snapshots; `viewer` = read-only), storage/file-count/snapshot quotas, two-step idempotent deletion with tombstone audit preservation, and append-only JSONL audit logging.
- **Vendor-Independent Storage Contract (`IWorkspaceStorageProvider`):** Defines `read`, `write`, `rename`, `delete`, `list`, `stat`, `calculateUsage`, and snapshot versioning contracts. Ships with `LocalFileSystemStorageProvider` (in-process async mutex serialization, atomic temp-write + `renameSync`, and post-`realpathSync` symlink/traversal confinement under `WORKSPACES_ROOT`).
- **Concurrency & Collaboration Contracts:** Uses SHA-256 revision-based Optimistic Concurrency Control (`expectedRevision`), TTL-based explicit file locks (`/api/workspaces/[id]/locks`), and heartbeat presence polling (`/api/workspaces/[id]/presence`).
- **Git Engine Documentation:** Consult [docs/git/overview.md](docs/git/overview.md) for the audited architecture, implemented operations, `/api/git` contracts, authentication/RBAC, and error catalog.
- **Audit Integrity (`skip-and-report`):** Audit write I/O failures throw `AUDIT_WRITE_FAILED` instead of failing silently. Corrupted/truncated JSONL lines are skipped during reads while counting and exposing `corruptedLines` / `corruptedLineNumbers` in diagnostics. Audit trails remain readable by the `owner` even after workspace deletion.
- **Infrastructure & Operational Limitations (Important):**
  - *Storage Persistence:* `LocalFileSystemStorageProvider` provides strong POSIX consistency on a persistent volume or single-node host, but local disk is **ephemeral** on stateless serverless runtimes unless `WORKSPACES_ROOT` is mounted to persistent shared storage (e.g. AWS EFS / PersistentVolumeClaim) or paired with an Object Storage adapter (S3/GCS).
  - *Single-Instance Concurrency & TOCTOU:* The storage write mutex serializes OCC revision checks, quota calculations, and atomic `renameSync` **within one Node.js process**. There is **no cross-process `flock`** or distributed lock across multiple server instances/containers; cross-process concurrent writes remain subject to filesystem TOCTOU races.
  - *In-Memory Locks & Presence:* File locks (`Map`) and presence heartbeats (`Map`) live in memory on a single instance; server restarts clear active locks, and separate instances do not observe each other's locks.
  - *Snapshot Quota Policy:* Snapshots enforce dedicated quota limits (`maxSnapshots: 20`, `maxSnapshotBytes: 100 MB` by default) checked under the workspace lock so repeated snapshots cannot exhaust host disk while keeping working-tree edits independent.
  - *Tombstone & Anti-Resurrection Recovery:* Deleting a workspace replaces both `<id>.json.bak` (first) and `<id>.json` (second) via temp-file + atomic `renameSync` with a minimal `WorkspaceTombstone` (`id`, `ownerId`, `confirmationNameHash`, `status: 'deleted'`, `deletedAt`, `deletedBy`, `version`), stripping `description`, `framework`, `quota`, `tags`, and collaborator PII. Recovery matrix (`primary` x `backup` -> result):
    - `primary: active` + `backup: deleted` (crash mid-delete) -> returns `deleted` tombstone & heals primary forward.
    - `primary: deleted` + `backup: active/missing/corrupt` -> returns `deleted` tombstone & overwrites backup (never exposes collaborators).
    - `primary: missing/corrupt` + `backup: deleted` -> restores `deleted` tombstone (never calls `saveMetadata`).
    - `primary: missing/corrupt` + `backup: active` + `workspace.delete` audit evidence -> throws `WorkspaceCorruptedError` (blocks resurrection).
    - `primary: missing/corrupt` + `backup: active` (no delete evidence) -> restores `active` backup normally.
  - *Realtime Sync:* Simultaneous character-by-character CRDT/OT editing and stateful WebSocket servers are **not** active in this phase. Concurrent overwrites are prevented server-side via `expectedRevision` (`409 Conflict`) and explicit file locks (`423 Locked`).

---

## Project Structure

![CODE IDE Project Structure](public/assets/project-structure.jpg)

---

## Documentation (Students, Educators & Contributors)

CODE IDE is free and open-source for students, teachers, study groups, and self-learners:

- **[Documentation Index](docs/en/README.md):** Full hub of guides and technical references.
- **[Student Guide](docs/en/student-guide.md):** Zero-setup coding in the browser, Monaco Editor, 20+ languages, WebContainers, sharing snippets (`/?share=...`), Git basics, and responsible AI learning.
- **[Educator & Mentor Guide](docs/en/educator-guide.md):** Classroom workflows, exercise distribution, Cloud Workspaces RBAC/quotas, self-hosting requirements, and operational caveats.
- **[Project Architecture](docs/en/architecture.md):** Docking system, 9 Zustand stores, domain services, COOP/COEP security headers, PWA support, and test suites.
- **[API Reference](docs/en/api-reference.md):** REST endpoints for `/api/execute`, `/api/share`, `/api/auth/register`, `/api/ai/*`, and `/api/workspaces/*`.
- **[Git Module Documentation](docs/en/git/overview.md):** Audited Git architecture, operations matrix, RBAC/security, errors, and `/api/git` contracts.

---

## Quick Start

### 1. Clone & Install
```bash
git clone https://github.com/ruitobias-eng/Code-IDE.git
cd Code-IDE
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env.local` and fill in the keys you need (only `GEMINI_API_KEY` is required for AI features; remote execution and local sharing work out of the box):
```bash
cp .env.example .env.local
```

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Run Tests
```bash
npm test          # Unit tests (Vitest)
npm run test:e2e  # End-to-end tests (Playwright)
```

---

## Contributing

Contributions are welcome — including first-time contributions from students! See [CONTRIBUTING.md](CONTRIBUTING.md) for setup details and guidelines:

1. Fork the repository and create a feature branch (`git checkout -b feat/amazing-feature`).
2. Commit your changes with clear messages.
3. Run `npm test`, `npm run lint`, and `npm run build` to ensure everything passes.
4. Open a Pull Request describing your changes.

---

## License

This project is open-source and free for students, educators, and developers under the [MIT License](LICENSE).
