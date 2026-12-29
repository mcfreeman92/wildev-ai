#!/usr/bin/env node
'use strict';
// Capa de integración de wildev-ai. No reemplaza a gentle-ai, Engram ni ECC: corre
// después de sus instaladores y resuelve los choques entre ellos.
//
//   node scripts/integrar.js guardar-permisos --proyecto <dir>
//   node scripts/integrar.js aplicar --proyecto <dir> --perfiles nucleo,laravel
//   node scripts/integrar.js copiar-ecc --proyecto <dir> --perfiles a,b --ecc <checkout de ECC>
//   node scripts/integrar.js preparar-ecc --proyecto <dir>   (antes de reinstalar ECC)
//   node scripts/integrar.js verificar --proyecto <dir>
//
// Solo usa Node (18+), sin dependencias.
const fs = require('fs');
const path = require('path');

const RAIZ_WILDEV = path.resolve(__dirname, '..');
const MARCA_INICIO = '<!-- wildev-ai:contrato -->';
const MARCA_FIN = '<!-- /wildev-ai:contrato -->';
const DUENO = 'wildev-ai';
const CMD_SYNC_IMPORTAR = 'command -v engram >/dev/null 2>&1 && engram sync --import >/dev/null 2>&1 || true';
const CMD_SYNC_EXPORTAR = 'command -v engram >/dev/null 2>&1 && engram sync >/dev/null 2>&1 || true';

// ---------- utilidades ----------

function leerJson(ruta, defecto = null) {
  try { return JSON.parse(fs.readFileSync(ruta, 'utf8')); } catch (_) { return defecto; }
}

function escribirJson(ruta, objeto) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, JSON.stringify(objeto, null, 2) + '\n');
}

function unicos(lista) { return [...new Set(lista.filter(Boolean))]; }

// ---------- perfiles ----------

function cargarPerfil(nombre, visitados = new Set()) {
  if (visitados.has(nombre)) throw new Error(`herencia circular en el perfil ${nombre}`);
  visitados.add(nombre);
  const ruta = path.join(RAIZ_WILDEV, 'perfiles', `${nombre}.json`);
  const p = leerJson(ruta);
  if (!p) throw new Error(`no existe el perfil "${nombre}" (${ruta})`);
  const base = p.hereda ? cargarPerfil(p.hereda, visitados) : {};
  return combinarPerfiles(base, p);
}

function combinarPerfiles(a, b) {
  const ea = a.ecc || {}; const eb = b.ecc || {};
  const ga = a.gentleAi || {}; const gb = b.gentleAi || {};
  return {
    nombres: unicos([...(a.nombres || []), ...(b.nombres || [])]),
    gentleAi: {
      componentes: unicos([...(ga.componentes || []), ...(gb.componentes || [])]),
      persona: gb.persona || ga.persona || 'neutral',
    },
    ecc: {
      modulos: unicos([...(ea.modulos || []), ...(eb.modulos || [])]),
      agentes: unicos([...(ea.agentes || []), ...(eb.agentes || [])]),
      comandos: unicos([...(ea.comandos || []), ...(eb.comandos || [])]),
      skills: unicos([...(ea.skills || []), ...(eb.skills || [])]),
      reglas: {
        comunes: unicos([...((ea.reglas || {}).comunes || []), ...((eb.reglas || {}).comunes || [])]),
        lenguajes: unicos([...((ea.reglas || {}).lenguajes || []), ...((eb.reglas || {}).lenguajes || [])]),
      },
      hooksDesactivados: { ...(ea.hooksDesactivados || {}), ...(eb.hooksDesactivados || {}) },
      entorno: { ...(ea.entorno || {}), ...(eb.entorno || {}) },
    },
    hookify: unicos([...(a.hookify || []), ...(b.hookify || [])]),
    codex: { roles: unicos([...((a.codex || {}).roles || []), ...((b.codex || {}).roles || [])]) },
    nube: { ...(a.nube || {}), ...(b.nube || {}) },
    atribucion: b.atribucion || a.atribucion || 'ninguna',
  };
}

function resolverPerfiles(lista) {
  return lista.reduce((acc, nombre) => {
    const p = cargarPerfil(nombre);
    p.nombres = [nombre];
    return combinarPerfiles(acc, p);
  }, {});
}

