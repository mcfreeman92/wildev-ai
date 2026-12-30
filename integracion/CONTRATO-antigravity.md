## wildev-ai: contrato de integración (Antigravity)

Este proyecto usa tres sistemas a la vez: **gentle-ai** (método ODD, revisión RDD y permisos), **Engram** (memoria persistente) y **ECC** (agentes especialistas, skills y reglas). Perfiles activos: {{PERFILES}}. Este archivo decide qué hacer cuando sus instrucciones se cruzan.

### Orden de prioridad

1. Lo que pida el usuario en la conversación.
2. Las convenciones propias del repositorio (README, CONTRIBUTING, configuración existente).
3. Este contrato.
4. gentle-ai (reglas `gentle-ai-*`): ODD, delegación, verificación y RDD.
5. ECC: agentes, skills y reglas `ecc-*`.

Si el `AGENTS.md` de la raíz trae un bloque `wildev-ai:codex`, ese bloque es para Codex: ignóralo aquí.

### Flujo de trabajo

- **ODD manda siempre.** Cada petición se clasifica con el protocolo ODD de gentle-ai antes de usar cualquier agente o skill de ECC.
- TDD: se sigue la regla de gentle-ai. La skill `tdd-workflow` de ECC sirve como guía de cómo hacerlo en cada stack.

### Delegación y verificación

- Solo se delega por una de las razones de gentle-ai. Las descripciones de los agentes de ECC no son una razón para delegar.
- **Cuándo** hay verificador independiente lo decide gentle-ai. Cuando lo pida para un cambio de alto riesgo, usa el agente especialista de ECC que corresponde, con el mismo encargo:
{{VERIFICADORES}}

### Memoria

- **Engram es la única memoria persistente.** Usa sus herramientas `mem_*` como indica gentle-ai. Al empezar, si existe `.engram/`, corre `engram sync --import`.
- **Aprender de una sesión.** Cuando el usuario pida guardar lo aprendido: propón el aprendizaje, busca duplicados con `mem_search` y **pide su confirmación explícita antes de guardar**. Lo aprobado va a Engram con `mem_save` (`type: learning`, o `pattern` si es una convención de código; alcance `project`).
- Antes de subir el trabajo, corre `engram sync` para llevar la memoria al repo.

### Entrega

- Commit, push, PR y merge son decisión del usuario.
