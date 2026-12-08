#!/usr/bin/env bash
# Design-token debt inventory (PLAN-REFACTOR-UI-UX, annex A). Run from the frontend root.
# Prints one count per metric; the refactor is done when every color metric is 0.
set -uo pipefail
cd "$(dirname "$0")/.."

TOKENS='src/common/styles/tokens/'

count() { grep -rnE "$1" --include="${2:-*.css}" src | grep -v "$TOKENS" | wc -l; }

printf '%-34s %s\n' 'metric' 'count'
printf '%-34s %s\n' 'hex outside tokens' "$(count '#[0-9a-fA-F]{3,8}\b')"
printf '%-34s %s\n' 'color functions outside tokens' "$(count '\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(')"
printf '%-34s %s\n' 'primitives outside tokens' "$(count 'var\(--color-(ink|depth|brand|brand-alt|tone|canvas|surface|edge|affirm|signal|on-[a-z-]+)\)')"
printf '%-34s %s\n' 'hex in ts/tsx (no catalog/tests)' "$(grep -rnE '#[0-9a-fA-F]{6}\b' --include=*.ts --include=*.tsx src | grep -vE 'primitives\.ts|\.test\.tsx?' | wc -l)"
printf '%-34s %s\n' 'hex in public svg' "$(grep -oE '(fill|stroke|stop-color)="#[^"]+"' public/images/*.svg | wc -l)"
printf '%-34s %s\n' 'raw scales' "$(count '^\s*(z-index:\s*-?([2-9]|[1-9][0-9]+)|font-size:\s*[0-9.]+(px|rem)|border-radius:\s*[1-9]|opacity:\s*0\.[0-9])')"
printf '%-34s %s\n' 'raw controls outside common/ui' "$(grep -rnoE '<(button|input|select|textarea)\b' --include=*.tsx --exclude=*.test.tsx src | grep -v 'src/common/ui/' | wc -l)"
