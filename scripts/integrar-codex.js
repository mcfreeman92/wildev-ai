#!/usr/bin/env node
'use strict';
// Capa de integración de wildev-ai para Codex. gentle-ai instala su parte con
// `gentle-ai install --agent codex --scope workspace`; aquí se arreglan los choques
// que aparecen al usarlo por proyecto y se copian las piezas de ECC para Codex.
//
//   node scripts/integrar-codex.js aplicar   --proyecto DIR --perfiles a,b --ecc DIR
//   node scripts/integrar-codex.js verificar --proyecto DIR

const fs = require('fs');
const path = require('path');
const w = require('./integrar.js');

const INICIO = '<!-- wildev-ai:codex -->';
const FIN = '<!-- /wildev-ai:codex -->';
// Codex corta el AGENTS.md del proyecto en 32 KiB; las instrucciones de gentle-ai
// pesan unos 100 KB.
const MAX_BYTES_AGENTS = 262144;

function rutasCodex(proyecto) {
  const codex = path.join(proyecto, '.codex');
  return {
    codex,
    config: path.join(codex, 'config.toml'),
    agentsGentle: path.join(codex, 'AGENTS.md'),
    agentsRaiz: path.join(proyecto, 'AGENTS.md'),
    registro: path.join(codex, 'wildev', 'ecc-copiados.json'),
  };
}

// ---------- config.toml (edición por líneas, sin dependencias) ----------

function separar(toml) {
  const lineas = toml.split('\n');
  const i = lineas.findIndex((l) => /^\s*\[/.test(l));
  return i < 0 ? { arriba: lineas, resto: [] } : { arriba: lineas.slice(0, i), resto: lineas.slice(i) };
}

// Las rutas absolutas que escribe gentle-ai no sirven en otra máquina. Codex resuelve
// las relativas desde la carpeta .codex, y busca engram en el PATH por su nombre.
function configPortable(toml, dirCodex) {
  // En Windows la ruta puede venir con "\", "\\" (escapada en TOML) o "/".
  const normal = (s) => s.split(path.sep).join('/').replace(/\/{2,}/g, '/');
  const prefijo = `${normal(path.resolve(dirCodex))}/`;
  let { arriba, resto } = separar(toml);
  arriba = arriba.map((l) => {
    const m = l.match(/^(\s*(?:model_instructions_file|experimental_compact_prompt_file)\s*=\s*)"([^"]+)"\s*$/);
    if (m && normal(m[2]).startsWith(prefijo)) return `${m[1]}"${normal(m[2]).slice(prefijo.length)}"`;
    return l;
  });
  if (!arriba.some((l) => /^\s*project_doc_max_bytes\s*=/.test(l))) {
    arriba.unshift(`project_doc_max_bytes = ${MAX_BYTES_AGENTS}`);
  }
  let enEngram = false;
  resto = resto.map((l) => {
    if (/^\s*\[/.test(l)) enEngram = /^\s*\[mcp_servers\.engram\]\s*$/.test(l);
    const m = enEngram && l.match(/^(\s*command\s*=\s*)"([^"]+)"\s*$/);
    if (m && path.isAbsolute(m[2]) && /^engram(\.exe)?$/i.test(path.basename(m[2]))) return `${m[1]}"engram"`;
    return l;
  });
  return [...arriba, ...resto].join('\n');
}

