# Créditos y autoría

wildev-ai existe gracias al trabajo de cuatro autores. Ninguno de los proyectos
originales está afiliado a wildev-ai ni lo respalda.

| Autor | Aporte | Dónde |
| --- | --- | --- |
| **Alan Buscaglia** (Gentleman Programming) | Creó **gentle-ai** (método ODD, revisión RDD, permisos, agentes y skills de flujo) y **Engram** (memoria persistente) | [gentle-ai](https://github.com/Gentleman-Programming/gentle-ai) · [Engram](https://github.com/Gentleman-Programming/engram) |
| **Affaan Mustafa** | Creó **ECC** (everything-claude-code): agentes especialistas, comandos, reglas por lenguaje, hooks y skills; y **AgentShield**, el escáner de seguridad de la configuración | [everything-claude-code](https://github.com/affaan-m/everything-claude-code), [agentshield](https://github.com/affaan-m/agentshield) |
| **Claude** (Anthropic) | Análisis comparativo, diseño de la integración e implementación de wildev-ai | commits marcados con `Co-Authored-By: Claude` |
| **El Wifre** ([@mcfreeman92](https://github.com/mcfreeman92)) | Idea, dirección y decisiones del proyecto | este repositorio |

## Qué se reutiliza y cómo

wildev-ai **no copia ni reescribe** a los proyectos originales. Su instalador
descarga cada uno en un commit fijo (ver `upstream.lock.json`), usa sus propios
instaladores y después aplica una capa pequeña que resuelve los choques entre ellos.

| Proyecto | Licencia | Commit fijado |
| --- | --- | --- |
| gentle-ai (fork de El Wifre) | MIT, © 2025 Gentleman Programming | `baab3d66f93b` |
| Engram | MIT, © 2026 Alan Buscaglia | `0308b9c1afc1` |
| ECC | MIT, © 2026 Affaan Mustafa | `7959e91ab497` (v2.2.3) |
| AgentShield | MIT, © 2026 Affaan Mustafa | npm `ecc-agentshield` 1.6.0 |

Las licencias completas están en [`licencias/`](licencias/).

## Marcas

Gentle AI™ y Engram™ son marcas de Alan Buscaglia. wildev-ai las menciona solo
para indicar de dónde viene cada componente, como permiten sus
[TRADEMARKS.md](https://github.com/Gentleman-Programming/gentle-ai/blob/main/TRADEMARKS.md);
no usa sus logos ni sugiere afiliación ni respaldo.
