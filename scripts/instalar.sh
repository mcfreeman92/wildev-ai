#!/usr/bin/env bash
# wildev-ai: instala gentle-ai, Engram y ECC (versiones fijadas en upstream.lock.json)
# dentro de un proyecto, y luego aplica la capa de integración.
#
# Uso:
#   scripts/instalar.sh [--proyecto DIR] [--perfiles nucleo,laravel] [--agentes claude-code,codex,opencode,antigravity] [--solo-plan]
#   scripts/instalar.sh --solo-binarios      (solo compila gentle-ai y engram)
#
# Requisitos: git, node 18+, npm y go 1.25+ (go solo si gentle-ai o engram no
# están ya en el PATH). Variables opcionales:
#   WILDEV_CACHE   carpeta para las copias de los proyectos originales
#                  (por defecto ~/.cache/wildev-ai)
#   WILDEV_BIN     dónde dejar los binarios gentle-ai y engram
#                  (por defecto ~/.local/bin; debe estar en el PATH)
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROYECTO="$PWD"
PERFILES="nucleo"
# El agente preferido se guarda con "wildev agentes"; sin nada elegido, Claude Code.
AGENTES_IA="$(cat "$HOME/.config/wildev/agentes" 2>/dev/null || true)"
AGENTES_IA="${AGENTES_IA:-claude-code}"
SOLO_PLAN=0
SOLO_BINARIOS=0
CACHE="${WILDEV_CACHE:-$HOME/.cache/wildev-ai}"
BIN="${WILDEV_BIN:-$HOME/.local/bin}"

while [ $# -gt 0 ]; do
  case "$1" in
    --proyecto) PROYECTO="$2"; shift 2 ;;
    --perfiles|--perfil) PERFILES="$2"; shift 2 ;;
    --agentes|--agente) AGENTES_IA="$2"; shift 2 ;;
    --solo-plan) SOLO_PLAN=1; shift ;;
    --solo-binarios) SOLO_BINARIOS=1; shift ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) echo "opción desconocida: $1" >&2; exit 2 ;;
  esac
done

PROYECTO="$(cd "$PROYECTO" && pwd)"
PATH_ORIGINAL="$PATH"
usa() { case ",$AGENTES_IA," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }
for a in ${AGENTES_IA//,/ }; do
  case "$a" in claude-code|codex|opencode|antigravity) ;; *) echo "agente no soportado todavía: $a (usa claude-code, codex, opencode o antigravity)" >&2; exit 2 ;; esac
done
paso() { printf '\n==> %s\n' "$*"; }
falla() { printf 'wildev-ai: %s\n' "$*" >&2; exit 1; }
if usa opencode && ! command -v opencode >/dev/null 2>&1; then
  falla "para --agentes opencode hace falta OpenCode instalado (el instalador de gentle-ai lo exige)"
fi

command -v git >/dev/null || falla "falta git"
command -v node >/dev/null || falla "falta node 18 o más"
command -v npm >/dev/null || falla "falta npm"
[ "$(node -p 'Number(process.versions.node.split(".")[0])')" -ge 18 ] || falla "se necesita node 18 o más"
[ "$SOLO_BINARIOS" = 1 ] || git -C "$PROYECTO" rev-parse --show-toplevel >/dev/null 2>&1 || falla "$PROYECTO no es un repositorio git"

# Las rutas van como argumento y no dentro del código: Git Bash (Windows) convierte
# /c/... a C:/... solo en los argumentos y variables de entorno.
pin() { node -p "require(process.argv[1]).proyectos['$1'].$2" "$RAIZ/upstream.lock.json"; }
PERFIL_JSON="$(node "$RAIZ/scripts/integrar.js" perfil --perfiles "$PERFILES")"
campo() { node -e "const p=JSON.parse(process.argv[1]);const v=$1;process.stdout.write(Array.isArray(v)?v.join(','):String(v))" "$PERFIL_JSON"; }
COMPONENTES="$(campo 'p.gentleAi.componentes')"
PERSONA="$(campo 'p.gentleAi.persona')"
MODULOS="$(campo 'p.ecc.modulos')"
AGENTES="$(campo 'p.ecc.agentes')"
SKILLS="$(campo 'p.ecc.skills')"
REGLAS="$(campo 'p.ecc.reglas.lenguajes')"

