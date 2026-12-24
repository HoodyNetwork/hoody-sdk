// EmptyState `waiting` (a computer that is starting), judged on the real stylesheet: the tile's corner slowly dims and
// comes back, 3.6 seconds a round; nothing moves, the corner never goes out, and where motion is not wanted it stands
// still at full strength, so a still picture always shows the same corner.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const CSS = strip(readFileSync(join(import.meta.dirname, 'States.module.css'), 'utf8')).replace(/\s+/g, ' ');
const TOKENS = strip(readFileSync(join(import.meta.dirname, '..', 'tokens.css'), 'utf8'));

describe('the corner of a waiting state', () => {
  const frames = /@keyframes waiting-corner \{((?: [\d%, ]+\{[^}]*\})+) \}/.exec(CSS)?.[1] ?? '';
  const steps = [...frames.matchAll(/([\d%, ]+)\{([^}]*)\}/g)].map((m) => [m[1]!.trim(), m[2]!.trim()]);

  it('takes 3.6 seconds a round', () => {
    expect(CSS).toContain('.waiting::after { animation: waiting-corner calc(4 * var(--dur-pulse)) var(--ease-in-out) infinite; }');
    expect(4 * parseFloat(/--dur-pulse:\s*(\d+)ms/.exec(TOKENS)![1]!)).toBe(3600);
  });

  it('only dims: it begins and ends whole, and is never gone', () => {
    expect(steps).toEqual([['0%, 100%', 'opacity: 1;'], ['50%', 'opacity: 0.25;']]);
  });

  it('stands still with reduced motion and in performance mode', () => {
    expect(CSS).toContain('@media (prefers-reduced-motion: reduce) { .waiting::after { animation: none; } }');
    expect(CSS).toContain(':root[data-hx-perf] .waiting::after { animation: none; }');
    expect(CSS.match(/\.waiting\b/g)).toHaveLength(3);
  });
});

// The corner mark lies on the tile's own edge, so a look that rounds the tile rounds the mark with it.
describe('the corner mark of an empty state', () => {
  const mark = /\.emptyIcon::after \{([^}]*)\}/.exec(CSS)?.[1] ?? '';

  it('is a line along the tile, with the tile\'s corners, of which 8 px at the top end corner show', () => {
    expect(mark).toContain('inset: calc(-1 * var(--bw));');
    expect(mark).toContain('border-radius: inherit;');
    expect(mark).toContain('--corner-rest: calc(100% - 8px);');
    expect(mark).toContain('clip-path: inset(0 0 var(--corner-rest) var(--corner-rest));');
  });

  it('stands at the other side right to left', () => {
    expect(CSS).toContain('.emptyIcon:dir(rtl)::after { clip-path: inset(0 var(--corner-rest) var(--corner-rest) 0); }');
  });
});
