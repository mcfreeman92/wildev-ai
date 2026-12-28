# Proyectos de ejemplo

Proyectos mínimos para probar wildev-ai sin tocar ningún proyecto real. No son aplicaciones que funcionen: solo tienen la forma de un proyecto de su stack.

| Ejemplo | Perfil |
| --- | --- |
| `laravel/` | `laravel` |

Para probar, desde la raíz de wildev-ai:

```bash
scripts/probar-ejemplo.sh laravel
```

Copia el ejemplo a una carpeta temporal, lo instala con un `HOME` temporal (no toca tu `~/.claude`), corre la verificación y mide el contexto.
