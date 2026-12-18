# Módulo Git — Visão Geral e Arquitetura

> 🌐 **Idioma / Language:** [English](../en/git/overview.md) · **Português (BR)** · [Español](../es/git/overview.md)

Esta documentação descreve a arquitetura, os contratos, a segurança e as operações reais do módulo **Git** do **CODE IDE**, auditados diretamente sobre a base atual (`5ccbc06e27de2d441d3cd8dc014d8c13feaa084e`).

> **Escopo real:** O módulo implementa operações locais de repositório Git executadas no servidor dentro do diretório físico do workspace autorizado (`NodeGitAdapter` sobre o binário `git`). Operações remotas (`push`, `pull`, `fetch`) e avançadas (`stash`, `merge`, `rebase`, `reset` de histórico) estão marcadas como **`Planejado / Não implementado`**.

---

## 1. Arquitetura em Camadas

| Camada | Arquivo Principal | Responsabilidade |
| :--- | :--- | :--- |
| **Interface (UI)** | `features/source-control/SourceControlPanel.tsx` | Formulário de conexão (`workspaceId` + token), listas de staged/unstaged, seletor e criação de `branch`, caixa de `commit`, histórico (`log`), remotes e abertura de `diff` inline no Monaco Editor. |
| **Estado (Client Store)** | `stores/git.store.ts` | Gerencia sessão em memória (`connection`), status do repositório, loading/submitting, erros e seleção de `diff` via Zustand (`useGitStore`). Integrado automaticamente por `stores/workspace.store.ts` ao abrir um Cloud Workspace. |
| **Cliente HTTP** | `services/git/git-client.ts` | Encapsula `GET /api/git` (`fetchGitStatus`) e `POST /api/git` (`postGitAction`) com header `Authorization: Bearer <token>` e `cache: 'no-store'`. |
| **API Route** | `app/api/git/route.ts` | Autentica JWT, aplica rate limit (`300 req/min`), verifica RBAC (`viewer` / `editor`), valida payload e despacha ações para `GitManager`. |
| **Auth & Isolamento** | `services/git/workspace-resolver.ts`, `lib/auth-utils.ts`, `lib/rate-limit.ts` | Valida JWT HS256, resolve o caminho físico do workspace (Cloud Workspace RBAC + fallback legado FASE 1.5), bloqueia traversal/symlinks e sanitiza mensagens de erro. |
| **Domínio & Adapter** | `services/git/GitManager.ts`, `services/git/NodeGitAdapter.ts`, `services/git/GitTypes.ts` | Valida caminhos (`isSafeRepoPath`) e nomes de `branch` (`isSafeBranchName`), orquestra eventos de status e executa `git` via `execFile` sem shell. |

> **Nota sobre projetos locais (IndexedDB):** A store `stores/filesystem.store.ts` mantém flags visuais simples (`stageFile`, `unstageFile`, `commitStaged`, `switchBranch`) no IndexedDB para projetos virtuais offline. Essas ações locais **não** executam comandos no repositório Git real do servidor.

---

## 2. Fluxo End-to-End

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
  Adapter -->|"resolveContainedRepoPath"| Repo["Diretório do Workspace"]
```

---

## 3. Guias Detalhados

- [Operações Git (`operations.md`)](./operations.md) — o que existe na UI, API e CLI vs. o que está planejado.
- [API REST `/api/git` (`api.md`)](./api.md) — endpoints, parâmetros, payloads, respostas e códigos HTTP.
- [Autenticação, Permissões e Isolamento (`auth.md`)](./auth.md) — JWT, RBAC, rate limiting e proteção contra traversal/symlinks.
- [Catálogo de Erros (`errors.md`)](./errors.md) — erros reais, causas, mensagens exibidas e ações recomendadas.
