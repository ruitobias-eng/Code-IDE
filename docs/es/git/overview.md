# Módulo Git — Visión General y Arquitectura

> 🌐 **Idioma / Language:** [English](../../en/git/overview.md) · [Português (BR)](../../git/overview.md) · **Español**

Esta documentación describe la arquitectura, los contratos, la seguridad y las operaciones reales del módulo **Git** en **CODE IDE**, auditados directamente sobre el código actual (`5ccbc06e27de2d441d3cd8dc014d8c13feaa084e`).

> **Alcance real:** El módulo implementa operaciones locales de repositorio Git ejecutadas en el servidor dentro del directorio físico del workspace autorizado (`NodeGitAdapter` sobre el binario `git`). Las operaciones remotas (`push`, `pull`, `fetch`) y avanzadas (`stash`, `merge`, `rebase`, `reset` de usuario) están marcadas como **`Planificado / No implementado`**.

---

## 1. Arquitectura en Capas

| Capa | Archivo Principal | Responsabilidad |
| :--- | :--- | :--- |
| **Interfaz (UI)** | `features/source-control/SourceControlPanel.tsx` | Formulario de conexión (`workspaceId` + token), listas staged/unstaged, selector y creación de `branch`, caja de `commit`, historial (`log`), remotes y apertura de `diff` inline en Monaco Editor. |
| **Estado (Client Store)** | `stores/git.store.ts` | Gestiona sesión en memoria (`connection`), estado del repositorio, estados de carga/envío, errores y `diff` seleccionado con Zustand (`useGitStore`). Integrado automáticamente por `stores/workspace.store.ts` al abrir un Cloud Workspace. |
| **Cliente HTTP** | `services/git/git-client.ts` | Envuelve `GET /api/git` (`fetchGitStatus`) y `POST /api/git` (`postGitAction`) con `Authorization: Bearer <token>` y `cache: 'no-store'`. |
| **API Route** | `app/api/git/route.ts` | Autentica JWT, aplica rate limit (`300 req/min`), comprueba RBAC (`viewer` / `editor`), valida payload y despacha acciones hacia `GitManager`. |
| **Auth y Aislamiento** | `services/git/workspace-resolver.ts`, `lib/auth-utils.ts`, `lib/rate-limit.ts` | Verifica JWT HS256, resuelve la ruta física del workspace (Cloud Workspace RBAC + respaldo legado FASE 1.5), bloquea traversal/symlinks y sanea mensajes de error. |
| **Dominio y Adaptador** | `services/git/GitManager.ts`, `services/git/NodeGitAdapter.ts`, `services/git/GitTypes.ts` | Valida rutas (`isSafeRepoPath`) y nombres de `branch` (`isSafeBranchName`), emite eventos de estado y ejecuta `git` vía `execFile` sin shell. |

> **Nota sobre proyectos locales (IndexedDB):** La store `stores/filesystem.store.ts` mantiene banderas visuales simples (`stageFile`, `unstageFile`, `commitStaged`, `switchBranch`) en IndexedDB para proyectos virtuales offline. Esas acciones locales **no** ejecutan comandos en un repositorio Git real del servidor.

---

## 2. Flujo End-to-End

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
  Adapter -->|"resolveContainedRepoPath"| Repo["Directorio del Workspace"]
```

---

## 3. Guías Detalladas

- [Operaciones Git (`operations.md`)](./operations.md) — qué existe en UI, API y CLI frente a lo planificado.
- [API REST `/api/git` (`api.md`)](./api.md) — endpoints, parámetros, payloads, respuestas y códigos HTTP.
- [Autenticación, Permisos y Aislamiento (`auth.md`)](./auth.md) — JWT, RBAC, rate limiting y protección contra traversal/symlinks.
- [Catálogo de Errores (`errors.md`)](./errors.md) — errores reales, causas raíz, mensajes mostrados y acciones recomendadas.
