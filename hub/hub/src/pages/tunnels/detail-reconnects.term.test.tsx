// Tunnels in the terminal at 80 columns, where the open place hides the list: a place whose device came back since it was
// opened is still that place, never "This is no longer connected."
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const S1 = 'S-4f2a9c1e-7b3d-4e21-9a55-0c1d2e3f4a51';

test('80x24: the open place is found under its other id', async () => {
  s = await renderPage({ page: 'tunnels', fx: 'two', cols: 80, rows: 24, path: `/tunnels?sel=${encodeURIComponent(`r~${S1}~1`)}` });
  const f = await s.settle();
  // The place's name as the list shows it (row.title): the port, then what it is shared as.
  expect(f).toContain(`:3000 · ${strings['kind.expose']}`);
  expect(f).toContain(strings['status.connected']);
  expect(f).not.toContain(strings['detail.notFound']);
}, 240_000);