// ---------- choque 1: los permisos de gentle-ai no viajan con el repo ----------
// gentle-ai escribe su lista de rutas prohibidas en ~/.claude/settings.json, aun con
// --scope workspace. En la nube esa carpeta se borra en cada sesión, así que copiamos
// solo las listas "deny" y "ask" al settings.json del proyecto. No copiamos
// "defaultMode" ni "allow": esas son decisiones de cada persona, no del repo.

function combinarPermisos(guardados, actuales) {
  const g = guardados || {}; const a = actuales || {};
  const resultado = { ...a };
  for (const clave of ['deny', 'ask']) {
    const lista = unicos([...(g[clave] || []), ...(a[clave] || [])]);
    if (lista.length) resultado[clave] = lista;
  }
  return Object.keys(resultado).length ? resultado : undefined;
}

// gentle-ai además pone "defaultMode": "bypassPermissions" (aprobar todo sin preguntar)
// en la configuración personal de quien instala. Se anota el valor de antes y se
// devuelve al terminar. Si una instalación se cortó, manda lo anotado la primera vez.

function ajustesPersonales(home) { return path.join(home, '.claude', 'settings.json'); }

function guardarModo(archivo, home = require('os').homedir()) {
  if (fs.existsSync(archivo)) return leerJson(archivo, {});
  const ruta = ajustesPersonales(home);
  const settings = leerJson(ruta);
  // Un settings.json que existe y no se puede leer no se toca después.
  const legible = !!settings || !fs.existsSync(ruta);
  const previo = { legible, modo: ((settings || {}).permissions || {}).defaultMode ?? null };
  escribirJson(archivo, previo);
  return previo;
}

function restaurarModo(archivo, home = require('os').homedir()) {
  const previo = leerJson(archivo);
  if (!previo) return 'sin-datos';
  const ruta = ajustesPersonales(home);
  const settings = leerJson(ruta);
  let resultado = 'igual';
  if (previo.legible && settings) {
    const permisos = settings.permissions || {};
    if ((permisos.defaultMode ?? null) !== previo.modo) {
      if (previo.modo === null) delete permisos.defaultMode; else permisos.defaultMode = previo.modo;
      settings.permissions = permisos;
      if (!Object.keys(permisos).length) delete settings.permissions;
      escribirJson(ruta, settings);
      resultado = 'restaurado';
    } else if (previo.modo === 'bypassPermissions') resultado = 'ya-estaba';
  }
  fs.unlinkSync(archivo);
  return resultado;
}

// ---------- choque 2: ECC escribe rutas absolutas en sus hooks ----------
// El instalador de ECC para proyectos incrusta la ruta absoluta de .claude/ en
// base64 dentro de cada comando. En otra máquina o en la nube esa ruta no existe.
// La cambiamos por CLAUDE_PROJECT_DIR, que Claude Code define al correr hooks.

const RUTA_PORTABLE = "(process.env.CLAUDE_PROJECT_DIR?require('path').join(process.env.CLAUDE_PROJECT_DIR,'.claude'):'')";

// Windows nombra una misma carpeta de varias formas (nombre corto 8.3 como
// USUARI~1, o la unidad en minúscula): se comparan las rutas ya resueltas.
function rutaReal(ruta) {
  try { return fs.realpathSync.native(ruta); } catch (_) { return ruta; }
}

function canonica(ruta) {
  const real = path.resolve(rutaReal(ruta));
  return process.platform === 'win32' ? real.toLowerCase() : real;
}

function hacerPortable(comando, rutaClaude) {
  if (typeof comando !== 'string') return comando;
  const buscada = canonica(rutaClaude);
  return comando.replace(/Buffer\.from\('([A-Za-z0-9+/=]+)','base64'\)\.toString\('utf8'\)/g,
    (todo, b64) => (canonica(Buffer.from(b64, 'base64').toString('utf8')) === buscada ? RUTA_PORTABLE : todo));
}

// Inverso de hacerPortable: antes de volver a correr el instalador de ECC hay que
// devolver sus hooks a la forma que él escribió; si no, los ve "modificados" y se
// niega a actualizarlos.
function deshacerPortable(comando, rutaClaude) {
  if (typeof comando !== 'string') return comando;
  const b64 = Buffer.from(rutaReal(rutaClaude), 'utf8').toString('base64');
  return comando.split(RUTA_PORTABLE).join(`Buffer.from('${b64}','base64').toString('utf8')`);
}

