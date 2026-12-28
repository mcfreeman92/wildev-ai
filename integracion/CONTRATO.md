## wildev-ai: contrato de integración

Este proyecto usa tres sistemas a la vez: **gentle-ai** (método ODD, revisión RDD y permisos), **Engram** (memoria persistente) y **ECC** (agentes, comandos, reglas, hooks y skills). Perfiles activos: {{PERFILES}}. Este bloque decide qué hacer cuando sus instrucciones se cruzan, y está por encima de las secciones de gentle-ai y ECC que aparecen antes en este archivo.

### Orden de prioridad

1. Lo que pida el usuario en la conversación.
2. Las convenciones propias del repositorio (README, CONTRIBUTING, configuración existente).
3. Este contrato.
4. gentle-ai: ODD, delegación, verificación, RDD y permisos.
5. ECC: agentes, comandos, skills, reglas e hooks.

### Flujo de trabajo

- **ODD manda siempre.** Cada petición se clasifica con el protocolo ODD de gentle-ai (solo lectura o cambio autorizado, tarea pequeña o grande) antes de usar cualquier comando de ECC.
- Los comandos de ECC son herramientas dentro de ODD, no flujos paralelos. `/plan` (o `/ecc:plan`) solo se usa en tareas grandes y su resultado se guarda en el documento de la tarea de ODD (`odd/tasks/<feature>.md`), no en otro archivo.
- TDD: se sigue la regla de gentle-ai (una prueba RED por regla pedida, una por cada comando existente que se toque). El skill `tdd-workflow` de ECC sirve como guía de cómo hacerlo en cada stack.

### Delegación

- Solo se delega por una de las cuatro razones de gentle-ai: exploración amplia, escritores paralelos independientes, respaldo de contexto o verificador independiente de alto riesgo.
- Cuando hay razón para delegar, se prefiere el agente especialista de ECC del stack como trabajador acotado (por ejemplo `build-error-resolver` para un build roto).
- Las descripciones de los agentes de ECC que dicen "MUST BE USED" o "Use PROACTIVELY" no son una razón para delegar: en este proyecto solo cuentan las cuatro razones de gentle-ai.

### Verificación y revisión

- **Cuándo** hay verificador independiente lo decide gentle-ai: solo cuando el cambio nombra uno de los seis riesgos altos de su sección Task Size. Esta integración no agrega verificadores ni revisiones.
- **Quién** lo hace: el verificador independiente (worker `odd-verify`) se lanza con el agente especialista de ECC que corresponde, en vez de un agente genérico. Usa el modelo y el esfuerzo de la tabla de workers de gentle-ai, y recibe el mismo encargo que pide gentle-ai (documento de la tarea completo, commit base y `_shared/verify-method.md`). Devuelve hallazgos con evidencia y las pruebas que propone; las correcciones siguen los límites de gentle-ai.
{{VERIFICADORES}}
- Si el agente indicado no está instalado en este proyecto, usa `code-reviewer`, y si tampoco está, el verificador genérico de gentle-ai.
- La revisión RDD de gentle-ai no cambia: en Claude Code sus lentes las corre el propio binario de `gentle-ai`. No armes prompts de lente ni lances agentes de ECC como lentes.
- `/code-review` de ECC queda para cuando el usuario lo pida.

### Memoria

- **Engram es la única memoria persistente.** Usa sus herramientas `mem_*` como indica gentle-ai.
- Los hooks de ECC que guardan sesiones o aprenden de ellas están desactivados en este proyecto:
{{HOOKS_DESACTIVADOS}}
- **Aprender de una sesión.** El observador automático de ECC sigue apagado. Cuando el usuario pida guardar lo aprendido, o use `/learn-eval`, sigue el proceso de `/learn-eval` de ECC (extraer, buscar duplicados, dar un veredicto y **pedir la confirmación explícita del usuario antes de guardar**), con estos cambios:
  - Busca duplicados también en Engram con `mem_search`.
  - Lo aprobado se guarda en Engram con `mem_save`, no como archivo `SKILL.md`: `type: learning`, o `pattern` si es una convención de código; un `topic_key` estable (pídelo a `mem_suggest_topic_key`); y el alcance por defecto, `project`, que es el que viaja con el repo. "Absorber" en un aprendizaje existente es `mem_update` sobre ese recuerdo.
  - Crea una skill en `.claude/skills/<nombre>/SKILL.md` solo si el usuario la pide, con el formato y la validación de `/learn-eval`. Nunca en `~/.claude/skills/`, que no llega a la nube.
  - Sin la confirmación del usuario no se guarda nada, y su sí a un aprendizaje no vale para otro.
- En la nube, la memoria viaja con el repo: al iniciar se importa con `engram sync --import` y al terminar cada respuesta se exporta a `.engram/`. Esa carpeta se sube junto con el trabajo.

### Reglas de código

- Las reglas de ECC en `.claude/rules/ecc/` se aplican solo a los archivos de su lenguaje. Si chocan con las convenciones del repositorio, gana el repositorio.

### Entrega

- Commit, push, PR y merge son decisión del usuario, como indica gentle-ai.
- {{ATRIBUCION}}
