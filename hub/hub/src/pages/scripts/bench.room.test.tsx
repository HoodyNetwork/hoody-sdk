// drawn: that the computer's name carries its whole text for the hover is decided in the drawn bench
// Vitest: on the bench the code gives way to the open assistant, never the other way round, and the computer's name stays in one line.
// The editor asked for eight lines whatever the window had: at 1440x900 its line numbers were drawn over the assistant's head,
// at 700 px the code itself, and the agent's answer was cut off.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const css = readFileSync(join(import.meta.dirname, 'parts', 'Bench.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const bodies = (sel: string) => [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter((m) => (m[1] ?? '').trim() === sel).map((m) => m[2] ?? '').join(';');
const px = (sel: string) => Math.max(0, ...[...bodies(sel).matchAll(/min-block-size:\s*(\d+)px/g)].map((m) => Number(m[1])));

describe('the bench with its assistant open', () => {
  it('the assistant has its own ground over the editor and always leaves the code its tabs, its row and three lines', () => {
    expect(bodies('.assistant')).toMatch(/isolation:\s*isolate/);
    expect(bodies('.assistant')).toMatch(/max-block-size:\s*min\(100% - 168px, max\(68%, 520px\)\)/);
    expect(bodies('.inner,\n.assistant')).toMatch(/background:\s*var\(--hx-card\)/);
  });
  it('a low window scrolls while the assistant is open, and only then', async () => {
    expect(px('.grid[data-asking]')).toBeGreaterThan(168 + 300);
    await renderPage(page, { path: '/scripts?sel=atlas.00a1~weather.ts&ai=1' });
    const asked = await screen.findByRole('region', { name: strings['ai.title'] }, { timeout: 15_000 });
    expect(asked.closest('[data-asking]')).not.toBeNull();
  }, 30_000);
  it('the computer\'s name is one line that ends in dots, with the whole name on hover', async () => {
    expect(bodies('.computer bdi')).toMatch(/white-space:\s*nowrap/);
    expect(bodies('.computer bdi')).toMatch(/text-overflow:\s*ellipsis/);
    await renderPage(page, { state: 'default', path: '/scripts?sel=atlas.00a1~weather.ts' });
    const fact = (await screen.findByText(strings['fact.computer'], { selector: 'span' }, { timeout: 15_000 })).parentElement!;
    expect(within(fact).getByText('atlas').getAttribute('data-tip')).toBe('atlas');
    // Without the assistant the page asks for no height of its own: a low window would cut it.
    expect(document.querySelector('[data-asking]')).toBeNull();
  }, 30_000);
  it('the computer\'s name and the buttons beside it never touch, and the buttons go under each other before they press', () => {
    expect(bodies('.strip .fact')).toMatch(/gap:\s*var\(--sp-half\) var\(--sp-3\);/);
    // Nothing later takes the room away again where name and buttons share a line.
    expect(bodies('.strip .fact:last-child')).not.toMatch(/gap:/);
    expect(bodies('.doors')).toMatch(/flex-wrap:\s*wrap/);
    // Under the name, as on a phone, the buttons keep their room too.
    expect(bodies('.doors')).toMatch(/padding:\s*var\(--sp-2\) 0 0;/);
    expect(bodies('.strip .doors')).not.toMatch(/padding/);
  });
});
