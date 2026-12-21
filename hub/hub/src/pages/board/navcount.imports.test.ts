// Vitest: the sidebar's Board count (navCount, loaded on every Hub page) stays light. Its static imports inside this
// folder never reach the links barrel (links.ts), which brings the Board's Frame and Add button with it.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const HERE = path.dirname(new URL(import.meta.url).pathname);

/** The files a module loads through static, value (not `import type`) imports with a relative path, by path. */
function localImports(file: string): string[] {
  const src = readFileSync(file, 'utf8');
  const out: string[] = [];
  for (const m of src.matchAll(/^(?:import|export)\s+(?!type\b)[^'";]*?from\s+'(\.[^']+)'/gm)) {
    const base = path.resolve(path.dirname(file), m[1]!);
    const hit = ['.ts', '.tsx', '/index.ts'].map((x) => base + x).find((p) => existsSync(p));
    if (hit) out.push(hit);
  }
  return out;
}

function reached(entry: string): Set<string> {
  const seen = new Set<string>();
  const todo = [entry];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    todo.push(...localImports(f));
  }
  return seen;
}

describe('navCount loads no Board UI', () => {
  it('its static imports never reach links.ts, Frame or the Add button', () => {
    const files = [...reached(path.join(HERE, 'navCount.ts'))].map((f) => path.relative(HERE, f));
    expect(files).toContain('model/persist.ts');
    expect(files).not.toContain('links.ts');
    expect(files).not.toContain('parts/Frame.tsx');
    expect(files).not.toContain('BoardAddButton.tsx');
  });
});
