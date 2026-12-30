#!/usr/bin/env node
'use strict';
// Capa de integración de wildev-ai para OpenCode.
//
// Con --scope workspace, gentle-ai deja la configuración de OpenCode en
// ~/.config/opencode (global) y sus archivos en <proyecto>/.config/opencode, que
// OpenCode no lee. Por eso instalar.sh corre gentle-ai en modo global dentro de un
// HOME aparte (la "copia de gentle-ai") y aquí se lleva ese resultado, sin
// cambiarlo, a la forma de proyecto que OpenCode sí lee: .opencode/opencode.json,
// .opencode/AGENTS.md, skills, commands y plugins. ECC aporta sus agentes,
// comandos y skills para OpenCode según el perfil.
//
//   node scripts/integrar-opencode.js aplicar --proyecto DIR --perfiles a,b --ecc DIR --gentle DIR
//   node scripts/integrar-opencode.js verificar --proyecto DIR

const fs = require('fs');
const path = require('path');
const w = require('./integrar.js');

const SCHEMA = 'https://opencode.ai/config.json';
// Meta publica este bloque para usar Muse en OpenCode (https://dev.meta.ai/docs/coding-agents).
// No lleva clave: cada persona la pone con /connect.
const PROVEEDOR_META = {
  name: 'Meta Model API',
  npm: '@ai-sdk/openai',
  options: { baseURL: 'https://api.meta.ai/v1' },
  models: {
    'muse-spark-1.3': {
      name: 'muse-spark-1.3',
      reasoning: true,
      limit: { context: 1048576, output: 131072 },
      modalities: { input: ['text', 'image', 'pdf', 'video'], output: ['text'] },
      options: { reasoningEffort: 'high', reasoningSummary: 'auto', include: ['reasoning.encrypted_content'] },
    },
  },
};
const INSTRUCCIONES = ['.opencode/AGENTS.md', '.opencode/wildev-contrato.md'];

function rutasOc(proyecto) {
  const oc = path.join(proyecto, '.opencode');
  return {
    oc,
    config: path.join(oc, 'opencode.json'),
    contrato: path.join(oc, 'wildev-contrato.md'),
    registro: path.join(oc, 'wildev', 'copiados.json'),
    gestion: path.join(oc, 'wildev', 'opencode-gestionado.json'),
  };
}

// Ruta absoluta a engram (o engram.exe), de Linux, macOS o Windows.
const esRutaEngram = (ruta) => /^(\/|[A-Za-z]:[\\/]).*[\\/]engram(\.exe)?$/i.test(ruta);

// El plugin de Engram de gentle-ai trae escrita la ruta absoluta del binario
// (se puede cambiar con ENGRAM_BIN). Se deja que lo busque en el PATH.
function pluginPortable(texto) {
  return texto.replace(/(const ENGRAM_BIN = optionalEnvironmentValue\(process\.env\.ENGRAM_BIN\) \?\? )"(?:\/|[A-Za-z]:)[^"]*"/, '$1"engram"');
}

function planOpencode(perfil, raizEcc, dirGentle) {
  const plan = [];
  const falta = [];
  const agregar = (origen, destino) => {
    if (!fs.existsSync(origen)) { falta.push(origen); return; }
    if (fs.statSync(origen).isDirectory()) {
      for (const f of w.archivosDe(origen)) plan.push([f, path.join(destino, path.relative(origen, f))]);
    } else plan.push([origen, destino]);
  };
  // gentle-ai, tal como lo deja en ~/.config/opencode.
  agregar(path.join(dirGentle, 'AGENTS.md'), 'AGENTS.md');
  for (const d of ['skills', 'commands', 'plugins']) {
    if (fs.existsSync(path.join(dirGentle, d))) agregar(path.join(dirGentle, d), d);
  }
  // ECC: sus agentes para OpenCode están en .opencode/opencode.json con el prompt en
  // prompts/agents/<nombre>.txt; las skills son las mismas de Claude Code.
  const ecc = w.leerJson(path.join(raizEcc, '.opencode', 'opencode.json'), {}) || {};
  const agentesEcc = {};
  for (const a of (perfil.ecc || {}).agentes || []) {
    const def = (ecc.agent || {})[a];
    if (!def) { falta.push(`ECC no tiene el agente ${a} para OpenCode`); continue; }
    agentesEcc[a] = def;
    const m = String(def.prompt || '').match(/^\{file:(.+)\}$/);
    if (m) agregar(path.join(raizEcc, '.opencode', m[1]), m[1]);
  }
  for (const c of (perfil.ecc || {}).comandos || []) {
    const origen = path.join(raizEcc, '.opencode', 'commands', `${c}.md`);
    if (fs.existsSync(origen)) plan.push([origen, path.join('commands', `${c}.md`)]);
  }
  for (const s of (perfil.ecc || {}).skills || []) agregar(path.join(raizEcc, 'skills', s), path.join('skills', s));
  return { plan, falta, agentesEcc };
}

