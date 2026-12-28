#!/usr/bin/env bash
# Muestra qué cambió en gentle-ai, Engram y ECC desde los commits fijados.
# Con --aplicar, mueve los pines de upstream.lock.json al último commit de main.
#   scripts/actualizar-upstream.sh [--aplicar]
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for nombre in gentle-ai engram ecc; do
  repo="$(node -p "require('$RAIZ/upstream.lock.json').proyectos['$nombre'].repo")"
  fijo="$(node -p "require('$RAIZ/upstream.lock.json').proyectos['$nombre'].commit")"
  ultimo="$(git ls-remote "$repo" HEAD | cut -f1)"
  if [ "$fijo" = "$ultimo" ]; then echo "$nombre: al día ($fijo)"; continue; fi
  echo "$nombre: fijado ${fijo:0:12}, último ${ultimo:0:12} → $repo/compare/${fijo:0:12}...${ultimo:0:12}"
  if [ "${1:-}" = "--aplicar" ]; then
    node -e "const f='$RAIZ/upstream.lock.json';const j=require(f);j.proyectos['$nombre'].commit='$ultimo';require('fs').writeFileSync(f,JSON.stringify(j,null,2)+'\n')"
    echo "  pin actualizado; prueba con scripts/instalar.sh en un proyecto de prueba antes de subirlo"
  fi
done

# AgentShield se fija por versión de npm, con todas sus dependencias en un lock.
fija="$(node -p "require('$RAIZ/upstream.lock.json').proyectos.agentshield.version")"
ultima="$(npm view ecc-agentshield version 2>/dev/null || echo '?')"
if [ "$fija" = "$ultima" ]; then echo "agentshield: al día ($fija)"; else
  echo "agentshield: fijada $fija, última $ultima. Para moverla: cambia la versión en integracion/agentshield/package.json y en upstream.lock.json, y corre 'npm install --package-lock-only --ignore-scripts' en esa carpeta."
fi
