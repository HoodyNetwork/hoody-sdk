// Vitest: an address the person changes themselves makes a history entry without the router's place number. It gets one
// before the router hears of it, so a question that holds the step goes back over exactly that step, and never by 0 (which
// loads the page again and takes the typed words along). The whole way in a real browser: pages/bots/words.back.spec.ts.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { accountMark } from '../shell/entryOwner';
import { createHubHashHistory } from './pageRouter';

const native = History.prototype.replaceState;
/** The browser stands on another entry: its address and state are there, then popstate comes. */
const arrive = async (hash: string, state: unknown) => {
  native.call(window.history, state, '', hash);
  window.dispatchEvent(new PopStateEvent('popstate', { state }));
  await new Promise((done) => setTimeout(done, 0));
};
const place = () => (window.history.state as { __TSR_index?: number } | null)?.__TSR_index;

let history: ReturnType<typeof createHubHashHistory>;
beforeEach(() => {
  native.call(window.history, { __TSR_index: 3, key: 'a', __TSR_key: 'a' }, '', '#/bots');
  history = createHubHashHistory();
});
afterEach(() => {
  history.destroy();
  vi.restoreAllMocks();
  native.call(window.history, null, '', '/');
});

it('an address changed by hand gets the next place, and the router stands on it', async () => {
  await arrive('#/files', null);
  expect(place()).toBe(4);
  expect(history.location.pathname).toBe('/files');
  expect(history.location.state.__TSR_index).toBe(4);
});

it('an entry that has its place keeps its state as it is, and gets the mark of its account', async () => {
  const state = { __TSR_index: 2, key: 'b', __TSR_key: 'b', faqLanded: ['x'] };
  await arrive('#/files', state);
  expect(accountMark()).not.toBeNull();
  expect(window.history.state).toEqual({ ...state, hubFor: accountMark() });
  expect(history.location.state.__TSR_index).toBe(2);
});

it('a held step to such an address is taken back by one', async () => {
  const go = vi.spyOn(window.history, 'go').mockImplementation(() => undefined);
  history.block({ blockerFn: () => true, enableBeforeUnload: false });
  await arrive('#/files', null);
  expect(go.mock.calls).toEqual([[-1]]);
  expect(history.location.pathname).toBe('/bots');
});

it('Back from such an address, held, returns to it by one, never by 0', async () => {
  await arrive('#/files', null);
  const go = vi.spyOn(window.history, 'go').mockImplementation(() => undefined);
  history.block({ blockerFn: () => true, enableBeforeUnload: false });
  await arrive('#/bots', { __TSR_index: 3, key: 'a', __TSR_key: 'a' });
  expect(go.mock.calls).toEqual([[1]]);
  expect(history.location.pathname).toBe('/files');
});

it('after destroy no entry is touched any more', async () => {
  history.destroy();
  await arrive('#/files', null);
  expect(window.history.state).toBeNull();
});
