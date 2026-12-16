// Vitest: the dark drawer's start edge is a line on a layer of its own, never a border of the drawer, so the drawer's
// content is as wide in dark as in light. A container query inside (Track's narrow step at 600 px) then lays a drawer out
// the same in both themes; a 1 px border once made a 600 px Track 599 px in dark only.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.join(import.meta.dirname, 'Drawer.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));

describe('Drawer dark edge', () => {
  it('no rule gives the drawer box an inline border of its own', () => {
    for (const r of rules.filter((x) => /(^|\s|,)\.(drawer|sm|lg|sized)\s*$/.test(x.sel) || /\.drawer$/.test(x.sel))) {
      expect(r.body, r.sel).not.toMatch(/border-inline(-start|-end)?\s*:|border-(left|right)\s*:/);
    }
  });

  it('the dark edge is an overlay line that takes no room and no presses', () => {
    const edge = rules.find((r) => r.sel === ":root[data-hx-theme='dark'] .drawer::after");
    expect(edge, 'the dark edge layer').toBeDefined();
    expect(edge!.body).toMatch(/position:\s*absolute/);
    expect(edge!.body).toMatch(/inset-inline-start:\s*0/);
    expect(edge!.body).toMatch(/border-inline-start:\s*var\(--bw\) solid var\(--hx-line-2\)/);
    expect(edge!.body).toMatch(/pointer-events:\s*none/);
    // A phone's full-width drawer has no start edge.
    expect(css).toMatch(/@media \(width < 600px\)[\s\S]*:root\[data-hx-theme='dark'\] \.drawer::after\s*\{\s*content:\s*none;/);
  });
});
