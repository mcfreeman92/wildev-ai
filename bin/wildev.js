#!/usr/bin/env node
'use strict';
// El comando "wildev": una capa fina sobre los scripts de wildev-ai. No depende del
// agente que uses (Claude Code, Codex u OpenCode) y no reimplementa nada.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '..');
const MARCA = 'wildev-ai: comando wildev';

const COMANDOS = [
  ['iniciar', '<carpeta>', 'Crea un proyecto nuevo (o usa esa carpeta) e instala wildev-ai en él'],
  ['instalar', '', 'Instala o actualiza wildev-ai en el proyecto de la carpeta actual'],
  ['perfiles', '', 'Lista los perfiles disponibles'],
  ['agentes', '[lista]', 'Muestra o cambia tu agente: claude-code, codex, opencode, antigravity'],
  ['claude', '<deepseek|muse>', 'Abre Claude Code con ese modelo y tu propia clave de API'],
  ['diagnostico', '', 'Revisa la instalación del proyecto actual'],
  ['sesion', '', 'Dice si cada agente tiene tu sesión iniciada'],
  ['escanear', '', 'Escaneo de seguridad de la configuración'],
  ['actualizar', '', 'Descarga la última versión de wildev-ai'],
  ['ayuda', '', 'Muestra esta lista'],
];

function ayuda() {
  const filas = COMANDOS.map(([c, a, d]) => `  wildev ${`${c} ${a}`.trim().padEnd(20)} ${d}`);
  return [`wildev ${require(path.join(RAIZ, 'package.json')).version}`, '', ...filas, '',
    'Opciones de iniciar e instalar:',
    '  --perfiles cpp,csharp        (mira "wildev perfiles"; sin esto se usan los que ya tenía el proyecto)',
    '  --agentes claude-code,codex,opencode,antigravity', ''].join('\n');
}

// PowerShell entrega "cpp,qt" como dos argumentos: se vuelven a unir con comas.
function leerArgumentos(args) {
  const opciones = {}; const sueltos = [];
  for (let i = 0; i < args.length; i += 1) {
    const m = args[i].match(/^--(perfiles|perfil|agentes|agente|proyecto)$/);
    if (!m) { sueltos.push(args[i]); continue; }
    const nombre = { perfil: 'perfiles', agente: 'agentes' }[m[1]] || m[1];
    const valores = [];
    while (i + 1 < args.length && !args[i + 1].startsWith('--')) {
      valores.push(args[i += 1]);
      if (nombre === 'proyecto') break;
    }
    if (!valores.length) throw new Error(`falta el valor de ${args[i]}`);
    opciones[nombre] = valores.join(',');
  }
  return { opciones, sueltos };
}

function perfiles() {
  const dir = path.join(RAIZ, 'perfiles');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => `  ${f.slice(0, -5).padEnd(10)} ${JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).descripcion}`).join('\n');
}

const AGENTES = ['claude-code', 'codex', 'opencode', 'antigravity'];

// Proveedores que publican su propia forma de usarse desde Claude Code. La clave se
// lee de tu entorno y solo vive mientras dura esa sesión: wildev-ai no la guarda.
const MODELOS = {
  deepseek: {
    nombre: 'DeepSeek',
    clave: 'DEEPSEEK_API_KEY',
    web: 'https://platform.deepseek.com/api_keys',
    env: {
      ANTHROPIC_BASE_URL: 'https://api.deepseek.com/anthropic',
      ANTHROPIC_MODEL: 'deepseek-flash[1m]',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'deepseek-flash[1m]',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'deepseek-flash[1m]',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'deepseek-flash',
      CLAUDE_CODE_SUBAGENT_MODEL: 'deepseek-flash',
      CLAUDE_CODE_EFFORT_LEVEL: 'max',
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: '786432',
    },
  },
  muse: {
    nombre: 'Muse (Meta)',
    clave: 'MODEL_API_KEY',
    web: 'https://dev.meta.ai',
    env: {
      ANTHROPIC_BASE_URL: 'https://api.meta.ai',
      ANTHROPIC_MODEL: 'muse-wonder-1.0',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'muse-wonder-1.0',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'muse-spark-1.3',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'muse-spark-1.3',
      CLAUDE_CODE_SUBAGENT_MODEL: 'muse-spark-1.3',
      ENABLE_TOOL_SEARCH: 'true',
    },
  },
};

