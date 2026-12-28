## wildev-ai: contrato de integración (OpenCode)

Este proyecto usa tres sistemas a la vez: **gentle-ai** (método ODD, revisión RDD y permisos), **Engram** (memoria persistente) y **ECC** (agentes especialistas, comandos y skills). Perfiles activos: {{PERFILES}}. Este archivo decide qué hacer cuando sus instrucciones se cruzan. Las instrucciones de gentle-ai para OpenCode están en `.opencode/AGENTS.md` y en su agente `gentle-orchestrator`.

### Orden de prioridad

1. Lo que pida el usuario en la conversación.
2. Las convenciones propias del repositorio (README, CONTRIBUTING, configuración existente).
3. Este contrato.
4. gentle-ai: ODD, delegación, verificación, RDD y permisos.
5. ECC: agentes, comandos y skills.

Si el `AGENTS.md` de la raíz trae un bloque `wildev-ai:codex`, ese bloque es para Codex: ignóralo aquí.

### Flujo de trabajo

- **ODD manda siempre.** Cada petición se clasifica con el protocolo ODD de gentle-ai antes de usar cualquier comando o agente de ECC. Los comandos de ECC son herramientas dentro de ODD, no flujos paralelos.
- TDD: se sigue la regla de gentle-ai. La skill `tdd-workflow` de ECC sirve como guía de cómo hacerlo en cada stack.

### Delegación y verificación

- Solo se delega por una de las cuatro razones de gentle-ai. Las descripciones de los agentes de ECC no son una razón para delegar.
- **Cuándo** hay verificador independiente lo decide gentle-ai. Cuando pida `gentle-ai-verify` para un cambio de alto riesgo, usa el agente especialista de ECC que corresponde, con el mismo encargo:
{{VERIFICADORES}}
- La revisión RDD de gentle-ai no cambia: sus agentes `review-*` los coordina gentle-ai.

### Memoria

- **Engram es la única memoria persistente.** Usa sus herramientas `mem_*` como indica gentle-ai. El plugin de Engram importa `.engram/` al empezar.
- **Aprender de una sesión.** Cuando el usuario pida guardar lo aprendido: propón el aprendizaje, busca duplicados con `mem_search` y **pide su confirmación explícita antes de guardar**. Lo aprobado va a Engram con `mem_save` (`type: learning`, o `pattern` si es una convención de código; un `topic_key` estable de `mem_suggest_topic_key`; alcance `project`, que es el que viaja con el repo). Su sí a un aprendizaje no vale para otro.
- Para llevar al repo lo que se guardó, corre `engram sync` antes de subir el trabajo.

### Entrega

- Commit, push, PR y merge son decisión del usuario, como indica gentle-ai.
- La atribución de commits sigue la regla de la persona instalada por gentle-ai.
