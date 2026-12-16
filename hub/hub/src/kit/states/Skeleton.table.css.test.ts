// Vitest: a table's loading rows. The rule under each row runs edge to edge (the box has no padding, the row keeps
// the cell inset), a phone draws two lines per row instead of the desktop columns, and a loading line is a share of the
// ink, readable on the page ground as well as on a card. A band's wrapped actions sit a full step under its sentence,
// its buttons the action gap apart.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(join(import.meta.dirname, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const ruleIn = (css: string, sel: string) => new RegExp(`(?:^|\\n)\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const states = read('States.module.css');
const band = read('Band.module.css');

describe('Skeleton: table rows', () => {
  it('the box has no padding and the row keeps the inset', () => {
    expect(ruleIn(states, '.sk_table')).toMatch(/padding:\s*0\s*;/);
    expect(ruleIn(states, '.sk_table .skRow')).toMatch(/padding-inline:\s*var\(--dt-first-inset, var\(--sp-4\)\) var\(--dt-actions-end, var\(--sp-4\)\)/); // a flush section's inset, as the table's own cells
  });
  it('a phone draws two lines per row: the first two columns stacked, the rest left out', () => {
    const phone = /@container content \(width < 600px\)\s*\{([\s\S]*?)\n\}/.exec(states)?.[1] ?? '';
    expect(ruleIn(phone, '.sk_table .skRow')).toMatch(/height:\s*var\(--row-h-2line\)/);
    expect(ruleIn(phone, '.sk_table .skCell:nth-child(n + 3)')).toMatch(/display:\s*none/);
  });
  it('a loading line is a share of the ink, never the fill two shades from the page ground', () => {
    const bar = ruleIn(states, '.bar');
    expect(bar).toMatch(/background-color:\s*color-mix\(in srgb, var\(--hx-ink\) 8%, transparent\)/);
    expect(bar).not.toMatch(/background-color:\s*var\(--hx-fill\)/);
  });
});

describe('Band: gaps', () => {
  it('rows a full step apart, buttons the action gap apart', () => {
    expect(ruleIn(band, '.band')).toMatch(/(?:^|;|\s)gap:\s*var\(--sp-2\) var\(--sp-3\)/);
    expect(ruleIn(band, '.actions')).toMatch(/(?:^|;|\s)gap:\s*var\(--gap-actions\)/);
  });
});
