# Choques entre gentle-ai, Engram y ECC

Encontrados al instalar los tres en un proyecto Laravel de prueba el 28 de diciembre de 2026, con los commits de `upstream.lock.json`. Se pueden reproducir con `scripts/probar-ejemplo.sh laravel`. Cada uno lo resuelve `scripts/integrar.js`.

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
| Revisión | RDD por riesgo, lentes 4R que corre su binario; verificador independiente solo para riesgos altos | `/code-review` y revisores por lenguaje | RDD sin cambios; los revisores de ECC hacen de verificador independiente cuando gentle-ai lo pide (ver `verificadores.json`) |
| Memoria | Engram | Resúmenes de sesión, instincts, memory vault | Solo Engram; los hooks de memoria de ECC se desactivan |
| Atribución | La persona pide no añadir atribución de IA | No opina | Con `atribucion: claude` en el perfil, los commits llevan `Co-Authored-By: Claude` |

## Hooks de ECC desactivados en el perfil `nucleo`

| Hook | Por qué |
| --- | --- |
| `session:start`, `pre:compact`, `stop:session-end` | Engram ya carga y guarda el contexto |
| `stop:evaluate-session`, `pre:observe`, `post:observe:continuous-learning` | Guarda fuera del repo (se pierde en la nube) y lanza otro Claude en segundo plano que gasta los límites del plan. Desde 0.5, lo aprendido va a Engram con `/learn-eval` y la aprobación del usuario |
| `pre:edit-write:gateguard-fact-force`, `pre:bash:gateguard-fact-force` | Niegan la primera edición o el primer comando de cada sesión para pedir hechos; ODD ya exige explorar antes de actuar |
| `pre:bash:tmux-reminder`, `pre:bash:auto-tmux-dev` | En la nube no hay tmux, y el segundo reescribe comandos |
| `stop:desktop-notify` | No aplica en la nube |

Quedan activos, entre otros, la protección de configuración de linters, la revisión de calidad antes del commit, el bloqueo de `--no-verify`, el aviso antes de `git push` y el chequeo de salud de los servidores MCP.

## Hallazgos de la segunda prueba (proyecto Laravel, 28 dic 2026)

| Hallazgo | Estado |
| --- | --- |
| Reinstalar fallaba: ECC se niega a actualizar hooks que ve modificados por la integración | Resuelto en 0.1.1: `integrar.js preparar-ecc` devuelve sus hooks a la forma original antes de reinstalar |
| gentle-ai genera una caché en `.atl/` en cada mensaje | Resuelto: la integración la agrega a `.gitignore` |
| El aviso de PATH salía aunque los binarios sí estaban disponibles | Resuelto |
| La protección de configuración de ECC no cubre `pint.json` ni `phpstan.neon` | Resuelto en 0.4 con dos reglas de Hookify de ECC en el perfil `laravel` ([hookify/](hookify/README.md)); se retiran cuando ECC lo cubra |
| Contexto pesado: el bloque de gentle-ai en `.claude/CLAUDE.md` pesa unos 99 KB, y ECC agrega 80 agentes, 164 skills y 99 comandos | Mejorado en 0.2: ECC se instala por piezas según el perfil (de unos 53 mil a 30 mil tokens). El bloque de gentle-ai sigue completo: sus módulos bajo demanda solo existen en instalación global y ahorraron cerca de un 7% |
| `gentle-ai doctor` marca `gga` como faltante aunque el perfil no lo instala | Aviso esperado |

## Codex (0.6)

Probado con Codex 0.180 en `ejemplos/laravel`, mirando con `codex debug prompt-input` lo que de verdad le llega al modelo.

