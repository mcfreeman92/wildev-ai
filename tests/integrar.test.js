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
