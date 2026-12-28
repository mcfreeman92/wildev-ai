# Reglas de Hookify de wildev-ai

ECC trae **Hookify**, su sistema de reglas por proyecto (`.claude/hookify.*.local.md`), que corre su propio hook `pre:hookify-runtime`. wildev-ai lo usa para cubrir lo que la protección de configuración de ECC todavía no cubre, sin tocar los archivos de ECC.

| Regla | Qué hace | Perfil |
| --- | --- | --- |
| `hookify.wildev-bloquear-configs-php.local.md` | Bloquea editar (`Edit`, `MultiEdit`) la configuración de Pint, PHPStan (y su baseline), PHP-CS-Fixer, PHP_CodeSniffer y Psalm | `laravel` |
| `hookify.wildev-avisar-configs-php.local.md` | Avisa al escribir (`Write`) uno de esos archivos: crearlo está bien, reescribirlo para relajar reglas no | `laravel` |

Son la misma idea que `pre:config-protection` de ECC para ESLint o Prettier. Se agregaron en wildev-ai 0.4.0 y se pueden retirar cuando ECC incluya estos archivos en su lista (borra la regla de `perfiles/laravel.json` y reinstala).

Para que funcionen también en la nube, las reglas se suben con el repo. Hookify ignora por seguridad las reglas que están en git, salvo que `ECC_HOOKIFY_ALLOW_TRACKED=1`; wildev-ai pone esa variable en `.claude/settings.json` solo en proyectos con reglas de Hookify en su perfil. Revisa cualquier otra regla `hookify.*.local.md` que agregues al repo, porque también quedará activa.
