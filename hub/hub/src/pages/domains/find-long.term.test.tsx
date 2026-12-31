// Terminal Hub: words and buttons a narrow screen cut off. Find a domain keeps Check beside a long line of names; the delete
// window of Files says where the file is on a line of its own.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps } from '../../../scripts/term/shot-replay';
import * as sem from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const NAMES = 'ada-studio.com ada-labs.shop taken-name.com premium-name.dev slow-name.org my-harbor.net ada-notes.app ada-tools.io';
type Steps = Parameters<typeof shotSteps>[0]['act'];
async function after(act: Steps, cols: number, rows: number): Promise<string[]> {
  await s!.settle();
  expect(await replay(s!, shotSteps({ act }), replayEnvOf(s!, cols, rows, sem))).toBeNull();
  return (await s!.settle()).split('\n');
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: Check stays beside a field with eight names`, async () => {
    s = await renderPage({ page: 'domains', path: '/domains/new', cols, rows });
    const lines = await after([{ fill: `role=textbox[name="${strings['find.names']}"s]`, text: NAMES }], cols, rows);
    const field = lines.find((l) => l.includes('ada-tools') || l.includes('ada-studio'));
    expect(field).toContain(strings['find.check']);
  }, 240_000);
}

test('80x24: the delete window of Files says the whole of where the file is', async () => {
  s = await renderPage({ page: 'files', path: '/files?a=atlas.00a1&ap=%2Fhome%2Fada', cols: 80, rows: 24 });
  const words = (await after([
    { click: 'role=region[name="Left pane"] >> role=row[name=/notes\\.txt/] >> role=button[name=/Row actions/]' },
    { click: 'role=menuitem[name="Delete"]' },
    { waitFor: 'text=There is no trash: this can\'t be undone.' },
  ], 80, 24)).map((l) => l.split('│')[1] ?? '').join(' ').replace(/\s+/g, ' ');
  expect(words).toContain('In the folder /home/ada, which stays.');
}, 240_000);
