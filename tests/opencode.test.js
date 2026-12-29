'use strict';
const test = require('node:test');
const assert = require('node:assert');
const o = require('../scripts/integrar-opencode.js');

test('el plugin de Engram busca el binario por su nombre', () => {
  const t = 'const ENGRAM_BIN = optionalEnvironmentValue(process.env.ENGRAM_BIN) ?? "/home/x/.local/bin/engram"\n';
  assert.strictEqual(o.pluginPortable(t), 'const ENGRAM_BIN = optionalEnvironmentValue(process.env.ENGRAM_BIN) ?? "engram"\n');
  assert.strictEqual(o.pluginPortable(o.pluginPortable(t)), o.pluginPortable(t));
});

test('opencode.json junta gentle-ai y ECC y respeta lo del usuario', () => {
  const gentle = {
    agent: { 'gentle-orchestrator': { prompt: 'odd' }, 'gentle-ai-verify': { mode: 'subagent', prompt: 'v' } },
    default_agent: 'gentle-orchestrator',
    mcp: { engram: { type: 'local', command: ['/abs/bin/engram', 'mcp', '--tools=agent'] } },
    permission: { bash: { '*': 'allow', 'ssh *': 'deny' } },
    share: 'manual',
  };
  const ecc = { 'code-reviewer': { mode: 'subagent', prompt: '{file:prompts/agents/code-reviewer.txt}' } };
  const usuario = { agent: { mio: { prompt: 'x' } }, instructions: ['docs/estilo.md'], mcp: { otro: { type: 'remote', url: 'https://e' } } };
  const { cfg, gestionados } = o.armarConfig(usuario, gentle, ecc, null);
  assert.deepStrictEqual(Object.keys(cfg.agent).sort(), ['code-reviewer', 'gentle-ai-verify', 'gentle-orchestrator', 'mio']);
  assert.deepStrictEqual(gestionados.sort(), ['code-reviewer', 'gentle-ai-verify', 'gentle-orchestrator']);
  assert.deepStrictEqual(cfg.mcp.engram.command, ['engram', 'mcp', '--tools=agent']);
  assert.ok(cfg.mcp.otro);
  assert.deepStrictEqual(cfg.instructions, ['docs/estilo.md', ...o.INSTRUCCIONES]);
  assert.strictEqual(cfg.default_agent, 'gentle-orchestrator');
  assert.strictEqual(cfg.share, undefined);
  // Si el perfil ya no pide un agente de ECC, se retira; el del usuario queda.
  const otra = o.armarConfig(cfg, gentle, {}, { agentes: gestionados });
  assert.ok(!otra.cfg.agent['code-reviewer'] && otra.cfg.agent.mio);
  assert.deepStrictEqual(otra.cfg.instructions, cfg.instructions);
});

test('un agente del usuario con el mismo nombre que uno de ECC no se pisa', () => {
  const { cfg, gestionados } = o.armarConfig({ agent: { 'code-reviewer': { prompt: 'mío' } } }, { agent: {} }, { 'code-reviewer': { prompt: 'ecc' } }, null);
  assert.strictEqual(cfg.agent['code-reviewer'].prompt, 'mío');
  assert.ok(!gestionados.includes('code-reviewer'));
});

test('reconoce la ruta de Engram también en Windows', () => {
  const { esRutaEngram, pluginPortable } = require('../scripts/integrar-opencode.js');
  for (const r of ['/home/a/.local/bin/engram', 'C:\\Users\\a\\.local\\bin\\engram.exe']) assert.ok(esRutaEngram(r), r);
  assert.ok(!esRutaEngram('engram'));
  const linea = 'const ENGRAM_BIN = optionalEnvironmentValue(process.env.ENGRAM_BIN) ?? "C:\\\\Users\\\\a\\\\engram.exe"';
  assert.ok(pluginPortable(linea).endsWith('?? "engram"'));
});