echo "wildev-ai · proyecto: $PROYECTO · perfiles: $PERFILES · agentes: $AGENTES_IA"
echo "  gentle-ai $(pin gentle-ai commit | cut -c1-12): componentes $COMPONENTES, persona $PERSONA"
echo "  engram    $(pin engram commit | cut -c1-12)"
echo "  ECC       $(pin ecc commit | cut -c1-12): módulos $MODULOS"
echo "            agentes $AGENTES"
echo "            skills $SKILLS"
echo "            reglas common${REGLAS:+,$REGLAS}"
[ "$SOLO_PLAN" = 1 ] && { echo; echo "(solo plan: no se instaló nada)"; exit 0; }

# Copia un proyecto original en el commit fijado, sin historia.
traer() {
  local nombre="$1" repo commit dir
  repo="$(pin "$nombre" repo)"; commit="$(pin "$nombre" commit)"; dir="$CACHE/$nombre"
  if [ -d "$dir/.git" ] && [ "$(git -C "$dir" rev-parse HEAD 2>/dev/null)" = "$commit" ]; then
    echo "$nombre ya está en $commit"
  else
    rm -rf "$dir"; mkdir -p "$dir"
    git -C "$dir" init -q
    # Sin conversión a CRLF: lo que se compila y copia debe ser igual al original.
    git -C "$dir" config core.autocrlf false
    git -C "$dir" config core.longpaths true
    git -C "$dir" remote add origin "$repo"
    GIT_LFS_SKIP_SMUDGE=1 git -C "$dir" fetch -q --depth 1 origin "$commit"
    GIT_LFS_SKIP_SMUDGE=1 git -C "$dir" checkout -q FETCH_HEAD
  fi
}

compilar() {
  local nombre="$1" paquete="$2" binario="$3"
  if command -v "$binario" >/dev/null 2>&1; then echo "$binario ya está en el PATH"; return; fi
  command -v go >/dev/null || falla "falta $binario y no hay go para compilarlo"
  traer "$nombre"
  mkdir -p "$BIN"
  (cd "$CACHE/$nombre" && go build -o "$BIN/$binario$(go env GOEXE)" "$paquete")
}

mkdir -p "$CACHE"
export PATH="$BIN:$PATH"

# En Windows "command -v" puede omitir el .exe, y gentle-ai exige el archivo exacto.
ruta_engram() { local r; r="$(command -v engram)"; if [ -f "$r.exe" ]; then r="$r.exe"; fi; printf %s "$r"; }

paso "1/6 Binarios de gentle-ai y Engram"
compilar gentle-ai ./cmd/gentle-ai gentle-ai
compilar engram ./cmd/engram engram
node "$RAIZ/bin/wildev.js" atajos "$BIN"
[ "$SOLO_BINARIOS" = 1 ] && { echo "binarios y comando wildev listos en $BIN"; exit 0; }

paso "2/6 ECC"
traer ecc
(cd "$CACHE/ecc" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund >/dev/null)

# gentle-ai cambia el modo de permisos personal; se devuelve aunque la instalación falle.
MODO_PREVIO="$CACHE/modo-permisos-previo.json"
restaurar_modo() {
  [ -f "$MODO_PREVIO" ] || return 0
  node "$RAIZ/scripts/integrar.js" restaurar-modo --archivo "$MODO_PREVIO" || echo "Aviso: revisa \"defaultMode\" en ~/.claude/settings.json"
}
if usa claude-code; then
  node "$RAIZ/scripts/integrar.js" guardar-modo --archivo "$MODO_PREVIO"
  trap restaurar_modo EXIT
fi

