# Arquitetura do Projeto — CODE IDE

> 🌐 **Idioma / Language:** [English](en/architecture.md) · **Português (BR)** · [Español](es/architecture.md)

O **CODE IDE** é construído em **Next.js 15 (App Router)**, **React 19**, **TypeScript 5.9**, **Tailwind CSS 4** e **Zustand 5**, combinando execução local no navegador (IndexedDB + WebContainers) com serviços de backend em API Routes (`/api/*`).

![CODE IDE Project Structure](../public/assets/project-structure.jpg)

---

## 1. Camadas Principais

### A) Shell de Interface e Sistema de Docking (`components/`, `core/docking/`, `features/`)
- **`components/layout/` & `components/menus/`:** Estrutura principal da IDE (Menu Bar, Activity Bar, Primary/Secondary Sidebars, Área de Editor, Painel Inferior e Status Bar).
- **`core/docking/` (`DockRegionHost.tsx`, `ModuleRenderer.tsx`):** Motor que renderiza dinamicamente cada módulo (`DockModuleId`) na região escolhida pelo usuário e preserva estado ao mover módulos entre regiões (`Move To`).
- **`features/` (16 módulos funcionais):**
  - `editor/` — Monaco Editor (`@monaco-editor/react`), abas, Split View e Inline Diff (`Keep` / `Undo`).
  - `explorer/` — Árvore de arquivos local ou sincronizada com Cloud Workspace.
  - `source-control/` — Painel Git conectado a `useGitStore`.
  - `terminal/` — Terminal interativo com `@xterm/xterm` e `@xterm/addon-fit`.
  - `preview/` & `ports/` — Preview ao vivo e gerenciamento de portas expostas pelo WebContainer.
  - `debugger/` — Painel de depuração, breakpoints e Debug Console.
  - `ai-assistant/`, `prompt-engineering/`, `model-manager/` — Chat/Agent com Gemini, Prompt Studio e configuração de conectores.
  - `project-manager/`, `search/`, `problems/`, `output/`, `extensions/`, `settings/`.

### B) Gerenciamento de Estado (`stores/`)
A aplicação utiliza **9 stores Zustand**:

| Store | Responsabilidade |
| --- | --- |
| `editor.store.ts` | Abas abertas, arquivo ativo, Split View, diffs inline pendentes |
| `filesystem.store.ts` | Árvore de arquivos local (IndexedDB + File System local) e projeto starter |
| `git.store.ts` | Estado Git conectado ao workspace remoto (`/api/git`) |
| `workspace.store.ts` | Listagem, criação, abertura, locks, presença, snapshots e auditoria de Cloud Workspaces |
| `layout.store.ts` | Posições dos módulos nas regiões de docking, visibilidade de painéis e tema |
| `terminal.store.ts` | Sessões de terminal e fluxo de I/O com runtime |
| `ai.store.ts` | Histórico de conversa, modo (`ASK`/`AGENT`), permissões de ferramentas e modelo selecionado |
| `prompt.store.ts` | Biblioteca versionada e playground do Prompt Engineering Studio |
| `settings.store.ts` | Preferências do editor, temas (`Dark Modern`, `Light Modern`, `High Contrast`) e modelos |

### C) Motores de Domínio (`services/` e `core/agent/`)
- **`services/storage/indexeddb.ts` & `services/filesystem/`:** Persistência client-side em `IndexedDB` (`idb`), geração do projeto inicial (`starter-project.ts`) e suporte a pastas locais (`local-fs.ts`).
- **`services/runtime/` & `services/webcontainer/`:** `RuntimeManager`, `ProcessManager`, `RuntimeEvents` e `WebContainerAdapter` (`@webcontainer/api`) para executar Node.js no navegador.
- **`services/debugger/`:** `DebuggerManager` e `BreakpointManager`.
- **`services/workspace/`:** Engine multi-tenant server-side (`WorkspaceManager`, `WorkspaceStorage` com `LocalFileSystemStorageProvider`, `WorkspaceLifecycle` com tombstone anti-ressurreição, `WorkspaceAudit` em JSONL append-only e `workspace-client.ts`).
- **`services/git/`:** `GitManager`, `NodeGitAdapter`, `workspace-resolver.ts` e `git-client.ts` (detalhados em [docs/git/overview.md](git/overview.md)).
- **`core/agent/`:** Ferramentas client-side invocadas pelo loop agêntico (`readFile`, `searchWorkspace`, `validateJson`, `proposeDiff`).

---

## 2. Segurança e Headers de Isolamento

Em `next.config.ts`:
- **`Cross-Origin-Opener-Policy: same-origin`** e **`Cross-Origin-Embedder-Policy: credentialless`** habilitam `SharedArrayBuffer` exigido pelo `@webcontainer/api`.
- **`output: 'standalone'`** prepara builds portáteis para containers/servidores Node.js.
- **`lib/auth-utils.ts` e `lib/rate-limit.ts`:** Assinatura/verificação JWT, verificação de senhas vazadas via Have I Been Pwned e rate limit em janela deslizante em memória.

---

## 3. PWA e Modo Offline

- **`app/manifest.ts`**, **`public/sw.js`**, **`hooks/use-pwa.ts`**, além de ícones em `public/` (`icon.svg`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`), tornam a aplicação instalável no desktop e dispositivos móveis.

---

## 4. Suíte de Testes (`tests/` e `e2e/`)

- **Vitest (`npm test`):** 19 arquivos de teste cobrindo stores (`editor`, `filesystem`, `git`, `docking`), motores (`runtime.manager`, `debugger.manager`, `webcontainer.tree`, `agent.tools`), segurança e integração (`git.security`, `git.manager`, `git.integration`, `git.ui`, `workspace.storage`, `workspace.manager`, `workspace.tombstone`, `workspace.security`, `workspace.api`, `workspace.git`, `integration`).
- **Playwright (`npm run test:e2e`):** Testes ponta a ponta em `e2e/code-ide.spec.ts` configurados via `playwright.config.ts`.
