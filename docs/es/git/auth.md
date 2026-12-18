# Autenticación, Permisos y Seguridad del Módulo Git

> 🌐 **Idioma / Language:** [English](../../en/git/auth.md) · [Português (BR)](../../git/auth.md) · **Español**

Este documento detalla el modelo real de autenticación, control de acceso basado en roles (RBAC), rate limiting y confinamiento del sistema de archivos aplicado a `/api/git`.

---

## 1. Flujo de Autenticación (JWT Bearer)

1. **Almacenamiento en cliente (`stores/git.store.ts` y `features/source-control/SourceControlPanel.tsx`):**
   - El token se conserva **exclusivamente en memoria** de la pestaña (`connection.token`), nunca en `localStorage` ni `sessionStorage`.
   - Al abrir un Cloud Workspace mediante `useWorkspaceStore.openWorkspace()`, el `workspaceId` y el token en memoria se propagan automáticamente a `useGitStore.setConnection()`.
2. **Validación en servidor (`services/git/workspace-resolver.ts` -> `authenticateRequest`):**
   - Exige cabecera `Authorization: Bearer <token>`.
   - Valida el token con `verifyJwt()` (`lib/auth-utils.ts`):
     - Algoritmo obligatorio en cabecera: `HS256`.
     - Firma verificada con `timingSafeEqual` sobre HMAC-SHA256.
     - Exige claim `exp` numérico finito y vigente (`exp > now`).
     - Exige `payload.sub` compatible con `SAFE_ID_REGEX` (`^[a-zA-Z0-9_-]{1,64}$`).
3. **Configuración de `JWT_SECRET` (Limitación conocida en `5ccbc06`):**
   - En `lib/auth-utils.ts`, si `process.env.JWT_SECRET` falta o está vacío, `getJwtSecret()` genera un secreto efímero en `globalThis`. Ante reinicios o múltiples instancias esto invalida sesiones — define un `JWT_SECRET` fuerte en producción.

---

## 2. Autorización por Roles (RBAC) y Multi-Tenancy

La resolución de rutas en `app/api/git/route.ts` invoca `resolveAuthorizedWorkspacePath(userId, workspaceId, requiredRole)`:

| Operación | Rol Mínimo Exigido | Observación |
| :--- | :--- | :--- |
| `GET /api/git` | `viewer` | Lectura de estado, ramas, log y remotes. |
| `POST /api/git` (`action: "diff"`) | `viewer` | Lectura de diff de archivo. |
| `POST /api/git` (`init`, `stage`, `stageAll`, `unstage`, `unstageAll`, `commit`, `createBranch`, `checkout`) | `editor` | Toda mutación en el índice, working tree o ramas requiere `editor` o `owner`. |

### Orden de resolución del workspace (`resolveAuthorizedWorkspacePath`)
1. **Cloud Workspace Manager (FASE 1.6):**
   - Verifica `WorkspaceManager.getPhysicalRoot(userId, workspaceId, requiredRole)` frente a metadatos y tombstones.
   - Recorre cada segmento verificando `lstatSync` (prohíbe symlinks y no-directorios) y confirma confinamiento post-`realpathSync` dentro de `manager.rootDir`.
2. **Respaldo legado (FASE 1.5):**
   - Se activa **únicamente** cuando `WorkspaceManager` lanza `WorkspaceNotFoundError` (`WorkspaceAccessDeniedError` y `WorkspaceCorruptedError` abortan de inmediato sin fallback).
   - Resuelve `WORKSPACES_ROOT/<userId>/<workspaceId>` con las mismas comprobaciones de `lstatSync` y `realpathSync`.

> **Nota:** Dado que un Cloud Workspace eliminado (`status === 'deleted'`) también lanza `WorkspaceNotFoundError`, la Fase 2 contempla endurecimiento específico para impedir cualquier caída a un directorio legado homónimo tras el borrado.

---

## 3. Rate Limiting

- Aplicado al inicio de `GET /api/git` y `POST /api/git` en `app/api/git/route.ts` vía `checkRateLimit(\`git:${userId}\`, 300, 60_000)`:
  - Límite: **300 solicitudes por usuario cada 60 segundos**.
  - Al superarlo, devuelve **HTTP `429`** (`Too many Git requests. Please wait a moment.`).
  - **Limitación actual (`lib/rate-limit.ts`):** Utiliza un `Map` en memoria de proceso único (no compartido entre varias instancias serverless/contenedores).

---

## 4. Endurecimiento de Ejecución y Sistema de Archivos (`NodeGitAdapter`)

- **Sin invocación de shell:** todos los comandos utilizan `execFile('git', ...)` con array de argumentos y `--` antes de rutas/ramas dinámicas.
- **Entorno aislado (`buildGitEnv`):**
  - `GIT_TERMINAL_PROMPT=0` (evita bloqueos interactivos por credenciales).
  - `GIT_CONFIG_NOSYSTEM=1` (ignora la configuración global del sistema).
  - `GIT_CEILING_DIRECTORIES=path.dirname(this.rootDir)` (impide que Git suba hacia un repositorio padre fuera del workspace).
- **Límites de ejecución:** timeout de `10.000 ms` y `maxBuffer` de `2 MiB`.
- **Validación estricta de rutas (`isSafeRepoPath` + `resolveContainedRepoPath`):**
  - Rechaza rutas vacías, absolutas (`/`), `..`, `\`, unidades Windows (`C:`), caracteres de control (`\x00-\x1f`, `\x7f`) y el segmento `.git`.
  - Recorre todos los segmentos en disco rechazando symlinks intermedios, symlinks fuera de la raíz real y broken symlinks. En `getFileDiff` también rechaza symlinks finales (`rejectLeafSymlink: true`).
- **Saneamiento de secretos y rutas (`sanitizeGitRemoteUrl`, `sanitizeGitErrorMessage`):**
  - Credenciales en URLs (`https://user:pass@...`, `ssh://user:pass@...`) se eliminan antes de devolver `remotes` o mensajes de error.
  - Rutas físicas del servidor (`workspacePath`, `WORKSPACES_ROOT`) se enmascaran como `<workspace>` y `<workspaces>`, y se eliminan los prefijos `Command failed: git...`.
