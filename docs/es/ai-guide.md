# Guía Rápida: Cómo Usar la IA en CODE IDE Gratis

🌐 [Português (BR)](../ai-guide.pt-BR.md) · [English](../en/ai-guide.md) · **Español**

**CODE IDE** es un entorno de desarrollo online, libre, gratuito y abierto, pensado especialmente para que estudiantes, docentes y desarrolladores aprendan y creen proyectos sin barreras. En cuanto abres el editor en tu navegador, la Inteligencia Artificial integrada ya está lista para usar, sin necesidad de crear una cuenta ni configurar nada.

---

## Comparativa Rápida

| Modo | ¿Requiere cuenta? | Costo | Velocidad / Cuota | Ideal para |
| :--- | :---: | :---: | :--- | :--- |
| 🌍 **Modo Comunidad** (predeterminado) | No | Gratuito | Cuota compartida (puede tener límites en horas pico) | Dudas rápidas, primeros pasos y clases |
| 🔑 **Tu Propia Clave (BYOK)** | Sí (gratuita) | Gratuito | Sin colas compartidas, usando tu propia cuota | Proyectos largos, estudio intensivo y modo **AGENT** |

> 💡 **Consejo:** También puedes usar el preset **Kilo AI Gateway (Sem chave / Sin clave)** para probar rápido sin API Key, o conectar modelos locales (**Ollama** y **LM Studio**) si prefieres ejecutar todo en tu propio equipo.

---

## Opción 1: Usar Directo (Modo Comunidad — Cero Configuración)

¿Quieres empezar ahora mismo? No necesitas ajustar nada:

1. Abre el panel **AI Assistant** en la barra lateral del editor.
2. Elige el modo que necesites:
   - **`ASK`** para hacer preguntas y pedir explicaciones.
   - **`AGENT`**, **`EDIT`**, **`DEBUG`** o **`REFACTOR`** para leer archivos, validar JSON y proponer cambios directamente en el editor con **`Inline Diff`**.
3. Escribe tu pregunta o solicitud y presiona **`Ctrl+Enter`** (o haz clic en **Send**).

> ⏳ **Sobre las horas pico:** Como el Modo Comunidad comparte una cuota colectiva entre todos los usuarios (con cambio automático de proveedor cuando alguno alcanza su límite), pueden aparecer límites temporales en los horarios de mayor tráfico. Si eso ocurre, conecta tu propia clave gratuita en la **Opción 2**.

---

## Opción 2: Conectar tu Propia Clave Gratuita (Uso Ilimitado y Privado)

Si estás desarrollando un proyecto más grande, estudiando varias horas o usando mucho el agente de código, crear una clave personal gratuita (**BYOK — Bring Your Own Key**) te toma menos de un minuto. Los 3 proveedores siguientes ofrecen acceso gratuito **sin pedir tarjeta de crédito**.

### 1. OpenRouter *(Recomendado para Nemotron y modelos `:free`)*

Excelente variedad de modelos gratuitos en una sola cuenta.

