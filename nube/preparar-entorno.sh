#!/usr/bin/env bash
# wildev-ai para sesiones de Claude Code en la nube.
#
# Pégalo como "setup script" del entorno en la nube. Corre al crear cada
# contenedor: compila gentle-ai y engram (versiones fijadas) y registra Engram en
# Claude Code. Lo demás ya viaja dentro de tu repo (.claude/, .mcp.json, .engram/).
set -euo pipefail

WILDEV_REPO="${WILDEV_REPO:-https://github.com/mcfreeman92/wildev-ai}"
WILDEV_REF="${WILDEV_REF:-main}"
WILDEV_DIR="${WILDEV_DIR:-$HOME/.cache/wildev-ai/wildev-ai}"

if [ -w /usr/local/bin ]; then export WILDEV_BIN="${WILDEV_BIN:-/usr/local/bin}"; fi

if [ ! -d "$WILDEV_DIR/.git" ]; then
  mkdir -p "$(dirname "$WILDEV_DIR")"
  git clone -q --depth 1 --branch "$WILDEV_REF" "$WILDEV_REPO" "$WILDEV_DIR"
fi

"$WILDEV_DIR/scripts/instalar.sh" --solo-binarios

# Registra el plugin y el MCP de Engram para el usuario de esta sesión.
if command -v engram >/dev/null 2>&1; then
  engram setup claude-code </dev/null >/dev/null 2>&1 || echo "wildev-ai: no se pudo registrar Engram en Claude Code; el .mcp.json del repo sigue funcionando"
fi