| Choque | Solución |
| --- | --- |
| gentle-ai instala sus instrucciones en `.codex/AGENTS.md`, que Codex no lee | Se copian al `AGENTS.md` del repositorio, en un bloque marcado con el contrato para Codex |
| Codex corta el `AGENTS.md` del proyecto en 32 KB; gentle-ai pesa unos 100 KB | `project_doc_max_bytes = 262144` en `.codex/config.toml` |
| `.codex/config.toml` trae rutas absolutas (instrucciones de Engram y el binario `engram`) | Rutas relativas a `.codex/` (así las resuelve Codex) y `engram` por su nombre |
| ECC para Codex se instala en `~/.codex` (plugin o sincronización), no por proyecto | Se copian por proyecto las piezas que ECC documenta para Codex: skills en `.agents/skills/` y roles en `.codex/agents/` |
| Codex no tiene hooks por proyecto para Engram Git Sync | El contrato pide `engram sync` antes de subir el trabajo |

Hallazgo para gentle-ai, sin cambiar: su `model_instructions_file` reemplaza las instrucciones de base de Codex por el protocolo de Engram (con el proyecto marcado como confiable, el "You are Codex..." desaparece del prompt). wildev-ai lo deja como lo instala gentle-ai.

## OpenCode (0.7)

Probado con OpenCode 1.19 en `ejemplos/laravel`, con `opencode debug config` y `opencode debug skill`.

| Choque | Solución |
| --- | --- |
| Con `--scope workspace`, gentle-ai escribe los agentes, Engram y permisos en `~/.config/opencode/opencode.json` (global) y deja AGENTS.md, skills y plugins en `<proyecto>/.config/opencode/`, que OpenCode no lee | gentle-ai se corre en modo global dentro de un HOME aparte (`$WILDEV_CACHE/opencode-gentle`) y su resultado se lleva sin cambios a `.opencode/` |
| ECC instala su plugin de OpenCode solo en `~/.config/opencode` y hay que compilarlo | Se usan las piezas de proyecto que ECC ya trae en su `.opencode/`: agentes con su prompt, comandos, y las skills del perfil |
| El plugin de Engram de gentle-ai trae la ruta absoluta del binario | Se cambia a `engram` (el plugin ya acepta `ENGRAM_BIN` para cambiarlo) |
| OpenCode también lee el `AGENTS.md` de la raíz, que con Codex trae instrucciones de Codex | El bloque de Codex y el contrato de OpenCode dicen que OpenCode lo ignore |
| El instalador de gentle-ai exige `opencode --version` | `instalar.sh` lo avisa antes de empezar |

## Reglas de Hookify

Hookify ignora las reglas `hookify.*.local.md` que están en git, porque cualquiera con acceso al repo podría agregar una. Para que las reglas de wildev-ai funcionen en la nube viajan con el repo, así que wildev-ai pone `ECC_HOOKIFY_ALLOW_TRACKED=1` en `.claude/settings.json` cuando el perfil trae reglas. Eso también activa cualquier otra regla de Hookify que se suba al repo, así que conviene revisarlas en cada pull request. Las reglas de Hookify solo pueden bloquear o avisar; no ejecutan comandos.

## Avisos conocidos

- `.claude/ecc/install-state.json` y `.claude/mcp/engram.json` guardan rutas absolutas de la máquina donde se instaló. Son archivos de los instaladores originales y no afectan a los hooks; si cambias de carpeta, vuelve a correr `scripts/instalar.sh`.
- `ecc doctor` marca `.claude/settings.json` como modificado. Es esperado: la integración lo ajusta.
- Desde 0.2, el instalador de ECC solo pone sus hooks (`hooks-runtime`). Agentes, comandos, skills y reglas se copian tal cual desde el commit fijado de ECC, según el perfil, y quedan registrados en `.claude/wildev/ecc-copiados.json`. Si un proyecto tenía la instalación completa de 0.1, `instalar.sh` la retira primero con el desinstalador de ECC.
- De las reglas comunes de ECC no se copian `agents.md`, `development-workflow.md` ni `performance.md`, porque chocan con el método de gentle-ai (ver `perfiles/nucleo.json`).
