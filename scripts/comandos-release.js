#!/usr/bin/env node
'use strict';
// Saca de versiones/X.md el bloque de comandos de instalación, tal como se publica.
// Con un segundo argumento, cambia la etiqueta vX por esa rama (para probar antes de publicar).
//   node scripts/comandos-release.js powershell|bash [ref]
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const version = () => require(path.join(RAIZ, 'package.json')).version;

function seccionInstalacion(texto) {
  const m = texto.replace(/\r\n/g, '\n').match(/^## Instalación\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  return m ? m[1] : null;
}

function comandos(lenguaje, ref, v = version()) {
  const seccion = seccionInstalacion(fs.readFileSync(path.join(RAIZ, 'versiones', `${v}.md`), 'utf8'));
  const m = seccion && seccion.match(new RegExp('```' + lenguaje + '\\n([\\s\\S]*?)```'));
  if (!m) throw new Error(`versiones/${v}.md no tiene un bloque ${lenguaje} en "## Instalación"`);
  return ref ? m[1].split(`v${v}`).join(ref) : m[1];
}

if (require.main === module) process.stdout.write(comandos(process.argv[2], process.argv[3]));
module.exports = { comandos, seccionInstalacion, version };
