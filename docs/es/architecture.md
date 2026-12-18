# Arquitectura del Proyecto — CODE IDE

> 🌐 **Idioma / Language:** [English](../en/architecture.md) · [Português (BR)](../architecture.md) · **Español**

**CODE IDE** está construido con **Next.js 15 (App Router)**, **React 19**, **TypeScript 5.9**, **Tailwind CSS 4** y **Zustand 5**, combinando ejecución en el navegador (IndexedDB + WebContainers) con servicios backend mediante API Routes (`/api/*`).

![CODE IDE Project Structure](../../public/assets/project-structure.jpg)

---

## 1. Capas Principales

### A) Interfaz y Sistema Modular de Docking (`components/`, `core/docking/`, `features/`)
- **`components/layout/` y `components/menus/`:** Estructura visual del IDE (Barra de Menú, Barra de Actividades, Barras Laterales Primaria/Secundaria, Área de Editor, Panel Inferior y Barra de Estado).
- **`core/docking/` (`DockRegionHost.tsx`, `ModuleRenderer.tsx`):** Motor que renderiza dinámicamente cada `DockModuleId` en la región asignada y conserva el estado al mover paneles (`Move To`).
- **`features/` (16 módulos funcionales):**
  - `editor/` — Monaco Editor (`@monaco-editor/react`), pestañas, Split View e Inline Diff (`Keep` / `Undo`).
  - `explorer/` — Árbol de archivos local o sincronizado con Cloud Workspace.
  - `source-control/` — Panel Git conectado a `useGitStore`.
  - `terminal/` — Terminal interactivo con `@xterm/xterm` y `@xterm/addon-fit`.
  - `preview/` y `ports/` — Vista previa en vivo y puertos expuestos por WebContainer.
  - `debugger/` — Panel de depuración, breakpoints y Debug Console.
  - `ai-assistant/`, `prompt-engineering/`, `model-manager/` — Chat/Agent con Gemini, Prompt Studio y conectores locales/nube.
  - `project-manager/`, `search/`, `problems/`, `output/`, `extensions/`, `settings/`.

### B) Gestión de Estado (`stores/`)
La aplicación utiliza **9 stores Zustand**:

| Store | Responsabilidad |
| --- | --- |
| `editor.store.ts` | Pestañas abiertas, archivo activo, Split View, buffers y diffs inline pendientes |
| `filesystem.store.ts` | Árbol de archivos local (IndexedDB + File System Access) y proyecto inicial |
| `git.store.ts` | Conexión y estado del repositorio Git sincronizado con `/api/git` |
| `workspace.store.ts` | Listado, creación, apertura, bloqueos, presencia, snapshots y auditoría de Cloud Workspaces |
| `layout.store.ts` | Posiciones de módulos en regiones de docking, visibilidad de paneles y tema activo |
| `terminal.store.ts` | Sesiones de terminal, diagnósticos, logs de salida y flujos de E/S del runtime |
| `ai.store.ts` | Historial de conversación, modo (`ASK`/`AGENT`), selección de modelo, endpoints locales y tokens |
| `prompt.store.ts` | Biblioteca versionada y playground de Prompt Engineering |
| `settings.store.ts` | Preferencias del editor, tema (`Dark Modern`, `Light Modern`, `High Contrast`) y `agentPermissions` |

### C) Motores de Dominio (`services/` y `core/agent/`)
- **`services/storage/indexeddb.ts` y `services/filesystem/`:** Persistencia en cliente con `idb`, generación de plantilla inicial (`starter-project.ts`) e importación de carpetas locales (`local-fs.ts`).
- **`services/runtime/` y `services/webcontainer/`:** `RuntimeManager`, `ProcessManager`, `RuntimeEvents` y `WebContainerAdapter` (`@webcontainer/api`) para ejecutar Node.js en el navegador.
- **`services/debugger/`:** `DebuggerManager` y `BreakpointManager`.
- **`services/workspace/`:** Motor multi-tenant en servidor (`WorkspaceManager`, `WorkspaceStorage` con `LocalFileSystemStorageProvider`, `WorkspaceLifecycle` con tombstone anti-resurrección, `WorkspaceAudit` en JSONL append-only y `workspace-client.ts`).
- **`services/git/`:** `GitManager`, `NodeGitAdapter`, `workspace-resolver.ts` y `git-client.ts` (detallados en [Visión General de Git](git/overview.md)).
- **`core/agent/`:** Herramientas verificadas por permisos en cliente (`readFile`, `searchWorkspace`, `validateJson`, `proposeDiff`).

---

## 2. Seguridad y Cabeceras de Aislamiento

En `next.config.ts`:
- **`Cross-Origin-Opener-Policy: same-origin`** y **`Cross-Origin-Embedder-Policy: credentialless`** habilitan `SharedArrayBuffer` requerido por `@webcontainer/api`.
- **`output: 'standalone'`** genera builds portables para servidores Node.js y contenedores.
- **`lib/auth-utils.ts` y `lib/rate-limit.ts`:** Firma/verificación JWT HS256, comprobación de contraseñas filtradas con Have I Been Pwned y limitación de tasa en memoria por ventana deslizante.

---

## 3. PWA y Uso Offline

- **`app/manifest.ts`**, **`public/sw.js`**, **`hooks/use-pwa.ts`** y los iconos en `public/` permiten instalar el IDE en escritorio y dispositivos móviles.

---

## 4. Suite de Pruebas (`tests/` y `e2e/`)

- **Vitest (`npm test`):** 19 archivos de pruebas que cubren stores (`editor`, `filesystem`, `git`, `docking`), motores (`runtime.manager`, `debugger.manager`, `webcontainer.tree`, `agent.tools`), seguridad e integración (`git.*`, `workspace.*`, `integration`).
- **Playwright (`npm run test:e2e`):** Pruebas end-to-end en navegador en `e2e/code-ide.spec.ts` configuradas mediante `playwright.config.ts`.
