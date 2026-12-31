// The first computer of a realm becomes the current one once its create is
// proved, only when nobody chose since the press. The row comes from a fresh read (never the shell's rendered list),
// a person's pick between press and proof always wins, and All computers chosen before the press is kept. What the person is
// told goes by the computer's own state: being made first, ready only once it runs.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, capture, chooseComputer, chooseNoComputer, computersPage, fixtureWorld, nowRunning, queryClient, reply, resetWhenRuns } from '@core';
import { bump, setRealm } from '@core/ctx';
import { toastActionOf, type ToastContentData } from '@kit/states/Toast.store';
import { containersRoute } from '@core/shell';
import { afterCopy, afterProof, knownEmpty, markPress, resetFirstPick } from './firstPick';
import strings from './strings.en.json';

const toasts = vi.hoisted(() => ({ calls: [] as { title: string; action?: { label: string; onAction: () => unknown } }[] }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: { title: string }) => { toasts.calls.push(c); } }));

const W = fixtureWorld;
const realm = W.realms[0]!.id;
const pid = W.projects[0]!.id;
const made = { project: pid, name: 'birch' };
const NEW = { id: 'c-bbbbbbbbbbbbbbbbbbbbbbb', name: 'birch', project_id: pid, status: 'running', server_name: 'sv1', realm_ids: [realm] };
const X = { id: 'c-xxxxxxxxxxxxxxxxxxxxxxx', name: 'oak', project_id: pid, status: 'stopped', server_name: 'sv1', realm_ids: [W.realms[1]?.id ?? 'zzzzzzzzzzzzzzzzzzzzzzzz'] };
const t = (k: string, v?: Record<string, string>) => (strings as Record<string, string>)[k]!.replace('{{name}}', v?.name ?? '');

let rows: unknown[] = [];
let fail = false;
function boot(o: { first?: unknown[] } = {}) {
  rows = o.first ?? [];
  fail = false;
  bootFixtureCore({ target: null, rules: [reply(containersRoute, () => (fail ? answers.refused(500, 'INTERNAL') : answers.ok({ data: { computers: rows, pagination: { totalPages: 1 } } })))] });
  queryClient.clear();
  resetFirstPick();
  resetWhenRuns();
  toasts.calls = [];
}
/** The top bar's list as cached at the press (computersPage, one entry with the shell's read). */
async function cacheList() { await queryClient.fetchQuery(computersPage.options(undefined)); }
const shown = () => capture().target?.container.id;