function recorrerComandos(hooks, funcion) {
  for (const lista of Object.values(hooks || {})) {
    for (const grupo of lista || []) {
      for (const h of grupo.hooks || []) {
        if (h && typeof h.command === 'string') h.command = funcion(h.command);
      }
    }
  }
}

// En Windows, gentle-ai escribe en PowerShell el hook que refresca su registro de
// skills, y ese comando no existe en la nube (Linux). Volvemos a la forma de bash que
// gentle-ai usa en los demás sistemas; en Windows, Claude Code la corre con Git Bash.
const CMD_SKILLS = 'gentle-ai skill-registry refresh --quiet --no-gitignore --cwd "${CLAUDE_PROJECT_DIR:-$PWD}" || true';

function sinPowershell(comando) {
  return comando.startsWith('powershell ') && comando.includes('gentle-ai skill-registry refresh') ? CMD_SKILLS : comando;
}

// ---------- memoria en la nube: Engram Git Sync ----------

function quitarHooksPropios(hooks) {
  for (const evento of Object.keys(hooks)) {
    hooks[evento] = (hooks[evento] || []).filter((g) =>
      !(g.hooks || []).some((h) => h.command === CMD_SYNC_IMPORTAR || h.command === CMD_SYNC_EXPORTAR));
    if (!hooks[evento].length) delete hooks[evento];
  }
}

function agregarHooksNube(hooks) {
  hooks.SessionStart = hooks.SessionStart || [];
  hooks.SessionStart.unshift({ matcher: 'startup|resume', hooks: [{ type: 'command', command: CMD_SYNC_IMPORTAR, timeout: 30 }] });
  hooks.Stop = hooks.Stop || [];
  hooks.Stop.push({ matcher: '', hooks: [{ type: 'command', command: CMD_SYNC_EXPORTAR, timeout: 30, async: true }] });
}

// ---------- contexto ligero: piezas sueltas de ECC ----------
// El instalador de ECC trabaja por módulos enteros: pedir 13 skills trae unas 150,
// y los agentes llegan los 72 juntos. ECC documenta en su README otra vía: copiar
// del repositorio solo las piezas que se necesitan. wildev-ai usa el instalador de
// ECC solo para sus hooks y copia el resto, sin cambiar ni un byte, según el perfil.
// Lo copiado queda registrado en .claude/wildev/ecc-copiados.json para poder
// actualizarlo o retirarlo sin tocar archivos que no sean suyos.

const crypto = require('crypto');

function sha256(ruta) { return crypto.createHash('sha256').update(fs.readFileSync(ruta)).digest('hex'); }

function archivosDe(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const ruta = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...archivosDe(ruta)); else if (e.isFile()) out.push(ruta);
  }
  return out;
}

// Lista de pares [origen en ECC, destino relativo a .claude/] para un perfil.
function planEcc(perfil, raizEcc) {
  const plan = [];
  const falta = [];
  const e = perfil.ecc || {};
  const agregar = (origen, destino) => {
    if (!fs.existsSync(origen)) { falta.push(path.relative(raizEcc, origen)); return; }
    if (fs.statSync(origen).isDirectory()) {
      for (const f of archivosDe(origen)) plan.push([f, path.join(destino, path.relative(origen, f))]);
    } else plan.push([origen, destino]);
  };
  for (const a of e.agentes || []) agregar(path.join(raizEcc, 'agents', `${a}.md`), path.join('agents', `${a}.md`));
  for (const c of e.comandos || []) agregar(path.join(raizEcc, 'commands', `${c}.md`), path.join('commands', `${c}.md`));
  for (const s of e.skills || []) agregar(path.join(raizEcc, 'skills', s), path.join('skills', s));
  for (const r of (e.reglas || {}).comunes || []) agregar(path.join(raizEcc, 'rules', 'common', `${r}.md`), path.join('rules', 'ecc', 'common', `${r}.md`));
  for (const l of (e.reglas || {}).lenguajes || []) agregar(path.join(raizEcc, 'rules', l), path.join('rules', 'ecc', l));
  return { plan, falta };
}

