## wildev-ai: contrato de integración (Codex)

Este proyecto usa tres sistemas a la vez: **gentle-ai** (método ODD, revisión RDD y permisos), **Engram** (memoria persistente) y **ECC** (skills por stack y roles de subagente). Perfiles activos: {{PERFILES}}. Este bloque decide qué hacer cuando sus instrucciones se cruzan, y es solo para Codex: si eres OpenCode, ignóralo, porque tus instrucciones están en `.opencode/`. Debajo van las instrucciones de gentle-ai para Codex, copiadas de `.codex/AGENTS.md` porque Codex solo lee el `AGENTS.md` del repositorio.

### Orden de prioridad

1. Lo que pida el usuario en la conversación.
2. Las convenciones propias del repositorio (README, CONTRIBUTING, configuración existente).
3. Este contrato.
4. gentle-ai: ODD, delegación, verificación, RDD y permisos.
5. ECC: skills y roles de subagente.

### Flujo de trabajo

- **ODD manda siempre.** Cada petición se clasifica con el protocolo ODD de gentle-ai antes de usar cualquier skill de ECC. Las skills de ECC en `.agents/skills/` son guías dentro de ese flujo, no flujos paralelos.
- TDD: se sigue la regla de gentle-ai. La skill `tdd-workflow` de ECC sirve como guía de cómo hacerlo en cada stack.

### Delegación y verificación

- Solo se delega por una de las cuatro razones de gentle-ai, y con el modelo y el esfuerzo de su tabla de workers.
- Cuando gentle-ai pide un worker `odd-explorer`, lánzalo con `spawn_agent` y el rol `explorer` de ECC. Cuando pide `odd-verify`, usa el rol `reviewer` de ECC. Los dos son de solo lectura y reciben el mismo encargo que pide gentle-ai.
- **Cuándo** hay verificador independiente lo decide gentle-ai. Esta integración no agrega verificadores ni revisiones, y la revisión RDD de gentle-ai no cambia.

### Memoria

- **Engram es la única memoria persistente.** Usa sus herramientas `mem_*` como indica gentle-ai.
- **Aprender de una sesión.** Cuando el usuario pida guardar lo aprendido: propón el aprendizaje, busca duplicados con `mem_search` y **pide su confirmación explícita antes de guardar**. Lo aprobado va a Engram con `mem_save` (`type: learning`, o `pattern` si es una convención de código; un `topic_key` estable de `mem_suggest_topic_key`; alcance `project`, que es el que viaja con el repo). Su sí a un aprendizaje no vale para otro.
- La memoria viaja con el repo en `.engram/`. Para llevar a ella lo que se guardó aquí, corre `engram sync` antes de subir el trabajo; al empezar en otra máquina, `engram sync --import`.

### Entrega

- Commit, push, PR y merge son decisión del usuario, como indica gentle-ai.
- La atribución de commits sigue la regla de la persona instalada por gentle-ai.