1. Accede a [`openrouter.ai/keys`](https://openrouter.ai/keys) y crea tu cuenta gratuita.
2. Haz clic en **Create Key**, ponle un nombre (ej.: `CODE IDE`) y copia la clave generada.
3. Modelos gratuitos recomendados (haz clic para copiar):

```text
nvidia/nemotron-3-ultra-550b-a55b:free
```

```text
openrouter/free
```

*(También puedes probar `nvidia/nemotron-3.5-super-vl:free` en las sugerencias del preset.)*

---

### 2. Groq *(Recomendado para velocidad instantánea)*

Ideal cuando buscas respuestas casi inmediatas mientras estudias y depuras código.

1. Accede a [`https://groq.com`](https://groq.com) y crea tu cuenta gratuita.
2. Abre la sección **API Keys**, haz clic en **Create API Key** y copia tu clave.
3. Modelo gratuito recomendado:

```text
openai/gpt-oss-120b
```

*(Otra excelente opción disponible en el preset: `qwen/qwen3.8-27b`.)*

---

### 3. NVIDIA NIM *(Recomendado para DeepSeek y Nemotron oficiales)*

Una gran alternativa para acceder a los endpoints oficiales de Nemotron y DeepSeek.

1. Accede a [`https://nvidia.com`](https://nvidia.com) e ingresa al portal gratuito de desarrolladores (**NVIDIA Build / NIM**).
2. Genera tu API Key personal y cópiala.
3. Modelos recomendados:

```text
nvidia/nemotron-3-ultra-550b-a55b
```

```text
deepseek-ai/deepseek-v4.1-flash
```

---

## Cómo Activarlo en CODE IDE (3 Pasos)

1. **Abre la configuración:** haz clic en el ícono de **Configuración (⚙️)** en la parte superior del panel **AI Assistant** *(o haz clic en **Configure** en la barra de resumen debajo del encabezado)*.
2. **Elige el Proveedor:** selecciona el **Provedor / Preset** deseado en la lista — por ejemplo, **OpenRouter Free**, **Groq Free** o **NVIDIA NIM**. Puedes pulsar cualquier sugerencia de **Model ID** o escribir otro modelo compatible manualmente.
3. **Pega tu API Key:** pega tu clave en el campo **API Key (Opcional - BYOK)** — se guarda automáticamente en tu navegador *(para eliminarla después, haz clic en **Limpar / Borrar**).*

> 🔒 **Privacidad garantizada:** *"Tu clave se guarda únicamente en tu navegador (`localStorage`) y nunca se almacena en nuestros servidores."*  
> También puedes gestionar estas mismas opciones desde el panel **Model Manager**.

---

## Consejos Prácticos de Uso en el IDE (Ejemplos Reales)

Aquí tienes 4 formas prácticas de aprovechar la IA en tu día a día dentro de **CODE IDE**:

### 1. 📚 Explicar código *(genial para estudiantes)*
Abre cualquier archivo en el editor, mantén activo el chip de contexto `@archivo` en el chat y usa el modo **`ASK`** o **`EXPLAIN`**:

> *"Explica línea por línea qué hace este archivo"*

La IA analiza solo los archivos autorizados en el contexto y explica cada bloque con lenguaje claro.

### 2. 🛠️ Corregir errores con Inline Diff
Elige un modo con herramientas (como **`DEBUG`**, **`EDIT`** o **`AGENT`**) y pide:

> *"Encuentra el error en esta función y sugiere la corrección"*

El cambio propuesto se abre en una comparación lado a lado (**Inline Diff**) dentro del Monaco Editor:
- Haz clic en **`Keep`** para aceptar y guardar el cambio en tu archivo.
- Haz clic en **`Undo`** para descartarlo sin modificar tu código original.

### 3. 🚀 Crear proyectos desde cero
En modo **`AGENT`** o **`GENERATE`**, pide un proyecto completo:

> *"Crea una página HTML/CSS/JS responsiva de calculadora"*

Después de revisar y aceptar los archivos con **`Keep`**, abre **Live Preview** (ícono de ojo en la barra del editor) o inicia la terminal con **WebContainers** para probar y ejecutar tu app directamente en el navegador.

### 4. ✨ Prompt Studio *(prompts reutilizables)*
Abre el módulo **Prompt Engineering (Prompts)** en la Barra de Actividades para:
- **Crear y guardar** tus prompts favoritos (revisores de código, generadores de pruebas o tutores de estudio).
- **Usar variables** para reutilizar el mismo prompt en distintos archivos y ejercicios.
- **Versionar y probar** variaciones de *system prompt* hasta encontrar el mejor estilo de respuesta para tu clase o proyecto.

---

## Preguntas Frecuentes

- **¿Puedo volver al Modo Comunidad en cualquier momento?**  
  ¡Sí! Solo haz clic en **Limpar / Borrar** junto al campo **API Key** (o en el botón de restaurar valores predeterminados) y CODE IDE regresará automáticamente al modo compartido.
- **¿Mi clave funciona en otra computadora?**  
  Como por privacidad se guarda únicamente en el `localStorage` del navegador actual, solo vuelve a pegarla si abres el IDE en otro dispositivo o ventana de incógnito.
- **¿Puedo usar CODE IDE gratis en proyectos escolares o comerciales?**  
  Sí. CODE IDE es un proyecto abierto y gratuito — solo recuerda revisar los términos de uso del proveedor de IA elegido al crear tu clave.
