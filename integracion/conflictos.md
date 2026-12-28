# Choques entre gentle-ai, Engram y ECC

Encontrados al instalar los tres en un proyecto Laravel de prueba el 28 de diciembre de 2026, con los commits de `upstream.lock.json`. Cada uno lo resuelve `scripts/integrar.js`.

| # | Choque | Causa | Solución en wildev-ai |
| --- | --- | --- | --- |
| 1 | Las rutas prohibidas de gentle-ai no viajan con el repo | `gentle-ai install --scope workspace` escribe `permissions` en `~/.claude/settings.json`, que se borra en cada sesión en la nube | Se copian las listas `deny` y `ask` al `settings.json` del proyecto. No se copian `defaultMode` ni `allow`, que son decisiones de cada persona |
| 2 | Los hooks de ECC fallan fuera de la máquina donde se instalaron | El instalador `claude-project` de ECC incrusta la ruta absoluta de `.claude/` en base64 dentro de cada comando | Esa ruta se reemplaza por `CLAUDE_PROJECT_DIR`, que Claude Code define al correr hooks |
| 3 | Engram queda con ruta absoluta | gentle-ai registra el MCP de Engram con la ruta del binario | Se declara `engram` en `.mcp.json` por su nombre, desde el PATH |
| 4 | Instrucciones que se contradicen | Las dos herramientas traen su propio flujo, memoria y reglas | Contrato de integración en `.claude/CLAUDE.md` (ver abajo) y hooks duplicados desactivados con `ECC_DISABLED_HOOKS` |

## Qué decide el contrato

| Tema | gentle-ai dice | ECC dice | Queda así |
| --- | --- | --- | --- |
| Flujo | ODD para todo | `/plan` → TDD → revisión | ODD manda; los comandos de ECC son herramientas dentro de ODD |
| Planes | Documento `odd/tasks/<feature>.md` solo en tareas grandes | Plan antes de construir | `/plan` solo en tareas grandes y su resultado va al documento de ODD |
| Delegación | Solo con una de 4 razones | Especialista "lo antes posible" | Razones de gentle-ai; si hay razón, se usa el especialista de ECC |
| Revisión | RDD por riesgo, lentes 4R | `/code-review` y revisores por lenguaje | RDD decide la profundidad; los revisores de ECC aportan evidencia |
| Memoria | Engram | Resúmenes de sesión, instincts, memory vault | Solo Engram; los hooks de memoria de ECC se desactivan |
| Atribución | La persona pide no añadir atribución de IA | No opina | Con `atribucion: claude` en el perfil, los commits llevan `Co-Authored-By: Claude` |

## Hooks de ECC desactivados en el perfil `nucleo`

| Hook | Por qué |
| --- | --- |
| `session:start`, `pre:compact`, `stop:session-end` | Engram ya carga y guarda el contexto |
| `stop:evaluate-session`, `pre:observe:continuous-learning` | El aprendizaje continuo llega en la fase 3, con aprobación del usuario. Además, según el propio aviso del instalador de ECC, el runtime de hooks puede enviar texto de la conversación a un modelo externo |
| `pre:edit-write:gateguard-fact-force`, `pre:bash:gateguard-fact-force` | Niegan la primera edición o el primer comando de cada sesión para pedir hechos; ODD ya exige explorar antes de actuar |
| `pre:bash:tmux-reminder`, `pre:bash:auto-tmux-dev` | En la nube no hay tmux, y el segundo reescribe comandos |
| `stop:desktop-notify` | No aplica en la nube |

Quedan activos, entre otros, la protección de configuración de linters, la revisión de calidad antes del commit, el bloqueo de `--no-verify`, el aviso antes de `git push` y el chequeo de salud de los servidores MCP.

## Avisos conocidos

- `ecc doctor` marca `.claude/settings.json` como modificado. Es esperado: la integración lo ajusta.
- La instalación de ECC trae sus 72 agentes, porque su instalador agrupa los agentes en un solo módulo. Curarlos por stack es trabajo de la fase 2.
