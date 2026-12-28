#!/usr/bin/env node
'use strict';
// Estima cuánto contexto carga Claude Code al abrir un proyecto, por pieza.
// No cambia nada. Los tokens son aproximados (caracteres / 4).
//   node scripts/medir-contexto.js [--proyecto DIR] [--json]
const fs = require('fs');
const path = require('path');

function leer(ruta) { try { return fs.readFileSync(ruta, 'utf8'); } catch (_) { return ''; } }
function lista(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return []; } }
const tokens = (texto) => Math.round((texto || '').length / 4);

function frontmatter(texto) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texto || '');
  return m ? m[1] : '';
}
function campo(fm, nombre) {
  const m = new RegExp(`^${nombre}:\\s*(.*)$`, 'm').exec(fm);
  if (!m) return '';
  let v = m[1].trim();
  if (v === '|' || v === '>' || v === '>-' || v === '|-') {
    const resto = fm.slice(m.index + m[0].length).split('\n');
    const bloque = [];
    for (const l of resto) { if (/^\s+/.test(l) || l === '') bloque.push(l.trim()); else break; }
    v = bloque.join(' ').trim();
  }
  return v.replace(/^["']|["']$/g, '');
}

function archivosMd(dir) {
  const out = [];
  for (const e of lista(dir)) {
    const ruta = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...archivosMd(ruta));
    else if (e.name.endsWith('.md')) out.push(ruta);
  }
  return out;
}

function medir(proyecto) {
  const claude = path.join(proyecto, '.claude');
  const r = {};

  // Siempre cargado: CLAUDE.md del proyecto y de .claude/, y reglas sin "paths".
  r.claudeMdRaiz = tokens(leer(path.join(proyecto, 'CLAUDE.md')));
  const md = leer(path.join(claude, 'CLAUDE.md'));
  r.claudeMdClaude = tokens(md);
  const i = md.indexOf('<!-- wildev-ai:contrato -->');
  r.contratoWildev = i >= 0 ? tokens(md.slice(i)) : 0;
  r.bloqueGentleAi = r.claudeMdClaude - r.contratoWildev;

  let reglasSiempre = 0; let reglasPorRuta = 0; let nSiempre = 0; let nPorRuta = 0;
  for (const f of archivosMd(path.join(claude, 'rules'))) {
    const texto = leer(f);
    if (/^paths:/m.test(frontmatter(texto))) { reglasPorRuta += tokens(texto); nPorRuta += 1; } else { reglasSiempre += tokens(texto); nSiempre += 1; }
  }
  r.reglasSiempre = reglasSiempre; r.reglasSiempreArchivos = nSiempre;
  r.reglasPorRuta = reglasPorRuta; r.reglasPorRutaArchivos = nPorRuta;

  // Listados que Claude Code muestra al modelo: nombre + descripción.
  const agentes = lista(path.join(claude, 'agents')).filter((e) => e.name.endsWith('.md'));
  r.agentes = agentes.length;
  r.agentesTokens = agentes.reduce((t, e) => {
    const fm = frontmatter(leer(path.join(claude, 'agents', e.name)));
    return t + tokens(`${campo(fm, 'name')}: ${campo(fm, 'description')}`) + 4;
  }, 0);
  const skills = lista(path.join(claude, 'skills')).filter((e) => e.isDirectory() && !e.name.startsWith('_'));
  r.skills = skills.length;
  r.skillsTokens = skills.reduce((t, e) => {
    const fm = frontmatter(leer(path.join(claude, 'skills', e.name, 'SKILL.md')));
    return t + tokens(`${campo(fm, 'name') || e.name}: ${campo(fm, 'description')}`) + 4;
  }, 0);
  const comandos = archivosMd(path.join(claude, 'commands'));
  r.comandos = comandos.length;
  r.comandosTokens = comandos.reduce((t, f) => t + tokens(`${path.basename(f, '.md')}: ${campo(frontmatter(leer(f)), 'description')}`) + 4, 0);

  r.totalAlAbrir = r.claudeMdRaiz + r.claudeMdClaude + r.reglasSiempre + r.agentesTokens + r.skillsTokens + r.comandosTokens;
  return r;
}

function imprimir(r) {
  const filas = [
    ['CLAUDE.md del proyecto (ya existía)', r.claudeMdRaiz],
    ['Bloque de gentle-ai en .claude/CLAUDE.md', r.bloqueGentleAi],
    ['Contrato de wildev-ai', r.contratoWildev],
    [`Reglas de ECC siempre cargadas (${r.reglasSiempreArchivos} archivos)`, r.reglasSiempre],
    [`Lista de agentes (${r.agentes})`, r.agentesTokens],
    [`Lista de skills (${r.skills})`, r.skillsTokens],
    [`Lista de comandos (${r.comandos})`, r.comandosTokens],
  ];
  for (const [nombre, t] of filas) process.stdout.write(`${String(t).padStart(7)}  ${nombre}\n`);
  process.stdout.write(`${String(r.totalAlAbrir).padStart(7)}  TOTAL aproximado al abrir (tokens)\n`);
  process.stdout.write(`${String(r.reglasPorRuta).padStart(7)}  (aparte: reglas que solo cargan al tocar su lenguaje, ${r.reglasPorRutaArchivos} archivos)\n`);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--proyecto');
  const proyecto = path.resolve(i >= 0 ? args[i + 1] : process.cwd());
  const r = medir(proyecto);
  if (args.includes('--json')) process.stdout.write(JSON.stringify(r, null, 2) + '\n'); else imprimir(r);
}
module.exports = { medir };
