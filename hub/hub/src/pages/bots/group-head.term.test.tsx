// Bots grouped by computer: a group header never gives a count that is not known or not true (for example
// "No Bots" beside failed reads or paused Bots).
// And the notice over a chat app's chats while a Feed keeps the Bot out of groups.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps, type ActingShot } from '../../../scripts/term/shot-replay';
import { localSetting } from '../../core/prefs';
import * as sem from '../../term/prim/semantics';
import shots from './shots';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

// Group headers are drawn in the List presentation (where the page offers Cards / List, Cards is the default and
// draws no headers: the computers' notes sit above the grid). Chosen as the reader does: the remembered setting.
const asList = (): void => { void localSetting('hub.v3.table.present.bots').set('list'); };

// The group's own header line: a notice row above the groups may name the computer too ("<name>: ..."), and may push
// the header below the fold, so page down until the header is drawn.
async function headOf(p: PageSession, name: string): Promise<string> {
  let text = await p.settle();
  for (let i = 0; i < 6; i++) {
    const head = text.split('\n').find((l) => l.includes(name) && !l.includes(`${name}:`));
    if (head !== undefined) return head;
    await p.keys.press('pagedown'); // waited for: one still drawing when the test closes the screen is an error of its own
    text = p.frame;
  }
  return '';
}

test('a failed computer is named once above the list and has no empty group', async () => {
  s = await renderPage({ page: 'bots', cols: 120, rows: 40, fx: 'railLong', afterBoot: asList });
  const text = await s.settle();
  expect(text).toContain('cinder-production-worker-eu-central-01:');
  expect(text).toContain('Try again');
  expect(await headOf(s, 'cinder-production-worker-eu-central-01')).toBe('');
  expect(text).not.toContain('No Bots');
  expect(s.failures).toEqual([]);
}, 180_000);

test('ten unavailable computers share one disclosure and no loading rows', async () => {
  s = await renderPage({ page: 'bots', cols: 120, rows: 40, fx: 'readOutage', afterBoot: asList });
  const frame = await s.settle();
  // One notice for the seven reads that failed; the three stopped computers are not listed beside them.
  expect(frame).toContain('7 computers didn’t answer.');
  expect(frame).not.toContain('computers are stopped');
  expect(frame).toContain('No Bot lists available');
  expect(frame).not.toContain('No Bots yet');
  expect(s.failures).toEqual([]);
}, 180_000);

test('a computer whose only Bots are paused is a line of the Paused group: its paused count, never "No Bots"', async () => {
  s = await renderPage({ page: 'bots', cols: 120, rows: 40, fx: 'railPaused', afterBoot: asList });
  const text = await s.settle();
  const head = await headOf(s, 'glad-silver-falcon');
  expect(head).toContain('1 Bot');
  expect(head).not.toContain('Bots');
  expect(text).not.toContain('No Bots');
  expect(s.failures).toEqual([]);
}, 180_000);

// One sentence that wraps by words: as a component of its own it came apart at the Feed's name, and a line began with its comma.
for (const [fx, words] of [['channelGroupInFeed', 'Chief is in the Feed CLI launch, so it answers'], ['channelGroupAfterFeed', 'Chief may still know something from the Feed CLI launch, so']] as const) {
  test(`${fx}, 80x24: the notice's sentence goes on behind the Feed's name`, async () => {
    const shot = shots.find((x) => x.name === 'apps-chats')!;
    s = await renderPage({ page: 'bots', fx, cols: 80, rows: 24, path: `/bots${shot.path ?? ''}` });
    const act = [{ waitFor: 'Setup' }, ...(shot.act as object[]).slice(0, -1)];
    expect(await replay(s as never, shotSteps({ ...shot, act } as unknown as ActingShot), { ...replayEnvOf(s, 80, 24, sem as never), waitForMs: 60_000 })).toBe(null);
    expect(await s.settle()).toContain(words);
  }, 240_000);
}
