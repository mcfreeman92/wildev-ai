#!/usr/bin/env bash
# Escaneo de seguridad de la configuración del proyecto (.claude/, CLAUDE.md, .mcp.json)
# con AgentShield de Affaan Mustafa (MIT), en la versión fijada en
# integracion/agentshield/package-lock.json. Solo análisis estático: no usa la API
# de Anthropic ni corre los hooks.
#   scripts/escanear.sh [--proyecto DIR] [--guardar-base]
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROYECTO="$PWD"; GUARDAR=0
while [ $# -gt 0 ]; do
  case "$1" in
    --proyecto) PROYECTO="$(cd "$2" && pwd)"; shift 2 ;;
    --guardar-base) GUARDAR=1; shift ;;
    *) echo "opción desconocida: $1" >&2; exit 2 ;;
  esac
done
CACHE="${WILDEV_CACHE:-$HOME/.cache/wildev-ai}"
DIR="$CACHE/agentshield"
BASE="$PROYECTO/.claude/wildev/agentshield-base.json"

# Instala AgentShield con npm ci (versiones exactas del lock, sin scripts de instalación).
if ! cmp -s "$RAIZ/integracion/agentshield/package-lock.json" "$DIR/package-lock.json" || [ ! -f "$DIR/node_modules/ecc-agentshield/dist/index.js" ]; then
  mkdir -p "$DIR"
  cp "$RAIZ/integracion/agentshield/package.json" "$RAIZ/integracion/agentshield/package-lock.json" "$DIR/"
  (cd "$DIR" && npm ci --ignore-scripts --omit=dev --no-audit --no-fund >/dev/null)
fi
VERSION="$(node -p "require(process.argv[1]).version" "$DIR/node_modules/ecc-agentshield/package.json")"

INFORME="$(mktemp)"; trap 'rm -f "$INFORME"' EXIT
# AgentShield sale con código distinto de 0 cuando encuentra algo; eso no es un error aquí.
node "$DIR/node_modules/ecc-agentshield/dist/index.js" scan --path "$PROYECTO" --format json -o "$INFORME" >/dev/null 2>&1 || true
[ -s "$INFORME" ] || { echo "✗ AgentShield no generó informe" >&2; exit 1; }

if [ "$GUARDAR" = 1 ]; then
  mkdir -p "$(dirname "$BASE")"
  node "$RAIZ/scripts/seguridad.js" guardar --informe "$INFORME" --base "$BASE" --proyecto "$PROYECTO" --version "$VERSION"
elif [ -f "$BASE" ]; then
  node "$RAIZ/scripts/seguridad.js" comparar --informe "$INFORME" --base "$BASE" --proyecto "$PROYECTO"
else
  node "$RAIZ/scripts/seguridad.js" resumen --informe "$INFORME" --proyecto "$PROYECTO"
  echo "(No hay base guardada; scripts/instalar.sh la crea.)"
fi
