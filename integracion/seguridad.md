# Escaneo de seguridad con AgentShield

wildev-ai revisa la configuración del agente en cada proyecto con [AgentShield](https://github.com/affaan-m/agentshield), de Affaan Mustafa (MIT), el mismo escáner que recomienda la skill `security-scan` de ECC. Revisa `CLAUDE.md`, `.claude/settings.json`, hooks, agentes y `.mcp.json` en busca de secretos, permisos amplios, hooks peligrosos y textos que se presten a inyección de instrucciones.

- **Versión fija.** `integracion/agentshield/package-lock.json` fija AgentShield 1.6.0 y todas sus dependencias; se instala con `npm ci --ignore-scripts` en la caché de wildev-ai, no en el proyecto.
- **Solo análisis estático.** wildev-ai no usa `--opus`, `--injection`, `--sandbox` ni `--supply-chain-online`: no llama a la API de Anthropic, no ejecuta hooks y no sale a la red.
- **Base al instalar.** `scripts/instalar.sh` guarda en `.claude/wildev/agentshield-base.json` los hallazgos del estado recién instalado. `scripts/doctor.sh` vuelve a escanear y avisa solo de lo nuevo; falla si aparece algo crítico o alto. Al reinstalar, primero muestra lo nuevo desde la instalación anterior y después guarda la base nueva.
- **Comparación estable.** AgentShield pone la posición del texto en algunos identificadores. La base de wildev-ai compara por gravedad, título, archivo y huella del texto, así que editar otra parte de `CLAUDE.md` no cuenta como hallazgo nuevo.

## Qué marca recién instalado (proyecto `ejemplos/laravel`, 28 dic 2026)

Nota D (53/100): 20 críticos, 41 altos, 127 medios, 11 bajos. Sin secretos y con los servidores MCP en 100. Todo lo que marca viene del diseño de gentle-ai, de ECC o de wildev-ai, y queda aceptado en la base:

| Hallazgo | Cuántos | Por qué se acepta |
| --- | --- | --- |
| Falta una "defensa de prompt" en `CLAUDE.md` y en cada agente | 109 | Es una comprobación de estilo: pide que cada archivo incluya texto contra inyección. Los agentes de gentle-ai y ECC no lo traen y wildev-ai no los modifica. Las protecciones de Claude Code siguen activas. |
| `CLAUDE.md` con instrucciones de seguir "sin preguntar" | 8 | Son frases del flujo de gentle-ai ("continúa los pasos acordados sin pedir aprobación para cada uno"). La lista de rutas prohibidas y los permisos de Claude Code siguen mandando. |
| "Intento de extraer el prompt del sistema" | 2 | Falso positivo: gentle-ai menciona "your system prompt" al explicar cómo cargar skills. |
| Hook que silencia su salida (`>/dev/null 2>&1`) | 2 | Los hooks de Git Sync de Engram que agrega wildev-ai: si `engram` no está instalado, la sesión sigue sin errores. |
| Hooks con comandos largos o encadenados | ~50 | Es la forma en que ECC instala sus hooks: un comando que busca su carpeta y llama a su script. |
| Agentes de más de 5000 caracteres | 9 | Los agentes de revisión de gentle-ai y algunos de ECC son largos. |
| Faltan `chmod 777` y `> /dev/` en la lista de rutas prohibidas | 2 | La lista es la de gentle-ai. Prohibir `> /dev/` bloquearía `2>/dev/null`, que se usa a diario. |
| Archivos de hooks para Codex, Qoder y Antigravity | 3 | Los instala el módulo de hooks de ECC para esos agentes; Claude Code no los lee. |

Con OpenCode se suma un crítico: los permisos de gentle-ai para OpenCode permiten cualquier comando de terminal salvo los remotos (`ssh`, `scp`, `sftp`, `rsync`). Es lo mismo que OpenCode hace sin configuración; quien quiera que pregunte antes puede poner `"*": "ask"` en `.opencode/opencode.json`. OpenCode instala además las dependencias de sus plugins en `.opencode/`, y AgentShield ve en su `package-lock.json` sumas de verificación que confunde con claves. wildev-ai no cuenta lo que git ignora, así que no aparecen como nuevos.

Si quieres el informe completo de tu proyecto: `node ~/.cache/wildev-ai/agentshield/node_modules/ecc-agentshield/dist/index.js scan --path .`
