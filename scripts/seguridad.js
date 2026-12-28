#!/usr/bin/env node
'use strict';
// Resume y compara los informes JSON de AgentShield (Affaan Mustafa, MIT).
// AgentShield hace el escaneo; aquí solo se guarda una base del estado recién
// instalado y se avisa de lo que aparece después.
//
// La base guarda claves estables (gravedad, título, archivo y huella del texto),
// sin la posición en el archivo que AgentShield pone en algunos id, para que
// editar otra parte de CLAUDE.md no cuente como un hallazgo nuevo.
//
//   node scripts/seguridad.js resumen  --informe X.json
//   node scripts/seguridad.js guardar  --informe X.json --base B.json
//   node scripts/seguridad.js comparar --informe X.json --base B.json
// Con --proyecto DIR, no cuenta lo que está en archivos que git ignora.

const fs = require('fs');

const ORDEN = ['critical', 'high', 'medium', 'low', 'info'];
const NOMBRES = { critical: 'críticos', high: 'altos', medium: 'medios', low: 'bajos', info: 'informativos' };

function clave(h) {
  const huella = String(h.fingerprint || '').split('::').pop();
  return [h.severity, h.title, h.file || '', huella].join(' | ');
}

function conteo(hallazgos) {
  const c = {};
  for (const h of hallazgos) c[h.severity] = (c[h.severity] || 0) + 1;
  return c;
}

function textoConteo(c) {
  return ORDEN.filter((s) => c[s]).map((s) => `${NOMBRES[s]} ${c[s]}`).join(', ') || 'ninguno';
}

function crearBase(informe, version) {
  return {
    descripcion: 'Hallazgos de AgentShield aceptados al instalar wildev-ai. scripts/doctor.sh avisa de los que aparezcan después.',
    agentshield: version || null,
    fecha: informe.timestamp,
    nota: informe.score ? `${informe.score.grade} (${informe.score.numericScore}/100)` : null,
    claves: informe.findings.map(clave).sort(),
  };
}

// Devuelve los hallazgos del informe que no están en la base (contando repetidos).
function nuevos(informe, base) {
  const quedan = new Map();
  for (const k of base.claves || []) quedan.set(k, (quedan.get(k) || 0) + 1);
  const out = [];
  for (const h of informe.findings) {
    const k = clave(h);
    const n = quedan.get(k) || 0;
    if (n > 0) quedan.set(k, n - 1); else out.push(h);
  }
  return out;
}

// Hallazgos en archivos que git ignora (dependencias que OpenCode instala en
// .opencode/node_modules, su package-lock, cachés) no viajan con el repo: no cuentan.
function sinIgnorados(informe, proyecto) {
  if (!proyecto) return informe;
  const archivos = [...new Set(informe.findings.map((h) => h.file).filter(Boolean))];
  if (!archivos.length) return informe;
  let ignorados = new Set();
  try {
    const salida = require('child_process').execFileSync('git', ['-C', proyecto, 'check-ignore', '--stdin'],
      { input: archivos.join('\n'), encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    ignorados = new Set(salida.split('\n').filter(Boolean));
  } catch (e) {
    // check-ignore sale con 1 cuando ningún archivo está ignorado.
    if (e.stdout) ignorados = new Set(String(e.stdout).split('\n').filter(Boolean));
  }
  return { ...informe, findings: informe.findings.filter((h) => !ignorados.has(h.file)) };
}

function arg(nombre) {
  const i = process.argv.indexOf(nombre);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function main() {
  const accion = process.argv[2];
  const informe = sinIgnorados(JSON.parse(fs.readFileSync(arg('--informe'), 'utf8')), arg('--proyecto'));
  const c = conteo(informe.findings);
  const nota = informe.score ? `${informe.score.grade} (${informe.score.numericScore}/100)` : '?';
  if (accion === 'resumen' || accion === 'guardar') {
    console.log(`AgentShield: nota ${nota}; hallazgos: ${textoConteo(c)}.`);
  }
  if (accion === 'guardar') {
    fs.writeFileSync(arg('--base'), JSON.stringify(crearBase(informe, arg('--version')), null, 2) + '\n');
    console.log('Base guardada: el diagnóstico avisará solo de lo que aparezca a partir de ahora.');
    console.log('Lo que ya marca al instalar está explicado en integracion/seguridad.md.');
  }
  if (accion === 'comparar') {
    const base = JSON.parse(fs.readFileSync(arg('--base'), 'utf8'));
    const n = nuevos(informe, base);
    const graves = n.filter((h) => h.severity === 'critical' || h.severity === 'high');
    if (!n.length) { console.log('✓ AgentShield: nada nuevo desde la instalación.'); return; }
    console.log(`${graves.length ? '✗' : '!'} AgentShield: ${n.length} hallazgo(s) nuevo(s) desde la instalación: ${textoConteo(conteo(n))}.`);
    for (const h of n.sort((a, b) => ORDEN.indexOf(a.severity) - ORDEN.indexOf(b.severity)).slice(0, 15)) {
      console.log(`  - [${h.severity}] ${h.title} (${h.file || 'sin archivo'})`);
    }
    if (n.length > 15) console.log(`  ... y ${n.length - 15} más.`);
    if (graves.length) process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { clave, crearBase, nuevos, conteo, sinIgnorados };
