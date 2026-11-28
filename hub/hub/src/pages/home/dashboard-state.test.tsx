// Vitest: Home's First steps follows what is known of the shown account. The checklist's hidden flag is the stored
// preference at every render (it may load late, or another tab may set it), not the value of the first render;
// and a token-list answer that is not a list of keys is a read error, never "no key yet" nor "a key made".
// The account switch is dashboard-account.test.tsx.
import { afterEach, describe, expect, it } from 'vitest';
import { act, render, renderPage, screen, waitFor } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { tokensRoute } from './data';
import { keyCountOf } from './logic';
import page from './page';
import { useWidgetPrefs } from './parts/useWidgetPrefs';
import strings from './strings.en.json';
import './testWaits';

afterEach(() => {
  document.body.innerHTML = '';
});

const steps = () => screen.queryByRole('list', { name: strings['steps.title'] });

// Key ids as the API writes them (24 lowercase hex).
const K1 = '65f1c0ffee0123456789abc1';
const K2 = '65f1c0ffee0123456789abc2';

describe('keyCountOf: the Keys page rule', () => {
  it('counts a list of keys; anything else is unreadable', () => {
    expect(keyCountOf({ data: [] })).toBe(0);
    expect(keyCountOf({ data: [{ id: K1 }, { id: K2 }] })).toBe(2);
    for (const bad of [undefined, null, {}, { data: null }, { data: 'x' }, { data: [null] }, { data: [{}] }, { data: [{ id: '' }] }, { data: [{ id: 7 }] }, { data: [{ id: K1 }, null] }]) expect(keyCountOf(bad)).toBeNull();
  });

  it('an id Keys refuses (not 24 lowercase hex, or listed twice) leaves the count unknown, never a key made', () => {
    for (const id of ['k1', 'KEY_LAPTOP', K1.toUpperCase(), K1.slice(1), `${K1}0`]) expect(keyCountOf({ data: [{ id }] }), id).toBeNull();
    expect(keyCountOf({ data: [{ id: K1 }, { id: K1 }] })).toBeNull();
  });

  it('truncated as the Keys page reads it: a cut list counts its rows, a cut empty list or a flag that is not a boolean is unreadable', () => {
    expect(keyCountOf({ data: [], truncated: false })).toBe(0);
    expect(keyCountOf({ data: [{ id: K1 }], truncated: true })).toBe(1);
    expect(keyCountOf({ data: [{ id: 'k1' }], truncated: true })).toBeNull();
    expect(keyCountOf({ data: [], truncated: true })).toBeNull();
    for (const flag of ['yes', 1, null, {}]) expect(keyCountOf({ data: [{ id: K1 }], truncated: flag }), JSON.stringify(flag)).toBeNull();
  });

  it.each([
    ['a cut list with no rows', { data: [], truncated: true }],
    ['a truncated flag that is not a boolean', { data: [], truncated: 'no' }],
    ['a key id the Keys page refuses', { data: [{ id: 'k1' }] }],
  ])('%s leaves the key step unknown: First steps does not offer "Make an API key"', async (_n, body) => {
    await renderPage(page, { state: 'newAccount', rules: [reply(tokensRoute, answers.ok(body))] });
    await screen.findByText(fixtureWorld.computers[0]!.name, undefined, { timeout: 30_000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(screen.queryByText(strings['steps.key'])).toBeNull();
    expect(screen.queryByText(strings['steps.key.done'])).toBeNull();
  }, 45_000);

  it('a 200 without a key list leaves the key step unknown: First steps does not offer "Make an API key"', async () => {
    await renderPage(page, { state: 'newAccount', rules: [reply(tokensRoute, answers.ok({}))] });
    await screen.findByText(fixtureWorld.computers[0]!.name, undefined, { timeout: 30_000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(screen.queryByText(strings['steps.key'])).toBeNull();
    expect(screen.queryByText(strings['steps.key.done'])).toBeNull();
  }, 45_000);
});

describe('the checklist follows the stored preference', () => {
  it('set after Home rendered (late load, another tab): First steps goes away', async () => {
    await renderPage(page, { state: 'newAccount' });
    await waitFor(() => expect(steps()).not.toBeNull(), { timeout: 30_000 });
    let setFlag!: ReturnType<typeof useWidgetPrefs>['setFlag'];
    function Other() {
      setFlag = useWidgetPrefs().setFlag;
      return null;
    }
    render(<Other />);
    act(() => setFlag('checklistHidden'));
    await waitFor(() => expect(steps()).toBeNull());
  }, 45_000);
});