// El entorno de esa sesión de Claude Code. Se quita ANTHROPIC_API_KEY para que la
// clave de Anthropic nunca viaje a otro proveedor.
function entornoModelo(modelo, env = process.env) {
  const m = Object.hasOwn(MODELOS, modelo) ? MODELOS[modelo] : null;
  if (!m) throw new Error(`no conozco el modelo "${modelo || ''}". Usa: wildev claude ${Object.keys(MODELOS).join(' | wildev claude ')}`);
  if (!env[m.clave]) throw new Error(`falta tu clave de ${m.nombre}. Créala en ${m.web}, guárdala en la variable ${m.clave} y vuelve a intentar (mira el README, "Otros modelos")`);
  const nuevo = { ...env, ...m.env, ANTHROPIC_AUTH_TOKEN: env[m.clave] };
  delete nuevo.ANTHROPIC_API_KEY;
  return nuevo;
}
const preferencia = (home = os.homedir()) => path.join(home, '.config', 'wildev', 'agentes');

// Sin argumentos muestra el agente preferido; con ellos lo guarda.
function agentes(pedidos, home) {
  const ruta = preferencia(home);
  const lista = pedidos.join(',').split(',').map((s) => s.trim()).filter(Boolean);
  if (!lista.length) return fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8').trim() : 'claude-code';
  const malo = lista.find((a) => !AGENTES.includes(a));
  if (malo) throw new Error(`agente no soportado: ${malo} (usa ${AGENTES.join(', ')})`);
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, `${lista.join(',')}\n`);
  return lista.join(',');
}

// Lo que el proyecto ya tiene instalado, para no cambiarlo al reinstalar.
function instalado(proyecto) {
  const res = {};
  try {
    const lock = JSON.parse(fs.readFileSync(path.join(proyecto, '.claude', 'wildev', 'instalacion.json'), 'utf8'));
    if (lock.perfiles && lock.perfiles.length) res.perfiles = lock.perfiles.join(',');
  } catch (_) { /* sin instalación previa de Claude Code */ }
  for (const d of ['.codex', '.opencode', '.agents']) {
    if (res.perfiles) break;
    try { res.perfiles = JSON.parse(fs.readFileSync(path.join(proyecto, d, 'wildev', 'perfiles.json'), 'utf8')).perfiles.join(','); } catch (_) { /* no está */ }
  }
  const presentes = [['claude-code', '.claude'], ['codex', '.codex'], ['opencode', '.opencode'], ['antigravity', '.agents']]
    .filter(([, d]) => fs.existsSync(path.join(proyecto, d, 'wildev'))).map(([a]) => a);
  if (presentes.length) res.agentes = presentes.join(',');
  return res;
}

// En Windows, "bash" a secas puede ser el de WSL: se busca el de Git junto a git.
function buscarBash() {
  if (process.platform !== 'win32') return 'bash';
  const git = spawnSync('where', ['git'], { encoding: 'utf8' }).stdout || '';
  const candidatos = git.split(/\r?\n/).filter(Boolean).flatMap((g) => {
    const raiz = path.dirname(path.dirname(g));
    return [path.join(raiz, 'bin', 'bash.exe'), path.join(path.dirname(raiz), 'bin', 'bash.exe')];
  });
  candidatos.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Git', 'bin', 'bash.exe'));
  const bash = candidatos.find((c) => fs.existsSync(c));
  if (!bash) throw new Error('no encuentro Git Bash; instala Git para Windows');
  return bash;
}

const barras = (ruta) => ruta.split(path.sep).join('/');

function correr(programa, args) {
  const r = spawnSync(programa, args, { stdio: 'inherit' });
  if (r.error) throw r.error;
  return r.status === null ? 1 : r.status;
}

function script(nombre, args) { return correr(buscarBash(), [barras(path.join(RAIZ, 'scripts', nombre)), ...args]); }

function instalar(proyecto, opciones) {
  const previo = instalado(proyecto);
  const args = ['--proyecto', barras(proyecto), '--perfiles', opciones.perfiles || previo.perfiles || 'nucleo'];
  const agentes = opciones.agentes || previo.agentes;
  if (agentes) args.push('--agentes', agentes);
  return script('instalar.sh', args);
}

function git(args) { return spawnSync('git', ['-C', RAIZ, ...args], { encoding: 'utf8' }); }