paso "3/6 gentle-ai en el proyecto (método ODD, RDD, permisos, Engram)"
if usa claude-code; then
  (cd "$PROYECTO" && GENTLE_AI_ENGRAM_BIN="$(ruta_engram)" \
    gentle-ai install --agent claude-code --scope workspace \
    --component "$COMPONENTES" --persona "$PERSONA" </dev/null)
  restaurar_modo
  node "$RAIZ/scripts/integrar.js" guardar-permisos --proyecto "$PROYECTO"
fi
if usa codex; then
  (cd "$PROYECTO" && GENTLE_AI_ENGRAM_BIN="$(ruta_engram)" \
    gentle-ai install --agent codex --scope workspace \
    --component "$COMPONENTES" --persona "$PERSONA" </dev/null)
fi
if usa opencode; then
  # gentle-ai solo arma OpenCode completo en modo global. Se corre en un HOME aparte
  # dentro de la caché, sin tocar tu ~/.config/opencode, y el paso 5 lo lleva a .opencode/.
  COPIA_OC="$CACHE/opencode-gentle"
  mkdir -p "$COPIA_OC"
  (cd "$COPIA_OC" && if command -v cygpath >/dev/null 2>&1; then export USERPROFILE="$(cygpath -w "$COPIA_OC")"; fi && HOME="$COPIA_OC" XDG_CONFIG_HOME="$COPIA_OC/.config" GENTLE_AI_HOME="$COPIA_OC/.gentle-ai" \
    GENTLE_AI_ENGRAM_BIN="$(ruta_engram)" \
    gentle-ai install --agent opencode --scope global \
    --component "$COMPONENTES" --persona "$PERSONA" </dev/null)
fi
if usa antigravity; then
  # gentle-ai solo instala Antigravity en modo global: mismo método, en un HOME aparte,
  # y el paso 5 lo lleva a .agents/.
  COPIA_AGY="$CACHE/antigravity-gentle"
  rm -rf "$COPIA_AGY"
  mkdir -p "$COPIA_AGY"
  (cd "$COPIA_AGY" && if command -v cygpath >/dev/null 2>&1; then export USERPROFILE="$(cygpath -w "$COPIA_AGY")"; fi && HOME="$COPIA_AGY" XDG_CONFIG_HOME="$COPIA_AGY/.config" GENTLE_AI_HOME="$COPIA_AGY/.gentle-ai" \
    GENTLE_AI_ENGRAM_BIN="$(ruta_engram)" \
    gentle-ai install --agent antigravity --scope global \
    --component "$COMPONENTES" --persona "$PERSONA" </dev/null)
fi

paso "4/6 ECC en el proyecto (hooks por su instalador; agentes, comandos, skills y reglas según el perfil)"
if usa claude-code; then
  node "$RAIZ/scripts/integrar.js" preparar-ecc --proyecto "$PROYECTO"
  # Una instalación anterior de ECC con módulos que el perfil ya no usa (por ejemplo
  # los 72 agentes de agents-core) se retira primero con el desinstalador de ECC.
  ESTADO_ECC="$PROYECTO/.claude/ecc/install-state.json"
  if [ -f "$ESTADO_ECC" ] && node -e "
    const s=require(process.argv[1]); const quiero=process.argv[2].split(',');
    const hay=(s.resolution&&s.resolution.selectedModules)||[];
    process.exit(hay.some((m)=>!quiero.includes(m))?0:1)" "$ESTADO_ECC" "$MODULOS"; then
    echo "retirando módulos de ECC que el perfil ya no usa (desinstalador de ECC)"
    (cd "$PROYECTO" && node "$CACHE/ecc/scripts/uninstall.js" --target claude-project >/dev/null)
  fi
  (cd "$PROYECTO" && node "$CACHE/ecc/scripts/install-apply.js" --target claude-project \
    --modules "$MODULOS" --enable-hooks >/dev/null)
  node "$RAIZ/scripts/integrar.js" copiar-ecc --proyecto "$PROYECTO" --perfiles "$PERFILES" --ecc "$CACHE/ecc"
fi
# Para Codex, OpenCode y Antigravity, las piezas de ECC se copian en el paso 5.

