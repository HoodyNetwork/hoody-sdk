// The letter after `g` belongs to the jump, also on a focused table row whose own actions have that letter: `g p` on a
// schedule goes to Programs and the schedule stays on, `g t` on a computer or a script goes to Scripts. Once
// the jump's time is over the letter is the row's again. The web's half: shell/jump-owns-row.test.tsx.
import { afterEach, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { queryClient } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import { JUMP_MS } from '../../shell/keys.pure';
import { createTermApp } from '../app/App';
import { fixtureBoot } from '../app/boot';
import type { TermBoot } from '../app/lifecycle';
import { beginTermSession, type TermSession } from '../env/session';
import { drawTest, type TestTerm } from '../prim/testing';

setDefaultTimeout(120_000);

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;
let app: ReturnType<typeof createTermApp> | null = null;

beforeAll(() => { pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false }); });
afterEach(async () => {
  await t?.dispose();
  await boot?.dispose('term-quit');
  session?.end();
  t = null; boot = null; session = null; app = null;
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: (f: string) => boolean, ms = 8000): Promise<string> {
  const end = performance.now() + ms;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await wait(30); f = await t!.settle(); }
  return f;
}
const at = (): string => app!.router.state.location.pathname;

/** The page at 120x40 with its first row focused: `.` opens the row's menu, Esc closes it again. */
async function open(id: string, action: string): Promise<string> {
  queryClient.clear();
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: id, fx: null });
  await boot.start(session, () => {});
  app = createTermApp({ pages, queryClient, path: `/${id}`, onQuit: () => {} });
  t = await drawTest(app.element, { width: 120, height: 40 });
  // A row's own mark, not the sidebar's.
  await until((x) => /│ +▌/.test(x), 30_000);
  for (let i = 0; i < 30; i++) {
    t.mockInput.pressKey('.');
    const f = await until((x) => x.includes(action), 1000);
    if (f.includes(action)) { t.mockInput.pressEscape(); return until((x) => !x.includes(action)); }
    t.mockInput.pressTab(); await wait(40); await t.settle();
  }
  throw new Error(`no row of ${id} took the focus:\n${await t.settle()}`);
}

const CASES = [
  { id: 'schedules', letter: 'p', action: 'Turn off', to: '/programs' },
  { id: 'computers', letter: 't', action: 'Open terminal', to: '/scripts' },
  { id: 'scripts', letter: 't', action: 'Test', to: '/scripts' },
] as const;

for (const c of CASES) {
  test(`${c.id}: g ${c.letter} on a focused row goes to ${c.to} and runs nothing on the row`, async () => {
    const before = await open(c.id, c.action);
    t!.mockInput.pressKey('g');
    await t!.settle();
    t!.mockInput.pressKey(c.letter);
    if (c.id === 'scripts') {
      // The jump's page is this one: nothing moves, and no test opens.
      await wait(600);
      expect(await until((x) => x === before, 2000)).toEqual(before);
    } else {
      await until(() => at() === c.to);
      expect(at()).toBe(c.to);
      // Back: the row is as it was.
      t!.mockInput.pressKey('g');
      await t!.settle();
      t!.mockInput.pressKey(c.id === 'schedules' ? 's' : 'c');
      await until(() => at() === `/${c.id}`);
      expect(await until((x) => x === before)).toEqual(before);
    }
  });

  test(`${c.id}, control: once the jump's time is over, ${c.letter} is the row's`, async () => {
    const before = await open(c.id, c.action);
    t!.mockInput.pressKey('g');
    await wait(JUMP_MS + 100);
    expect(await until((x) => x === before, 2000)).toEqual(before);
    t!.mockInput.pressKey(c.letter);
    // The sample world's schedule is drawn the same after Turn off: there only the page tells that no jump ran.
    if (c.id === 'schedules') await wait(600);
    else expect(await until((x) => x !== before)).not.toEqual(before);
    expect(at()).toBe(`/${c.id}`);
  });
}
