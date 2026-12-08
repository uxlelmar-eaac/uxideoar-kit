import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_DIR = path.resolve(__dirname, '../../..');
const TOKENS_DIR = __dirname;

function listFiles(dir: string, extensions: string[]): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(fullPath, extensions);
    return extensions.some((extension) => entry.name.endsWith(extension)) ? [fullPath] : [];
  });
}

function declaredVariables(source: string): Set<string> {
  return new Set([...source.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map(([, name]) => name));
}

/** Variables set from TSX (`style={{ '--x': … }}`) or by next/font (`variable: '--x'`). */
function variablesSetFromScript(source: string): Set<string> {
  return new Set([...source.matchAll(/['"`](--[a-zA-Z0-9-]+)['"`]/g)].map(([, name]) => name));
}

/** `var(--x)` without fallback: with a fallback the browser never sees an undefined value. */
function usedVariablesWithoutFallback(source: string): string[] {
  return [...source.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)\s*\)/g)].map(([, name]) => name);
}

describe('every CSS variable in use is defined', () => {
  const globalVariables = new Set<string>();
  for (const file of listFiles(TOKENS_DIR, ['.css'])) {
    declaredVariables(readFileSync(file, 'utf8')).forEach((name) => globalVariables.add(name));
  }
  for (const file of listFiles(SRC_DIR, ['.ts', '.tsx'])) {
    variablesSetFromScript(readFileSync(file, 'utf8')).forEach((name) => globalVariables.add(name));
  }

  it('finds no undefined var() in src/**/*.css', () => {
    const undefinedUses: string[] = [];
    for (const file of listFiles(SRC_DIR, ['.css'])) {
      const source = readFileSync(file, 'utf8');
      const localVariables = declaredVariables(source);
      for (const name of usedVariablesWithoutFallback(source)) {
        if (!globalVariables.has(name) && !localVariables.has(name)) {
          undefinedUses.push(`${path.relative(SRC_DIR, file)}: ${name}`);
        }
      }
    }
    expect([...new Set(undefinedUses)]).toEqual([]);
  });
});
