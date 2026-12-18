# Referencia de APIs — CODE IDE

> 🌐 **Idioma / Language:** [English](../en/api-reference.md) · [Português (BR)](../api-reference.md) · **Español**

Esta referencia resume todos los endpoints REST implementados en `app/api/`. Para el contrato detallado del módulo Git (`/api/git`), consulta [Referencia API Git](git/api.md).

---

## 1. Ejecución Remota de Código — `POST /api/execute`

Archivo: `app/api/execute/route.ts`

Ejecuta fragmentos de código en 20 lenguajes definidos en `lib/languages.ts` utilizando Piston (`PISTON_API_URL`, por defecto `https://emkc.org/api/v2/piston`).

**Body (JSON):**
```json
{
  "language": "python",
  "code": "print('Hello, student!')",
  "stdin": ""
}
```

**IDs soportados en `language`:**
`python`, `javascript`, `typescript`, `c`, `cpp`, `java`, `csharp`, `rust`, `go`, `ruby`, `swift`, `kotlin`, `dart`, `perl`, `scala`, `julia`, `php`, `bash`, `sql`, `verilog`.

**Respuestas:**
- `200 OK`: `{ stdout, stderr, exitCode, language, version, executionTimeMs }`
- `400 Bad Request`: Campos obligatorios ausentes o lenguaje no soportado.
- `502 Bad Gateway`: Error devuelto por el servicio Piston remoto.
- `500 Internal Server Error`: Error inesperado de red o servidor.

---

## 2. Compartición de Fragmentos — `/api/share`

Archivos: `app/api/share/route.ts`, `app/api/share/[id]/route.ts`, `lib/share-store.ts`

Almacena fragmentos con expiración de **7 días** (`604800` segundos) en Upstash Redis (si `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` están configurados) o en un `Map` en memoria como respaldo local.

- **`POST /api/share`**
  - Body: `{ "language": "typescript", "code": "...", "title": "opcional" }`
  - `200 OK`: `{ "id": "<8-chars>", "url": "<APP_URL|origin>/?share=<id>", "expiresAt": "<ISO>" }`
- **`GET /api/share/[id]`**
  - `200 OK`: `{ id, title, language, code, createdAt, expiresAt }`
  - `404 Not Found`: Fragmento no encontrado o expirado.
- **`DELETE /api/share/[id]`**
  - `200 OK`: `{ deleted: true, id }` (o `404` si no existe).

---

## 3. Registro y Token JWT — `POST /api/auth/register`

Archivo: `app/api/auth/register/route.ts`

- Limitado por tasa por IP (`10` solicitudes / `60s`).
- Valida correo electrónico y contraseña mínima de **8 caracteres**.
- Comprueba filtraciones de contraseñas mediante `isPasswordPwned` (Have I Been Pwned k-anonymity).
- Devuelve `201 Created` con `{ token, user }` (JWT firmado con `JWT_SECRET`).

---

## 4. Asistente de IA — `/api/ai/chat` y `/api/ai/agent`

Archivos: `app/api/ai/chat/route.ts`, `app/api/ai/agent/route.ts`

Ambos requieren `GEMINI_API_KEY` en el servidor (devuelven `500` si falta) y aceptan los modelos permitidos: `gemini-4-hydrogen` (predeterminado), `gemini-4-neon`, `gemini-4-carbon` y `gemini-3.5-flash-lite`.

- **`POST /api/ai/chat`**
  - Body: `{ prompt, model?, mode?, context?, activeFilePath?, requestCodeEdit? }`
  - Cuando `requestCodeEdit: true` con `activeFilePath`, devuelve JSON estructurado con `proposedEdit: { filePath, content }` compatible con **Inline Diff**.
- **`POST /api/ai/agent`**
  - Body: `{ contents, model?, mode?, permissions?, workspaceFiles?, activeFilePath? }`
  - Expone declaraciones de herramientas según `permissions`:
    - `readFiles !== false`: `readFile`, `searchWorkspace`, `validateJson`
    - `editFiles !== false`: `proposeDiff`
  - Devuelve `{ status: 'tool_calls' | 'final', text, functionCalls, modelContent, usage }`.

---

## 5. Cloud Workspaces — `/api/workspaces/*`

Archivos en `app/api/workspaces/` (todas las rutas requieren `Authorization: Bearer <token>` validado mediante `authenticateRequest`):

| Ruta | Métodos | Propósito |
| --- | --- | --- |
| `/api/workspaces` | `GET`, `POST` | Listar workspaces (`300 req/60s`) y crear workspace (`100 req/60s`) |
| `/api/workspaces/[id]` | `GET`, `PATCH`, `DELETE` | Consultar metadados, actualizar/archivar y eliminar workspace (con confirmación de nombre) |
| `/api/workspaces/[id]/files` | `GET`, `PUT`, `POST`, `DELETE` | Leer/listar, guardar con OCC (`expectedRevision`) / lock token, renombrar y eliminar archivos |
| `/api/workspaces/[id]/collaborators` | `GET`, `POST`, `DELETE` | Listar, añadir/actualizar rol (`editor`/`viewer`) y eliminar colaboradores (`owner`) |
| `/api/workspaces/[id]/locks` | `GET`, `POST`, `DELETE` | Consultar, adquirir/renovar y liberar bloqueos explícitos de archivo |
| `/api/workspaces/[id]/presence` | `GET`, `POST` | Consultar usuarios activos y enviar heartbeats de presencia |
| `/api/workspaces/[id]/snapshots` | `GET`, `POST` | Listar y crear snapshots del workspace |
| `/api/workspaces/[id]/snapshots/[snapshotId]/restore` | `POST` | Restaurar un snapshot |
| `/api/workspaces/[id]/audit` | `GET` | Consultar registro de auditoría JSONL append-only y diagnósticos (`owner`) |

---

## 6. Control de Versiones Git — `/api/git`

Documentado íntegramente en [Referencia API Git](git/api.md).
