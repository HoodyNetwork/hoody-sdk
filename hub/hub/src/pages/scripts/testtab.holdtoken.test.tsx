// Vitest: the Test tab's "may have gone through" banner, its warning and its Send again are bound to one core hold, by its
// token. A hold that replaces the shown one (another tab's, the same method and address) shows its own request: confirming
// frees that hold and never resends this tab's body in its place. The shown hold freed elsewhere takes the banner with it.
import { CoreQueryProvider, queryClient } from '@core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTarget } from '@core/ctx';
import { boot, onFetch, R1, settle, TARGET } from '@core/test/env';

type Held = { method: string; route: string; hold: string };
const world = vi.hoisted(() => ({ held: null as Held | null, sent: [] as Array<{ method: string; body?: string }>, dismissed: [] as string[], refuseBehind: null as Held | null }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useTests: () => ({ data: { revision: 'abcdef0123456789', cases: [] }, refetch: async () => undefined }),
  useRunTest: () => ({
    held: world.held && { ...world.held, compId: 'c1', exec: 1, identity: { ...world.held } },
    dismiss: async (h: Held) => { world.dismissed.push(h.hold); if (world.held?.hold === h.hold) world.held = null; return true; },
    mutateAsync: async (v: { method: string; route: string; body?: string }) => {
      // Another tab's send of the same request won the lock first: this press is refused (nothing sent, no hold of its own).
      if (world.refuseBehind) { world.held = world.refuseBehind; return { outcome: 'not_sent', code: 'READ_BACK_FIRST' }; }
      world.sent.push({ method: v.method, ...(v.body !== undefined ? { body: v.body } : {}) });
      world.held = { method: v.method, route: v.route, hold: `h-${world.sent.length}` };
      return { outcome: 'pending', hold: world.held.hold };
    },
  }),
}));

import { TestTab } from './parts/TestTab';
import strings from './strings.en.json';
import type { CompScripts } from './types';

const item = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/a.ts', name: 'a', route: '/a', description: '', status: 'working', schedule: null, keyed: false, calls: 0, managed: false } as never;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: { revisions: true, history: true, env: true, executions: true, tests: true, publishable: true }, instances: [], rows: [], agentRealm: R1 } as unknown as CompScripts;
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
const click = async (el: HTMLElement) => { await act(async () => { fireEvent.click(el); await flush(); }); };

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  onFetch(() => ({ status: 200, body: { data: {} } }));
  setTarget(TARGET);
  world.held = null;
  world.sent = [];
  world.dismissed = [];
  world.refuseBehind = null;
});

const tab = () => <TestTab item={item} comp={comp} />;
const sendPost = async (body: string) => {
  const view = render(tab(), { wrapper: CoreQueryProvider });
  await screen.findByRole('button', { name: strings['test.send'] });
  await click(screen.getByRole('button', { name: new RegExp(strings['test.method']) }));
  await click(within(await screen.findByRole('listbox')).getByText('POST'));
  fireEvent.change(screen.getByRole('textbox', { name: strings['test.requestBody'] }), { target: { value: body } });
  await click(screen.getByRole('button', { name: strings['test.send'] }));
  return view;
};

