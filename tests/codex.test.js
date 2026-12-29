'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const c = require('../scripts/integrar-codex.js');

// resolve y no join: en Windows la ruta real lleva la letra de unidad.
const DIR = path.resolve(path.sep, 'p', 'proy', '.codex');
const GENTLE = [
  `model_instructions_file = "${DIR}/engram-instructions.md"`,
  `experimental_compact_prompt_file = "${DIR}/engram-compact-prompt.md"`,
  '[agents]', 'max_depth = 2', '',
  '[mcp_servers.engram]', 'command = "/home/x/.local/bin/engram"', 'args = ["mcp", "--tools=agent"]', '',
].join('\n');

test('config.toml queda sin rutas absolutas y con AGENTS.md completo', () => {
  const t = c.configPortable(GENTLE, DIR);
  assert.match(t, /^project_doc_max_bytes = 262144$/m);
  assert.match(t, /^model_instructions_file = "engram-instructions.md"$/m);
  assert.match(t, /^experimental_compact_prompt_file = "engram-compact-prompt.md"$/m);
  assert.match(t, /\[mcp_servers\.engram\]\ncommand = "engram"/);
  assert.strictEqual(c.configPortable(t, DIR), t);
});

test('una ruta fuera de .codex o un comando que no es engram no se tocan', () => {
  const t = c.configPortable('model_instructions_file = "/otro/lado.md"\n[mcp_servers.otro]\ncommand = "/usr/bin/otro"\n', DIR);
  assert.match(t, /"\/otro\/lado.md"/);
  assert.match(t, /"\/usr\/bin\/otro"/);
});

test('los roles de ECC van antes de Engram y no se duplican', () => {
  const roles = { reviewer: ['description = "r"', 'config_file = "agents/reviewer.toml"'] };
  const una = c.agregarRoles(c.configPortable(GENTLE, DIR), roles, ['reviewer']);
  assert.ok(una.indexOf('[agents.reviewer]') < una.indexOf('[mcp_servers.engram]'));
  assert.strictEqual(c.agregarRoles(una, roles, ['reviewer']), una);
  assert.throws(() => c.agregarRoles(una, roles, ['nadie']));
});

test('el bloque de AGENTS.md se agrega una vez y respeta lo que ya había', () => {
  const b1 = c.bloqueAgents({ nombres: ['laravel'] }, '<!-- gentle-ai:persona -->\nA');
  const con = c.insertarBloque('# Mi proyecto\n', b1);
  assert.ok(con.startsWith('# Mi proyecto\n\n' + c.INICIO));
  const b2 = c.bloqueAgents({ nombres: ['laravel'] }, '<!-- gentle-ai:persona -->\nB');
  const otra = c.insertarBloque(con, b2);
  assert.strictEqual(otra.split(c.INICIO).length, 2);
  assert.ok(otra.includes('\nB\n') && !otra.includes('\nA\n'));
  assert.match(b1, /Perfiles activos: laravel/);
});
