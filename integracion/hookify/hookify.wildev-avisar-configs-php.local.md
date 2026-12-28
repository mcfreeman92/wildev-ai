---
name: warn-php-config-writes
enabled: true
event: file
action: warn
tool_matcher: Write
conditions:
  - field: file_path
    operator: regex_match
    pattern: (^|[\\/])(pint\.json|phpstan\.neon|phpstan\.neon\.dist|phpstan\.dist\.neon|phpstan-baseline\.neon|\.php-cs-fixer\.php|\.php-cs-fixer\.dist\.php|phpcs\.xml|phpcs\.xml\.dist|\.phpcs\.xml|\.phpcs\.xml\.dist|psalm\.xml|psalm\.xml\.dist)$
---

wildev-ai: you are writing a PHP formatter or static-analysis config. Creating one in a project that has none is fine. If the file already exists, do not overwrite it to relax the rules or add baseline entries: fix the code instead, unless the user explicitly asked for this config change.
