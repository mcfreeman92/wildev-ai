#!/usr/bin/env bash
# Revisa que cada agente del proyecto tenga sesión iniciada por la persona que lo
# usa, con su propia cuenta o su propia clave de API. wildev-ai nunca pide, guarda,
# copia ni comparte credenciales: solo pregunta a cada herramienta su estado, y no
# muestra correos, claves ni tokens.
#   scripts/sesion.sh [--proyecto DIR] [--agentes claude-code,codex,opencode,antigravity]
set -uo pipefail
PROYECTO="$PWD"; AGENTES_IA=""
while [ $# -gt 0 ]; do
  case "$1" in
    --proyecto) PROYECTO="$2"; shift 2 ;;
    --agentes) AGENTES_IA="$2"; shift 2 ;;
    *) echo "opción desconocida: $1" >&2; exit 2 ;;
  esac
done
if [ -z "$AGENTES_IA" ]; then
  [ -d "$PROYECTO/.claude/wildev" ] && AGENTES_IA="claude-code"
  [ -d "$PROYECTO/.codex/wildev" ] && AGENTES_IA="${AGENTES_IA:+$AGENTES_IA,}codex"
  [ -d "$PROYECTO/.opencode/wildev" ] && AGENTES_IA="${AGENTES_IA:+$AGENTES_IA,}opencode"
  [ -d "$PROYECTO/.agents/wildev" ] && AGENTES_IA="${AGENTES_IA:+$AGENTES_IA,}antigravity"
fi
faltan=0

for a in ${AGENTES_IA//,/ }; do
  case "$a" in
    claude-code)
      if ! command -v claude >/dev/null 2>&1; then echo "! Claude Code no está instalado aquí"; faltan=1; continue; fi
      metodo="$(claude auth status --json 2>/dev/null | node -e '
        let s=""; process.stdin.on("data",(d)=>s+=d).on("end",()=>{
          try { const j=JSON.parse(s); process.stdout.write(j.loggedIn ? (j.authMethod==="api_key" ? "clave de API propia" + (j.apiKeySource ? " (" + j.apiKeySource + ")" : "") : "cuenta de Claude") : ""); }
          catch (e) { process.stdout.write(""); } })')"
      if [ -n "$metodo" ]; then echo "✓ Claude Code: sesión iniciada con $metodo"
      else echo "! Claude Code: sin sesión. Corre 'claude' y usa /login con tu cuenta de Claude, o define tu propia ANTHROPIC_API_KEY"; faltan=1; fi ;;
    codex)
      if ! command -v codex >/dev/null 2>&1; then echo "! Codex no está instalado aquí"; faltan=1; continue; fi
      if codex login status >/dev/null 2>&1; then echo "✓ Codex: sesión iniciada"
      else echo "! Codex: sin sesión. Corre 'codex login' con tu cuenta, o define tu propia OPENAI_API_KEY"; faltan=1; fi ;;
    opencode)
      if ! command -v opencode >/dev/null 2>&1; then echo "! OpenCode no está instalado aquí"; faltan=1; continue; fi
      creds="$(opencode auth list 2>/dev/null | sed 's/\x1b\[[0-9;]*m//g' | grep -Eo '[0-9]+ credentials?' | head -1 | grep -Eo '^[0-9]+')"
      if [ "${creds:-0}" -gt 0 ] || [ -n "${ANTHROPIC_API_KEY:-}" ] || [ -n "${OPENAI_API_KEY:-}" ] || [ -n "${DEEPSEEK_API_KEY:-}" ] || [ -n "${GEMINI_API_KEY:-}" ] || [ -n "${MODEL_API_KEY:-}" ]; then echo "✓ OpenCode: hay un proveedor configurado"
      else echo "! OpenCode: sin proveedor. Corre 'opencode auth login' con tu propia cuenta o clave"; faltan=1; fi ;;
    antigravity)
      if ! command -v agy >/dev/null 2>&1; then echo "! Antigravity CLI no está instalado aquí"; faltan=1; continue; fi
      echo "· Antigravity: no ofrece cómo consultar la sesión. Corre 'agy' y entra con TU cuenta de Google" ;;
    *) echo "! agente desconocido: $a" ;;
  esac
done
[ -z "$AGENTES_IA" ] && echo "(no encontré agentes instalados por wildev-ai en $PROYECTO)"
exit $faltan
