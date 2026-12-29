# wildev-ai

Repositorio de wildev-ai: integra gentle-ai, Engram y ECC (ver README.md y CREDITOS.md).

- Conversa con el usuario en español.
- No copies ni reescribas código de gentle-ai, Engram o ECC: reutilízalos por sus instaladores en los commits de `upstream.lock.json`. Lo propio de este repo es solo la capa de integración (`scripts/integrar.js`), los perfiles, los scripts y la documentación.
- Respeta la autoría de los cuatro autores de CREDITOS.md. Los commits llevan al final `Co-Authored-By: Claude <noreply@anthropic.com>`.
- Gentle AI y Engram son marcas de Alan Buscaglia: menciónalas solo para indicar origen, sin sugerir afiliación.
- Antes de subir cambios corre `npm test` y prueba `scripts/instalar.sh` en un proyecto de prueba.
- Cada versión lleva su `versiones/X.Y.Z.md` con una sección `## Instalación` (bloques Windows y Linux/macOS con su etiqueta). Al llegar a `main`, el flujo `instalacion` prueba esos comandos y publica el release.
- Commit, push y PR son decisión del usuario.
