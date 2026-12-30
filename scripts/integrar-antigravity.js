#!/usr/bin/env node
'use strict';
// Capa de integración de wildev-ai para Antigravity CLI (agy), la forma de usar
// Gemini con la cuenta de Google.
//
// gentle-ai solo instala Antigravity en ~/.gemini/config (global). Por eso
// instalar.sh corre gentle-ai dentro de un HOME aparte y aquí se lleva ese
// resultado a .agents/, la carpeta de proyecto que Antigravity sí lee. ECC aporta
// sus skills, agentes y reglas según el perfil, con su propia adaptación a
// Antigravity.
//
//   node scripts/integrar-antigravity.js aplicar --proyecto DIR --perfiles a,b --ecc DIR --gentle DIR
//   node scripts/integrar-antigravity.js verificar --proyecto DIR

const fs = require('fs');
const os = require('os');
const path = require('path');
const w = require('./integrar.js');

const HOOKS_GENTLE = 'gentle-ai-engram-tools';

function rutasAgy(proyecto) {
  const agentes = path.join(proyecto, '.agents');
  return {
    agentes,
    mcp: path.join(agentes, 'mcp_config.json'),
    hooks: path.join(agentes, 'hooks.json'),
    contrato: path.join(agentes, 'rules', 'wildev-contrato.md'),
    registro: path.join(agentes, 'wildev', 'copiados.json'),
  };
}

// gentle-ai cita sus propios archivos en la carpeta personal; en el proyecto están en .agents/.
const rutasDeProyecto = (texto) => texto.split('~/.gemini/config/').join('.agents/');

// Lo que hay que copiar, como [archivo de origen, ruta relativa a .agents/]. Los
// archivos que necesitan cambios se escriben antes en la carpeta temporal.
function planAntigravity(perfil, raizEcc, dirGentle, tmp) {
  const plan = new Map();
  const falta = [];
  const poner = (origen, destino, transformar) => {
    let desde = origen;
    if (transformar) {
      const antes = fs.readFileSync(origen, 'utf8');
      const despues = transformar(antes, origen);
      if (despues !== antes) {
        desde = path.join(tmp, destino);
        fs.mkdirSync(path.dirname(desde), { recursive: true });
        fs.writeFileSync(desde, despues);
      }
    }
    plan.set(destino, desde);
  };

  // gentle-ai, tal como lo deja en ~/.gemini/config.
  for (const d of ['rules', 'skills', 'agents']) {
    const origen = path.join(dirGentle, d);
    if (!fs.existsSync(origen)) continue;
    for (const f of w.archivosDe(origen)) {
      if (path.basename(f).startsWith('.')) continue;
      poner(f, path.join(d, path.relative(origen, f)), f.endsWith('.md') ? rutasDeProyecto : null);
    }
  }

  // ECC: skills (la versión de .agents/skills cuando existe, la misma que usa Codex).
  for (const s of (perfil.ecc || {}).skills || []) {
    const origen = [path.join(raizEcc, '.agents', 'skills', s), path.join(raizEcc, 'skills', s)].find((d) => fs.existsSync(d));
    if (!origen) { falta.push(`skills/${s}`); continue; }
    for (const f of w.archivosDe(origen)) poner(f, path.join('skills', s, path.relative(origen, f)));
  }
  const { adaptAntigravityAgent } = require(path.join(raizEcc, 'scripts', 'lib', 'install', 'antigravity-agent.js'));
  const { adaptAntigravityRule } = require(path.join(raizEcc, 'scripts', 'lib', 'install', 'antigravity-rule.js'));
  for (const a of (perfil.ecc || {}).agentes || []) {
    const origen = path.join(raizEcc, 'agents', `${a}.md`);
    if (!fs.existsSync(origen)) { falta.push(`agents/${a}`); continue; }
    poner(origen, path.join('agents', `${a}.md`), (t, l) => adaptAntigravityAgent(t, l));
  }
  for (const lenguaje of ['common', ...(((perfil.ecc || {}).reglas || {}).lenguajes || [])]) {
    const origen = path.join(raizEcc, 'rules', lenguaje);
    if (!fs.existsSync(origen)) { falta.push(`rules/${lenguaje}`); continue; }
    for (const f of w.archivosDe(origen)) {
      if (!f.endsWith('.md')) continue;
      const nombre = `ecc-${lenguaje}-${path.relative(origen, f).split(path.sep).join('-')}`;
      poner(f, path.join('rules', nombre), (t, l) => adaptAntigravityRule(t, l));
    }
  }
  return { plan: [...plan].map(([destino, origen]) => [origen, destino]), falta };
}

