// When a computer was created, in the terminal Hub: the detail header's line under the name ends with
// " · Created <words>" (HeadLine.term joins it like the other items; the kit's When.term draws the words with the
// full date as its description), at 120 and 80 columns, nothing cut. The golden clock is fixed (scripts/term/clock.ts
// GOLDEN_NOW), so atlas, made 40 days before the fixture world's now, is 59 days old there: "2 months ago".
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { layoutFaults } from '../../term/prim/layoutcheck';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { formatDateTime } from '@kit/pure';
import { computers } from './fixtures';

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols} columns: the header line ends with "Created 2 months ago", the full date its description; nothing cut`, async () => {
    const s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols, rows });
    close = () => s.close();
    const frame = await s.settle();
    expect(frame).toMatch(/SG Swift Otter · Singapore · Home base · +█ +Personal · Created 2 months ago/);
    const atlas = computers.find((c) => c.name === 'atlas')!;
    const node = queryAllByRole(semanticsOf(s.renderer as never), 'text').find((n) => n.name === 'Created 2 months ago');
    expect(node?.description).toBe(formatDateTime(atlas.created_at!));
    const cut = layoutFaults(s.renderer.root as never, { cols, rows }).filter((f) => f.path.includes('DetailHeader'));
    expect(cut).toEqual([]);
  }, 120_000);
}
