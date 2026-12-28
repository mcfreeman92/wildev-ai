'use strict';
const test = require('node:test');
const assert = require('node:assert');
const s = require('../scripts/seguridad.js');

const h = (id, severity, title, file, sha) => ({ id, severity, title, file, fingerprint: `${id}::${file}::sha256:${sha}` });

test('la base ignora la posición que AgentShield pone en el id', () => {
  const antes = { timestamp: 't', findings: [h('agents-claude-md-autorun-100', 'high', 'auto-run', '.claude/CLAUDE.md', 'aaa')] };
  const despues = { findings: [h('agents-claude-md-autorun-250', 'high', 'auto-run', '.claude/CLAUDE.md', 'aaa')] };
  assert.deepStrictEqual(s.nuevos(despues, s.crearBase(antes)), []);
});

test('avisa de hallazgos nuevos y cuenta los repetidos', () => {
  const base = s.crearBase({ findings: [h('x-1', 'high', 'A', 'f', '1')] });
  const ahora = { findings: [h('x-1', 'high', 'A', 'f', '1'), h('x-2', 'high', 'A', 'f', '1'), h('y', 'medium', 'B', 'g', '2')] };
  const n = s.nuevos(ahora, base);
  assert.strictEqual(n.length, 2);
  assert.deepStrictEqual(s.conteo(n), { high: 1, medium: 1 });
});

test('un texto distinto en el mismo archivo cuenta como nuevo', () => {
  const base = s.crearBase({ findings: [h('z', 'high', 'Hook accesses sensitive path', '.claude/settings.json', 'abc')] });
  const n = s.nuevos({ findings: [h('z', 'high', 'Hook accesses sensitive path', '.claude/settings.json', 'def')] }, base);
  assert.strictEqual(n.length, 1);
});

test('no cuenta hallazgos en archivos que git ignora', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const { execFileSync } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-seg-'));
  execFileSync('git', ['init', '-q', dir]);
  fs.mkdirSync(path.join(dir, '.opencode'));
  fs.writeFileSync(path.join(dir, '.opencode', '.gitignore'), 'package-lock.json\n');
  const informe = { findings: [h('a', 'critical', 'Clave', '.opencode/package-lock.json', '1'), h('b', 'high', 'Otra', '.opencode/opencode.json', '2')] };
  assert.deepStrictEqual(s.sinIgnorados(informe, dir).findings.map((x) => x.id), ['b']);
  assert.strictEqual(s.sinIgnorados(informe, null).findings.length, 2);
});
