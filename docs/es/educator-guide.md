# Guía para Docentes y Mentores — CODE IDE

> 🌐 **Idioma / Language:** [English](../en/educator-guide.md) · [Português (BR)](../educator-guide.md) · **Español**

Esta guía ayuda a docentes, mentores de bootcamps, ayudantes y coordinadores de laboratorio a utilizar **CODE IDE** con grupos de estudiantes de manera gratuita y transparente.

---

## 1. Escenarios de Uso en el Aula

### A) Laboratorios sin instalación (Zero Setup)
En aulas donde los estudiantes no tienen permisos administrativos para instalar compiladores (GCC, JDK, Python, Rust, Node.js):

- **Algoritmos y Estructuras de Datos (C, C++, Python, Java, Go, Rust, SQLite3):** Los alumnos escriben código en Monaco Editor y lo ejecutan directamente vía `/api/execute` (Piston API).
- **Desarrollo Web (HTML/CSS/JS, React, TypeScript):** Los alumnos editan archivos guardados en `IndexedDB` y ven el resultado en **Live Preview** o en **WebContainers**.

### B) Distribución de Ejercicios mediante Enlaces (`/api/share`)
1. Prepara el código base del ejercicio en el editor.
2. Genera un enlace compartible (`/?share=<id>`).
3. Publica la URL en tu aula virtual, plataforma educativa o chat de clase.

> **Limitación importante:** Los fragmentos compartidos caducan a los **7 días**. Para persistencia entre reinicios del servidor en producción, configura `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`. Sin Upstash Redis, los enlaces se almacenan solo en un `Map` en memoria.

### C) Proyectos en Equipo con Cloud Workspaces (`/api/workspaces`)
Para trabajos grupales supervisados con control de acceso en servidor, **Cloud Workspaces** (`services/workspace/`) ofrece:

- **Control de Acceso por Roles (RBAC):**
  - `owner`: administración completa, renombrar, archivar, eliminar/restaurar, gestionar colaboradores y leer logs de auditoría.
  - `editor`: crear/editar/renombrar/eliminar archivos, adquirir bloqueos y crear snapshots.
  - `viewer`: acceso de solo lectura (ideal para evaluación, revisión por pares u observación).
- **Snapshots y Auditoría:**
  - Creación y restauración de snapshots (`/api/workspaces/[id]/snapshots`).
  - Registro de auditoría append-only en JSONL (`/api/workspaces/[id]/audit`), legible por el `owner` incluso tras eliminar el workspace (protegido con tombstone anti-resurrección).
- **Seguridad ante sobrescrituras:**
  - Control de concurrencia optimista basado en SHA-256 (`expectedRevision`, devuelve `409 Conflict`).
  - Bloqueos explícitos con TTL (`/api/workspaces/[id]/locks`, devuelve `423 Locked`).
  - Presencia mediante heartbeat (`/api/workspaces/[id]/presence`).

---

## 2. Cuotas Predeterminadas de Cloud Workspaces

Definidas en `services/workspace/WorkspaceTypes.ts` y `WorkspaceManager.ts`:

- **Almacenamiento del workspace:** `50 MB` (`52_428_800` bytes)
- **Máximo de archivos:** `500` archivos
- **Tamaño máximo por archivo:** `5 MB` (`5_242_880` bytes)
- **Snapshots por workspace:** hasta `20` snapshots / `100 MB` (`104_857_600` bytes)

---

## 3. Autohospedaje para Escuelas y Universidades

Si tu institución despliega su propia instancia de CODE IDE:

### Variables de Entorno Principales (`.env.example`)
- `APP_URL`: URL pública de la instancia (usada al generar enlaces compartibles).
- `JWT_SECRET`: Secreto para firmar y verificar tokens JWT (`/api/auth/register`, `/api/workspaces/*`, `/api/git`).
- `WORKSPACES_ROOT`: Directorio persistente en disco usado por `LocalFileSystemStorageProvider` para los Cloud Workspaces.
- `GEMINI_API_KEY`: Clave opcional de servidor para habilitar `/api/ai/chat` y `/api/ai/agent` (si no se configura, solo esas rutas devuelven `500`; el resto del IDE sigue funcionando con normalidad).
- `PISTON_API_URL`: Opcional — por defecto `https://emkc.org/api/v2/piston`. Clases numerosas pueden apuntar a una instancia propia de Piston.
- `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`: Opcionales — recomendadas para enlaces `/api/share` durables.

### Limitaciones Operativas Conocidas
1. **Disco persistente vs. Serverless efímero:** `LocalFileSystemStorageProvider` requiere disco persistente en una única instancia Node.js. En entornos serverless sin almacenamiento compartido, los archivos en disco local se pierden al reiniciar.
2. **Concurrencia en proceso único:** El mutex de escritura, los bloqueos en memoria (`Map`), la presencia (`Map`) y el rate limiting (`lib/rate-limit.ts`) operan **dentro de un único proceso Node.js**. No hay edición simultánea carácter a carácter vía CRDT/WebSockets implementada en esta fase.
3. **Registro de usuarios (`/api/auth/register`):** Valida contraseñas filtradas mediante Have I Been Pwned (`isPasswordPwned`), exige un mínimo de 8 caracteres y emite JWT sin base de datos de usuarios integrada por defecto.

---

## 4. Licencia Educativa

CODE IDE es software libre bajo la [Licencia MIT](../../LICENSE), gratuito para escuelas, universidades, bootcamps e investigación académica.
