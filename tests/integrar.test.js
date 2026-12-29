'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const w = require('../scripts/integrar.js');

test('copia solo deny y ask, sin tocar defaultMode ni allow', () => {
  const r = w.combinarPermisos(
    { deny: ['Read(.env)'], ask: ['Bash(git push:*)'] },
    { allow: ['Bash(ls)'], deny: ['Read(**/*.pem)'] },
  );
  assert.deepStrictEqual(r.deny, ['Read(.env)', 'Read(**/*.pem)']);
  assert.deepStrictEqual(r.ask, ['Bash(git push:*)']);
  assert.deepStrictEqual(r.allow, ['Bash(ls)']);
  assert.strictEqual(r.defaultMode, undefined);
});

test('quita la ruta absoluta que ECC incrusta en base64', () => {
  const ruta = '/tmp/proyecto/.claude';
  const b64 = Buffer.from(ruta).toString('base64');
  const comando = `node -e "var e=Buffer.from('${b64}','base64').toString('utf8');"`;
  const portable = w.hacerPortable(comando, ruta);
  assert.ok(!portable.includes(b64));
  assert.ok(portable.includes('CLAUDE_PROJECT_DIR'));
  assert.strictEqual(w.hacerPortable('echo hola', ruta), 'echo hola');
});

test('deshacerPortable devuelve el comando que escribió ECC', () => {
  const ruta = '/tmp/proyecto/.claude';
  const b64 = Buffer.from(ruta).toString('base64');
  const original = `node -e "var e=Buffer.from('${b64}','base64').toString('utf8');"`;
  assert.strictEqual(w.deshacerPortable(w.hacerPortable(original, ruta), ruta), original);
});

test('el contrato se inserta una sola vez y se puede reemplazar', () => {
  const bloque1 = `${w.MARCA_INICIO}\nuno\n${w.MARCA_FIN}\n`;
  const bloque2 = `${w.MARCA_INICIO}\ndos\n${w.MARCA_FIN}\n`;
  const una = w.insertarContrato('# Proyecto\n', bloque1);
  const dos = w.insertarContrato(una, bloque2);
  assert.strictEqual(dos.split(w.MARCA_INICIO).length, 2);
  assert.ok(dos.includes('dos') && !dos.includes('uno'));
  assert.ok(dos.startsWith('# Proyecto'));
});

test('los perfiles heredan de nucleo y suman skills', () => {
  const p = w.resolverPerfiles(['laravel', 'vue']);
  assert.deepStrictEqual(p.nombres, ['laravel', 'vue']);
  assert.ok(p.ecc.skills.includes('tdd-workflow'));
  assert.ok(p.ecc.skills.includes('laravel-tdd'));
  assert.ok(p.ecc.skills.includes('vue-patterns'));
  assert.ok(p.gentleAi.componentes.includes('engram'));
  assert.ok(p.ecc.hooksDesactivados['session:start']);
});

test('aplicar es idempotente sobre un proyecto ya instalado', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-home-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const claude = path.join(dir, '.claude');
  fs.mkdirSync(path.join(claude, 'mcp'), { recursive: true });
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: { defaultMode: 'bypassPermissions', deny: ['Read(.env)'] } }));
  const b64 = Buffer.from(path.resolve(claude)).toString('base64');
  fs.writeFileSync(path.join(claude, 'settings.json'), JSON.stringify({
    hooks: {
      Stop: [{ matcher: '', hooks: [{ type: 'command', command: 'gentle-ai review stop-hook --agent claude-code' }] }],
      PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: `node -e "Buffer.from('${b64}','base64').toString('utf8')"` }] }],
    },
  }));
  fs.writeFileSync(path.join(claude, 'mcp', 'engram.json'), JSON.stringify({ command: '/abs/engram', args: ['mcp', '--tools=agent'] }));
  fs.writeFileSync(path.join(claude, 'CLAUDE.md'), '<!-- gentle-ai:persona -->\nreglas\n');
  fs.mkdirSync(path.join(claude, 'ecc'));
  fs.writeFileSync(path.join(claude, 'ecc', 'install-state.json'), '{}');

  w.guardarPermisos(dir, home);
  w.aplicar(dir, ['nucleo']);
  const primera = fs.readFileSync(path.join(claude, 'settings.json'), 'utf8');
  w.aplicar(dir, ['nucleo']);
  const segunda = fs.readFileSync(path.join(claude, 'settings.json'), 'utf8');
  assert.strictEqual(primera, segunda);

  const s = JSON.parse(segunda);
  assert.deepStrictEqual(s.permissions.deny, ['Read(.env)']);
  assert.strictEqual(s.permissions.defaultMode, undefined);
  assert.ok(String(s.env.ECC_DISABLED_HOOKS).includes('session:start'));
  assert.strictEqual(s.hooks.SessionStart.length, 1);
  assert.strictEqual(s.hooks.Stop.length, 2);
  const mcp = JSON.parse(fs.readFileSync(path.join(dir, '.mcp.json'), 'utf8'));
  assert.strictEqual(mcp.mcpServers.engram.command, 'engram');
  assert.ok(w.verificar(dir).every((r) => r.ok), JSON.stringify(w.verificar(dir)));
  const md = fs.readFileSync(path.join(claude, 'CLAUDE.md'), 'utf8');
  assert.strictEqual(md.split(w.MARCA_INICIO).length, 2);
  assert.ok(md.includes('Co-Authored-By: Claude'));
});

