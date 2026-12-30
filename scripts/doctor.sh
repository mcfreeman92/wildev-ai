#!/usr/bin/env bash
# Diagnóstico de solo lectura de wildev-ai y de los tres proyectos que integra.
#   scripts/doctor.sh [--proyecto DIR]
set -uo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROYECTO="$PWD"; if [ "${1:-}" = "--proyecto" ]; then PROYECTO="$2"; fi
CACHE="${WILDEV_CACHE:-$HOME/.cache/wildev-ai}"
estado=0

echo "== wildev-ai"
if [ -d "$PROYECTO/.claude/wildev" ]; then node "$RAIZ/scripts/integrar.js" verificar --proyecto "$PROYECTO" || estado=1; fi
if [ -d "$PROYECTO/.codex/wildev" ]; then node "$RAIZ/scripts/integrar-codex.js" verificar --proyecto "$PROYECTO" || estado=1; fi
if [ -d "$PROYECTO/.opencode/wildev" ]; then node "$RAIZ/scripts/integrar-opencode.js" verificar --proyecto "$PROYECTO" || estado=1; fi

if [ -d "$PROYECTO/.agents/wildev" ]; then node "$RAIZ/scripts/integrar-antigravity.js" verificar --proyecto "$PROYECTO" || estado=1; fi

echo; echo "== Inicio de sesión (cada persona con su propia cuenta o clave)"
bash "$RAIZ/scripts/sesion.sh" --proyecto "$PROYECTO" || true

echo; echo "== binarios"
for b in gentle-ai engram; do
  if command -v "$b" >/dev/null 2>&1; then echo "✓ $b: $("$b" version 2>/dev/null | head -1)"; else echo "✗ $b no está en el PATH"; estado=1; fi
done

echo; echo "== gentle-ai doctor"
(cd "$PROYECTO" && gentle-ai doctor 2>&1 | tail -5) || estado=1

echo; echo "== engram doctor"
(cd "$PROYECTO" && engram doctor 2>&1 | tail -5) || estado=1

echo; echo "== ECC doctor"
if [ ! -d "$PROYECTO/.claude/wildev" ]; then
  echo "(solo aplica a Claude Code)"
elif [ -f "$CACHE/ecc/scripts/ecc.js" ]; then
  (cd "$PROYECTO" && node "$CACHE/ecc/scripts/ecc.js" doctor --target claude-project 2>&1 | sed -n '1,8p')
  echo "(Es normal que ECC marque .claude/settings.json como modificado: la integración lo ajusta.)"
else
  echo "✗ no encuentro ECC en $CACHE/ecc; corre scripts/instalar.sh"; estado=1
fi

echo; echo "== Seguridad (AgentShield)"
if [ -d "$PROYECTO/.claude/wildev" ]; then bash "$RAIZ/scripts/escanear.sh" --proyecto "$PROYECTO" || estado=1; else echo "(solo aplica a Claude Code)"; fi
exit $estado
