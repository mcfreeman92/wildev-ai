'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { comandos, seccionInstalacion, version } = require('../scripts/comandos-release.js');

const dir = path.join(__dirname, '..', 'versiones');

test('todas las versiones dicen cómo instalar', () => {
  for (const f of fs.readdirSync(dir)) {
    assert.ok(seccionInstalacion(fs.readFileSync(path.join(dir, f), 'utf8')), `${f} sin "## Instalación"`);
  }
});

test('la versión actual trae comandos de Windows y Linux con su etiqueta', () => {
  for (const lenguaje of ['powershell', 'bash']) assert.ok(comandos(lenguaje).includes(`v${version()}`), lenguaje);
  assert.ok(!comandos('bash', 'rama').includes(`v${version()}`));
});
