---
name: block-php-config-edits
enabled: true
event: file
action: block
tool_matcher: Edit|MultiEdit
conditions:
  - field: file_path
    operator: regex_match
    pattern: (^|[\\/])(pint\.json|phpstan\.neon|phpstan\.neon\.dist|phpstan\.dist\.neon|phpstan-baseline\.neon|\.php-cs-fixer\.php|\.php-cs-fixer\.dist\.php|phpcs\.xml|phpcs\.xml\.dist|\.phpcs\.xml|\.phpcs\.xml\.dist|psalm\.xml|psalm\.xml\.dist)$
---

BLOCKED by wildev-ai: modifying a PHP formatter or static-analysis config (Pint, PHPStan, PHP-CS-Fixer, PHP_CodeSniffer, Psalm) is not allowed. Fix the source code to satisfy the rules instead of weakening the config. Adding entries to phpstan-baseline.neon counts as weakening it. If the user explicitly asked for this config change, ask them to make it or to disable this rule.
