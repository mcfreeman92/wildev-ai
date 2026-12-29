'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const w = require('../bin/wildev.js');

test('la ayuda lista todos los comandos', () => {
  for (const [c] of w.COMANDOS) assert.ok(w.ayuda().includes(`wildev ${c}`), c);
});

test('junta los perfiles que PowerShell separa', () => {
  assert.deepStrictEqual(w.leerArgumentos(['demo', '--perfiles', 'cpp', 'qt', '--agente', 'codex']),
    { opciones: { perfiles: 'cpp,qt', agentes: 'codex' }, sueltos: ['demo'] });
});

test('recuerda el agente elegido y rechaza los que no hay', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-ag-'));
  assert.strictEqual(w.agentes([], home), 'claude-code');
  assert.strictEqual(w.agentes(['codex', 'opencode'], home), 'codex,opencode');
  assert.strictEqual(w.agentes([], home), 'codex,opencode');
  assert.throws(() => w.agentes(['gemini-cli'], home));
});

test('lista perfiles y no pisa un wildev ajeno', () => {
  assert.ok(w.perfiles().includes('csharp'));
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-bin-'));
  assert.strictEqual(w.crearAtajos(bin, '/r', true).length, 2);
  fs.writeFileSync(path.join(bin, 'wildev'), 'otro programa');
  assert.strictEqual(w.crearAtajos(bin, '/r', false).length, 0);
});
