// Extend rental in the terminal: the line that says what is charged keeps its label and its whole amount.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { EXT_N12 } from './fixtures';
import strings from './parts/ExtendDialog.strings.en.json';

let session: PageSession | null = null;
afterEach(() => { session?.close(); session = null; });

for (const cols of [80, 120]) {
  test(`${cols} columns: "${strings['ext.chargeNow']}" and its amount stand whole on one line`, async () => {
    session = await renderPage({ page: 'billing', path: `/billing?view=wallet&extend=${EXT_N12}`, fx: null, cols, rows: 60 });
    const frame = await session.settle();
    const line = frame.split('\n').find((l) => l.includes(strings['ext.chargeNow']));
    expect(line).toBeDefined();
    expect(line).toMatch(/\$\d+\.\d\d/);
  }, 180_000);
}
