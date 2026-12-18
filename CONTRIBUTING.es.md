# Cómo Contribuir a CODE IDE

> 🌐 **Idioma / Language:** [English](CONTRIBUTING.md) · [Português (BR)](CONTRIBUTING.pt-BR.md) · **Español**

¡Gracias por ayudar a mejorar **CODE IDE** para estudiantes, docentes y desarrolladores! Tanto si es tu primer Pull Request en software libre como si aportas mejoras de arquitectura, esta guía explica cómo está organizado el repositorio y cómo probar cambios localmente.

---

## 1. Prerrequisitos

- **Node.js** 20+ (compatible con Next.js 15 y React 19)
- **npm** (o `bun` — los archivos `package-lock.json` y `bun.lock` ya están incluidos)
- **Git** (opcional para funciones de cliente; necesario en el servidor si se usa el motor `/api/git`)

---

## 2. Configuración Local

```bash
git clone https://github.com/ruitobias-eng/Code-IDE.git
cd Code-IDE
npm install
cp .env.example .env.local
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

> **Nota para estudiantes:** No necesitas completar todas las variables de `.env.example` para empezar a programar.
> - Monaco Editor, el proyecto inicial en IndexedDB, WebContainers y la ejecución remota mediante Piston (`https://emkc.org/api/v2/piston`) funcionan sin claves adicionales.
> - Añade `GEMINI_API_KEY` en `.env.local` si deseas probar `/api/ai/chat` o `/api/ai/agent`.
> - Añade `JWT_SECRET` (y opcionalmente `WORKSPACES_ROOT`) si pruebas `/api/auth/register`, `/api/workspaces` o `/api/git`.

---

## 3. Mapa del Repositorio

| Directorio | Responsabilidad |
| --- | --- |
| `app/` | Entrada de Next.js App Router (`page.tsx`, `layout.tsx`, `manifest.ts`) y rutas API REST (`app/api/*`) |
| `features/` | 16 paneles modulares del IDE (`editor`, `explorer`, `source-control`, `terminal`, `ai-assistant`, `prompt-engineering`, `debugger`, `preview`, `project-manager`, `model-manager`, `problems`, `output`, `ports`, `search`, `settings`, `extensions`) |
| `components/` | Componentes compartidos (`common/`), estructura visual (`layout/`) y menús (`menus/`) |
| `core/` | Motor de docking (`core/docking/`) y herramientas del agente de IA (`core/agent/`) |
| `stores/` | 9 stores Zustand (`editor`, `filesystem`, `git`, `workspace`, `ai`, `layout`, `prompt`, `settings`, `terminal`) |
| `services/` | Motores de dominio (`workspace`, `git`, `runtime`, `webcontainer`, `debugger`, `filesystem`, `storage`) |
| `lib/` | Utilidades compartidas (`auth-utils.ts`, `rate-limit.ts`, `languages.ts`, `share-store.ts`, `utils.ts`) |
| `docs/` | Documentación técnica, para estudiantes, docentes, API y módulo Git (PT-BR, EN y ES) |
| `tests/` y `e2e/` | Pruebas unitarias/seguridad/integración (Vitest) y end-to-end (Playwright) |

---

## 4. Scripts y Controles de Calidad

Ejecuta antes de abrir un Pull Request:

```bash
npm run lint      # ESLint en todo el código (eslint .)
npm test          # Pruebas unitarias, seguridad e integración (vitest run)
npm run build     # Build de producción y verificación TypeScript (next build)
npm run test:e2e  # Pruebas en navegador con Playwright (playwright test)
```

---

## 5. Buenas Prácticas para Pull Requests

1. **Crea una rama enfocada** desde `main` (ej.: `feat/student-template`, `fix/editor-shortcut`, `docs/runtime-guide`).
2. **Mantén los cambios acotados:** No modifiques módulos sin relación y nunca subas secretos ni archivos `.env.local`.
3. **Actualiza pruebas y documentación si cambia el comportamiento:** Nunca documentes funciones no implementadas como si existieran.
4. **Verifica los checks:** Asegúrate de que `npm run lint`, `npm test` y `npm run build` pasen antes de pedir revisión.

---

## 6. Ideas para Primeras Contribuciones de Estudiantes

- Añadir nuevas pruebas unitarias en `tests/` o ampliar escenarios en `e2e/code-ide.spec.ts`
- Mejorar accesibilidad (`aria-*`, atajos de teclado, contraste del tema `High Contrast`)
- Enriquecer guías educativas en `docs/` (PT-BR, EN o ES)
- Reportar errores reproducibles con pasos claros, comportamiento esperado y detalles de consola
