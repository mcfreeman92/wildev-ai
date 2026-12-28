# wildev-ai

**Un solo entorno de desarrollo con IA para Claude Code, que integra lo mejor de gentle-ai, Engram y ECC.**

wildev-ai no reinventa nada. Toma tres proyectos que ya funcionan y los hace trabajar juntos:

| Proyecto original | Qué aporta a wildev-ai |
| --- | --- |
| **Gentle AI™** ([gentle-ai](https://github.com/Gentleman-Programming/gentle-ai)), de Alan Buscaglia | El método: ODD (tareas dimensionadas por riesgo), delegar solo con una razón, test-first por regla, revisión RDD proporcional al riesgo y lista de rutas prohibidas |
| **Engram™** ([engram](https://github.com/Gentleman-Programming/engram)), de Alan Buscaglia | La memoria persistente entre sesiones, por MCP, con Git Sync hacia el repo |
| **ECC** ([everything-claude-code](https://github.com/affaan-m/everything-claude-code)), de Affaan Mustafa | La caja de herramientas: agentes especialistas, comandos, reglas por lenguaje, hooks de calidad y skills por stack |

wildev-ai está basado en estos proyectos y es compatible con ellos, pero no es un proyecto oficial de ninguno. Ver [CREDITOS.md](CREDITOS.md).

## Qué hace wildev-ai

1. **Instala los tres en tu proyecto**, cada uno con su propio instalador y en una versión fija (`upstream.lock.json`).
2. **Resuelve los choques entre ellos.** Al instalarlos juntos en un proyecto de prueba encontramos cuatro, y la capa de integración (`scripts/integrar.js`) los arregla:
   - Los permisos de gentle-ai se guardan en tu carpeta personal y no viajan con el repo; wildev-ai copia las rutas prohibidas al proyecto.
   - ECC escribe rutas absolutas en sus hooks, que fallan en otra máquina o en la nube; wildev-ai las cambia por `CLAUDE_PROJECT_DIR`.
   - Engram queda registrado con la ruta absoluta del binario; wildev-ai lo declara en `.mcp.json` por su nombre.
   - Las instrucciones de los dos se contradicen (memoria, flujo de trabajo, atribución de commits); wildev-ai agrega un **contrato de integración** a `.claude/CLAUDE.md` que dice quién manda en cada caso, y desactiva los hooks de ECC que duplican a gentle-ai o Engram.
3. **Funciona en la nube.** Todo lo que necesita queda dentro del repo (`.claude/`, `.mcp.json` y la memoria de Engram en `.engram/`), así que Claude Code en la web lo encuentra igual que tu laptop.

Detalle de cada choque y su solución: [integracion/conflictos.md](integracion/conflictos.md).

## Instalación

Requisitos: `git`, `node` 18+, `npm` y `go` 1.25+ (go solo para compilar `gentle-ai` y `engram` si no los tienes ya).

```bash
git clone https://github.com/mcfreeman92/wildev-ai ~/wildev-ai
~/wildev-ai/scripts/instalar.sh --proyecto /ruta/a/tu/proyecto --perfiles laravel
```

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
| `movil` | React Native, Android (Kotlin) e iOS (Swift) |

Después de instalar, revisa los cambios con `git status` y súbelos cuando quieras.

### En la nube (Claude Code en la web)

En la configuración del entorno en la nube, usa como *setup script* el contenido de [`nube/preparar-entorno.sh`](nube/preparar-entorno.sh). Compila `gentle-ai` y `engram` al crear el contenedor y registra Engram; lo demás ya viene en tu repo.

## Uso diario

Abre tu proyecto en Claude Code y pide lo que necesites. El protocolo ODD de gentle-ai decide si la tarea es pequeña (se hace directo) o grande (crea `odd/tasks/<feature>.md` para poder retomarla), cuándo vale la pena un subagente y qué tan profunda debe ser la revisión. Los agentes y comandos de ECC (`/ecc:plan`, `/build-fix`, `/code-review`, revisores por lenguaje) quedan disponibles como herramientas dentro de ese flujo. Engram recuerda las decisiones entre sesiones.

## Mantenimiento

```bash
scripts/doctor.sh --proyecto /ruta/a/tu/proyecto     # diagnóstico de solo lectura de los cuatro
scripts/actualizar-upstream.sh                       # qué cambió en los originales
scripts/actualizar-upstream.sh --aplicar             # mover los pines al último commit
npm test                                             # pruebas de la capa de integración
```

## Plan

- **Fase 1 (esta versión, 0.1.0):** instalador único, perfiles por stack, capa de integración, soporte para la nube y diagnóstico.
- **Fase 2:** curar los agentes y skills de ECC para cargar solo los de tu stack, y conectar los revisores de ECC como evidencia dentro de las lentes de revisión de gentle-ai.
- **Fase 3:** aprendizaje continuo de ECC (instincts) guardado en Engram y aprobado por ti, y escaneo de seguridad del propio entorno.
- **Fase 4:** soporte para otros agentes (Codex, OpenCode), que gentle-ai y ECC ya manejan.

## Autoría

Alan Buscaglia (gentle-ai y Engram), Affaan Mustafa (ECC), Claude (análisis e implementación) y El Wifre (idea y dirección). Ver [CREDITOS.md](CREDITOS.md).

## Licencia

MIT para el código propio de wildev-ai ([LICENSE](LICENSE)). gentle-ai, Engram y ECC conservan su propia licencia MIT ([licencias/](licencias/)).

Gentle AI™ y Engram™ son marcas de Alan Buscaglia, usadas aquí solo para indicar el origen de cada componente.
