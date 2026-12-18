# Contributing to CODE IDE

> 🌐 **Language / Idioma:** **English** · [Português (BR)](CONTRIBUTING.pt-BR.md) · [Español](CONTRIBUTING.es.md)

Thank you for helping make **CODE IDE** better for students, educators, and developers! Whether this is your first open-source pull request or you are contributing core features, this guide explains how the repository is organized and how to test changes locally.

---

## 1. Prerequisites

- **Node.js** 20+ (compatible with Next.js 15 and React 19)
- **npm** (or `bun` — lockfiles `package-lock.json` and `bun.lock` are present)
- **Git** (optional if you only run local client features; required on the host if using the server-side `/api/git` engine)

---

## 2. Local Development Setup

```bash
git clone https://github.com/ruitobias-eng/Code-IDE.git
cd Code-IDE
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Note for students:** You do **not** need every variable in `.env.example` to start developing.
> - The Monaco Editor, IndexedDB starter workspace, WebContainers, and remote execution via Piston (`DEFAULT_PISTON_URL = https://emkc.org/api/v2/piston`) work without extra secrets.
> - Add `GEMINI_API_KEY` in `.env.local` if you want to test `/api/ai/chat` or `/api/ai/agent`.
> - Add `JWT_SECRET` (and optionally `WORKSPACES_ROOT`) if you are testing `/api/auth/register`, `/api/workspaces`, or `/api/git`.

---

## 3. Repository Map

| Directory | Responsibility |
| --- | --- |
| `app/` | Next.js App Router entry (`page.tsx`, `layout.tsx`, `manifest.ts`) and REST API routes (`app/api/*`) |
| `features/` | 16 modular IDE panels (`editor`, `explorer`, `source-control`, `terminal`, `ai-assistant`, `prompt-engineering`, `debugger`, `preview`, `project-manager`, `model-manager`, `problems`, `output`, `ports`, `search`, `settings`, `extensions`) |
| `components/` | Shared UI (`common/`), shell chrome (`layout/`), and menus (`menus/`) |
| `core/` | Docking layout engine (`core/docking/`) and AI agent tools (`core/agent/`) |
| `stores/` | 9 Zustand state stores (`editor`, `filesystem`, `git`, `workspace`, `ai`, `layout`, `prompt`, `settings`, `terminal`) |
| `services/` | Domain engines (`workspace`, `git`, `runtime`, `webcontainer`, `debugger`, `filesystem`, `storage`) |
| `lib/` | Shared utilities (`auth-utils.ts`, `rate-limit.ts`, `languages.ts`, `share-store.ts`, `utils.ts`) |
| `docs/` | Technical, student, educator, API, and audited Git documentation |
| `tests/` & `e2e/` | Vitest unit/integration/security suites and Playwright end-to-end tests |

---

## 4. Scripts & Quality Checks

Run these before opening a pull request:

```bash
npm run lint      # ESLint across the codebase (eslint .)
npm test          # Vitest unit, security, and integration tests (vitest run)
npm run build     # Production build & TypeScript type-checking (next build)
npm run test:e2e  # Playwright browser tests (playwright test)
```

---

## 5. Pull Request Guidelines

1. **Create a focused branch** from `main` (for example: `feat/student-template`, `fix/editor-shortcut`, or `docs/runtime-guide`).
2. **Keep changes grounded and scoped:** Do not modify unrelated modules or commit secrets / `.env.local` files.
3. **Update tests and docs when behavior changes:**
   - Security, workspace, and Git features have dedicated test suites in `tests/`.
   - Never document unimplemented features as available; mark planned work clearly.
4. **Verify checks pass:** Confirm `npm run lint`, `npm test`, and `npm run build` succeed before requesting review.

---

## 6. Ideas for Student Contributors

Great starter contributions include:
- Adding helpful unit tests in `tests/` or improving `e2e/code-ide.spec.ts`
- Improving accessibility (`aria-*` labels, keyboard shortcuts, High Contrast theme polish)
- Expanding student exercises, starter templates, or documentation in `docs/`
- Reporting reproducible bugs with steps, expected behavior, and browser console details
