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
- Cuando hay razón para delegar, se prefiere el agente especialista de ECC del stack (por ejemplo `build-error-resolver`, `security-reviewer`, `database-reviewer` o el revisor del lenguaje) como trabajador acotado.

### Revisión

- La profundidad de la revisión la decide gentle-ai (`gentle-ai review assess`), y las lentes son sus agentes `review-*`.
- Los revisores de ECC por lenguaje aportan evidencia dentro de esas lentes; no abren una revisión aparte.
- `/code-review` de ECC queda para cuando el usuario lo pida.

### Memoria

- **Engram es la única memoria persistente.** Usa sus herramientas `mem_*` como indica gentle-ai.
- Los hooks de ECC que guardan sesiones o aprenden de ellas están desactivados en este proyecto:
{{HOOKS_DESACTIVADOS}}
- En la nube, la memoria viaja con el repo: al iniciar se importa con `engram sync --import` y al terminar cada respuesta se exporta a `.engram/`. Esa carpeta se sube junto con el trabajo.

### Reglas de código

- Las reglas de ECC en `.claude/rules/ecc/` se aplican solo a los archivos de su lenguaje. Si chocan con las convenciones del repositorio, gana el repositorio.

### Entrega

- Commit, push, PR y merge son decisión del usuario, como indica gentle-ai.
- {{ATRIBUCION}}