// Copia pares [origen, destino relativo a base] llevando un registro con el sha256 de
// lo que copió: no pisa archivos ajenos y retira lo que ya no se pide si nadie lo cambió.
function copiarConRegistro(base, plan, rutaRegistro, origenNombre = 'ECC') {
  const previo = (leerJson(rutaRegistro, {}) || {}).archivos || {};
  const nuevos = {};
  const conservados = [];
  const omitidos = [];

  for (const [origen, relLocal] of plan) {
    // Siempre con "/": el registro viaja con el repo y se lee en otros sistemas.
    const rel = relLocal.split(path.sep).join('/');
    const destino = path.join(base, rel);
    if (fs.existsSync(destino)) {
      const actual = sha256(destino);
      const eraNuestro = previo[rel] && previo[rel] === actual;
      const igual = actual === sha256(origen);
      if (!eraNuestro && !igual) { omitidos.push(rel); continue; }
    }
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(origen, destino);
    nuevos[rel] = sha256(destino);
  }

  let retirados = 0;
  for (const [rel, hash] of Object.entries(previo)) {
    if (nuevos[rel]) continue;
    const destino = path.join(base, rel);
    if (!fs.existsSync(destino)) continue;
    if (sha256(destino) !== hash) { conservados.push(rel); continue; }
    fs.unlinkSync(destino);
    retirados += 1;
    let dir = path.dirname(destino);
    while (dir.startsWith(base) && dir !== base && fs.readdirSync(dir).length === 0) {
      fs.rmdirSync(dir); dir = path.dirname(dir);
    }
  }

  escribirJson(rutaRegistro, { origen: origenNombre, archivos: nuevos });
  return { copiados: Object.keys(nuevos).length, retirados, omitidos, conservados };
}

function copiarEcc(proyecto, perfil, raizEcc) {
  const r = rutas(proyecto);
  const { plan, falta } = planEcc(perfil, raizEcc);
  const res = copiarConRegistro(r.claude, plan, path.join(r.claude, 'wildev', 'ecc-copiados.json'));
  return { ...res, falta };
}

// ---------- reglas de Hookify propias ----------
// Hookify es el sistema de reglas por proyecto de ECC. wildev-ai pone ahí lo que la
// protección de ECC aún no cubre (configs de PHP). Las reglas viajan con el repo, y
// Hookify ignora las que están en git salvo que ECC_HOOKIFY_ALLOW_TRACKED=1.

const PREFIJO_HOOKIFY = 'hookify.wildev-';

function aplicarHookify(proyecto, perfil, settings) {
  const r = rutas(proyecto);
  const quiero = perfil.hookify || [];
  const cambios = [];
  for (const nombre of quiero) {
    const origen = path.join(RAIZ_WILDEV, 'integracion', 'hookify', nombre);
    if (!fs.existsSync(origen)) throw new Error(`no existe la regla de Hookify ${nombre}`);
    const destino = path.join(r.claude, nombre);
    const nuevo = fs.readFileSync(origen, 'utf8').replace(/\r\n/g, '\n');
    if (!fs.existsSync(destino) || fs.readFileSync(destino, 'utf8') !== nuevo) {
      fs.mkdirSync(r.claude, { recursive: true });
      fs.writeFileSync(destino, nuevo);
      cambios.push(nombre);
    }
  }
  // Retira reglas propias que el perfil ya no pide.
  let retiradas = 0;
  for (const nombre of fs.existsSync(r.claude) ? fs.readdirSync(r.claude) : []) {
    if (nombre.startsWith(PREFIJO_HOOKIFY) && nombre.endsWith('.local.md') && !quiero.includes(nombre)) {
      fs.unlinkSync(path.join(r.claude, nombre));
      retiradas += 1;
    }
  }
  settings.env = settings.env || {};
  if (quiero.length) settings.env.ECC_HOOKIFY_ALLOW_TRACKED = '1';
  else if (settings.env.ECC_HOOKIFY_ALLOW_TRACKED === '1' && !fs.readdirSync(r.claude).some((n) => /^hookify\..+\.local\.md$/.test(n))) {
    delete settings.env.ECC_HOOKIFY_ALLOW_TRACKED;
  }
  return { cambios, retiradas };
}

