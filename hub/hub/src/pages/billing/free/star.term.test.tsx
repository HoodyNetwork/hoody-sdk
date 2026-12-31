// The terminal's plans while somebody waits for the free server: the line that asks for a star is one link; in other states it is not there.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
// eslint-disable-next-line hub/page-boundaries -- the line is the first page's (links.ts loadStar): its words
import star from '../../home/parts/star.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** Plans, once its plans are read, and the line had its time to come. */
async function plans(fx: string): Promise<string> {
  s = await renderPage({ page: 'plans', path: '/plans', fx, cols: 100, rows: 200 });
  for (let i = 0; i < 10 && !(s.frame.includes('Plus') && s.frame.includes(star.wait)); i++) await s.settle();
  expect(s.frame).toContain('Plus');
  expect(s.failures).toEqual([]);
  return s.frame;
}

test('on the list: one line', async () => {
  expect((await plans('waiting')).split(star.wait)).toHaveLength(2);
}, 180_000);

for (const fx of ['capacity', 'heldClaim', 'many']) test(`${fx}: none`, async () => {
  expect(await plans(fx)).not.toContain(star.wait);
}, 180_000);