// Lee los bloques [agents.<rol>] del config.toml de referencia de ECC.
function rolesEcc(raizEcc) {
  const texto = fs.readFileSync(path.join(raizEcc, '.codex', 'config.toml'), 'utf8');
  const roles = {};
  let actual = null;
  for (const l of texto.split('\n')) {
    const h = l.match(/^\s*\[agents\.([a-z_]+)\]\s*$/);
    if (h) { actual = h[1]; roles[actual] = []; continue; }
    if (/^\s*\[/.test(l)) { actual = null; continue; }
    if (actual && /^\s*(description|config_file)\s*=/.test(l)) roles[actual].push(l.trim());
  }
  return roles;
}

function agregarRoles(toml, roles, quiero) {
  const lineas = toml.replace(/\s*$/, '').split('\n');
  const nuevos = [];
  for (const rol of quiero) {
    if (!roles[rol]) throw new Error(`ECC no define el rol de Codex ${rol}`);
    if (lineas.some((l) => l.trim() === `[agents.${rol}]`)) continue;
    nuevos.push('', `[agents.${rol}]`, ...roles[rol]);
  }
  if (!nuevos.length) return `${lineas.join('\n')}\n`;
  const i = lineas.findIndex((l) => l.trim() === '[mcp_servers.engram]');
  if (i < 0) return `${[...lineas, ...nuevos].join('\n')}\n`;
  return `${[...lineas.slice(0, i), ...nuevos.slice(1), '', ...lineas.slice(i)].join('\n')}\n`;
}

// ---------- piezas de ECC para Codex ----------

function planCodex(perfil, raizEcc) {
  const plan = [];
  const falta = [];
  const agregarDir = (origen, destino) => {
    for (const f of w.archivosDe(origen)) plan.push([f, path.join(destino, path.relative(origen, f))]);
  };
  for (const s of (perfil.ecc || {}).skills || []) {
    // ECC mantiene en .agents/skills la versión para Codex de algunas skills.
    const paraCodex = path.join(raizEcc, '.agents', 'skills', s);
    const general = path.join(raizEcc, 'skills', s);
    if (fs.existsSync(paraCodex)) agregarDir(paraCodex, path.join('.agents', 'skills', s));
    else if (fs.existsSync(general)) agregarDir(general, path.join('.agents', 'skills', s));
    else falta.push(`skills/${s}`);
  }
  const roles = rolesEcc(raizEcc);
  for (const rol of ((perfil.codex || {}).roles || [])) {
    const linea = (roles[rol] || []).find((l) => l.startsWith('config_file'));
    if (!linea) { falta.push(`.codex rol ${rol}`); continue; }
    const rel = linea.match(/"([^"]+)"/)[1];
    plan.push([path.join(raizEcc, '.codex', rel), path.join('.codex', rel)]);
  }
  return { plan, falta, roles };
}

// ---------- AGENTS.md del repositorio ----------

function contratoCodex(perfil) {
  return fs.readFileSync(path.join(w.RAIZ_WILDEV, 'integracion', 'CONTRATO-codex.md'), 'utf8')
    .replace('{{PERFILES}}', (perfil.nombres || []).join(', ') || 'nucleo').trim();
}

function bloqueAgents(perfil, textoGentle) {
  return `${INICIO}\n${contratoCodex(perfil)}\n\n${textoGentle.trim()}\n${FIN}\n`;
}

function insertarBloque(original, bloque) {
  const texto = original || '';
  const i = texto.indexOf(INICIO);
  const f = texto.indexOf(FIN);
  if (i >= 0 && f > i) return texto.slice(0, i) + bloque + texto.slice(f + FIN.length).replace(/^\n/, '');
  return texto.trim() ? `${texto.replace(/\s*$/, '\n\n')}${bloque}` : bloque;
}

// ---------- comandos ----------

function aplicar(proyecto, nombresPerfiles, raizEcc) {
  const r = rutasCodex(proyecto);
  if (!fs.existsSync(r.config)) throw new Error('no encuentro .codex/config.toml: corre antes gentle-ai install --agent codex --scope workspace');
  const perfil = w.resolverPerfiles(nombresPerfiles);
  const cambios = [];

  const { plan, falta, roles } = planCodex(perfil, raizEcc);
  const copia = w.copiarConRegistro(proyecto, plan, r.registro);
  cambios.push(`piezas de ECC para Codex: ${copia.copiados} archivos (skills en .agents/skills, roles en .codex/agents)`);

  const antes = fs.readFileSync(r.config, 'utf8');
  const despues = agregarRoles(configPortable(antes, r.codex), roles, (perfil.codex || {}).roles || []);
  if (despues !== antes) fs.writeFileSync(r.config, despues);
  cambios.push('.codex/config.toml sin rutas absolutas, con Engram por su nombre y los roles de ECC');

  const gentle = fs.existsSync(r.agentsGentle) ? fs.readFileSync(r.agentsGentle, 'utf8') : '';
  const original = fs.existsSync(r.agentsRaiz) ? fs.readFileSync(r.agentsRaiz, 'utf8') : '';
  const nuevo = insertarBloque(original, bloqueAgents(perfil, gentle));
  if (nuevo !== original) fs.writeFileSync(r.agentsRaiz, nuevo);
  cambios.push(`instrucciones de gentle-ai y contrato en AGENTS.md (${Math.round(Buffer.byteLength(nuevo) / 1024)} KB; Codex lee hasta ${MAX_BYTES_AGENTS / 1024} KB)`);

  return { cambios, copia, falta };
}

