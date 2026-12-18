# Educator & Mentor Guide — CODE IDE

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../educator-guide.md) · [Español](../es/educator-guide.md)

This guide helps instructors, bootcamp mentors, teaching assistants, and lab coordinators use **CODE IDE** effectively with students and study groups.

---

## 1. Classroom Workflows

### A) Zero-Setup Labs
In computer labs where students lack admin privileges to install compilers (GCC, JDK, Python, Rust, Node.js):

- **Algorithms & Data Structures (C, C++, Python, Java, Go, Rust, SQLite3):** Students write code in Monaco Editor and execute it directly via `/api/execute` (Piston API).
- **Web Development (HTML/CSS/JS, React, TypeScript):** Students edit files persisted in `IndexedDB` and view live output in **Live Preview** or **WebContainers**.

### B) Distributing Exercises via Share Links (`/api/share`)
1. Author a starter exercise in the editor.
2. Create a share link (`/?share=<id>`).
3. Post the URL in your LMS, syllabus, or classroom chat.

> **Important Limitation:** Shared snippets expire after **7 days**. For persistence across server restarts in production, configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Without Upstash Redis, links are stored only in an in-memory `Map`.

### C) Team Projects with Cloud Workspaces (`/api/workspaces`)
For supervised group work backed by server-side access control, **Cloud Workspaces** (`services/workspace/`) provides:

- **Role-Based Access Control (RBAC):**
  - `owner`: full administration, rename, archive, delete/restore, collaborator management, and audit log reads.
  - `editor`: create/edit/rename/delete files, acquire file locks, and create snapshots.
  - `viewer`: read-only access (ideal for grading, peer review, or observation).
- **Snapshots & Audit Trail:**
  - Create and restore workspace snapshots (`/api/workspaces/[id]/snapshots`).
  - Append-only JSONL audit trail (`/api/workspaces/[id]/audit`), readable by the `owner` even after workspace deletion (protected by tombstone anti-resurrection checks).
- **Concurrency Safety:**
  - SHA-256 `expectedRevision` Optimistic Concurrency Control (`409 Conflict`).
  - TTL-based explicit file locks (`/api/workspaces/[id]/locks`, returning `423 Locked`).
  - Heartbeat presence tracking (`/api/workspaces/[id]/presence`).

---

## 2. Default Cloud Workspace Quotas

Configured in `services/workspace/WorkspaceTypes.ts` and `WorkspaceManager.ts`:

- **Workspace Storage:** `50 MB` (`52_428_800` bytes)
- **Max File Count:** `500` files
- **Max File Size:** `5 MB` (`5_242_880` bytes)
- **Snapshots per Workspace:** up to `20` snapshots / `100 MB` (`104_857_600` bytes)

---

## 3. Self-Hosting for Schools & Universities

If your institution hosts its own CODE IDE instance:

### Key Environment Variables (`.env.example`)
- `APP_URL`: Public URL of the deployment (used when generating share links).
- `JWT_SECRET`: Secret key used to sign and verify JWT tokens (`/api/auth/register`, `/api/workspaces/*`, `/api/git`).
- `WORKSPACES_ROOT`: Persistent server directory used by `LocalFileSystemStorageProvider` for Cloud Workspaces.
- `GEMINI_API_KEY`: Optional server key enabling `/api/ai/chat` and `/api/ai/agent` (if omitted, only those AI endpoints return `500`; all editing, preview, and execution features remain available).
- `PISTON_API_URL`: Optional — defaults to `https://emkc.org/api/v2/piston`. Large classes can point this at a self-hosted Piston instance.
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`: Optional — recommended for durable `/api/share` links.

### Known Operational Caveats
1. **Persistent Disk vs. Ephemeral Serverless:** `LocalFileSystemStorageProvider` requires persistent disk attached to a single Node.js instance (VM or container with persistent volume). Stateless serverless environments will lose local disk state across restarts.
2. **Single-Instance Concurrency:** The storage write mutex, in-memory file locks (`Map`), presence (`Map`), and rate limits (`lib/rate-limit.ts`) operate **within one Node.js process**. Real-time CRDT/WebSocket character-by-character editing is not implemented in this version.
3. **User Registration (`/api/auth/register`):** Checks password exposure via Have I Been Pwned (`isPasswordPwned`), enforces minimum 8-character passwords, and issues JWTs without a built-in external user database by default.

---

## 4. Educational License

CODE IDE is open-source under the [MIT License](../../LICENSE), free for schools, universities, bootcamps, and academic research.
