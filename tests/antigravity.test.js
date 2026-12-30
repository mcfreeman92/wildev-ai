'use strict';
const test = require('node:test');
const assert = require('node:assert');
const a = require('../scripts/integrar-antigravity.js');
const o = require('../scripts/integrar-opencode.js');
const w = require('../bin/wildev.js');

test('Engram queda por su nombre y no se pierden otros servidores', () => {
  const cfg = a.armarMcp({ mcpServers: { mio: { command: 'x' } } }, { mcpServers: { engram: { command: '/abs/engram', args: ['mcp'] } } });
  assert.deepStrictEqual(cfg.mcpServers, { mio: { command: 'x' }, engram: { command: 'engram', args: ['mcp'] } });
});

test('las rutas de gentle-ai apuntan a .agents/', () => {
  assert.strictEqual(a.rutasDeProyecto('lee ~/.gemini/config/skills/_shared/x.md'), 'lee .agents/skills/_shared/x.md');
});

test('OpenCode recibe el proveedor de Muse sin clave y sin pisar el tuyo', () => {
  assert.deepStrictEqual(o.armarConfig(null, {}, {}, null).cfg.provider.meta, o.PROVEEDOR_META);
  assert.ok(!JSON.stringify(o.PROVEEDOR_META).includes('apiKey'));
  assert.deepStrictEqual(o.armarConfig({ provider: { meta: { name: 'mío' } } }, {}, {}, null).cfg.provider.meta, { name: 'mío' });
});

test('wildev claude usa tu clave solo en esa sesión', () => {
  const env = w.entornoModelo('deepseek', { DEEPSEEK_API_KEY: 'k', ANTHROPIC_API_KEY: 'a' });
  assert.strictEqual(env.ANTHROPIC_AUTH_TOKEN, 'k');
  assert.strictEqual(env.ANTHROPIC_BASE_URL, 'https://api.deepseek.com/anthropic');
  assert.ok(!('ANTHROPIC_API_KEY' in env));
  assert.strictEqual(w.entornoModelo('muse', { MODEL_API_KEY: 'm' }).ANTHROPIC_MODEL, 'muse-wonder-1.0');
  assert.throws(() => w.entornoModelo('muse', {}), /MODEL_API_KEY/);
  assert.throws(() => w.entornoModelo('otro', {}));
  assert.throws(() => w.entornoModelo('toString', {}), /no conozco/);
});
