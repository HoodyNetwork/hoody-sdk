// Vitest: account activity whose answer says it looked at only the newest entries of the range (metadata.total_capped):
//   - the page says so above the list, names the choice that reaches older ones, and counts "5+", never an exact 5;
//   - no row then is "nothing found yet", never "no matches"; Explain is told "5+";
//   - an export of it says so too and the file is marked partial, though every page was read;
//   - it goes with the read it came with;
//   - false, or no such field (an older API): nothing is said, and the count is exact.
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent } from '@app/testing';
import { createLogs, type Computer, type Logs, type Snapshot } from './controller';
import { DEFAULT_VIEW, type Tx } from './logic';
import strings from './strings.en.json';
import type * as WorldModule from './world';

type WorldApi = ReturnType<typeof WorldModule.fixtureApi>;

/** What the answer's total_cap says; null: total_capped false; undefined: neither field. */
const answer = vi.hoisted(() => ({ cap: undefined as number | null | undefined, /** Every action went well. */ fine: false }));
vi.mock('./world', async (orig) => {
  const m = await orig<typeof WorldModule>();
  // The answer as it is when a read goes out, so a test can change it between two reads.
  const now = (w: WorldModule.World) => m.fixtureApi({
    ...w, delayMs: 0, ...(answer.cap === undefined ? {} : { accountCap: answer.cap }),
    ...(answer.fine ? { account: (w.account ?? []).filter((r) => Number(r.status_code) < 400) } : {}),
  });
  return { ...m, fixtureApi: (w: WorldModule.World) => ({ ...now(w), side: (...a: Parameters<WorldApi['side']>) => now(w).side(...a) }) };
});
const { default: page } = await import('./page');
const { fixtureApi } = await import('./world');
const { default: fixtures } = await import('./fixtures');

// The number is the answer's own (total_cap), so not the Hub's 100,000 for an answer without one (rules.test.ts).
const SAID = strings['st.newestOnly'].replace('{{n}}', '50,000').replace('{{choice}}', strings['win.around']);
afterEach(() => { cleanup(); answer.cap = undefined; answer.fine = false; });

it('the page says how many of the newest entries were searched, and counts "5+"', async () => {
  answer.cap = 50_000;
  await renderPage(page, { path: '/logs?src=account' });
  expect(await screen.findByText(SAID, undefined, { timeout: 8000 })).toBeTruthy();
  expect(screen.getByText(/^5\+ account actions/)).toBeTruthy();
});

it('Explain is told "5+" too', async () => {
  answer.cap = 50_000;
  await renderPage(page, { path: '/logs?src=account' });
  await screen.findByText(SAID, undefined, { timeout: 8000 });
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: strings['act.barMore'] }));
  await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['act.explain']}`) }));
  await vi.waitFor(() => { expect(document.body.textContent).toContain('What I am looking at:\n| 5+ account actions'); }, { timeout: 8000 });
});

it('a filter without a match: nothing found yet, never "no matches" or a wider time range (it would search the same entries)', async () => {
  answer.cap = 50_000;
  answer.fine = true;
  await renderPage(page, { path: '/logs?src=account&sev=failed' });
  expect(await screen.findByText(strings['st.noneYetTitle'], undefined, { timeout: 8000 })).toBeTruthy();
  expect(screen.getByText(SAID)).toBeTruthy();
  expect(screen.getByText(/^No matching account actions found so far/)).toBeTruthy();
  expect(screen.queryByText(strings['st.noMatchesTitle'])).toBeNull();
  expect(screen.queryByRole('button', { name: strings['act.searchOlder'] })).toBeNull();
  expect(screen.getByRole('button', { name: strings.clear })).toBeTruthy();
});

it.each([['false', null], ['no such field (an older API)', undefined]])('%s: nothing is said, and the count is exact', async (_n, cap) => {
  answer.cap = cap;
  await renderPage(page, { path: '/logs?src=account' });
  expect(await screen.findByText(/^5 account actions/, undefined, { timeout: 8000 })).toBeTruthy();
  expect(document.body.textContent).not.toContain(strings['st.newestOnly'].split('{{n}}')[0]);
});

const computer: Computer = { id: 'c0a7150000000000000000a1', projectId: '6a0000000000000000000001', name: 'atlas', running: true };
const t: Tx = (key) => key;
const view = { ...DEFAULT_VIEW, source: 'account' as const };
function open(files: string[] = []): Logs {
  const base = fixtureApi((fixtures.states.quiet as { world: { data: WorldModule.World } }).world.data);
  const api = { ...base, save: (...a: Parameters<typeof base.save>) => { files.push((a[1] as unknown[]).map(String).join('')); return base.save(...a); } };
  const l = createLogs({ api, computer, initial: view, prefs: { read: () => ({}), write: () => true }, t, visible: () => true, online: () => true });
  l.setView(view);
  return l;
}
async function until(l: Logs, ok: (s: Snapshot) => boolean): Promise<Snapshot> {
  await vi.waitFor(() => { expect(ok(l.get())).toBe(true); }, { timeout: 8000 });
  return l.get();
}

it('the number goes with the read it came with: another source, or a new answer that looked at all, has none', async () => {
  answer.cap = 50_000;
  const l = open();
  expect((await until(l, (s) => !s.loading && s.rows === 5)).newestOnly).toBe(50_000);
  l.setView({ ...view, source: 'visits' });
  expect((await until(l, (s) => !s.loading && s.rows > 0 && s.v.source === 'visits')).newestOnly).toBeNull();
  l.setView(view);
  expect((await until(l, (s) => !s.loading && s.rows === 5 && s.v.source === 'account')).newestOnly).toBe(50_000);
  answer.cap = null;
  l.refresh();
  expect(l.get().newestOnly).toBeNull();
  expect((await until(l, (s) => !s.loading && s.rows === 5)).newestOnly).toBeNull();
  l.dispose();
});

it.each([[50_000], [null], [undefined]])('an export of it, total_cap %s', async (cap) => {
  answer.cap = cap;
  const files: string[] = [];
  const l = open(files);
  await until(l, (s) => !s.loading && s.rows === 5);
  l.startExport({ format: 'jsonl', all: false, ips: false });
  const { exporting } = await until(l, (s) => s.exporting.status === 'done');
  const lines = exporting.status === 'done' ? exporting.lines : [];
  expect(files).toHaveLength(1);
  if (cap) {
    expect(lines[0]).toEqual({ key: 'done.newestOnly', vars: { n: '50,000' } });
    expect(lines.map((x) => x.key)).not.toContain('done.complete');
    expect(files[0]).toContain('"partial":true');
  } else {
    expect(lines[0]).toEqual({ key: 'done.complete' });
    expect(files[0]).not.toContain('"partial":true');
  }
  l.dispose();
});