test('copiarEcc copia solo lo del perfil, respeta archivos ajenos y retira lo que ya no se pide', () => {
  const ecc = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-'));
  for (const [rel, txt] of [['agents/planner.md', 'p'], ['agents/otro.md', 'o'], ['commands/plan.md', 'c'],
    ['skills/tdd-workflow/SKILL.md', 's'], ['skills/tdd-workflow/ref/a.md', 'r'], ['rules/common/testing.md', 't'],
    ['rules/common/agents.md', 'x'], ['rules/php/coding-style.md', 'php']]) {
    fs.mkdirSync(path.join(ecc, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(ecc, rel), txt);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-'));
  fs.mkdirSync(path.join(dir, '.claude', 'commands'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude', 'commands', 'plan.md'), 'mío');
  const perfil = { ecc: { agentes: ['planner'], comandos: ['plan'], skills: ['tdd-workflow'], reglas: { comunes: ['testing'], lenguajes: ['php'] } } };

  const r1 = w.copiarEcc(dir, perfil, ecc);
  assert.deepStrictEqual(r1.omitidos, ['commands/plan.md']);
  assert.strictEqual(fs.readFileSync(path.join(dir, '.claude', 'commands', 'plan.md'), 'utf8'), 'mío');
  assert.ok(fs.existsSync(path.join(dir, '.claude', 'skills', 'tdd-workflow', 'ref', 'a.md')));
  assert.ok(fs.existsSync(path.join(dir, '.claude', 'rules', 'ecc', 'php', 'coding-style.md')));
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'agents', 'otro.md')));
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'rules', 'ecc', 'common', 'agents.md')));

  const r2 = w.copiarEcc(dir, { ecc: { agentes: ['planner'] } }, ecc);
  assert.ok(r2.retirados >= 4);
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'skills', 'tdd-workflow')));
  assert.ok(fs.existsSync(path.join(dir, '.claude', 'agents', 'planner.md')));
});

test('medir-contexto cuenta listas y reglas sin "paths" como siempre cargadas', () => {
  const { medir } = require('../scripts/medir-contexto.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-'));
  const c = path.join(dir, '.claude');
  fs.mkdirSync(path.join(c, 'rules', 'ecc', 'php'), { recursive: true });
  fs.mkdirSync(path.join(c, 'agents'), { recursive: true });
  fs.writeFileSync(path.join(c, 'rules', 'ecc', 'siempre.md'), 'x'.repeat(400));
  fs.writeFileSync(path.join(c, 'rules', 'ecc', 'php', 'a.md'), '---\npaths:\n  - "**/*.php"\n---\n' + 'y'.repeat(400));
  fs.writeFileSync(path.join(c, 'agents', 'a.md'), '---\nname: a\ndescription: hace cosas\n---\ncuerpo largo que no cuenta');
  const r = medir(dir);
  assert.strictEqual(r.reglasSiempreArchivos, 1);
  assert.strictEqual(r.reglasPorRutaArchivos, 1);
  assert.strictEqual(r.agentes, 1);
});