function contratoAntigravity(perfil, raizProyecto) {
  const instalado = (a) => fs.existsSync(path.join(raizProyecto, '.agents', 'agents', `${a}.md`));
  const texto = fs.readFileSync(path.join(w.RAIZ_WILDEV, 'integracion', 'CONTRATO-antigravity.md'), 'utf8')
    .replace('{{PERFILES}}', (perfil.nombres || []).join(', ') || 'nucleo')
    .replace('{{VERIFICADORES}}', w.verificadores(perfil, null, instalado))
    .trim();
  return `---\ntrigger: always_on\n---\n\n${texto}\n`;
}

// Añade Engram (por su nombre) sin tocar otros servidores que tuvieras.
function armarMcp(actual, gentle) {
  const engram = ((gentle || {}).mcpServers || {}).engram;
  const cfg = { ...(actual || {}) };
  cfg.mcpServers = { ...(cfg.mcpServers || {}) };
  if (engram) cfg.mcpServers.engram = { ...engram, command: 'engram' };
  return cfg;
}

function aplicar(proyecto, nombresPerfiles, raizEcc, dirGentle) {
  const r = rutasAgy(proyecto);
  const plugin = path.join(dirGentle, 'plugins', 'gentle-ai-engram');
  const mcpGentle = w.leerJson(path.join(plugin, 'mcp_config.json'), null);
  if (!mcpGentle) throw new Error(`no encuentro la configuración de Antigravity de gentle-ai en ${dirGentle}`);
  const perfil = w.resolverPerfiles(nombresPerfiles);
  const cambios = [];

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-agy-'));
  let copia; let falta;
  try {
    const armado = planAntigravity(perfil, raizEcc, dirGentle, tmp);
    falta = armado.falta;
    copia = w.copiarConRegistro(r.agentes, armado.plan, r.registro, 'gentle-ai y ECC');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  cambios.push(`reglas, skills y agentes de gentle-ai y ECC en .agents/: ${copia.copiados} archivos`);

  w.escribirJson(r.mcp, armarMcp(w.leerJson(r.mcp, null), mcpGentle));
  const hooks = w.leerJson(path.join(plugin, 'hooks.json'), {}) || {};
  if (hooks[HOOKS_GENTLE]) w.escribirJson(r.hooks, { ...(w.leerJson(r.hooks, {}) || {}), [HOOKS_GENTLE]: hooks[HOOKS_GENTLE] });
  cambios.push('Engram en .agents/mcp_config.json por su nombre, con el aviso de inicio de gentle-ai en .agents/hooks.json');

  fs.mkdirSync(path.dirname(r.contrato), { recursive: true });
  fs.writeFileSync(r.contrato, contratoAntigravity(perfil, proyecto));
  cambios.push('contrato de integración en .agents/rules/wildev-contrato.md');
  return { cambios, copia, falta };
}

function verificar(proyecto) {
  const r = rutasAgy(proyecto);
  const res = [];
  const ok = (c, t) => res.push({ ok: !!c, texto: t });
  const mcp = w.leerJson(r.mcp, null);
  ok(mcp && ((mcp.mcpServers || {}).engram || {}).command === 'engram', 'Engram declarado para Antigravity por su nombre');
  ok(fs.existsSync(r.contrato), 'contrato de integración en .agents/rules');
  const reglas = path.join(r.agentes, 'rules');
  const nombres = fs.existsSync(reglas) ? fs.readdirSync(reglas) : [];
  ok(nombres.some((n) => n.startsWith('gentle-ai-')), 'reglas de gentle-ai presentes');
  const registro = w.leerJson(r.registro, null);
  ok(registro && Object.keys(registro.archivos || {}).length > 0, 'piezas de gentle-ai y ECC copiadas');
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
    const { cambios, copia, falta } = aplicar(proyecto, perfiles, path.resolve(opcion(args, 'ecc', '')), path.resolve(opcion(args, 'gentle', '')));
    for (const c of cambios) process.stdout.write(`✓ ${c}\n`);
    for (const o of copia.omitidos) process.stdout.write(`! no se tocó .agents/${o}: ya existía y no lo puso wildev-ai\n`);
    for (const f of falta) process.stdout.write(`! no existe en ECC: ${f}\n`);
    return 0;
  }
  if (sub === 'verificar') {
    let fallo = false;
    for (const x of verificar(proyecto)) {
      process.stdout.write(`${x.ok ? '✓' : '✗'} [antigravity] ${x.texto}\n`);
      if (!x.ok) fallo = true;
    }
    return fallo ? 1 : 0;
  }
  process.stderr.write('uso: integrar-antigravity.js aplicar|verificar --proyecto <dir> [--perfiles a,b] [--ecc <dir>] [--gentle <dir>]\n');
  return 2;
}

if (require.main === module) {
  try { process.exit(principal(process.argv.slice(2))); } catch (e) {
    process.stderr.write(`wildev-ai: ${e.message}\n`);
    process.exit(1);
  }
}

module.exports = { rutasDeProyecto, planAntigravity, armarMcp, contratoAntigravity, aplicar, verificar };