// ---------- cachés que no deben subirse ----------
// gentle-ai regenera su registro de skills en .atl/ en cada mensaje (lo llama con
// --no-gitignore). Es una caché local, así que la dejamos fuera del repo.

const IGNORAR = ['.atl/'];

function ignorarCaches(proyecto) {
  const ruta = path.join(proyecto, '.gitignore');
  const actual = fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8') : '';
  const lineas = actual.split(/\r?\n/).map((l) => l.trim());
  const faltan = IGNORAR.filter((p) => !lineas.includes(p) && !lineas.includes(`/${p}`));
  if (!faltan.length) return false;
  const bloque = `${actual && !actual.endsWith('\n') ? '\n' : ''}\n# wildev-ai: cachés generadas\n${faltan.join('\n')}\n`;
  fs.writeFileSync(ruta, actual + bloque);
  return true;
}

// ---------- choque 3: reglas que se contradicen en CLAUDE.md ----------

// Tabla de verificadores según los agentes de ECC que de verdad quedaron instalados.
function verificadores(perfil, claudeDir, estaInstalado) {
  const t = leerJson(path.join(RAIZ_WILDEV, 'integracion', 'verificadores.json'), null);
  if (!t) return '';
  // Con la carpeta .claude a mano, manda lo que de verdad quedó instalado.
  const instalado = estaInstalado || ((a) => (claudeDir
    ? fs.existsSync(path.join(claudeDir, 'agents', `${a}.md`))
    : (perfil.ecc.agentes || []).includes(a)));
  const porDefecto = instalado(t.porDefecto) ? `\`${t.porDefecto}\`` : 'el verificador genérico de gentle-ai';
  const filasRiesgo = Object.entries(t.porRiesgo).map(([n, r]) => {
    let agente;
    if (r.agente === '@lenguaje') agente = 'el revisor del lenguaje del cambio';
    else if (instalado(r.agente)) agente = `\`${r.agente}\``;
    else agente = `${porDefecto} (${r.agente} no está instalado)`;
    return `  - Riesgo (${n}) ${r.tema}: ${agente}.`;
  });
  const lenguajes = t.porLenguaje.filter((l) => instalado(l.agente));
  const filasLenguaje = lenguajes.map((l) => `  - ${l.archivos}: \`${l.agente}\``);
  return ['- Tabla de quién verifica, según el riesgo que nombra el cambio:', ...filasRiesgo,
    '- Revisor del lenguaje, según los archivos que cambian (si mezclan lenguajes, el del archivo con más riesgo):',
    ...filasLenguaje, `  - ${filasLenguaje.length ? 'otros archivos' : 'cualquier archivo'}: ${porDefecto}`].join('\n');
}

function contrato(perfil, claudeDir) {
  let texto = fs.readFileSync(path.join(RAIZ_WILDEV, 'integracion', 'CONTRATO.md'), 'utf8');
  const atribucion = perfil.atribucion === 'claude'
    ? fs.readFileSync(path.join(RAIZ_WILDEV, 'integracion', 'atribucion-claude.md'), 'utf8').trim()
    : 'La atribución de commits sigue la regla de la persona instalada por gentle-ai.';
  texto = texto
    .replace('{{PERFILES}}', (perfil.nombres || []).join(', ') || 'nucleo')
    .replace('{{ATRIBUCION}}', atribucion)
    .replace('{{VERIFICADORES}}', verificadores(perfil, claudeDir))
    .replace('{{HOOKS_DESACTIVADOS}}', Object.entries(perfil.ecc.hooksDesactivados || {})
      .map(([id, razon]) => `- \`${id}\`: ${razon}`).join('\n') || '- ninguno');
  return `${MARCA_INICIO}\n${texto.trim()}\n${MARCA_FIN}\n`;
}

function insertarContrato(claudeMd, bloque) {
  const original = claudeMd || '';
  const i = original.indexOf(MARCA_INICIO);
  const f = original.indexOf(MARCA_FIN);
  if (i >= 0 && f > i) {
    return original.slice(0, i) + bloque + original.slice(f + MARCA_FIN.length).replace(/^\n/, '');
  }
  return original.replace(/\s*$/, '\n\n') + bloque;
}

// ---------- comandos ----------

