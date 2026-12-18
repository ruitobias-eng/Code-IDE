# Guía del Estudiante — CODE IDE

> 🌐 **Idioma / Language:** [English](../en/student-guide.md) · [Português (BR)](../student-guide.md) · **Español**

**CODE IDE** te permite aprender programación, probar algoritmos y desarrollar proyectos web directamente en el navegador, de forma gratuita y bajo la [Licencia MIT](../../LICENSE).

---

## 1. Empezando en Segundos

Al abrir CODE IDE por primera vez:

1. Se carga automáticamente un proyecto inicial (`code-ide-starter`, basado en TypeScript + React + Vite) que se guarda localmente en tu navegador mediante **IndexedDB**.
2. No necesitas crear una cuenta para editar archivos locales, ejecutar algoritmos o probar páginas web.
3. Si deseas trabajar sin conexión o tener un acceso directo de escritorio, puedes instalar la aplicación como **PWA** (Progressive Web App) desde el icono de instalación del navegador.

### Abriendo carpetas de tu ordenador
Además del proyecto virtual en el navegador, en navegadores compatibles puedes usar la integración con el sistema de archivos local (`services/filesystem/local-fs.ts`) para abrir y editar carpetas directamente desde tu disco.

---

## 2. Conociendo la Interfaz

La interfaz sigue el estándar de los IDEs profesionales con paneles acoplables (*docking*):

- **Barra de Menú y Actividades (Activity Bar):** Cambia rápidamente entre Explorador, Búsqueda, Control de Código Fuente (Git), Depurador, Extensiones, Asistente de IA, Ingeniería de Prompts, Gestor de Proyectos, Modelos y Configuración.
- **Editor Principal (Monaco Editor):** El mismo motor de VS Code, con resaltado de sintaxis, IntelliSense, minimapa, vista dividida (*Split View*), breadcrumbs e **Inline Diff (`Keep` / `Undo`)** para revisar cambios sugeridos.
- **Panel Inferior:** Agrupa **Problems**, **Output**, **Debug Console**, **Terminal** (`@xterm/xterm`) y **Ports**.
- **Temas Disponibles:** `Dark Modern`, `Light Modern` y `High Contrast` (ideal para accesibilidad y lectura en proyectores).
- **Docking Flexible (`Move To`):** Puedes mover cualquier panel entre las barras laterales izquierda, derecha y el panel inferior sin perder el estado abierto.

---

## 3. Ejecutando Código en 20+ Lenguajes

Tienes dos formas principales de ejecutar código en CODE IDE:

### A) Ejecución Remota Multilenguaje (`/api/execute`)
Ideal para ejercicios de lógica, estructuras de datos, programación competitiva y prácticas universitarias sin instalar compiladores locales. El editor detecta la extensión automáticamente (`lib/languages.ts`) y ejecuta el código mediante **Piston API** (`POST /api/execute`), aceptando entrada estándar (`stdin`):

- **C / C++:** C (`GCC 10.2.0`, `.c`), C++ (`G++ 10.2.0`, `.cpp`)
- **Python / Scripts:** Python 3 (`3.10.0`, `.py`), Bash (`5.2.0`, `.sh`), Perl (`5.36.0`, `.pl`), Ruby (`3.0.1`, `.rb`), PHP (`8.2.3`, `.php`)
- **Web / Tipados:** JavaScript Node (`18.15.0`, `.js`), TypeScript (`5.0.3`, `.ts`)
- **JVM / .NET / Móvil:** Java (`15.0.2`, `.java`), C# (`6.12.0`, `.cs`), Kotlin (`1.8.20`, `.kt`), Scala (`3.2.2`, `.scala`), Swift (`5.3.3`, `.swift`), Dart (`2.19.6`, `.dart`)
- **Sistemas y Ciencia de Datos:** Rust (`1.68.2`, `.rs`), Go (`1.16.2`, `.go`), Julia (`1.8.5`, `.jl`)
- **Bases de Datos y Hardware:** SQLite3 (`3.36.0`, `.sql`), Verilog (`11.0.0`, `.v`)

### B) Runtime Node.js en el Navegador (WebContainers)
Para proyectos JavaScript/TypeScript/React con `package.json`:

- CODE IDE inicia un entorno Node.js dentro del propio navegador mediante **WebContainers** (`@webcontainer/api`) integrado con **Terminal** (`@xterm/xterm`).
- Cuando arranca un servidor de desarrollo (ej.: `npm run dev` con Vite), **Ports** y **Live Preview** muestran tu aplicación en tiempo real.
- **Requisito del navegador:** WebContainers requiere aislamiento cross-origin (`Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: credentialless`, ya configurados en `next.config.ts`). Usa un navegador moderno basado en Chromium o Firefox actualizado.

---

## 4. Guardando y Compartiendo Código (`/?share=...`)

¿Necesitas mostrar código a un compañero, tutor o docente?

1. Genera un enlace de compartición desde la barra del editor (`POST /api/share`).
2. El sistema genera un identificador corto de 8 caracteres y una URL con el formato `/?share=<id>`.
3. Cualquier persona con ese enlace puede abrir el fragmento en CODE IDE.
4. **Aviso de expiración:** Los enlaces compartidos caducan automáticamente tras **7 días**. Si el servidor no tiene configurado Upstash Redis, los enlaces permanecen solo en memoria del servidor y se pierden al reiniciar.

---

## 5. Aprendiendo Git de Forma Segura

El panel **Source Control** permite practicar flujos reales de control de versiones cuando estás conectado a un workspace con repositorio Git:

- Consultar cambios (`status`), diferencias (`diff` staged y unstaged) e historial (`log`).
- Preparar archivos (`stage` / `stageAll`), quitar preparación (`unstage` / `unstageAll`) y registrar commits (`commit`).
- Crear y cambiar de ramas (`createBranch`, `checkout`).

> **Importante:** Las operaciones remotas como `push`, `pull`, `fetch`, así como `stash`, `merge` y `rebase`, figuran como **`Planificado / No implementado`** en la versión actual del módulo de servidor. Además, en proyectos locales en `IndexedDB` sin workspace conectado, `filesystem.store.ts` solo alterna banderas visuales y no ejecuta comandos Git reales. Consulta todos los detalles en [Visión General de Git](git/overview.md).

---

## 6. Usando el Asistente de IA con Responsabilidad

CODE IDE ofrece soporte en servidor para **Google Gemini** (`@google/genai`) y conectores locales en cliente (**Ollama** y **LM Studio**).

Consejos para aprender mejor:

- **Modo `ASK`:** Úsalo para pedir explicaciones línea por línea, entender errores del compilador, analizar complejidad o repasar conceptos.
- **Modo `AGENT`:** Emplea herramientas controladas por permisos (`readFile`, `searchWorkspace`, `validateJson`, `proposeDiff`). Cada cambio propuesto abre un **Inline Diff (`Keep` / `Undo`)** para que revises todo antes de aceptar.
- **Prompt Engineering Studio:** Redacta prompts estructurados, guarda versiones y exporta a `Markdown`, `JSON`, `TypeScript` o `cURL`.

---

## 7. Próximos Pasos

- ¿Quieres conocer cómo funciona el IDE por dentro? Lee [Arquitectura del Proyecto](architecture.md).
- ¿Quieres hacer tu primera contribución open-source? Revisa [Cómo Contribuir](../../CONTRIBUTING.es.md).
