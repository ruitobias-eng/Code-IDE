# Documentación Oficial — CODE IDE

> 🌐 **Idioma / Language:** [English](../en/README.md) · [Português (BR)](../README.md) · **Español**

Bienvenido a la documentación oficial de **CODE IDE**, un entorno de desarrollo integrado (IDE) abierto y gratuito en el navegador, diseñado para facilitar el aprendizaje de programación, el prototipado rápido, las prácticas de laboratorio y la colaboración en proyectos reales.

---

## ¿Para quién es esta documentación?

- **Estudiantes y principiantes:** ¿Quieres empezar a programar sin instalar compiladores pesados? Abre la [Guía del Estudiante](student-guide.md).
- **Docentes, tutores y bootcamps:** ¿Quieres usar CODE IDE en clases, ejercicios y proyectos grupales? Consulta la [Guía para Docentes y Mentores](educator-guide.md).
- **Desarrolladores y contribuidores:** ¿Quieres entender cómo funcionan el editor, el sistema de archivos, el runtime y las APIs por dentro? Lee [Arquitectura del Proyecto](architecture.md), [Referencia de APIs](api-reference.md) y [Cómo Contribuir](../../CONTRIBUTING.es.md).

---

## Índice General

| Documento | Público objetivo | Contenido principal |
| --- | --- | --- |
| [Guía del Estudiante](student-guide.md) | Estudiantes | Primer inicio, Monaco Editor, 20+ lenguajes, WebContainers, Terminal, Preview, Git, Compartir y uso responsable de IA |
| [Guía para Docentes y Mentores](educator-guide.md) | Docentes / Aulas | Enlaces de ejercicios (`/?share=...`), Cloud Workspaces, roles (`owner`/`editor`/`viewer`), cuotas, despliegue y limitaciones |
| [Arquitectura del Proyecto](architecture.md) | Contribuidores | Docking modular, 9 stores Zustand, 7 capas de `services/`, cabeceras COOP/COEP, PWA y suites de pruebas |
| [Referencia de APIs](api-reference.md) | Contribuidores / Integradores | Rutas REST reales en `/api/execute`, `/api/share`, `/api/auth/register`, `/api/ai/*` y `/api/workspaces/*` |
| [Documentación del Módulo Git](git/overview.md) | Todos | Arquitectura end-to-end de control de versiones, RBAC, operaciones implementadas vs. planificadas y catálogo de errores |
| [Guía para Contribuir](../../CONTRIBUTING.es.md) | Contribuidores | Configuración local, scripts (`lint`, `test`, `build`, `test:e2e`) y buenas prácticas de PR |
| [Licencia MIT](../../LICENSE) | Todos | Términos de uso libre para estudio, enseñanza, modificación y distribución |

---

## Documentación Específica del Módulo Git

La documentación auditada del módulo Git está organizada en `docs/es/git/`:

- [Visión General y Arquitectura Git](git/overview.md)
- [Matriz de Operaciones Git](git/operations.md)
- [Autenticación, RBAC y Seguridad Git](git/auth.md)
- [Catálogo de Errores Git](git/errors.md)
- [Contratos de la API `/api/git`](git/api.md)
