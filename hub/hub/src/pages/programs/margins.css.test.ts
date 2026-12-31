// This page's spacing is its own padding or its parent's gap, never a margin (layout.cssMargin).
// Formatting-tolerant: declarations are parsed.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const FILES = fs.readdirSync(__dirname, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.css'));

/** Every rule as [selector list, declarations]; nested at-rules contribute their inner rules. */
function rules(css: string): [string[], Map<string, string>][] {
  const out: [string[], Map<string, string>][] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1]!.trim();
    if (sel.startsWith('@')) continue;
    const decls = new Map<string, string>();
    for (const d of m[2]!.split(';')) {
      const i = d.indexOf(':');
      if (i > 0) decls.set(d.slice(0, i).trim(), d.slice(i + 1).trim().replace(/\s+/g, ' '));
    }
    out.push([sel.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls]);
  }
  return out;
}

/** The one margin: an opened entry's surface stands off the frame's edge. The frame is the kit's, so the page has no
 *  parent of its own to pad, and padding inside would only grow the surface. */
const SURFACE = '.page section:has(> [data-detail-scroll])';

describe('programs CSS: padding or gap, not margin', () => {
  it('has no non-zero margin but the opened entry\'s', () => {
    expect(FILES).toContain('sandbox/SandboxFields.module.css');
    for (const f of FILES)
      for (const [sels, d] of rules(read(f)).filter(([sels]) => f !== path.join('look', 'Look.module.css') || sels.join() !== SURFACE))
        for (const [p, v] of d)
          if (/^margin/.test(p)) expect(v.split(' ').every((x) => x === '0' || x === 'auto'), `${f} ${sels.join(', ')} ${p}: ${v}`).toBe(true);
  });
});
