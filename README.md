# wildev-ai

**Un solo entorno de desarrollo con IA para Claude Code, que integra lo mejor de gentle-ai, Engram y ECC.**

wildev-ai no reinventa nada. Toma tres proyectos que ya funcionan y los hace trabajar juntos:

| Proyecto original | Qué aporta a wildev-ai |
| --- | --- |
| **Gentle AI™** ([gentle-ai](https://github.com/Gentleman-Programming/gentle-ai)), de Alan Buscaglia | El método: ODD (tareas dimensionadas por riesgo), delegar solo con una razón, test-first por regla, revisión RDD proporcional al riesgo y lista de rutas prohibidas |
| **Engram™** ([engram](https://github.com/Gentleman-Programming/engram)), de Alan Buscaglia | La memoria persistente entre sesiones, por MCP, con Git Sync hacia el repo |
| **ECC** ([everything-claude-code](https://github.com/affaan-m/everything-claude-code)), de Affaan Mustafa | La caja de herramientas: agentes especialistas, comandos, reglas por lenguaje, hooks de calidad y skills por stack |
| **AgentShield** ([agentshield](https://github.com/affaan-m/agentshield)), de Affaan Mustafa | El escaneo de seguridad de la configuración del agente |

wildev-ai está basado en estos proyectos y es compatible con ellos, pero no es un proyecto oficial de ninguno. Ver [CREDITOS.md](CREDITOS.md).

## Qué hace wildev-ai

1. **Instala los tres en tu proyecto**, cada uno con su propio instalador y en una versión fija (`upstream.lock.json`).
2. **Resuelve los choques entre ellos.** Al instalarlos juntos en un proyecto de prueba encontramos cuatro, y la capa de integración (`scripts/integrar.js`) los arregla:
   - Los permisos de gentle-ai se guardan en tu carpeta personal y no viajan con el repo; wildev-ai copia las rutas prohibidas al proyecto.
   - ECC escribe rutas absolutas en sus hooks, que fallan en otra máquina o en la nube; wildev-ai las cambia por `CLAUDE_PROJECT_DIR`.
   - Engram queda registrado con la ruta absoluta del binario; wildev-ai lo declara en `.mcp.json` por su nombre.
   - Las instrucciones de los dos se contradicen (memoria, flujo de trabajo, atribución de commits); wildev-ai agrega un **contrato de integración** a `.claude/CLAUDE.md` que dice quién manda en cada caso, y desactiva los hooks de ECC que duplican a gentle-ai o Engram.
3. **Pone a los especialistas de ECC donde gentle-ai lo permite.** gentle-ai decide cuándo un cambio de alto riesgo necesita un verificador independiente; wildev-ai decide quién lo hace: el revisor de ECC del tema (`database-reviewer` para migraciones, `security-reviewer` para seguridad) o del lenguaje (`php-reviewer`, `vue-reviewer`, ...). La revisión por lentes de gentle-ai no se toca, porque en Claude Code la corre su propio binario. La tabla está en [integracion/verificadores.json](integracion/verificadores.json).
4. **Funciona en la nube.** Todo lo que necesita queda dentro del repo (`.claude/`, `.mcp.json` y la memoria de Engram en `.engram/`), así que Claude Code en la web lo encuentra igual que tu laptop.

5. **Carga solo lo que tu stack necesita.** El instalador de ECC trabaja por módulos enteros (pedir 13 skills trae unas 150, y los agentes llegan los 72 juntos). wildev-ai usa ese instalador solo para los hooks de ECC y copia, sin cambiar ni un byte, los agentes, comandos, skills y reglas que pide el perfil, que es la vía manual que el propio README de ECC documenta.

6. **Protege la configuración de PHP en el perfil `laravel`.** ECC impide que el agente relaje la configuración de ESLint, Prettier o Biome en vez de arreglar el código, pero su lista no incluye PHP. wildev-ai agrega dos reglas de Hookify, el sistema de reglas del propio ECC: editar `pint.json`, `phpstan.neon` (y su baseline), PHP-CS-Fixer, PHP_CodeSniffer o Psalm queda bloqueado, y crearlos solo avisa. Se retiran cuando ECC los incluya. Ver [integracion/hookify/](integracion/hookify/README.md).

7. **Aprende contigo, no a tus espaldas.** El observador automático de ECC queda apagado: guarda fuera del repo (en la nube se pierde) y corre otro Claude en segundo plano que gasta los límites de tu plan. Con `/learn-eval` de ECC, Claude propone qué aprendió, busca si ya lo sabía y te pide confirmación; lo que apruebas se guarda en Engram y viaja con el repo.
8. **Revisa la seguridad de la configuración.** Al instalar, [AgentShield](https://github.com/affaan-m/agentshield) (de Affaan Mustafa) escanea `.claude/`, `CLAUDE.md` y `.mcp.json` y guarda una base; el diagnóstico avisa de lo que aparezca después. Qué marca recién instalado y por qué: [integracion/seguridad.md](integracion/seguridad.md).
9. **También para Codex y OpenCode.** Con `--agentes claude-code,codex,opencode`, el mismo proyecto queda listo para los tres con las instrucciones de gentle-ai, Engram y las piezas de ECC. Cada persona entra con su propia cuenta. Ver [Codex](#codex), [OpenCode](#opencode) e [Inicio de sesión](#inicio-de-sesión).

Detalle de cada choque y su solución: [integracion/conflictos.md](integracion/conflictos.md).

## Cuánto contexto usa

Medido con el proyecto de ejemplo `ejemplos/laravel` (`scripts/probar-ejemplo.sh laravel`), en tokens aproximados que Claude Code carga al abrir el proyecto, sin contar el `CLAUDE.md` propio de cada repo:

| Pieza | 0.1 | 0.2 | 0.5 |
| --- | ---: | ---: | ---: |
| Instrucciones de gentle-ai (ODD, RDD, Engram) | 23.800 | 23.800 | 23.800 |
| Contrato de wildev-ai | 1.000 | 1.400 | 1.700 |
| Reglas de ECC siempre cargadas | 6.400 | 3.000 | 3.000 |
| Lista de agentes | 4.700 (80) | 1.000 (18) | 1.000 (18) |
| Lista de skills | 13.100 (163) | 1.200 (21) | 1.200 (21) |
| Lista de comandos | 4.400 (99) | 300 (7) | 300 (8) |
| **Total** | **53.400** | **30.800** | **31.100** |

Las instrucciones de gentle-ai son ahora más del 75% del total. Su opción de módulos bajo demanda solo existe para instalaciones globales y en la prueba ahorró cerca de un 7%, así que por ahora se mantienen completas.

## Instalación

### Windows (un solo paso)

Abre **PowerShell** (menú Inicio, escribe "PowerShell") y pega:

```powershell
irm https://raw.githubusercontent.com/mcfreeman92/wildev-ai/main/instalar.ps1 | iex
```

O descarga el repositorio como ZIP, descomprímelo y haz doble clic en `instalar.cmd`.

El instalador revisa Git, Node.js, Go y Claude Code, instala lo que falte, te dice qué falló si algo falla, prepara wildev-ai, te pregunta la carpeta y el tipo de proyecto, y termina explicando cómo empezar. Se puede volver a ejecutar. Te pregunta con qué agente vas a trabajar (Claude Code, Codex, OpenCode o Antigravity) e instala solo ese. Necesitas tu propia cuenta o clave de API para él.

### Linux y macOS

Requisitos: `git`, `node` 18+, `npm` y `go` 1.25+ (go solo para compilar `gentle-ai` y `engram` si no los tienes ya).

```bash
git clone https://github.com/mcfreeman92/wildev-ai ~/wildev-ai
~/wildev-ai/scripts/instalar.sh --proyecto /ruta/a/tu/proyecto --perfiles laravel
```

El instalador de gentle-ai pone tu Claude Code en modo "aprobar todo" (`bypassPermissions`); wildev-ai devuelve el modo que tenías.

Para usar también Codex u OpenCode en el mismo proyecto, agrega `--agentes claude-code,codex,opencode` (o solo los que uses). Ver [Codex](#codex) y [OpenCode](#opencode). Cada persona inicia sesión con su propia cuenta: ver [Inicio de sesión](#inicio-de-sesión).

Para ver qué se instalaría sin cambiar nada:

```bash
~/wildev-ai/scripts/instalar.sh --proyecto /ruta/a/tu/proyecto --perfiles laravel --solo-plan
```

Perfiles disponibles (se pueden combinar con comas, por ejemplo `laravel,vue`):

| Perfil | Para qué |
| --- | --- |
| `nucleo` | Base para cualquier proyecto (todos los demás lo incluyen) |
| `laravel` | Laravel / PHP con MySQL |
| `angular` | Angular |
| `vue` | Vue / Nuxt |
| `movil` | React Native, Flutter (Dart), Android (Kotlin) e iOS (Swift) |
| `cpp` | C++ con CMake |
| `csharp` | C# / .NET |
| `qt` | Qt: las piezas de C++ (ECC no trae contenido propio de Qt) |

### Flutter

El perfil `movil` trae lo de Flutter y Dart de ECC, pero el instalador no instala el SDK de Flutter. Instálalo con la [guía oficial](https://docs.flutter.dev/get-started/install/windows) y comprueba con `flutter doctor`.

### Visual Studio y Qt Creator

Son editores: el perfil se elige por el lenguaje (`cpp`, `csharp` o `qt`) y Claude Code trabaja sobre la misma carpeta.

- **Visual Studio:** abre la terminal integrada (Ver > Terminal) en la carpeta del proyecto y escribe `claude`. No conocemos una extensión oficial de Anthropic para Visual Studio; las del Marketplace son de terceros. Visual Studio Code, que es otro programa, sí tiene extensión oficial.
- **Qt Creator:** la terminal funciona igual. Las versiones recientes traen además un [cliente ACP](https://doc.qt.io/qtcreator/creator-how-to-use-acp-client.html) que conecta un agente Claude (Preferences > AI > ACP Servers; necesita Node.js y Claude Code). No hemos probado wildev-ai dentro de ese panel.

Después de instalar, revisa los cambios con `git status` y súbelos cuando quieras.

### Codex

Con `--agentes codex`, gentle-ai instala su parte para Codex (`gentle-ai install --agent codex --scope workspace`) y wildev-ai arregla lo que impide usarla por proyecto:

- gentle-ai deja sus instrucciones en `.codex/AGENTS.md`, pero Codex solo lee el `AGENTS.md` del repositorio. wildev-ai las copia ahí, junto con un contrato para Codex, dentro de un bloque marcado que no toca el resto del archivo.
- Codex corta ese archivo en 32 KB y las instrucciones de gentle-ai pesan unos 100 KB, así que se sube el límite (`project_doc_max_bytes`) en `.codex/config.toml`.
- Las rutas absolutas de `.codex/config.toml` pasan a relativas, y Engram se llama por su nombre.
- De ECC se copian tal cual las skills del perfil a `.agents/skills/` (la versión para Codex cuando ECC la tiene) y sus roles `explorer`, `reviewer` y `docs_researcher` a `.codex/agents/`. El contrato usa `explorer` y `reviewer` cuando gentle-ai pide un explorador o un verificador.

Codex solo aplica `.codex/config.toml` en proyectos marcados como confiables; te lo pregunta la primera vez. Comprobado con Codex 0.180 (`codex debug prompt-input`): ve el contrato, las instrucciones completas de gentle-ai, el protocolo de Engram y las skills de ECC.

Dos diferencias con Claude Code: Codex no tiene hooks por proyecto, así que la memoria se lleva al repo con `engram sync` antes de subir el trabajo; y gentle-ai también deja en tu `~/.codex` un hook de refresco de skills y su telemetría, que no viajan con el repo.

### OpenCode

Con `--agentes opencode` (necesita OpenCode instalado), gentle-ai arma su configuración completa de OpenCode, pero solo lo hace bien en modo global. wildev-ai lo corre en una carpeta aparte de la caché, sin tocar tu `~/.config/opencode`, y lleva el resultado tal cual a la forma de proyecto que OpenCode sí lee:

- `.opencode/opencode.json`: los agentes de gentle-ai (con `gentle-orchestrator` como principal), sus permisos y Engram por su nombre, más los agentes de ECC del perfil con su prompt en `.opencode/prompts/agents/`. Lo que ya tuvieras en ese archivo se respeta.
- `.opencode/AGENTS.md`, skills, comandos y plugins de gentle-ai (el plugin de Engram busca `engram` en el PATH e importa `.engram/` al empezar), y las skills y comandos de ECC del perfil.
- `.opencode/wildev-contrato.md`: el contrato para OpenCode. Cuando gentle-ai pide un verificador independiente, usa el revisor de ECC que toca, con la misma tabla que en Claude Code.

Comprobado con OpenCode 1.19 (`opencode debug config` y `opencode debug skill`). Si también usas Codex, OpenCode lee el `AGENTS.md` de la raíz; el bloque de Codex le dice que lo ignore. OpenCode instala por su cuenta las dependencias de los plugins en `.opencode/node_modules`, que su propio `.gitignore` deja fuera del repo.

### Antigravity (Gemini con tu cuenta de Google)

Google cerró Gemini CLI para las cuentas personales en junio de 2026; con cuenta de Google ahora se usa [Antigravity CLI](https://antigravity.google/docs/cli/install) (`agy`). Con `--agentes antigravity`, gentle-ai instala su parte en una carpeta aparte de la caché y wildev-ai la lleva a `.agents/`, que es lo que Antigravity lee en un proyecto: reglas, skills, agentes, Engram (`mcp_config.json`) y el contrato, más las skills, agentes y reglas de ECC del perfil. En Windows el instalador de wildev-ai instala `agy`; en Linux y macOS instálalo antes. Probado: que los archivos quedan instalados. **No probado:** una sesión real de Antigravity.

### Otros modelos: DeepSeek, Gemini y Muse

Cada persona usa **su propia cuenta o clave**. Tu código se envía al proveedor que elijas, con sus condiciones y sus precios.

| Modelo | Con clave de API | Con tu cuenta |
| --- | --- | --- |
| DeepSeek | `wildev claude deepseek`, u OpenCode | No ofrece |
| Gemini | OpenCode (clave de [AI Studio](https://aistudio.google.com/apikey)) | Antigravity (`agy`). En OpenCode, "Sign in with Google" solo con Google AI Ultra |
| Muse (Meta) | `wildev claude muse`, u OpenCode | Solo en [Muse Code](https://dev.meta.ai/docs/muse-code.md), la herramienta de Meta |

**En OpenCode:** `opencode auth login` (o `/connect` dentro), elige el proveedor y después el modelo con `/models`. wildev-ai ya deja declarado el proveedor de Muse, sin clave.

**En Claude Code** (DeepSeek y Muse publican cómo): guarda tu clave una vez y abre así. Cambia `DEEPSEEK_API_KEY` por `MODEL_API_KEY` para Muse.

```powershell
[Environment]::SetEnvironmentVariable("DEEPSEEK_API_KEY", (Read-Host "Pega tu clave"), "User")
```

En una terminal nueva, dentro del proyecto:

```powershell
wildev claude deepseek
```

En Linux y macOS, define `export DEEPSEEK_API_KEY=...` y corre lo mismo. La clave se usa solo en esa sesión de Claude Code; wildev-ai no la escribe en ningún archivo. Escribir `claude` a secas sigue usando tu cuenta de Claude.

Muse Code no está integrado como agente; según su documentación lee el `AGENTS.md` o `CLAUDE.md` del proyecto y sus skills, pero no lo hemos probado. No uses tu cuenta de Google de Antigravity dentro de otras herramientas: sus condiciones lo prohíben.

**No probado:** ningún modelo real (no tenemos claves).

### Inicio de sesión

Cada persona usa los agentes con **su propia cuenta o su propia clave**. wildev-ai no pide, guarda, copia ni comparte credenciales, y no hay nada en el repo que las contenga.

| Agente | Con tu cuenta | Con tu propia clave de API |
| --- | --- | --- |
| Claude Code | `claude` y luego `/login` con tu cuenta de Claude (Pro, Max, Team o Enterprise) | `ANTHROPIC_API_KEY` en tu entorno |
| Antigravity | `agy` y entra con tu cuenta de Google | — |
| Claude Code en la web | Ya entras con tu cuenta de claude.ai | — |
| Codex | `codex login` con tu cuenta de ChatGPT | `OPENAI_API_KEY` en tu entorno |
| OpenCode | `opencode auth login` con el proveedor que uses | La variable de tu proveedor |

`scripts/sesion.sh` (y `scripts/doctor.sh`) solo preguntan a cada herramienta si hay sesión y con qué método, sin mostrar correos ni claves. Compartir la cuenta o la clave de una persona con otras no está permitido: si un equipo usa wildev-ai, cada quien entra con la suya.

### En la nube (Claude Code en la web)

En la configuración del entorno en la nube, usa como *setup script* el contenido de [`nube/preparar-entorno.sh`](nube/preparar-entorno.sh). Compila `gentle-ai` y `engram` al crear el contenedor y registra Engram; lo demás ya viene en tu repo.

## Sin Claude: elige tu agente

El método de gentle-ai, la memoria Engram y las skills de ECC funcionan con Claude Code, Codex u OpenCode. Siguen siendo solo de Claude Code: los hooks de ECC (incluida la protección de configs de PHP), Engram Git Sync automático, las reglas por lenguaje, los comandos `/cpp-build` y similares en Codex, y el escaneo de AgentShield. gentle-ai admite más agentes; wildev-ai todavía no los integra.

## El comando wildev

El instalador deja `wildev` en `~/.local/bin`; sirve en PowerShell, Git Bash, Linux y macOS.

| Comando | Qué hace |
| --- | --- |
| `wildev iniciar <carpeta>` | Crea un proyecto y le instala wildev-ai |
| `wildev instalar` | Instala o actualiza wildev-ai en el proyecto actual |
| `wildev perfiles` | Lista los perfiles |
| `wildev agentes [lista]` | Muestra o cambia tu agente |
| `wildev claude deepseek` o `muse` | Abre Claude Code con ese modelo y tu clave |
| `wildev diagnostico` | Revisa la instalación |
| `wildev sesion` | Dice si cada agente tiene tu sesión |
| `wildev escanear` | Escaneo de seguridad |
| `wildev actualizar` | Descarga la última versión |
| `wildev ayuda` | Muestra la lista |

Funciona igual con Claude Code, Codex u OpenCode: agrega `--agentes codex` (o `opencode`) y los perfiles con `--perfiles cpp,csharp`.

## Uso diario

Abre tu proyecto en Claude Code y pide lo que necesites. El protocolo ODD de gentle-ai decide si la tarea es pequeña (se hace directo) o grande (crea `odd/tasks/<feature>.md` para poder retomarla), cuándo vale la pena un subagente y qué tan profunda debe ser la revisión. Los agentes y comandos de ECC (`/ecc:plan`, `/build-fix`, `/code-review`, revisores por lenguaje) quedan disponibles como herramientas dentro de ese flujo. Engram recuerda las decisiones entre sesiones.

## Mantenimiento

```bash
scripts/doctor.sh --proyecto /ruta/a/tu/proyecto     # diagnóstico de solo lectura, con escaneo de seguridad
scripts/escanear.sh --proyecto /ruta/...             # solo el escaneo de seguridad (AgentShield)
scripts/sesion.sh --proyecto /ruta/...               # si cada agente tiene sesión iniciada
node scripts/medir-contexto.js --proyecto /ruta/...  # cuánto contexto carga cada pieza
scripts/actualizar-upstream.sh                       # qué cambió en los originales
scripts/actualizar-upstream.sh --aplicar             # mover los pines al último commit
npm test                                             # pruebas de la capa de integración
scripts/probar-ejemplo.sh laravel laravel claude-code,codex,opencode  # instalación completa en un proyecto de ejemplo temporal
```

## Plan

- **Fase 1 (0.1):** instalador único, perfiles por stack, capa de integración, soporte para la nube y diagnóstico.
- **Fase 2 (0.2 y 0.3):** contexto ligero (de unos 53 mil a 31 mil tokens) y revisores de ECC como verificadores independientes de gentle-ai. En 0.4 se suma la protección de las configs de PHP con reglas de Hookify (la idea quedó redactada para proponerla a ECC).
- **Fase 3 (0.5):** aprendizaje con `/learn-eval` de ECC guardado en Engram con tu aprobación, y escaneo de seguridad con AgentShield.
- **Fase 4 (0.6 y 0.7):** Codex y OpenCode en el mismo proyecto, y revisión de que cada persona entre con su propia cuenta.
- **0.8:** instalador de Windows en un paso, perfiles `cpp`, `csharp` y `qt`, y restauración del modo de permisos. En 0.8.1, Flutter en el perfil `movil`. En 0.11.0, DeepSeek, Gemini y Muse, y Antigravity como cuarto agente. En 0.10.0, eliges tu agente y solo se instala ese. En 0.9.0, el comando `wildev`, y cada release publicado trae sus comandos de instalación, probados antes de publicarse.

## Autoría

Alan Buscaglia (gentle-ai y Engram), Affaan Mustafa (ECC), Claude (análisis e implementación) y El Wifre (idea y dirección). Ver [CREDITOS.md](CREDITOS.md).

## Licencia

MIT para el código propio de wildev-ai ([LICENSE](LICENSE)). gentle-ai, Engram y ECC conservan su propia licencia MIT ([licencias/](licencias/)).

Gentle AI™ y Engram™ son marcas de Alan Buscaglia, usadas aquí solo para indicar el origen de cada componente.