describe('the banner is bound to one hold token', () => {
  it('its own held POST: Send again frees that hold and resends its body', async () => {
    await sendPost('mine');
    expect(world.sent).toEqual([{ method: 'POST', body: 'mine' }]);
    await click(screen.getByRole('button', { name: strings['test.sendAgain'] }));
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['test.sendAgainConfirm'] }));
    expect(world.dismissed).toEqual(['h-1']);
    expect(world.sent).toEqual([{ method: 'POST', body: 'mine' }, { method: 'POST', body: 'mine' }]);
  });

  it('a replacement hold with the same method and address shows its own request: confirming frees it and resends nothing', async () => {
    const view = await sendPost('mine');
    // Another tab's send of the same request replaced the shown hold.
    world.held = { method: 'POST', route: '/a', hold: 'h-other' };
    view.rerender(tab());
    await act(flush);
    // Its body was never this tab's: the only way out is Stop tracking.
    expect(screen.queryByRole('button', { name: strings['test.sendAgain'] })).toBeNull();
    await click(screen.getByRole('button', { name: strings['test.stopTrack'] }));
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['test.stopTrackConfirm'] }));
    expect(world.dismissed).toEqual(['h-other']);
    expect(world.sent).toEqual([{ method: 'POST', body: 'mine' }]);
  });

  it('a press refused behind another send\'s hold of the same request never binds its body to that hold', async () => {
    world.refuseBehind = { method: 'POST', route: '/a', hold: 'h-other' };
    await sendPost('mine');
    expect(world.sent).toEqual([]);
    // The hold is the other send's: it shows as found (no body to send again), and confirming only stops tracking it.
    expect(screen.queryByRole('button', { name: strings['test.sendAgain'] })).toBeNull();
    await click(screen.getByRole('button', { name: strings['test.stopTrack'] }));
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['test.stopTrackConfirm'] }));
    expect(world.dismissed).toEqual(['h-other']);
    expect(world.sent).toEqual([]);
  });

  it('a press refused behind a hold of another request: what was typed and not sent stays in the form', async () => {
    world.refuseBehind = { method: 'GET', route: '/a/day', hold: 'h-other' };
    await sendPost('mine');
    expect(world.sent).toEqual([]);
    expect(screen.getByRole('textbox', { name: strings['test.address'] })).toHaveProperty('value', '/a');
    expect(screen.getByRole('textbox', { name: strings['test.requestBody'] })).toHaveProperty('value', 'mine');
    // The banner is still the held request's, which was not sent from here: it can only be let go.
    expect(screen.getByRole('button', { name: strings['test.stopTrack'] })).toBeTruthy();
  });

  it('another address typed while a send is held: Send again sends the held one, and the typed one is still the person\'s', async () => {
    const view = await sendPost('mine');
    const address = () => screen.getByRole('textbox', { name: strings['test.address'] });
    fireEvent.change(address(), { target: { value: '/a?city=Oslo' } });
    await click(screen.getByRole('button', { name: strings['test.sendAgain'] }));
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['test.sendAgainConfirm'] }));
    expect(world.sent).toHaveLength(2);
    expect(world.held).toMatchObject({ method: 'POST', route: '/a' });
    // Another hold comes: it shows in the banner, and does not write over the address.
    world.held = { method: 'GET', route: '/a/day', hold: 'h-other' };
    view.rerender(tab());
    await act(flush);
    expect(address()).toHaveProperty('value', '/a?city=Oslo');
  });

  it('another body typed while a POST is held: Send again sends the held one, and the typed one stays with its address', async () => {
    const view = await sendPost('mine');
    const box = () => screen.getByRole('textbox', { name: strings['test.requestBody'] });
    fireEvent.change(box(), { target: { value: 'another' } });
    await click(screen.getByRole('button', { name: strings['test.sendAgain'] }));
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['test.sendAgainConfirm'] }));
    expect(world.sent).toEqual([{ method: 'POST', body: 'mine' }, { method: 'POST', body: 'mine' }]);
    // Another hold comes: it does not put its address under a body that was never sent.
    world.held = { method: 'POST', route: '/a/delete', hold: 'h-other' };
    view.rerender(tab());
    await act(flush);
    expect(box()).toHaveProperty('value', 'another');
    expect(screen.getByRole('textbox', { name: strings['test.address'] })).toHaveProperty('value', '/a');
  });

  it('the request in the form sent again: the next hold shows its own request in the form', async () => {
    const view = await sendPost('mine');
    await click(screen.getByRole('button', { name: strings['test.sendAgain'] }));
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['test.sendAgainConfirm'] }));
    world.held = { method: 'GET', route: '/a/day', hold: 'h-other' };
    view.rerender(tab());
    await act(flush);
    expect(screen.getByRole('textbox', { name: strings['test.address'] })).toHaveProperty('value', '/a/day');
  });

  it('the shown hold freed elsewhere takes the banner with it: Send is back', async () => {
    const view = await sendPost('mine');
    expect(screen.getByRole('button', { name: strings['test.sendAgain'] })).toBeTruthy();
    world.held = null;
    view.rerender(tab());
    await act(flush);
    expect(screen.queryByRole('button', { name: strings['test.sendAgain'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['test.stopTrack'] })).toBeNull();
    expect((screen.getByRole('button', { name: strings['test.send'] }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('a warning opened for one hold sends nothing once another replaced it', async () => {
    const view = await sendPost('mine');
    await click(screen.getByRole('button', { name: strings['test.sendAgain'] }));
    world.held = { method: 'POST', route: '/a', hold: 'h-other' };
    view.rerender(tab());
    await act(flush);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(world.dismissed).toEqual([]);
    expect(world.sent).toHaveLength(1);
  });
});