describe('firstPick: select the first computer only with proof of no pick since the press', () => {
  beforeEach(() => boot());

  it('a realm known empty at the press: the proved row becomes current, with the toast', async () => {
    await cacheList();
    expect(knownEmpty()).toBe(true);
    markPress(made);
    rows = [NEW];
    expect(await afterProof(made, t)).toBe('chosen');
    expect(shown()).toBe(NEW.id);
    expect(toasts.calls.map((c) => c.title)).toEqual([t('first.ready', { name: 'birch' })]);
    expect(toasts.calls[0]!.action).toBeUndefined();
  });

  it('3. the cached list is still the stale empty one at the proof: the fetched row is used, so it still selects', async () => {
    await cacheList();
    markPress(made);
    rows = [NEW];
    // Nothing re-read the cache since the press: it still says the realm is empty.
    expect((queryClient.getQueryData(computersPage.key(undefined)) as { data: { computers: unknown[] } }).data.computers).toEqual([]);
    expect(await afterProof(made, t)).toBe('chosen');
    expect(shown()).toBe(NEW.id);
  });

  it('4. the shell auto-picked the same row before the proof: the "ready" toast still shows, with nothing to press', async () => {
    await cacheList();
    markPress(made);
    rows = [NEW];
    chooseComputer(NEW, { auto: true });
    expect(await afterProof(made, t)).toBe('chosen');
    expect(toasts.calls.map((c) => c.title)).toEqual([t('first.ready', { name: 'birch' })]);
    expect(toasts.calls[0]!.action).toBeUndefined();
  });

  it('5. a pick of X then All computers between press and proof: no auto-select, the toast offers Make current', async () => {
    await cacheList();
    markPress(made);
    chooseComputer(X);
    chooseNoComputer();
    rows = [NEW];
    expect(await afterProof(made, t)).toBe('ready');
    expect(shown()).toBeUndefined();
    const c = toasts.calls[0]!;
    expect(c.title).toBe(t('first.ready', { name: 'birch' }));
    expect(c.action?.label).toBe(strings['menu.makeCurrent.short']);
    c.action!.onAction();
    expect(shown()).toBe(NEW.id);
  });

  it('6. a single pick between press and proof is kept', async () => {
    await cacheList();
    markPress(made);
    chooseComputer(X);
    rows = [NEW];
    expect(await afterProof(made, t)).toBe('ready');
    expect(shown()).toBe(X.id);
  });

  it('7. All computers remembered at the press: no auto-select', async () => {
    chooseNoComputer();
    await cacheList();
    markPress(made);
    rows = [NEW];
    expect(await afterProof(made, t)).toBe('ready');
    expect(shown()).toBeUndefined();
  });

  it('a realm that already held a computer: the new one is offered, never selected', async () => {
    boot({ first: [{ ...NEW, id: 'c-aaaaaaaaaaaaaaaaaaaaaaa', name: 'atlas', status: 'stopped' }] });
    await cacheList();
    expect(knownEmpty()).toBe(false);
    markPress(made);
    rows = [...rows, NEW];
    expect(await afterProof(made, t)).toBe('ready');
    expect(shown()).toBeUndefined();
  });

  it('an empty list not known whole, never read, or failed since: not known empty', async () => {
    expect(knownEmpty()).toBe(false);
    await cacheList();
    fail = true;
    await queryClient.refetchQueries({ queryKey: computersPage.key(undefined) }).catch(() => undefined);
    expect(knownEmpty()).toBe(false);
  });

  it('a proof whose fresh read does not list the row selects nothing and says nothing (an unknown create)', async () => {
    await cacheList();
    markPress(made);
    expect(await afterProof(made, t)).toBe('none');
    expect(shown()).toBeUndefined();
    expect(toasts.calls).toEqual([]);
  });

  it('a proof with no press mark (another tab, a reload) never selects', async () => {
    await cacheList();
    rows = [NEW];
    expect(await afterProof(made, t)).toBe('ready');
    expect(shown()).toBeUndefined();
  });

  it('a mark is used once: a second proof of the same create only offers it', async () => {
    await cacheList();
    markPress(made);
    rows = [NEW];
    expect(await afterProof(made, t)).toBe('chosen');
    chooseNoComputer();
    expect(await afterProof(made, t)).toBe('ready');
  });

  it('Make current pressed after a realm switch does nothing: the row was the earlier realm\'s', async () => {
    await cacheList();
    markPress(made);
    chooseComputer(X);
    rows = [NEW];
    expect(await afterProof(made, t)).toBe('ready');
    setRealm(W.realms[1]!.id);
    toasts.calls[0]!.action!.onAction();
    expect(shown()).not.toBe(NEW.id);
  });

  it('a malformed entry in the fresh list is skipped: the created row is still found and chosen', async () => {
    await cacheList();
    markPress(made);
    rows = [null, 7, { name: 'birch' }, NEW];
    expect(await afterProof(made, t)).toBe('chosen');
    expect(shown()).toBe(NEW.id);
  });

  it('the shell auto-picked another computer of the realm before the proof (made elsewhere meanwhile): it is kept, the new one offered', async () => {
    await cacheList();
    markPress(made);
    const other = { ...NEW, id: 'c-ccccccccccccccccccccccc', name: 'cedar' };
    rows = [other, NEW];
    chooseComputer(other, { auto: true });
    expect(await afterProof(made, t)).toBe('ready');
    expect(shown()).toBe(other.id);
  });
});

