'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { resolverPerfiles, guardarModo, restaurarModo, leerJson, escribirJson } = require('../scripts/integrar.js');

test('los perfiles cpp, csharp y qt suman nucleo', () => {
  for (const [nombre, agente] of [['cpp', 'cpp-reviewer'], ['csharp', 'csharp-reviewer'], ['qt', 'cpp-build-resolver']]) {
    const p = resolverPerfiles([nombre]);
    assert.ok(p.ecc.agentes.includes(agente), nombre);
    assert.ok(p.ecc.agentes.includes('planner'), nombre);
  }
});

test('el perfil movil incluye Flutter', () => {
  const p = resolverPerfiles(['movil']);
  assert.ok(p.ecc.agentes.includes('flutter-reviewer'));
  assert.ok(p.ecc.reglas.lenguajes.includes('dart'));
});

function preparar(inicial) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wildev-modo-'));
  const ruta = path.join(home, '.claude', 'settings.json');
  if (inicial) escribirJson(ruta, inicial);
  return { home, ruta, archivo: path.join(home, 'previo.json') };
}
const gentle = (ruta) => escribirJson(ruta, { ...(leerJson(ruta, {})), permissions: { ...(leerJson(ruta, {}).permissions), defaultMode: 'bypassPermissions', deny: ['x'] } });

test('devuelve el modo de permisos que había', () => {
  const { home, ruta, archivo } = preparar({ permissions: { defaultMode: 'plan' } });
  guardarModo(archivo, home); gentle(ruta);
  assert.strictEqual(restaurarModo(archivo, home), 'restaurado');
  assert.strictEqual(leerJson(ruta).permissions.defaultMode, 'plan');
  assert.ok(!fs.existsSync(archivo));
});

test('si no había modo (ni archivo), lo quita y deja las rutas prohibidas', () => {
  const { home, ruta, archivo } = preparar(null);
  guardarModo(archivo, home); gentle(ruta);
  restaurarModo(archivo, home);
  assert.deepStrictEqual(leerJson(ruta).permissions, { deny: ['x'] });
});

test('tras una instalación cortada manda lo anotado la primera vez', () => {
  const { home, ruta, archivo } = preparar({});
  guardarModo(archivo, home); gentle(ruta); guardarModo(archivo, home);
  restaurarModo(archivo, home);
  assert.strictEqual(leerJson(ruta).permissions.defaultMode, undefined);
});
