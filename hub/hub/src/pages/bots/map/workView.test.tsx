// A Bot's tasks open with the map; the list opens for who chose it, on a phone, for the finished ones, and where a map would hold one box
// or none. The rule itself, and the hook with the address and what is remembered.
import { act, renderPage, screen } from '@app/testing';
import { accountPref } from '@core';
import { registryEntry } from '@core/registry';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import page from '../page';
import { parseWorkView, useWorkView, workViewOf } from './workView';

const base = { asked: undefined, narrow: false, open: false, finished: false, searched: false, kept: 'map' as const, tasks: 5, was: undefined };
const of = (o: Partial<Parameters<typeof workViewOf>[0]>) => workViewOf({ ...base, ...o });

describe('which view opens', () => {
  it('the map from two tasks on, the list with one or none', () => {
    expect([0, 1, 2, 5, 30].map((tasks) => of({ tasks }))).toEqual(['list', 'list', 'map', 'map', 'map']);
  });
  it('the list for who chose it, on a phone, for the finished ones and for a search', () => {
    expect([of({ kept: 'list' }), of({ narrow: true }), of({ finished: true }), of({ searched: true })]).toEqual(['list', 'list', 'list', 'list']);
  });
  it('the address comes before all of it', () => {
    expect([of({ asked: 'map', narrow: true, kept: 'list', tasks: 1 }), of({ asked: 'list' }), of({ asked: 'other' })]).toEqual(['map', 'list', 'map']);
  });
  it('what is shown stays while tasks come and go, until none is left', () => {
    expect([of({ was: 'map', tasks: 1 }), of({ was: 'list', tasks: 6 }), of({ was: 'map', tasks: 0 })]).toEqual(['map', 'list', 'list']);
  });
  it('a task that ends while it is open over the map leaves the map under it, also the last one, and when it is closed', () => {
    expect([of({ was: 'map', open: true, tasks: 4, finished: true }), of({ was: 'map', open: true, tasks: 0 }), of({ was: 'map', tasks: 4, finished: true })]).toEqual(['map', 'map', 'map']);
  });
  it('nothing is said before the choice and the number of tasks are known', () => {
    expect([of({ kept: undefined }), of({ tasks: undefined }), of({ tasks: undefined, kept: 'list' })]).toEqual([undefined, undefined, 'list']);
  });
  it('what cannot be read as a choice is the map', () => {
    expect([parseWorkView('list'), parseWorkView('map'), parseWorkView(null), parseWorkView({ tasks: 'list' })]).toEqual(['list', 'map', 'map', 'map']);
  });
});

describe('the choice', () => {
  function Probe() {
    const w = useWorkView({ on: true, narrow: false, bot: 'b', finished: false, tasks: 5, read: true });
    return <><output>{String(w.view)}</output><button onClick={() => w.show('list')}>list</button><button onClick={() => w.show('list', { once: true })}>once</button><button onClick={() => w.show('map')}>map</button></>;
  }
  const probe = { ...page, load: async () => ({ default: Probe }) };
  const open = async (path = '/bots') => { const r = await renderPage(probe, { path }); await screen.findByRole('button', { name: 'once' }); return r; };
  const shows = async (view: string) => { expect(await screen.findByText(view, { selector: 'output' }, { timeout: 8000 })).toBeInTheDocument(); };

  // First: once the key was taken, the setting stays made. The list of keys is auth/shared.js's own, and a browser may hold an older one.
  it('a store that does not know the key: the map opens, the list can be chosen, and nothing fails', async () => {
    const row = registryEntry('local', 'hub_bots_view_v1')!;
    Object.assign(row, { key: 'not_in_an_older_list' });
    try {
      expect(() => accountPref('hub_bots_view_v1', parseWorkView, { keepAtSignOut: true })).toThrow('STORE_UNREGISTERED');
      const r = await open();
      await shows('map');
      await userEvent.click(screen.getByRole('button', { name: 'list' }));
      await shows('list');
      expect(r.router.state.location.search).toMatchObject({ wview: 'list' });
      r.unmount();
    } finally {
      Object.assign(row, { key: 'hub_bots_view_v1' });
    }
  }, 40000);

  // One test, not two: between tests the setup empties the encrypted store's list of keys (resetCryptForTests), and a setting that was made
  // before then no longer hears that the account is open. A page never does that.
  it('shown once (the finished tasks), the list is not remembered; chosen, it stays on the next visit with nothing in the address, until Map takes it back', async () => {
    const first = await open();
    await shows('map');
    await userEvent.click(screen.getByRole('button', { name: 'once' }));
    await shows('list');
    first.unmount();
    const r = await open();
    await shows('map');
    await userEvent.click(screen.getByRole('button', { name: 'list' }));
    await shows('list');
    expect(r.router.state.location.search).toMatchObject({ wview: 'list' });
    await act(async () => { r.router.history.push('/bots'); });
    await shows('list');
    await userEvent.click(screen.getByRole('button', { name: 'map' }));
    await act(async () => { r.router.history.push('/bots'); });
    await shows('map');
  }, 40000);
});