function rutas(proyecto) {
  const claude = path.join(proyecto, '.claude');
  return {
    claude,
    settings: path.join(claude, 'settings.json'),
    claudeMd: path.join(claude, 'CLAUDE.md'),
    permisosGuardados: path.join(claude, 'wildev', 'permisos-gentle-ai.json'),
    lock: path.join(claude, 'wildev', 'instalacion.json'),
  };
}

function guardarPermisos(proyecto, home = require('os').homedir()) {
  const r = rutas(proyecto);
  const usuario = (leerJson(path.join(home, '.claude', 'settings.json'), {}) || {}).permissions || {};
  const deProyecto = (leerJson(r.settings, {}) || {}).permissions || {};
  const guardados = {
    deny: unicos([...(usuario.deny || []), ...(deProyecto.deny || [])]),
    ask: unicos([...(usuario.ask || []), ...(deProyecto.ask || [])]),
  };
  escribirJson(r.permisosGuardados, guardados);
  return guardados;
}

// ---------- choque 4: Engram queda registrado con una ruta absoluta ----------
// gentle-ai registra el servidor MCP de Engram con la ruta absoluta del binario.
// Para que el repo funcione en otra máquina o en la nube, el proyecto declara
// Engram en .mcp.json llamando al binario por su nombre (desde el PATH).

function mcpPortable(proyecto) {
  const r = rutas(proyecto);
  const rutaMcp = path.join(proyecto, '.mcp.json');
  const actual = leerJson(rutaMcp, { mcpServers: {} }) || { mcpServers: {} };
  actual.mcpServers = actual.mcpServers || {};
  const deGentle = leerJson(path.join(r.claude, 'mcp', 'engram.json'), null);
  const args = (deGentle && Array.isArray(deGentle.args)) ? deGentle.args : ['mcp', '--tools=agent'];
  const deseado = { type: 'stdio', command: 'engram', args };
  const cambio = JSON.stringify(actual.mcpServers.engram) !== JSON.stringify(deseado);
  actual.mcpServers.engram = deseado;
  escribirJson(rutaMcp, actual);
  return cambio;
}

function aplicar(proyecto, nombresPerfiles) {
  const r = rutas(proyecto);
  const perfil = resolverPerfiles(nombresPerfiles);
  const settings = leerJson(r.settings, {});
  const cambios = [];

  const permisos = combinarPermisos(leerJson(r.permisosGuardados), settings.permissions);
  if (JSON.stringify(permisos) !== JSON.stringify(settings.permissions)) {
    settings.permissions = permisos;
    cambios.push('rutas prohibidas de gentle-ai copiadas al proyecto (viajan a la nube)');
  }

  settings.hooks = settings.hooks || {};
  const antes = JSON.stringify(settings.hooks);
  recorrerComandos(settings.hooks, (c) => hacerPortable(c, path.resolve(r.claude)));
  if (JSON.stringify(settings.hooks) !== antes) cambios.push('hooks de ECC sin rutas absolutas (funcionan en la nube)');

  if (JSON.stringify(settings.hooks).includes('powershell -NoProfile')) {
    recorrerComandos(settings.hooks, sinPowershell);
    cambios.push('hook de gentle-ai en bash en vez de PowerShell (funciona en la nube)');
  }

  quitarHooksPropios(settings.hooks);
  if (perfil.nube && perfil.nube.engramGitSync) {
    agregarHooksNube(settings.hooks);
    cambios.push('Engram Git Sync al iniciar y al terminar cada respuesta');
  }

  settings.env = settings.env || {};
  const desactivados = Object.keys(perfil.ecc.hooksDesactivados || {});
  const previos = String(settings.env.ECC_DISABLED_HOOKS || '').split(',').map((s) => s.trim());
  settings.env.ECC_DISABLED_HOOKS = unicos([...previos, ...desactivados]).join(',');
  Object.assign(settings.env, perfil.ecc.entorno || {});
  cambios.push(`hooks de ECC que duplican a gentle-ai o Engram desactivados: ${desactivados.length}`);

  const hk = aplicarHookify(proyecto, perfil, settings);
  if (hk.cambios.length) cambios.push(`reglas de Hookify de wildev-ai: ${hk.cambios.length} (configs de PHP protegidas)`);
  if (hk.retiradas) cambios.push(`reglas de Hookify retiradas: ${hk.retiradas}`);

  escribirJson(r.settings, settings);

  if (mcpPortable(proyecto)) cambios.push('Engram declarado en .mcp.json sin ruta absoluta');
  if (ignorarCaches(proyecto)) cambios.push('cachés generadas (.atl/) agregadas a .gitignore');

  const claudeMd = fs.existsSync(r.claudeMd) ? fs.readFileSync(r.claudeMd, 'utf8') : '';
  fs.writeFileSync(r.claudeMd, insertarContrato(claudeMd, contrato(perfil, r.claude)));
  cambios.push('contrato de integración agregado a .claude/CLAUDE.md');

  const lock = leerJson(path.join(RAIZ_WILDEV, 'upstream.lock.json'), {});
  const version = (leerJson(path.join(RAIZ_WILDEV, 'package.json'), {}) || {}).version;
  escribirJson(r.lock, {
    wildev: version,
    perfiles: perfil.nombres,
    fecha: new Date().toISOString(),
    upstream: Object.fromEntries(Object.entries(lock.proyectos || {}).map(([k, v]) => [k, v.commit])),
  });
  return { perfil, cambios };
}