test('la tabla de verificadores solo nombra agentes instalados', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-'));
  const agentes = path.join(dir, '.claude', 'agents');
  fs.mkdirSync(agentes, { recursive: true });
  for (const a of ['php-reviewer', 'security-reviewer', 'code-reviewer']) fs.writeFileSync(path.join(agentes, `${a}.md`), a);
  const t = w.verificadores(w.resolverPerfiles(['laravel']), path.join(dir, '.claude'));
  assert.ok(t.includes('`php-reviewer`'));
  assert.ok(t.includes('`security-reviewer`'));
  assert.ok(t.includes('`code-reviewer` (database-reviewer no está instalado)'));
  assert.ok(!t.includes('vue-reviewer'));
  const vacio = w.verificadores(w.resolverPerfiles(['nucleo']), path.join(os.tmpdir(), 'no-existe'));
  assert.ok(vacio.includes('el verificador genérico de gentle-ai'));
});

test('las reglas de Hookify se copian según el perfil y se retiran si ya no se piden', () => {
  const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-hk-'));
  fs.mkdirSync(path.join(proyecto, '.claude'));
  fs.writeFileSync(path.join(proyecto, '.claude', 'hookify.mia.local.md'), 'ajena');
  const laravel = w.resolverPerfiles(['laravel']);
  assert.ok(laravel.hookify.length >= 2);
  const settings = {};
  const r1 = w.aplicarHookify(proyecto, laravel, settings);
  assert.strictEqual(r1.cambios.length, laravel.hookify.length);
  assert.strictEqual(settings.env.ECC_HOOKIFY_ALLOW_TRACKED, '1');
  for (const n of laravel.hookify) {
    const txt = fs.readFileSync(path.join(proyecto, '.claude', n), 'utf8');
    assert.match(txt, /^---\nname: /);
  }
  // La regla de bloqueo cubre las configs de PHP y no otros archivos.
  const bloqueo = fs.readFileSync(path.join(proyecto, '.claude', 'hookify.wildev-bloquear-configs-php.local.md'), 'utf8');
  const patron = new RegExp(bloqueo.match(/pattern: (.+)/)[1]);
  for (const f of ['pint.json', 'a/phpstan.neon', 'phpstan.neon.dist', 'phpstan-baseline.neon', '.php-cs-fixer.dist.php', 'phpcs.xml', 'psalm.xml']) assert.ok(patron.test(f), f);
  for (const f of ['composer.json', 'app/pint.json.bak', 'phpstan.neon.php', 'routes/api.php']) assert.ok(!patron.test(f), f);
  // Segunda vez no cambia nada.
  assert.strictEqual(w.aplicarHookify(proyecto, laravel, settings).cambios.length, 0);
  // Un perfil sin reglas retira las de wildev-ai y deja las ajenas.
  const r3 = w.aplicarHookify(proyecto, w.resolverPerfiles(['nucleo']), settings);
  assert.strictEqual(r3.retiradas, laravel.hookify.length);
  assert.ok(fs.existsSync(path.join(proyecto, '.claude', 'hookify.mia.local.md')));
  assert.strictEqual(settings.env.ECC_HOOKIFY_ALLOW_TRACKED, '1'); // queda la regla ajena
});

test('el hook de PowerShell de gentle-ai pasa a bash y los demás no se tocan', () => {
  const ps = "powershell -NoProfile -Command 'gentle-ai skill-registry refresh --quiet; exit 0'";
  assert.strictEqual(w.sinPowershell(ps), w.CMD_SKILLS);
  assert.strictEqual(w.sinPowershell('powershell -NoProfile -Command otra-cosa'), 'powershell -NoProfile -Command otra-cosa');
  assert.strictEqual(w.sinPowershell(w.CMD_SKILLS), w.CMD_SKILLS);
});

test("en Windows la ruta de un hook coincide aunque cambien las mayúsculas", { skip: process.platform !== "win32" }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wildev-ruta-"));
  const b64 = Buffer.from(dir.toUpperCase(), "utf8").toString("base64");
  const comando = `x=Buffer.from('${b64}','base64').toString('utf8')`;
  assert.strictEqual(w.hacerPortable(comando, dir.toLowerCase()), `x=${w.RUTA_PORTABLE}`);
});
