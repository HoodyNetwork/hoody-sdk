// The path over a folder's list on 80 columns: where it does not fit, the folders above give way first and the open one stays
// readable. It was cut to one letter while they stood whole.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, name] of [[80, /› photos\S*… /], [120, /› photos-7e5d9c1b /]] as const) {
  test(`${cols} columns: the open folder is named in the path`, async () => {
    s = await renderPage({ page: 'files', fx: 'placesFive', path: `/files?a=atlas.00a1&ap=${encodeURIComponent('/hoody/shares/photos-7e5d9c1b')}`, cols, rows: 24 });
    const frame = await s.settle();
    const bar = frame.split('\n').find((l) => l.includes('New folder]')) ?? '';
    expect(bar, frame).toMatch(name);
    expect(bar, frame).toMatch(/\/ › h\S* › s\S* › /); // the way up stays, each step with its sign
    expect(s.failures).toEqual([]);
  }, 180_000);
}