function contratoOpencode(perfil, agentesInstalados) {
  return fs.readFileSync(path.join(w.RAIZ_WILDEV, 'integracion', 'CONTRATO-opencode.md'), 'utf8')
    .replace('{{PERFILES}}', (perfil.nombres || []).join(', ') || 'nucleo')
    .replace('{{VERIFICADORES}}', w.verificadores(perfil, null, (a) => agentesInstalados.includes(a))
      .replace(/el verificador genérico de gentle-ai/g, '`gentle-ai-verify`'))
    .trim() + '\n';
}

// Arma .opencode/opencode.json: conserva lo que no es de wildev-ai y reemplaza lo
// que wildev-ai puso la vez anterior.
function armarConfig(actual, gentle, agentesEcc, previo) {
  const cfg = { ...(actual || {}) };
  const agentesAntes = new Set((previo && previo.agentes) || []);
  const agent = {};
  for (const [k, v] of Object.entries(cfg.agent || {})) if (!agentesAntes.has(k)) agent[k] = v;
  const gestionados = [];
  for (const [k, v] of Object.entries(gentle.agent || {})) { agent[k] = v; gestionados.push(k); }
  for (const [k, v] of Object.entries(agentesEcc)) if (!agent[k] || agentesAntes.has(k)) { agent[k] = v; gestionados.push(k); }
  cfg.$schema = SCHEMA;
  cfg.agent = agent;
  if (gentle.default_agent) cfg.default_agent = gentle.default_agent;
  if (gentle.permission) cfg.permission = gentle.permission;
  cfg.mcp = { ...(cfg.mcp || {}) };
  const engram = (gentle.mcp || {}).engram;
  if (engram) {
    const comando = [...(engram.command || [])];
    if (comando.length && esRutaEngram(comando[0])) comando[0] = 'engram';
    cfg.mcp.engram = { ...engram, command: comando };
  }
  cfg.provider = { meta: PROVEEDOR_META, ...(cfg.provider || {}) };
  cfg.instructions = w.unicos([...(cfg.instructions || []), ...INSTRUCCIONES]);
  return { cfg, gestionados };
}

function aplicar(proyecto, nombresPerfiles, raizEcc, dirGentle) {
  const r = rutasOc(proyecto);
  const gentle = w.leerJson(path.join(dirGentle, 'opencode.json'), null);
  if (!gentle) throw new Error(`no encuentro la configuración de OpenCode de gentle-ai en ${dirGentle}`);
  const perfil = w.resolverPerfiles(nombresPerfiles);
  const cambios = [];

  const pluginEngram = path.join(dirGentle, 'plugins', 'engram.ts');
  if (fs.existsSync(pluginEngram)) {
    const t = fs.readFileSync(pluginEngram, 'utf8');
    const p = pluginPortable(t);
    if (p !== t) fs.writeFileSync(pluginEngram, p);
  }

  const { plan, falta, agentesEcc } = planOpencode(perfil, raizEcc, dirGentle);
  const copia = w.copiarConRegistro(r.oc, plan, r.registro, 'gentle-ai y ECC');
  cambios.push(`instrucciones, skills, comandos y plugins de gentle-ai y ECC en .opencode/: ${copia.copiados} archivos`);

  const previo = w.leerJson(r.gestion, null);
  const { cfg, gestionados } = armarConfig(w.leerJson(r.config, null), gentle, agentesEcc, previo);
  w.escribirJson(r.config, cfg);
  w.escribirJson(r.gestion, { agentes: gestionados });
  cambios.push(`.opencode/opencode.json con ${gestionados.length} agentes (gentle-ai y ECC), Engram por su nombre y los permisos de gentle-ai`);

  fs.writeFileSync(r.contrato, contratoOpencode(perfil, Object.keys(agentesEcc)));
  cambios.push('contrato de integración en .opencode/wildev-contrato.md');
  if (fs.existsSync(path.join(proyecto, '.config', 'opencode'))) {
    cambios.push('aviso: hay una carpeta .config/opencode de una instalación anterior de gentle-ai; OpenCode no la lee y se puede borrar');
  }
  return { cambios, copia, falta };
}