function verificar(proyecto) {
  const r = rutas(proyecto);
  const settings = leerJson(r.settings);
  const resultados = [];
  const ok = (cond, texto) => resultados.push({ ok: !!cond, texto });
  ok(settings, '.claude/settings.json es JSON válido');
  if (settings) {
    ok(((settings.permissions || {}).deny || []).length > 0, 'la lista de rutas prohibidas de gentle-ai está activa');
    const comandos = [];
    recorrerComandos(settings.hooks, (c) => { comandos.push(c); return c; });
    const absolutos = comandos.filter((c) => /Buffer\.from\('[A-Za-z0-9+/=]+','base64'\)/.test(c));
    ok(absolutos.length === 0, `ningún hook usa rutas absolutas (${absolutos.length} encontrados)`);
    ok(comandos.some((c) => c.includes('gentle-ai review')), 'hooks de revisión de gentle-ai presentes');
    ok(String((settings.env || {}).ECC_DISABLED_HOOKS || '').length > 0, 'hooks duplicados de ECC desactivados');
  }
  const mcp = leerJson(path.join(proyecto, '.mcp.json'));
  ok(mcp && mcp.mcpServers && mcp.mcpServers.engram && !path.isAbsolute(mcp.mcpServers.engram.command),
    'Engram declarado en .mcp.json de forma portable');
  const md = fs.existsSync(r.claudeMd) ? fs.readFileSync(r.claudeMd, 'utf8') : '';
  ok(md.includes(MARCA_INICIO) && md.includes(MARCA_FIN), 'contrato de integración presente en .claude/CLAUDE.md');
  ok(md.includes('<!-- gentle-ai:'), 'instrucciones de gentle-ai presentes en .claude/CLAUDE.md');
  const inicioTabla = md.indexOf('Tabla de quién verifica');
  if (inicioTabla >= 0) {
    const tabla = md.slice(inicioTabla, md.indexOf('\n- Si el agente indicado', inicioTabla));
    const nombrados = unicos([...tabla.matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]));
    const faltan = nombrados.filter((a) => !fs.existsSync(path.join(r.claude, 'agents', `${a}.md`)));
    ok(faltan.length === 0, `los verificadores de ECC nombrados en el contrato están instalados${faltan.length ? ` (faltan: ${faltan.join(', ')})` : ''}`);
  }
  const reglasHk = fs.existsSync(r.claude) ? fs.readdirSync(r.claude).filter((n) => n.startsWith(PREFIJO_HOOKIFY) && n.endsWith('.local.md')) : [];
  if (reglasHk.length) {
    const desactivados = String(((settings || {}).env || {}).ECC_DISABLED_HOOKS || '').split(',');
    ok(((settings || {}).env || {}).ECC_HOOKIFY_ALLOW_TRACKED === '1' && !desactivados.includes('pre:hookify-runtime'),
      `reglas de Hookify de wildev-ai activas (${reglasHk.length})`);
  }
  ok(fs.existsSync(path.join(r.claude, 'ecc', 'install-state.json')), 'ECC instalado en el proyecto');
  return resultados;
}

// ---------- CLI ----------