function verificar(proyecto) {
  const r = rutasCodex(proyecto);
  const res = [];
  const ok = (c, t) => res.push({ ok: !!c, texto: t });
  const config = fs.existsSync(r.config) ? fs.readFileSync(r.config, 'utf8') : '';
  ok(config, '.codex/config.toml existe');
  const absolutas = config.split('\n').filter((l) => /=\s*"(\/|[A-Za-z]:|\\)/.test(l));
  ok(config && absolutas.length === 0, `.codex/config.toml sin rutas absolutas (${absolutas.length} encontradas)`);
  ok(/\[mcp_servers\.engram\][^[]*command\s*=\s*"engram"/.test(config), 'Engram declarado para Codex por su nombre');
  const m = config.match(/^\s*project_doc_max_bytes\s*=\s*(\d+)/m);
  const raiz = fs.existsSync(r.agentsRaiz) ? fs.readFileSync(r.agentsRaiz, 'utf8') : '';
  ok(raiz.includes(INICIO) && raiz.includes('<!-- gentle-ai:'), 'AGENTS.md trae el contrato y las instrucciones de gentle-ai');
  ok(m && Number(m[1]) >= Buffer.byteLength(raiz), 'Codex lee AGENTS.md completo (project_doc_max_bytes alcanza)');
  for (const linea of config.split('\n')) {
    const f = linea.match(/^\s*(?:model_instructions_file|experimental_compact_prompt_file|config_file)\s*=\s*"([^"]+)"/);
    if (f) ok(fs.existsSync(path.join(r.codex, f[1])), `existe .codex/${f[1]}`);
  }
  const registro = w.leerJson(r.registro, null);
  ok(registro && Object.keys(registro.archivos || {}).length > 0, 'piezas de ECC para Codex copiadas');
  return res;
}

function opcion(args, nombre, defecto) {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : defecto;
}

function principal(argv) {
  const [sub, ...args] = argv;
  const proyecto = path.resolve(opcion(args, 'proyecto', process.cwd()));
  if (sub === 'aplicar') {
    const perfiles = opcion(args, 'perfiles', 'nucleo').split(',').map((s) => s.trim()).filter(Boolean);
    const raizEcc = path.resolve(opcion(args, 'ecc', ''));
    const { cambios, copia, falta } = aplicar(proyecto, perfiles, raizEcc);
    for (const c of cambios) process.stdout.write(`✓ ${c}\n`);
    for (const o of copia.omitidos) process.stdout.write(`! no se tocó ${o}: ya existía y no lo puso wildev-ai\n`);
    for (const f of falta) process.stdout.write(`! no existe en ECC: ${f}\n`);
    return 0;
  }
  if (sub === 'verificar') {
    let fallo = false;
    for (const x of verificar(proyecto)) {
      process.stdout.write(`${x.ok ? '✓' : '✗'} [codex] ${x.texto}\n`);
      if (!x.ok) fallo = true;
    }
    return fallo ? 1 : 0;
  }
  process.stderr.write('uso: integrar-codex.js aplicar|verificar --proyecto <dir> [--perfiles a,b] [--ecc <dir>]\n');
  return 2;
}

if (require.main === module) {
  try { process.exit(principal(process.argv.slice(2))); } catch (e) {
    process.stderr.write(`wildev-ai: ${e.message}\n`);
    process.exit(1);
  }
}

module.exports = { configPortable, rolesEcc, agregarRoles, planCodex, insertarBloque, bloqueAgents, aplicar, verificar, INICIO, FIN, MAX_BYTES_AGENTS };