function verificar(proyecto) {
  const r = rutasOc(proyecto);
  const res = [];
  const ok = (c, t) => res.push({ ok: !!c, texto: t });
  const cfg = w.leerJson(r.config, null);
  ok(cfg, '.opencode/opencode.json es JSON válido');
  if (!cfg) return res;
  const engram = (cfg.mcp || {}).engram;
  ok(engram && engram.command && engram.command[0] === 'engram', 'Engram declarado para OpenCode por su nombre');
  ok(cfg.default_agent && (cfg.agent || {})[cfg.default_agent], `agente principal de gentle-ai presente (${cfg.default_agent})`);
  for (const i of INSTRUCCIONES) ok((cfg.instructions || []).includes(i) && fs.existsSync(path.join(proyecto, i)), `instrucciones ${i}`);
  const faltan = [];
  for (const [k, a] of Object.entries(cfg.agent || {})) {
    const m = String(a.prompt || '').match(/^\{file:(.+)\}$/);
    if (m && !fs.existsSync(path.join(r.oc, m[1]))) faltan.push(k);
  }
  ok(faltan.length === 0, `los prompts de los agentes existen${faltan.length ? ` (faltan: ${faltan.join(', ')})` : ''}`);
  const plugin = path.join(r.oc, 'plugins', 'engram.ts');
  ok(!fs.existsSync(plugin) || !/ENGRAM_BIN\) \?\? "(\/|[A-Za-z]:)/.test(fs.readFileSync(plugin, 'utf8')), 'el plugin de Engram no usa rutas absolutas');
  const raiz = path.join(proyecto, 'AGENTS.md');
  if (fs.existsSync(raiz) && fs.readFileSync(raiz, 'utf8').includes('<!-- wildev-ai:codex -->')) {
    ok(true, 'AGENTS.md de la raíz es de Codex: el contrato de OpenCode le dice que lo ignore');
  }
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
    for (const c of cambios) process.stdout.write(`${c.startsWith('aviso') ? '!' : '✓'} ${c}\n`);
    for (const o of copia.omitidos) process.stdout.write(`! no se tocó .opencode/${o}: ya existía y no lo puso wildev-ai\n`);
    for (const f of falta) process.stdout.write(`! ${f}\n`);
    return 0;
  }
  if (sub === 'verificar') {
    let fallo = false;
    for (const x of verificar(proyecto)) {
      process.stdout.write(`${x.ok ? '✓' : '✗'} [opencode] ${x.texto}\n`);
      if (!x.ok) fallo = true;
    }
    return fallo ? 1 : 0;
  }
  process.stderr.write('uso: integrar-opencode.js aplicar|verificar --proyecto <dir> [--perfiles a,b] [--ecc <dir>] [--gentle <dir>]\n');
  return 2;
}

if (require.main === module) {
  try { process.exit(principal(process.argv.slice(2))); } catch (e) {
    process.stderr.write(`wildev-ai: ${e.message}\n`);
    process.exit(1);
  }
}

module.exports = { esRutaEngram, pluginPortable, planOpencode, armarConfig, contratoOpencode, aplicar, verificar, INSTRUCCIONES, PROVEEDOR_META };