function opcion(args, nombre, defecto) {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : defecto;
}

function principal(argv) {
  const [sub, ...args] = argv;
  const proyecto = path.resolve(opcion(args, 'proyecto', process.cwd()));
  if (sub === 'guardar-permisos') {
    guardarPermisos(proyecto);
    return 0;
  }
  if (sub === 'guardar-modo') {
    guardarModo(path.resolve(opcion(args, 'archivo', '')));
    return 0;
  }
  if (sub === 'restaurar-modo') {
    const res = restaurarModo(path.resolve(opcion(args, 'archivo', '')));
    if (res === 'restaurado') process.stdout.write('✓ tu modo de permisos de Claude Code quedó como estaba antes de instalar\n');
    if (res === 'ya-estaba') process.stdout.write('! tu ~/.claude/settings.json ya tenía "defaultMode": "bypassPermissions" (aprueba todo sin preguntar). Si no lo pusiste tú, borra esa línea.\n');
    return 0;
  }
  if (sub === 'copiar-ecc') {
    const perfiles = opcion(args, 'perfiles', 'nucleo').split(',').map((x) => x.trim()).filter(Boolean);
    const raizEcc = path.resolve(opcion(args, 'ecc', ''));
    if (!fs.existsSync(path.join(raizEcc, 'agents'))) throw new Error(`no encuentro ECC en ${raizEcc}`);
    const res = copiarEcc(proyecto, resolverPerfiles(perfiles), raizEcc);
    process.stdout.write(`✓ piezas de ECC copiadas según el perfil: ${res.copiados} archivos` + (res.retirados ? `, ${res.retirados} retirados` : '') + '\n');
    for (const o of res.omitidos) process.stdout.write(`! no se tocó ${o}: ya existía y no lo puso wildev-ai\n`);
    for (const c of res.conservados) process.stdout.write(`! se conservó ${c}: el perfil ya no lo pide, pero fue modificado\n`);
    for (const f of res.falta) process.stdout.write(`! no existe en ECC: ${f}\n`);
    return 0;
  }
  if (sub === 'preparar-ecc') {
    const r = rutas(proyecto);
    const settings = leerJson(r.settings);
    if (settings && settings.hooks) {
      recorrerComandos(settings.hooks, (c) => deshacerPortable(c, path.resolve(r.claude)));
      escribirJson(r.settings, settings);
    }
    return 0;
  }
  if (sub === 'aplicar') {
    const perfiles = opcion(args, 'perfiles', 'nucleo').split(',').map((s) => s.trim()).filter(Boolean);
    const { cambios } = aplicar(proyecto, perfiles);
    for (const c of cambios) process.stdout.write(`✓ ${c}\n`);
    return 0;
  }
  if (sub === 'perfil') {
    const perfiles = opcion(args, 'perfiles', 'nucleo').split(',').map((s) => s.trim()).filter(Boolean);
    process.stdout.write(JSON.stringify(resolverPerfiles(perfiles)) + '\n');
    return 0;
  }
  if (sub === 'verificar') {
    let fallo = false;
    for (const r of verificar(proyecto)) {
      process.stdout.write(`${r.ok ? '✓' : '✗'} ${r.texto}\n`);
      if (!r.ok) fallo = true;
    }
    return fallo ? 1 : 0;
  }
  process.stderr.write('uso: integrar.js guardar-permisos|aplicar|perfil|verificar --proyecto <dir> [--perfiles a,b]\n');
  return 2;
}

if (require.main === module) {
  try { process.exit(principal(process.argv.slice(2))); } catch (e) {
    process.stderr.write(`wildev-ai: ${e.message}\n`);
    process.exit(1);
  }
}

module.exports = {
  combinarPermisos, hacerPortable, deshacerPortable, insertarContrato, resolverPerfiles, aplicar, verificar,
  guardarPermisos, guardarModo, restaurarModo, sinPowershell, CMD_SKILLS, mcpPortable, ignorarCaches, planEcc, copiarEcc, copiarConRegistro, archivosDe, leerJson, escribirJson, unicos, sha256, RAIZ_WILDEV, verificadores, aplicarHookify, MARCA_INICIO, MARCA_FIN, CMD_SYNC_IMPORTAR, CMD_SYNC_EXPORTAR, RUTA_PORTABLE,
};
