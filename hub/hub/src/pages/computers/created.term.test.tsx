// When a computer was created, in the terminal Hub: the detail header's line under the name ends with
// " · Created <words>" (HeadLine.term joins it like the other items; the kit's When.term draws the words with the
// full date as its description), at 120 and 80 columns, nothing cut. The frames are drawn at a fixed instant
// (scripts/term/clock.ts GOLDEN_NOW), while the sample world's times follow the real day, so its atlas is made after that
// instant and shows a date. This test's own answers say that atlas was made 65 days before it, two whole months: "2 months ago".
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { GOLDEN_NOW } from '../../../scripts/term/clock';
import { layoutFaults } from '../../term/prim/layoutcheck';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { formatDateTime } from '@kit/pure';
import { computers } from './fixtures';
import { headLine } from './headLine.testing';

const CREATED = new Date(GOLDEN_NOW - 65 * 86_400_000).toISOString();

/** Sets the creation time of the computer `id` wherever an answer holds its row (each answer is a copy of its own). */
function madeAt(answer: unknown, id: string): void {
  if (Array.isArray(answer)) { for (const x of answer) madeAt(x, id); return; }
  if (answer === null || typeof answer !== 'object' || ArrayBuffer.isView(answer)) return;
  const row = answer as Record<string, unknown>;
  if (row.id === id && typeof row.created_at === 'string') row.created_at = CREATED;
  for (const x of Object.values(row)) madeAt(x, id);
}

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols} columns: the header line ends with "Created 2 months ago", the full date its description; nothing cut`, async () => {
    const atlas = computers.find((c) => c.name === 'atlas')!;
    const s = await renderPage({
      page: 'computers', path: '/computers?sel=atlas.00a1', cols, rows,
      wrapHoody: (inner) => async (...call) => {
        const answer = await inner(...call);
        madeAt(answer, atlas.id);
        return answer;
      },
    });
    close = () => s.close();
    const frame = await s.settle();
    // The line begins with the ID, which can be copied there: no dot before its first item, none at a row's end.
    expect(headLine(frame, 'Created')).toBe('Computer ID c0a7…00a1 [copy] · SG Swift Otter · Singapore · ▪ Home base · █ Personal · Created 2 months ago');
    const node = queryAllByRole(semanticsOf(s.renderer as never), 'text').find((n) => n.name === 'Created 2 months ago');
    expect(node?.description).toBe(formatDateTime(CREATED));
    const cut = layoutFaults(s.renderer.root as never, { cols, rows }).filter((f) => f.path.includes('DetailHeader'));
    expect(cut).toEqual([]);
  }, 120_000);
}