function actualizar() {
  if (!fs.existsSync(path.join(RAIZ, '.git'))) throw new Error('esta copia se descargó como ZIP; descarga la versión nueva desde https://github.com/mcfreeman92/wildev-ai/releases/latest');
  if (git(['fetch', '--tags', 'origin']).status !== 0) throw new Error('no pude conectar con GitHub');
  if (git(['symbolic-ref', '-q', 'HEAD']).status === 0) {
    const r = correr('git', ['-C', RAIZ, 'pull', '--ff-only']);
    if (r !== 0) return r;
  } else {
    const ultima = git(['tag', '--list', 'v*', '--sort=-v:refname']).stdout.split('\n')[0].trim();
    if (!ultima || git(['-c', 'advice.detachedHead=false', 'checkout', '-q', ultima]).status !== 0) throw new Error('no pude cambiar a la última versión');
  }
  process.stdout.write(`wildev ${JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8')).version}. Corre "wildev instalar" dentro de cada proyecto para aplicarla.\n`);
  return 0;
}

// Deja "wildev" en la carpeta de programas. En Windows: .cmd para PowerShell y
// el de bash para Git Bash. No pisa un "wildev" que no sea nuestro.
function crearAtajos(bin, raiz = RAIZ, windows = process.platform === 'win32') {
  fs.mkdirSync(bin, { recursive: true });
  const cli = path.join(raiz, 'bin', 'wildev.js');
  const atajos = [['wildev', `#!/usr/bin/env bash\n# ${MARCA}\nexec node "${cli.split('\\').join('/')}" "$@"\n`]];
  if (windows) atajos.push(['wildev.cmd', `@echo off\r\nrem ${MARCA}\r\nnode "${cli}" %*\r\n`]);
  const creados = [];
  for (const [nombre, texto] of atajos) {
    const destino = path.join(bin, nombre);
    if (fs.existsSync(destino) && !fs.readFileSync(destino, 'utf8').includes(MARCA)) continue;
    fs.writeFileSync(destino, texto, { mode: 0o755 });
    creados.push(destino);
  }
  return creados;
}

function principal(argv) {
  const [comando = 'ayuda', ...resto] = argv;
  if (['ayuda', 'help', '--help', '-h'].includes(comando)) { process.stdout.write(ayuda()); return 0; }
  if (comando === 'claude') {
    // Lo que sigue al modelo va tal cual a Claude Code.
    const r = spawnSync('claude', resto.slice(1), { stdio: 'inherit', env: entornoModelo(resto[0]) });
    if (r.error) throw new Error('no pude abrir Claude Code: instálalo (https://code.claude.com/docs/en/setup)');
    return r.status === null ? 1 : r.status;
  }
  if (comando === 'atajos') { crearAtajos(path.resolve(resto[0] || path.join(os.homedir(), '.local', 'bin'))); return 0; }
  const { opciones, sueltos } = leerArgumentos(resto);
  const proyecto = path.resolve(opciones.proyecto || process.cwd());
  if (comando === 'agentes') { process.stdout.write(`${agentes(sueltos)}\n`); return 0; }
  if (comando === 'perfiles') { process.stdout.write(`${perfiles()}\n`); return 0; }
  if (comando === 'instalar') return instalar(proyecto, opciones);
  if (comando === 'iniciar') {
    if (!sueltos[0]) throw new Error('di la carpeta: wildev iniciar mi-proyecto');
    const destino = path.resolve(sueltos[0]);
    fs.mkdirSync(destino, { recursive: true });
    if (spawnSync('git', ['-C', destino, 'rev-parse', '--show-toplevel']).status !== 0 && correr('git', ['-C', destino, 'init', '-q']) !== 0) return 1;
    const r = instalar(destino, opciones);
    if (r === 0) process.stdout.write(`\nProyecto listo. Entra con:  cd "${destino}"  y abre tu agente (claude, codex, opencode o agy).\n`);
    return r;
  }
  if (comando === 'diagnostico') return script('doctor.sh', ['--proyecto', barras(proyecto)]);
  if (comando === 'sesion') return script('sesion.sh', ['--proyecto', barras(proyecto)]);
  if (comando === 'escanear') return script('escanear.sh', ['--proyecto', barras(proyecto)]);
  if (comando === 'actualizar') return actualizar();
  throw new Error(`no existe el comando "${comando}". Mira "wildev ayuda"`);
}

if (require.main === module) {
  try { process.exitCode = principal(process.argv.slice(2)); } catch (e) {
    process.stderr.write(`wildev: ${e.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { agentes, COMANDOS, ayuda, leerArgumentos, perfiles, instalado, crearAtajos, entornoModelo, MODELOS };
