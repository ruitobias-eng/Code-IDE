# CODE IDE

![Next.js](https://img.shields.io/badge/Next.js-15.4-000000?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19.2-149ECA?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?style=flat-square&logo=tailwindcss)
![Monaco Editor](https://img.shields.io/badge/Monaco_Editor-Integrated-007ACC?style=flat-square)
![WebContainers](https://img.shields.io/badge/WebContainers-Integrated-1389FD?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=flat-square)

> 🌐 **Idioma / Language:** [English](README.md) · [Português (BR)](README.pt-BR.md) · **Español**

**CODE IDE** es un Entorno de Desarrollo Integrado (IDE) de código abierto basado en el navegador, construido con Next.js, Monaco Editor, WebContainers y asistencia de IA. Diseñado para ofrecer velocidad, modularidad y accesibilidad, lleva una experiencia de programación de escritorio directamente al navegador — instalable como **Progressive Web App (PWA)**.

![CODE IDE Workspace](public/assets/code-ide-preview.jpg)

---

## Características Principales

### Workspace Modular y Sistema de Docking
- **Diseño Completo de IDE:** Barra de Menú, Barra de Actividades, Barras Laterales Primaria y Secundaria, Área de Editor, Panel Inferior y Barra de Estado.
- **Docking Drag & Drop (`Move To`):** Mueve cualquier módulo entre las barras laterales y el panel inferior sin perder el estado.
- **Temas:** `Dark Modern`, `Light Modern` y `High Contrast`.

### Monaco Editor y Ejecución Multilenguaje
- **Motor de VS Code (`@monaco-editor/react`):** Resaltado de sintaxis, IntelliSense, minimapa, vista dividida (*Split View*), breadcrumbs e **Inline Diff (`Keep` / `Undo`)**.
- **Runtime en el Navegador (WebContainers):** Ejecuta proyectos Node.js, JavaScript y TypeScript directamente en el navegador con `@xterm/xterm` y vista previa de puertos en vivo.
- **Compilador Remoto Multilenguaje (`/api/execute`):** Ejecuta **20+ lenguajes** (Python, C, C++, Java, C#, Rust, Go, Ruby, Swift, Kotlin, Dart, Perl, Scala, Julia, PHP, Bash, SQL, Verilog, etc.) mediante Piston API desde la barra del editor.
- **Live Preview:** Vista previa responsiva en `iframe` para HTML/CSS/JS y servidores WebContainer.

### Asistente de IA y Prompt Studio
- **IA Multimodelo:** Integración server-side con **Google Gemini** (`@google/genai`), además de conectores locales para **Ollama** y **LM Studio**.
- **Tool Calling Agéntico (`/api/ai/agent`):** Lectura de archivos consciente del contexto, búsqueda en el workspace, validación JSON y propuestas de Inline Diff con control granular de permisos.
- **Prompt Engineering Studio:** Biblioteca versionada de prompts, playground y exportación a `Markdown`, `JSON`, `TypeScript` o `cURL`.

### Compartición de Enlaces y Seguridad
- **Compartición Instantánea (`/api/share`):** Genera enlaces compartibles para cualquier fragmento de código usando Upstash Redis (con respaldo en memoria para desarrollo local).
- **Autenticación y Rate Limiting (`/api/auth/register`):** Firma JWT, verificación de contraseñas filtradas con Have I Been Pwned y limitación de tasa por ventana deslizante.

### Cloud Workspaces y Colaboración (`/api/workspaces`)
- **Motor Multi-Tenant (`services/workspace/`):** Aprovisionamiento en servidor, ciclo de vida, RBAC (`owner` = administrar/renombrar/eliminar/restaurar/colaboradores/auditoría; `editor` = edición de archivos/locks/snapshots; `viewer` = solo lectura), cuotas de almacenamiento/archivos/snapshots, eliminación idempotente en dos pasos con tombstone y registro de auditoría JSONL append-only.
- **Contrato Independiente de Almacenamiento (`IWorkspaceStorageProvider`):** Contratos de `read`, `write`, `rename`, `delete`, `list`, `stat`, `calculateUsage` y versionado de snapshots. Incluye `LocalFileSystemStorageProvider` (mutex asíncrono en proceso, escritura atómica + `renameSync` y confinamiento post-`realpathSync` frente a symlinks/traversal bajo `WORKSPACES_ROOT`).
- **Concurrencia y Colaboración:** Optimistic Concurrency Control basado en SHA-256 (`expectedRevision`), bloqueos explícitos con TTL (`/api/workspaces/[id]/locks`) y presencia por heartbeat (`/api/workspaces/[id]/presence`).
- **Documentación del Motor Git:** Consulta [docs/es/git/overview.md](docs/es/git/overview.md) para la arquitectura auditada, operaciones implementadas, contratos `/api/git`, autenticación/RBAC y catálogo de errores.

---

## Estructura del Proyecto

![CODE IDE Project Structure](public/assets/project-structure.jpg)

---

## Documentación (Estudiantes, Docentes y Contribuidores)

CODE IDE es gratuito y de código abierto para estudiantes, docentes, grupos de estudio y autodidactas:

- **[Índice de Documentación](docs/es/README.md):** Centro completo de guías y referencias técnicas.
- **[Guía del Estudiante](docs/es/student-guide.md):** Programación sin instalación en el navegador, Monaco Editor, 20+ lenguajes, WebContainers, compartir fragmentos (`/?share=...`), Git básico y aprendizaje responsable con IA.
- **[Guía para Docentes y Mentores](docs/es/educator-guide.md):** Flujos de aula, distribución de ejercicios, RBAC/cuotas en Cloud Workspaces, requisitos de despliegue y limitaciones operativas.
- **[Arquitectura del Proyecto](docs/es/architecture.md):** Sistema de docking, 9 stores Zustand, servicios de dominio, cabeceras COOP/COEP, soporte PWA y suites de pruebas.
- **[Referencia de APIs](docs/es/api-reference.md):** Endpoints REST para `/api/execute`, `/api/share`, `/api/auth/register`, `/api/ai/*` y `/api/workspaces/*`.
- **[Documentación del Módulo Git](docs/es/git/overview.md):** Arquitectura Git auditada, matriz de operaciones, RBAC/seguridad, errores y contratos `/api/git`.

---

## Inicio Rápido

### 1. Clonar e Instalar
```bash
git clone https://github.com/ruitobias-eng/Code-IDE.git
cd Code-IDE
npm install
```

### 2. Configurar Variables de Entorno
Copia `.env.example` a `.env.local` y completa solo las claves que necesites (únicamente `GEMINI_API_KEY` es obligatoria para funciones de IA en servidor; la ejecución remota y la compartición local funcionan directamente):
```bash
cp .env.example .env.local
```

### 3. Ejecutar Localmente
```bash
npm run dev
```
Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

### 4. Ejecutar Pruebas
```bash
npm test          # Pruebas unitarias y de integración (Vitest)
npm run test:e2e  # Pruebas end-to-end (Playwright)
```

---

## Contribuir

¡Las contribuciones son bienvenidas — incluidos los primeros Pull Requests de estudiantes! Consulta [CONTRIBUTING.es.md](CONTRIBUTING.es.md) para ver los detalles de configuración y buenas prácticas:

1. Haz un fork del repositorio y crea una rama (`git checkout -b feat/tu-mejora`).
2. Realiza commits con mensajes claros.
3. Ejecuta `npm test`, `npm run lint` y `npm run build` para verificar que todo pasa.
4. Abre un Pull Request describiendo tus cambios.

---

## Licencia

Este proyecto es de código abierto y gratuito para estudiantes, docentes y desarrolladores bajo la [Licencia MIT](LICENSE).