paso "5/6 Integración wildev-ai"
if usa claude-code; then
  node "$RAIZ/scripts/integrar.js" aplicar --proyecto "$PROYECTO" --perfiles "$PERFILES"
fi
if usa codex; then
  node "$RAIZ/scripts/integrar-codex.js" aplicar --proyecto "$PROYECTO" --perfiles "$PERFILES" --ecc "$CACHE/ecc"
fi
if usa opencode; then
  node "$RAIZ/scripts/integrar-opencode.js" aplicar --proyecto "$PROYECTO" --perfiles "$PERFILES" \
    --ecc "$CACHE/ecc" --gentle "$COPIA_OC/.config/opencode"
fi
if usa antigravity; then
  node "$RAIZ/scripts/integrar-antigravity.js" aplicar --proyecto "$PROYECTO" --perfiles "$PERFILES" \
    --ecc "$CACHE/ecc" --gentle "$COPIA_AGY/.gemini/config"
fi

# Perfiles elegidos, para que "wildev instalar" no los cambie al reinstalar.
for d in $(usa codex && echo .codex) $(usa opencode && echo .opencode) $(usa antigravity && echo .agents); do
  node -e 'require("fs").writeFileSync(process.argv[1], JSON.stringify({ perfiles: process.argv[2].split(",") }) + "\n")' \
    "$PROYECTO/$d/wildev/perfiles.json" "$PERFILES"
done

paso "6/6 Verificación"
if usa claude-code; then node "$RAIZ/scripts/integrar.js" verificar --proyecto "$PROYECTO"; fi
if usa codex; then node "$RAIZ/scripts/integrar-codex.js" verificar --proyecto "$PROYECTO"; fi
if usa opencode; then node "$RAIZ/scripts/integrar-opencode.js" verificar --proyecto "$PROYECTO"; fi
if usa antigravity; then node "$RAIZ/scripts/integrar-antigravity.js" verificar --proyecto "$PROYECTO"; fi
echo
echo "Inicio de sesión (cada persona con su propia cuenta o clave; wildev-ai no guarda credenciales):"
bash "$RAIZ/scripts/sesion.sh" --proyecto "$PROYECTO" --agentes "$AGENTES_IA" || true
echo
echo "Escaneo de seguridad de la configuración (AgentShield):"
if ! usa claude-code; then
  echo "(solo revisa la configuración de Claude Code; no aplica a los agentes elegidos)"
elif [ "${WILDEV_SIN_ESCANEO:-0}" = 1 ]; then
  echo "(omitido por WILDEV_SIN_ESCANEO=1)"
else
  # Si ya había una base, primero muestra lo nuevo desde la instalación anterior.
  if [ -f "$PROYECTO/.claude/wildev/agentshield-base.json" ]; then
    bash "$RAIZ/scripts/escanear.sh" --proyecto "$PROYECTO" || true
  fi
  bash "$RAIZ/scripts/escanear.sh" --proyecto "$PROYECTO" --guardar-base \
    || echo "Aviso: no pude correr AgentShield (¿sin conexión a npm?). Corre scripts/escanear.sh más tarde."
fi
if usa claude-code; then
  echo
  echo "Contexto que se carga al abrir el proyecto en Claude Code (aproximado):"
  node "$RAIZ/scripts/medir-contexto.js" --proyecto "$PROYECTO"
fi

if ! PATH="$PATH_ORIGINAL" command -v gentle-ai >/dev/null 2>&1 || ! PATH="$PATH_ORIGINAL" command -v engram >/dev/null 2>&1; then
  printf '\nAviso: %s no está en tu PATH. Los hooks llaman a gentle-ai y engram por su nombre.\nAgrega esta línea a tu ~/.bashrc o ~/.zshrc:\n  export PATH="%s:$PATH"\n' "$BIN" "$BIN"
fi

cat <<FIN

Listo. Revisa los cambios con "git status" y súbelos cuando quieras: la configuración de
tus agentes y, más adelante, .engram/ viajan con el repositorio.
FIN
