# Catálogo de Errores — Módulo Git

> 🌐 **Idioma / Language:** [English](../../en/git/errors.md) · [Português (BR)](../../git/errors.md) · **Español**

Tabla consolidada con los errores reales emitidos por `app/api/git/route.ts`, `services/git/workspace-resolver.ts`, `services/git/GitManager.ts`, `services/git/NodeGitAdapter.ts` y `stores/git.store.ts`.

---

## 1. Errores de Autenticación, Autorización y Rate Limit

| HTTP | Mensaje Real Mostrado (tras saneamiento) | Causa Raíz | Acción Recomendada |
| :--- | :--- | :--- | :--- |
| `401` | `Authentication required.` | Cabecera `Authorization` ausente, sin prefijo `Bearer ` o token vacío. | Proporcionar un JWT válido en memoria en la conexión Git / Cloud Workspace. |
| `401` | `Invalid or expired authentication token.` | JWT malformado, algoritmo distinto de `HS256`, firma inválida, `exp` ausente/expirado o `sub` fuera de `^[a-zA-Z0-9_-]{1,64}$`. | Renovar el token de sesión (o asegurar `JWT_SECRET` coherente entre procesos del servidor). |
| `401` | `Invalid user identity.` | `userId` vacío o inválido al resolver el workspace. | Reautenticar con un token que incluya un `sub` válido. |
| `403` | `Access denied for this workspace.` | El usuario no pertenece al workspace o tiene rol `viewer` intentando una acción `editor`. | Solicitar permiso `editor`/`owner` o limitarse a `GET /api/git` y `diff`. |
| `403` | `Forbidden workspace path.` | El directorio del workspace (o padre) es symlink o escapa de `rootDir` / `WORKSPACES_ROOT`. | Corregir la estructura de directorios en el servidor (eliminar symlinks inválidos). |
| `403` | `Symlinks pointing outside or through directories are forbidden.` | La ruta atraviesa un symlink intermedio o alcanza un symlink final bloqueado (`rejectLeafSymlink`). | Usar archivos regulares dentro del repositorio sin symlinks. |
| `403` | `Broken or unresolved symlink is forbidden.` | Symlink roto encontrado en `resolveContainedRepoPath`. | Eliminar o reparar el symlink roto dentro del workspace. |
| `403` | `Forbidden path outside workspace.` | La ruta o el destino de un symlink apunta fuera de la raíz canónica del repositorio. | Asegurar que todas las rutas permanezcan dentro del workspace. |
| `429` | `Too many Git requests. Please wait a moment.` | Más de `300` solicitudes por usuario en una ventana de `60s` (`git:${userId}`). | Esperar a que reinicie la ventana y reducir llamadas repetidas de actualización. |

---

## 2. Errores de Validación y Estado del Repositorio

| HTTP / Capa | Mensaje Real Mostrado | Causa Raíz | Acción Recomendada |
| :--- | :--- | :--- | :--- |
| `400` | `Invalid workspaceId.` | `workspaceId` ausente o fuera de `^[a-zA-Z0-9_-]{1,64}$`. | Enviar un `workspaceId` alfanumérico válido (`_`, `-`). |
| `400` | `Invalid JSON request body.` / `Request body must be a JSON object.` | Cuerpo de `POST /api/git` inválido o no es objeto JSON. | Enviar objeto JSON válido con `Content-Type: application/json`. |
| `400` | `Workspace is not a Git repository.` | Acción distinta de `init` cuando `isRepository()` es `false` (o `.git` pertenece a una carpeta superior). | Ejecutar `POST /api/git` con `action: "init"` antes de otras operaciones. |
| `400` | `Invalid path` | `path` ausente, absoluto, con `..`, `\`, unidad Windows, carácter de control o segmento `.git`. | Enviar una ruta relativa POSIX válida dentro del repositorio. |
| `400` | `Invalid repository path: "<path>"` | Ruta rechazada por `isSafeRepoPath` en `resolveContainedRepoPath` o `GitManager`. | Normalizar a una ruta relativa segura sin `..` ni `.git`. |
| `400` | `Commit message is required` / `Commit message cannot be empty.` | `message` ausente o compuesta solo por espacios. | Ingresar un mensaje de `commit` no vacío. |
| `400` | `Commit message is invalid or exceeds maximum length.` | `message` contiene `\0` o supera los `4.000` caracteres. | Eliminar caracteres nulos y acortar el mensaje a máximo `4.000` caracteres. |
| `400` | `Invalid branch name` / `Invalid branch name: "<branch>"` | Nombre rechazado por `isSafeBranchName` (ej.: `..`, `.lock`, `-`, espacios, `@{`, `//`, `> 128` chars). | Usar un nombre de `branch` válido según Git (ej.: `feat/mi-rama`). |
| `400` | `Unsupported Git action` | La `action` de `POST /api/git` no es compatible. | Usar solo `init`, `stage`, `stageAll`, `unstage`, `unstageAll`, `diff`, `commit`, `createBranch`, `checkout`. |
| `404` | `Workspace not found.` / `Workspace storage directory not found.` | Workspace inexistente o eliminado sin directorio legado equivalente. | Seleccionar un workspace existente o crear un nuevo Cloud Workspace. |
| `404` | `Branch "<branch>" does not exist.` | Intento de `checkout` hacia una rama inexistente en `refs/heads/`. | Crear la rama primero (`createBranch`) o elegir una existente. |
| `404` | `File not found in repository: "<path>"` | `action: "diff"` sobre un archivo ausente en disco, índice y `HEAD`. | Actualizar estado (`refresh`) y elegir un archivo válido. |
| `500` | `Workspace metadata integrity error.` | Metadatos `.json` / `.bak` corruptos o conflicto anti-resurrección. | Inspeccionar la integridad de metadatos y auditoría en el servidor. |
| `500` | `Git operation failed` / mensaje saneado de `git` | Error en el subproceso `git` (ej.: timeout de `10s`, commit sin cambios staged o falta `user.name`/`user.email`). | Revisar estado staged y configuración local del repositorio; rutas y tokens se enmascaran automáticamente. |
| Cliente (`GitManager`) | `Remote Git push is not supported in this browser environment.` / `Remote Git pull is not supported in this browser environment.` | Llamada directa a `GitManager.push()`/`pull()` mientras `supportsRemote` es `false`. | Operación aún marcada como **`Planificado / No implementado`** en este runtime. |
