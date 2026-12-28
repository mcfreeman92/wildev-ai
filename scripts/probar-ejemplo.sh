#!/usr/bin/env bash
# Prueba wildev-ai sobre un proyecto de ejemplo, en una carpeta temporal y con
# un HOME temporal, sin tocar ningún proyecto real ni tu ~/.claude.
#   scripts/probar-ejemplo.sh [ejemplo] [perfiles] [agentes]
#   scripts/probar-ejemplo.sh laravel laravel claude-code,codex
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EJEMPLO="${1:-laravel}"
PERFILES="${2:-$EJEMPLO}"
AGENTES_IA="${3:-claude-code}"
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

"$RAIZ/scripts/instalar.sh" --proyecto "$PROYECTO" --perfiles "$PERFILES" --agentes "$AGENTES_IA"
echo
echo "Segunda instalación (debe dejar todo igual):"
cp "$PROYECTO/.claude/settings.json" "$TMP/settings-1.json" 2>/dev/null || true
cp "$PROYECTO/.codex/config.toml" "$TMP/codex-1.toml" 2>/dev/null || true
"$RAIZ/scripts/instalar.sh" --proyecto "$PROYECTO" --perfiles "$PERFILES" --agentes "$AGENTES_IA" >/dev/null
if [ -f "$TMP/settings-1.json" ]; then
node -e "const a=require(process.argv[1]),b=require(process.argv[2]);const o=(x)=>JSON.stringify(x,Object.keys(x).sort());process.exit(JSON.stringify(a)===JSON.stringify(b)||o(a)===o(b)?0:1)" \
  "$TMP/settings-1.json" "$PROYECTO/.claude/settings.json" && echo "✓ reinstalar no cambia la configuración" || echo "✗ reinstalar cambió .claude/settings.json"
fi
"$RAIZ/scripts/escanear.sh" --proyecto "$PROYECTO" | sed 's/^/  /'
case ",$AGENTES_IA," in *,claude-code,*)
  [ -f "$PROYECTO/.claude/commands/learn-eval.md" ] && grep -q "mem_save" "$PROYECTO/.claude/CLAUDE.md" \
    && echo "✓ /learn-eval instalado y el contrato guarda lo aprobado en Engram" || echo "✗ falta /learn-eval o su regla en el contrato" ;;
esac
case ",$AGENTES_IA," in *,codex,*)
  cmp -s "$TMP/codex-1.toml" "$PROYECTO/.codex/config.toml" && echo "✓ reinstalar no cambia .codex/config.toml" || echo "✗ reinstalar cambió .codex/config.toml"
  # Si Codex está instalado, confirma qué instrucciones le llegan de verdad (sin sesión ni cuenta).
  if command -v codex >/dev/null 2>&1; then
    printf '\n[projects."%s"]\ntrust_level = "trusted"\n' "$PROYECTO" >> "$HOME/.codex/config.toml"
    (cd "$PROYECTO" && codex debug prompt-input hola 2>/dev/null) | node -e '
      const d=JSON.parse(require("fs").readFileSync(0,"utf8")); const t=JSON.stringify(d);
      const ok=(c,m)=>console.log((c?"✓ ":"✗ ")+m);
      ok(t.includes("wildev-ai: contrato de integración (Codex)") && t.includes("Remote operation authorization"), "Codex lee AGENTS.md completo, con el contrato y gentle-ai");
      ok(t.includes(".agents/skills") && t.includes("tdd-workflow"), "Codex ve las skills de ECC");
      ok(t.includes("Engram Persistent Memory"), "Codex carga el protocolo de Engram de gentle-ai");' || echo "✗ codex debug prompt-input falló"
  fi ;;
esac
echo
echo "Proyecto de prueba en: $PROYECTO"
