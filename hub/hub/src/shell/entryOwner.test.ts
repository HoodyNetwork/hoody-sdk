// Vitest: one person signs out, another signs in in the same tab and presses Back: of the first one's addresses only the page
// is left, before the router reads them. The person's own entries stay as they are. The whole way in a real browser was
// played on the sign-in pages themselves (login, Hub, logout, Back).
import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHubHashHistory } from '../app/pageRouter';
import { accountMark } from './entryOwner';

const page = vi.hoisted(() => ({ uid: null as string | null, refuse: false }));
vi.mock('@core/session', async (load) => ({
  ...(await load<object>()),
  readPage: () => {
    if (page.refuse) throw new Error('storage refused');
    return page.uid === null ? null : { kind: 'account', uid: page.uid, sid: 's' };
  },
}));

const ANNA = '64f0c0ffee0000000000aaaa', BELA = '64f0c0ffee0000000000bbbb';
const HERS = '#/files?a=annas-secret&ap=%2Fhome';
const native = History.prototype.replaceState;
const entry = () => ({ at: window.location.hash, state: window.history.state as Record<string, unknown> | null });
/** The browser stands on this entry; popstate comes when the Hub is already open. */
const stand = (hash: string, state: unknown) => { native.call(window.history, state, '', hash); };
const step = async (hash: string, state: unknown) => {
  stand(hash, state);
  window.dispatchEvent(new PopStateEvent('popstate', { state }));
  await new Promise((done) => setTimeout(done, 0));
};

let history: ReturnType<typeof createHubHashHistory> | null = null;
/** What `who`'s Hub leaves in the browser for this address, made by its own router. */
const made = async (who: string, hash: string) => {
  page.uid = who;
  stand('#/home', null);
  const hub = createHubHashHistory();
  hub.push(hash.slice(1), {} as never);
  hub.flush();
  hub.destroy();
  return entry().state;
};
beforeEach(() => { page.uid = null; page.refuse = false; });
afterEach(() => {
  history?.destroy();
  history = null;
  native.call(window.history, null, '', '/');
});

it('each new entry carries the mark of the account, and the mark is not its id', async () => {
  const state = await made(ANNA, HERS);
  expect(state).toMatchObject({ __TSR_index: 1, hubFor: accountMark() });
  expect(JSON.stringify(state)).not.toContain(ANNA);
  page.uid = BELA;
  expect(accountMark()).not.toBe(state?.hubFor);
});

it('the Hub starts on an entry of the account before: only the page is left, and the place in the history', async () => {
  const hers = await made(ANNA, HERS);
  page.uid = BELA;
  stand(HERS, { ...hers, faqLanded: ['x'] });
  history = createHubHashHistory();
  expect(entry().at).toBe('#/files');
  expect(entry().state).toEqual({ __TSR_index: 1, key: hers?.key, __TSR_key: hers?.__TSR_key, hubFor: accountMark() });
  expect(history.location.href).toBe('/files');
});

it('a step inside the open Hub onto such an entry: the router never hears of the address', async () => {
  const hers = await made(ANNA, HERS);
  page.uid = BELA;
  stand('#/bots', null);
  const hub = history = createHubHashHistory();
  const heard: string[] = [];
  hub.subscribe(() => { heard.push(hub.location.href); });
  await step(HERS, hers);
  expect(entry().at).toBe('#/files');
  expect(heard).toEqual(['/files']);
});

it('the first entry of a Hub is marked too', async () => {
  page.uid = ANNA;
  stand(HERS, null);
  createHubHashHistory().destroy();
  page.uid = BELA;
  history = createHubHashHistory();
  expect(entry().at).toBe('#/files');
});

it("the person's own entries keep their whole address", async () => {
  const hers = await made(ANNA, HERS);
  stand('#/bots', null);
  history = createHubHashHistory();
  await step(HERS, hers);
  expect(entry()).toEqual({ at: HERS, state: hers });
  history.replace('/files?a=other', {} as never);
  history.flush();
  expect(entry().at).toBe('#/files?a=other');
  expect(entry().state?.hubFor).toBe(accountMark());
});

it('the router never sees the mark: the link of the page that is open makes no second entry', async () => {
  page.uid = ANNA;
  stand('#/files', null);
  const hub = history = createHubHashHistory();
  const root = createRootRoute();
  const router = createRouter({ routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/$' })]), history: hub });
  await router.load();
  const wrote = vi.spyOn(hub, 'push');
  await router.navigate({ href: '/bots' } as never);
  hub.flush();
  await router.load();
  expect(entry()).toMatchObject({ at: '#/bots', state: { __TSR_index: 1, hubFor: accountMark() } });
  await router.navigate({ href: '/bots' } as never);
  expect(wrote).toHaveBeenCalledTimes(1);
  expect(hub.location.state).not.toHaveProperty('hubFor');
  await step('#/files', { __TSR_index: 0, key: 'a', __TSR_key: 'a', hubFor: accountMark() });
  expect(hub.location.state).not.toHaveProperty('hubFor');
});

it("another person signs in in another tab: this page's entries stay its own", async () => {
  page.uid = ANNA;
  stand('#/bots', null);
  history = createHubHashHistory();
  const hers = accountMark();
  page.uid = BELA;
  history.push('/files?a=annas-secret', {} as never);
  history.flush();
  expect(entry().state?.hubFor).toBe(hers);
});

it('after destroy an entry is written as it is', () => {
  page.uid = ANNA;
  stand('#/bots', null);
  createHubHashHistory().destroy();
  window.history.pushState({ x: 1 }, '', '#/files');
  expect(entry().state).toEqual({ x: 1 });
});

it.each([['nobody is signed in', () => { page.uid = null; }], ['the browser refuses its storage', () => { page.refuse = true; }]])('%s: nothing is written', async (_name, now) => {
  const hers = await made(ANNA, HERS);
  now();
  stand(HERS, hers);
  history = createHubHashHistory();
  expect(entry()).toEqual({ at: HERS, state: hers });
});
