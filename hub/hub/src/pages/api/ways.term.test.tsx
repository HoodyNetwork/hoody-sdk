// The ways to connect in a terminal: each name whole, in one row with its mark.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const cols of [80, 120]) {
  test(`${cols} columns: every way's name is whole beside its mark`, async () => {
    s = await renderPage({ page: 'api', cols, rows: 60 });
    await s.settle();
    for (const id of ['coding', 'chat', 'cli', 'sdk', 'http', 'mcp', 'ai'] as const) {
      const row = s.frame.split('\n').find((l) => l.includes(`) ${strings[`setup.${id}`]}`));
      expect(row, `${id}\n${s.frame}`).toBeDefined();
    }
    expect(s.failures).toEqual([]);
  }, 240_000);
}
