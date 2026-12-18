# API Reference — CODE IDE

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../api-reference.md) · [Español](../es/api-reference.md)

This reference summarizes the REST endpoints implemented in `app/api/`. For detailed `/api/git` contracts, see [Git API Reference](git/api.md).

---

## 1. Remote Code Execution — `POST /api/execute`

Source: `app/api/execute/route.ts`

Runs code snippets across 20 languages defined in `lib/languages.ts` using Piston (`PISTON_API_URL`, defaulting to `https://emkc.org/api/v2/piston`).

**Request Body (JSON):**
```json
{
  "language": "python",
  "code": "print('Hello, student!')",
  "stdin": ""
}
```

**Supported `language` IDs:**
`python`, `javascript`, `typescript`, `c`, `cpp`, `java`, `csharp`, `rust`, `go`, `ruby`, `swift`, `kotlin`, `dart`, `perl`, `scala`, `julia`, `php`, `bash`, `sql`, `verilog`.

**Responses:**
- `200 OK`: `{ stdout, stderr, exitCode, language, version, executionTimeMs }`
- `400 Bad Request`: Missing required fields or unsupported language.
- `502 Bad Gateway`: Upstream Piston compiler error.
- `500 Internal Server Error`: Unexpected network or server failure.

---

## 2. Code Sharing — `/api/share`

Source: `app/api/share/route.ts`, `app/api/share/[id]/route.ts`, `lib/share-store.ts`

Stores snippets with a **7-day** TTL (`604800` seconds) in Upstash Redis (when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set) or an in-memory `Map` fallback.

- **`POST /api/share`**
  - Body: `{ "language": "typescript", "code": "...", "title": "optional" }`
  - `200 OK`: `{ "id": "<8-chars>", "url": "<APP_URL|origin>/?share=<id>", "expiresAt": "<ISO>" }`
- **`GET /api/share/[id]`**
  - `200 OK`: `{ id, title, language, code, createdAt, expiresAt }`
  - `404 Not Found`: Snippet not found or expired.
- **`DELETE /api/share/[id]`**
  - `200 OK`: `{ deleted: true, id }` (or `404` if missing).

---

## 3. Registration & JWT — `POST /api/auth/register`

Source: `app/api/auth/register/route.ts`

- Rate-limited by IP (`10` requests / `60s`).
- Validates email and password (minimum **8 characters**).
- Checks password breaches via `isPasswordPwned` (Have I Been Pwned k-anonymity).
- Returns `201 Created` with `{ token, user }` (JWT signed with `JWT_SECRET`).

---

## 4. AI Assistant — `/api/ai/chat` & `/api/ai/agent`

Source: `app/api/ai/chat/route.ts`, `app/api/ai/agent/route.ts`

Both require server-side `GEMINI_API_KEY` (returning `500` if unconfigured) and allow: `gemini-4-hydrogen` (default), `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`.

- **`POST /api/ai/chat`**
  - Body: `{ prompt, model?, mode?, context?, activeFilePath?, requestCodeEdit? }`
  - When `requestCodeEdit: true` with `activeFilePath`, returns structured JSON with `proposedEdit: { filePath, content }` for **Inline Diff**.
- **`POST /api/ai/agent`**
  - Body: `{ contents, model?, mode?, permissions?, workspaceFiles?, activeFilePath? }`
  - Exposes function declarations based on `permissions`:
    - `readFiles !== false`: `readFile`, `searchWorkspace`, `validateJson`
    - `editFiles !== false`: `proposeDiff`
  - Returns `{ status: 'tool_calls' | 'final', text, functionCalls, modelContent, usage }`.

---

## 5. Cloud Workspaces — `/api/workspaces/*`

Source: `app/api/workspaces/` (all routes require `Authorization: Bearer <token>` verified via `authenticateRequest`):

| Route | Methods | Purpose |
| --- | --- | --- |
| `/api/workspaces` | `GET`, `POST` | List workspaces (`300 req/60s`) and create workspace (`100 req/60s`) |
| `/api/workspaces/[id]` | `GET`, `PATCH`, `DELETE` | Fetch metadata, update/archive, and delete workspace (with name confirmation) |
| `/api/workspaces/[id]/files` | `GET`, `PUT`, `POST`, `DELETE` | Read/list, write with OCC (`expectedRevision`) / lock token, rename, and delete files |
| `/api/workspaces/[id]/collaborators` | `GET`, `POST`, `DELETE` | List, add/update role (`editor`/`viewer`), and remove collaborators (`owner`) |
| `/api/workspaces/[id]/locks` | `GET`, `POST`, `DELETE` | Inspect, acquire/renew, and release explicit file locks |
| `/api/workspaces/[id]/presence` | `GET`, `POST` | Inspect active users and send presence heartbeats |
| `/api/workspaces/[id]/snapshots` | `GET`, `POST` | List and create workspace snapshots |
| `/api/workspaces/[id]/snapshots/[snapshotId]/restore` | `POST` | Restore a snapshot |
| `/api/workspaces/[id]/audit` | `GET` | Read append-only JSONL audit log and diagnostics (`owner`) |

---

## 6. Git Version Control — `/api/git`

Fully documented in [Git API Reference](git/api.md).
