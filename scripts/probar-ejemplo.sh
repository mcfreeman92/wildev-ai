#!/usr/bin/env bash
# Prueba wildev-ai sobre un proyecto de ejemplo, en una carpeta temporal y con
# un HOME temporal (en Windows también USERPROFILE y AppData), sin tocar ningún
# proyecto real ni tu ~/.claude.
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
# En Windows, Node y Go no miran HOME sino USERPROFILE y AppData.
if command -v cygpath >/dev/null 2>&1; then
  mkdir -p "$HOME/AppData/Roaming" "$HOME/AppData/Local"
  export USERPROFILE="$(cygpath -w "$HOME")"
  export APPDATA="$(cygpath -w "$HOME/AppData/Roaming")"
  export LOCALAPPDATA="$(cygpath -w "$HOME/AppData/Local")"
  unset HOMEDRIVE HOMEPATH
fi
unset GOPATH GOBIN GOCACHE CLAUDE_CONFIG_DIR CODEX_HOME ENGRAM_DATA_DIR XDG_CONFIG_HOME XDG_DATA_HOME XDG_CACHE_HOME
export DO_NOT_TRACK=1 GENTLE_AI_TELEMETRY=0

"$RAIZ/scripts/instalar.sh" --proyecto "$PROYECTO" --perfiles "$PERFILES" --agentes "$AGENTES_IA"
echo
echo "Segunda instalación (debe dejar todo igual):"
cp "$PROYECTO/.claude/settings.json" "$TMP/settings-1.json" 2>/dev/null || true
cp "$PROYECTO/.codex/config.toml" "$TMP/codex-1.toml" 2>/dev/null || true
cp "$PROYECTO/.opencode/opencode.json" "$TMP/opencode-1.json" 2>/dev/null || true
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
case ",$AGENTES_IA," in *,opencode,*)
  cmp -s "$TMP/opencode-1.json" "$PROYECTO/.opencode/opencode.json" && echo "✓ reinstalar no cambia .opencode/opencode.json" || echo "✗ reinstalar cambió .opencode/opencode.json"
  # OpenCode resuelve la configuración que de verdad usaría (sin sesión ni cuenta).
  # A un archivo y no a una tubería: con tubería OpenCode puede cortar la salida.
  (cd "$PROYECTO" && timeout 300 opencode debug config >"$TMP/opencode-config.json" 2>/dev/null)
  node -e '
    const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));
    const ok=(c,m)=>console.log((c?"✓ ":"✗ ")+m);
    ok((j.instructions||[]).includes(".opencode/wildev-contrato.md") && (j.instructions||[]).includes(".opencode/AGENTS.md"), "OpenCode carga el contrato y las instrucciones de gentle-ai");
    ok(j.default_agent==="gentle-orchestrator" && j.agent && j.agent["code-reviewer"] && !String(j.agent["code-reviewer"].prompt||"").startsWith("{file:"), "OpenCode ve el orquestador de gentle-ai y los agentes de ECC con su prompt");
    ok(j.mcp && j.mcp.engram && j.mcp.engram.command[0]==="engram", "OpenCode declara Engram por su nombre");' "$TMP/opencode-config.json" || echo "✗ opencode debug config falló" ;;
esac
case ",$AGENTES_IA," in *,antigravity,*)
  node "$RAIZ/scripts/integrar-antigravity.js" verificar --proyecto "$PROYECTO" ;;
esac
echo
echo "Proyecto de prueba en: $PROYECTO"