describe('afterCopy: a copy that was taken on is always said, in the account it was sent from', () => {
  const titles = () => toasts.calls.map((c) => c.title);
  const said = (key: string) => t(key, { name: 'birch' });
  const from = () => ({ account: capture().account, id: NEW.id });
  beforeEach(() => boot());

  it('listed as being copied: said once, "is ready" once it runs, and the current computer stays', async () => {
    rows = [{ ...NEW, status: 'copying' }];
    const before = shown();
    await afterCopy(made, t, from());
    expect(titles()).toEqual([said('first.making')]);
    for (const c of nowRunning(capture().account, [NEW])) c.say();
    expect(titles()).toEqual([said('first.making'), said('first.ready')]);
    expect(shown()).toBe(before);
  });

  it.each([['the list does not show it yet', false], ['the list cannot be read', true]])('%s: said, and "is ready" follows by its id', async (_, broken) => {
    fail = broken;
    await afterCopy(made, t, from());
    expect(titles()).toEqual([said('first.making')]);
    for (const c of nowRunning(capture().account, [NEW])) c.say();
    expect(titles()).toEqual([said('first.making'), said('first.ready')]);
  });

  it('another account by the time it is answered: nothing is said', async () => {
    rows = [NEW];
    await afterCopy(made, t, { account: 'another-account', id: NEW.id });
    expect(titles()).toEqual([]);
  });

  it('failed while it was being made: "is ready" is never said, not at a later start either', async () => {
    rows = [{ ...NEW, status: 'copying' }];
    await afterCopy(made, t, from());
    for (const now of [{ ...NEW, status: 'failed' }, NEW]) for (const c of nowRunning(capture().account, [now])) c.say();
    expect(titles()).toEqual([said('first.making')]);
  });

  it('listed as failed: nothing is said, its card tells it', async () => {
    rows = [{ ...NEW, status: 'failed' }];
    await afterCopy(made, t, from());
    expect(titles()).toEqual([]);
  });
});

describe('firstPick: "is ready" only of a computer the list shows running', () => {
  const MAKING = { ...NEW, status: 'creating' };
  const titles = () => toasts.calls.map((c) => c.title);
  const said = (key: string) => t(key, { name: 'birch' });
  /** The list's next answer, as the shell looks at it (shell/startingWatch.ts). */
  const listNow = (...now: { id: string; status?: string }[]) => { for (const c of nowRunning(capture().account, now)) c.say(); };
  beforeEach(() => boot());

  it('one still being made: it becomes current and the toast says it is being made; "is ready" follows once it runs, one time', async () => {
    await cacheList();
    markPress(made);
    rows = [MAKING];
    expect(await afterProof(made, t)).toBe('chosen');
    expect(shown()).toBe(NEW.id);
    expect(titles()).toEqual([said('first.making')]);
    listNow(MAKING);
    expect(titles()).toEqual([said('first.making')]);
    listNow(NEW);
    expect(titles()).toEqual([said('first.making'), said('first.ready')]);
    expect(toasts.calls[1]!.action).toBeUndefined();
    listNow(NEW);
    expect(toasts.calls).toHaveLength(2);
  });

  it('not the current computer: Make current comes with "is ready", and chooses the row as the list has it by then', async () => {
    await cacheList();
    markPress(made);
    chooseComputer(X);
    rows = [{ ...MAKING, server_name: undefined }];
    expect(await afterProof(made, t)).toBe('ready');
    expect(toasts.calls[0]!.action).toBeUndefined();
    listNow(NEW);
    expect(titles()).toEqual([said('first.making'), said('first.ready')]);
    toasts.calls[1]!.action!.onAction();
    expect(shown()).toBe(NEW.id);
    expect(capture().target?.container.server_name).toBe('sv1');
  });

  it('a switch of realm between the list that shows it running and the word: Make current belongs to the realm left, and chooses nothing', async () => {
    chooseComputer(X);
    rows = [MAKING];
    await afterProof(made, t);
    const due = nowRunning(capture().account, [NEW]);
    expect(due).toHaveLength(1);
    setRealm(W.realms[1]?.id ?? 'zzzzzzzzzzzzzzzzzzzzzzzz');
    bump('switch');
    due[0]!.say();
    // The real queue does not show good news whose button is gone (kit/states/Toast.switch.test.tsx).
    const { action } = toasts.calls.at(-1)! as unknown as ToastContentData;
    expect(toastActionOf(toasts.calls.at(-1)! as unknown as ToastContentData)).toBeUndefined();
    action!.onAction();
    expect(shown()).not.toBe(NEW.id);
  });

  it.each(['claiming', 'copying', 'provisioning', 'pending', 'starting'])('%s is not ready either', async (status) => {
    rows = [{ ...NEW, status }];
    await afterProof(made, t);
    expect(titles()).toEqual([said('first.making')]);
  });

  it.each(['failed', 'stopped', 'deleting', 'a new word'])('one that is %s at the proof is never called ready, now or later', async (status) => {
    rows = [{ ...NEW, status }];
    await afterProof(made, t);
    listNow(NEW);
    expect(titles()).toEqual([]);
  });

  it('being made, then failed: a start much later is not said to be the first', async () => {
    rows = [MAKING];
    await afterProof(made, t);
    listNow({ ...NEW, status: 'failed' });
    listNow(NEW);
    expect(titles()).toEqual([said('first.making')]);
  });
});
