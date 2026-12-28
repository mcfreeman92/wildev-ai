#!/usr/bin/env bash
# Prueba wildev-ai sobre un proyecto de ejemplo, en una carpeta temporal y con
# un HOME temporal, sin tocar ningún proyecto real ni tu ~/.claude.
#   scripts/probar-ejemplo.sh [ejemplo] [perfiles]
#   scripts/probar-ejemplo.sh laravel laravel
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EJEMPLO="${1:-laravel}"
PERFILES="${2:-$EJEMPLO}"
[ -d "$RAIZ/ejemplos/$EJEMPLO" ] || { echo "no existe ejemplos/$EJEMPLO" >&2; exit 2; }

TMP="$(mktemp -d)"
PROYECTO="$TMP/proyecto"
cp -R "$RAIZ/ejemplos/$EJEMPLO" "$PROYECTO"
git -C "$PROYECTO" init -q
git -C "$PROYECTO" add -A
git -C "$PROYECTO" -c user.name=wildev -c user.email=wildev@example.invalid commit -qm "ejemplo"

export WILDEV_CACHE="${WILDEV_CACHE:-$HOME/.cache/wildev-ai}"
export HOME="$TMP/home"
mkdir -p "$HOME"
export DO_NOT_TRACK=1 GENTLE_AI_TELEMETRY=0

"$RAIZ/scripts/instalar.sh" --proyecto "$PROYECTO" --perfiles "$PERFILES"
echo
echo "Segunda instalación (debe dejar todo igual):"
cp "$PROYECTO/.claude/settings.json" "$TMP/settings-1.json"
"$RAIZ/scripts/instalar.sh" --proyecto "$PROYECTO" --perfiles "$PERFILES" >/dev/null
node -e "const a=require(process.argv[1]),b=require(process.argv[2]);const o=(x)=>JSON.stringify(x,Object.keys(x).sort());process.exit(JSON.stringify(a)===JSON.stringify(b)||o(a)===o(b)?0:1)" \
  "$TMP/settings-1.json" "$PROYECTO/.claude/settings.json" && echo "✓ reinstalar no cambia la configuración" || echo "✗ reinstalar cambió .claude/settings.json"
"$RAIZ/scripts/escanear.sh" --proyecto "$PROYECTO" | sed 's/^/  /'
[ -f "$PROYECTO/.claude/commands/learn-eval.md" ] && grep -q "mem_save" "$PROYECTO/.claude/CLAUDE.md" \
  && echo "✓ /learn-eval instalado y el contrato guarda lo aprobado en Engram" || echo "✗ falta /learn-eval o su regla en el contrato"
echo
echo "Proyecto de prueba en: $PROYECTO"
