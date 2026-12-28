// Vitest: operations of one change that are shown on their own (the Auto-approve pill's save beside Settings', a link's
// delete beside the Bot's actions) are ONE core change, the id every build filed them under: core admits and refuses them
// in its own store-lock turn, so a hold a previous build (or another tab) left is this build's hold, whenever it was
// stored. Each control shows, reads back and frees only the sends whose recorded identity is its own (data.ts holdView).
//   - a hold never shows on, or is dismissed from, the neighbour's banner
//   - the previous build's plain-id hold is checked at send admission, shown on the control
//     that owns it, and Stop tracking is offered only where it frees
//   - a link delete with no link id never stands for (or frees) a Bot action
//   - held link deletes are found from the stored holds after a remount and under a replacement
import { act, cleanup, render, renderHook, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider, queryClient, useLockedChange } from '@core';
import { bump } from '@core/ctx';
import { installTransport, startFixtureMode, type Transport } from '@core/transport';
import K from '@kit/states/strings.en.json';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDENTITIES, LOCK_KEYS, changeId, coreChangeId, holdView, registerTargets, useBotAction, useHeldLinkDeletes, useSaveSettings } from './data';
import { HeldLinkDeletes } from './parts/LinkTab';

const BOT_KEY = 'c1~global~chief';
const ctx = { botKey: BOT_KEY, uid: 'u-chief' };
let sent: string[] = [];
let lose = false;
const live: Transport = {
  hoody(method, url) {
    sent.push(`${method} ${url}`);
    return lose && method !== 'GET' ? Promise.reject({ kind: 'pending' }) : Promise.resolve({ data: {} });
  },
  fetch(url, init) {
    sent.push(`${init.method ?? 'GET'} ${url}`);
    if (lose && init.method && init.method !== 'GET') return Promise.resolve(new Response('{}', { status: 502 }));
    return Promise.resolve(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
  },
};
const wrap = ({ children }: { children: ReactNode }) => <CoreQueryProvider>{children}</CoreQueryProvider>;
const writes = () => sent.filter((c) => !c.startsWith('GET '));
const settle = () => act(() => new Promise<void>((r) => { setTimeout(r, 200); }));

beforeEach(() => {
  bump('test-boot');
  startFixtureMode([], { realm: 'global', target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } } });
  installTransport(live);
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 's1' }]);
  queryClient.clear();
  sent = [];
  lose = false;
});
afterEach(() => {
  cleanup();
  installTransport(null);
});

/** A send the previous build (or another tab running it) left unresolved: filed under the change's plain id with the
 *  lock key and identity that build recorded (the same tables), by a mount of its own that is gone again. */
async function heldByPreviousBuild(key: 'saveSettings' | 'botAction', vars: Record<string, unknown>): Promise<void> {
  const unknown = () => Promise.reject({ kind: 'pending' });
  const opts = { realm: true, lockKey: LOCK_KEYS[key] as (v: unknown) => unknown, ...(IDENTITIES[key] ? { identity: IDENTITIES[key] as (v: unknown) => unknown } : {}) };
  const h = renderHook(() => useLockedChange(unknown, [], changeId(key, ctx), opts), { wrapper: wrap });
  const r = await act(() => h.result.current.run({ ...ctx, ...vars }));
  expect(r.outcome).toBe('pending');
  h.unmount();
}

describe('one core change, shown apart by identity', () => {
  it('the slot is not part of the core change id; each control shows only its own identities', () => {
    expect(coreChangeId('saveSettings', { ...ctx, slot: 'auto' })).toBe(changeId('saveSettings', ctx));
    expect(coreChangeId('botAction', { ...ctx, linkId: 'L1', slot: 'link.L1' })).toBe(changeId('botAction', ctx));
    const pill = holdView('saveSettings', { ...ctx, slot: 'auto' })!, settings = holdView('saveSettings', ctx)!;
    const yolo = LOCK_KEYS.saveSettings!({ ...ctx, patch: { yolo: true } }), voice = LOCK_KEYS.saveSettings!({ ...ctx, patch: { speech: null } });
    const behaviour = LOCK_KEYS.saveSettings!({ ...ctx, patch: { name: 'x', role: '', instructions: '', yolo: true } });
    expect([pill.shows(yolo), pill.shows(voice), pill.shows(behaviour), pill.shows(undefined)]).toEqual([true, false, false, false]);
    expect([settings.shows(yolo), settings.shows(voice), settings.shows(behaviour), settings.shows(undefined)]).toEqual([false, true, true, true]);
    const del = (linkId: string) => IDENTITIES.botAction!({ ...ctx, action: 'deleteLink', linkId });
    const reset = IDENTITIES.botAction!({ ...ctx, action: 'reset' });
    const l1 = holdView('botAction', { ...ctx, slot: 'link.L1' })!, none = holdView('botAction', { ...ctx, slot: 'link.' })!, bot = holdView('botAction', ctx)!;
    expect([l1.shows(del('L1')), l1.shows(del('L2')), l1.shows(reset)]).toEqual([true, false, false]);
    expect([none.shows(del('')), none.shows(del('L1')), none.shows(reset), none.none]).toEqual([false, false, false, true]);
    expect([bot.shows(del('L1')), bot.shows(reset), bot.shows(undefined)]).toEqual([false, true, true]);
    expect(holdView('createLink', ctx)).toBeUndefined();
  });

  it("a Settings save that may have gone through is not the pill's: the pill stays as it was, its Dismiss frees nothing, and it still sends", async () => {
    const settings = renderHook(() => useSaveSettings(ctx), { wrapper: wrap });
    const auto = renderHook(() => useSaveSettings(ctx, 'auto'), { wrapper: wrap });
    lose = true;
    await act(async () => { await settings.result.current.run({ patch: { speech: null } } as never); });
    await settle();
    expect(settings.result.current.outcome).toBe('pending');
    // An unrelated Settings change is not claimed by the pill: no "may have gone through", no Stop tracking that frees nothing.
    expect(auto.result.current.outcome).toBe('idle');
    expect(auto.result.current.held()).toEqual([]);
    await act(async () => { auto.result.current.dismiss(); });
    await settle();
    expect(settings.result.current.outcome).toBe('pending');
    // The pill's own change is another identity: it is sent.
    lose = false;
    const before = writes().length;
    let r!: { outcome: string };
    await act(async () => { r = await auto.result.current.run({ patch: { yolo: false } } as never); });
    expect(r.outcome).toBe('done');
    expect(writes().length).toBe(before + 1);
    expect(settings.result.current.outcome).toBe('pending');
  });

  it('the thinking level beside the message box shows only a save of a level: any other save without an answer is said once, by its own place', async () => {
    const level = renderHook(() => useSaveSettings(ctx, 'think'), { wrapper: wrap });
    const settings = renderHook(() => useSaveSettings(ctx), { wrapper: wrap });
    lose = true;
    await act(async () => { await settings.result.current.run({ patch: { speech: null } } as never); });
    await settle();
    expect([settings.result.current.outcome, level.result.current.outcome]).toEqual(['pending', 'idle']);
    await act(async () => { settings.result.current.dismiss(); });
    await settle();
    await act(async () => { await level.result.current.run({ patch: { worker_thinking: 'high' } } as never); });
    await settle();
    // Settings can send the same change, so it shows it too.
    expect([settings.result.current.outcome, level.result.current.outcome]).toEqual(['pending', 'pending']);
    const view = holdView('saveSettings', { ...ctx, slot: 'think' })!;
    const shows = (patch: object) => view.shows(IDENTITIES.saveSettings!({ ...ctx, patch }));
    expect([shows({ worker_delegated_effort: 'max' }), shows({ worker_thinking: '', worker_model: 'openai/gpt-5' }), shows({ yolo: true }), view.shows(undefined)]).toEqual([true, false, false, false]);
  });

  it("the previous build's pill save, held under the plain id, is the pill's own: refused at admission, shown on the pill only, freed by the pill's Stop tracking", async () => {
    await heldByPreviousBuild('saveSettings', { patch: { yolo: true } });
    const auto = renderHook(() => useSaveSettings(ctx, 'auto'), { wrapper: wrap });
    const settings = renderHook(() => useSaveSettings(ctx), { wrapper: wrap });
    await settle();
    expect(auto.result.current.outcome).toBe('pending');
    expect(settings.result.current.outcome).toBe('idle');
    let r!: { outcome: string; code?: string };
    await act(async () => { r = await auto.result.current.run({ patch: { yolo: false } } as never); });
    expect(r).toMatchObject({ outcome: 'not_sent', code: 'READ_BACK_FIRST' });
    await settle();
    expect(writes()).toEqual([]);
    // Settings' Dismiss is not this hold's: it frees nothing of it.
    await act(async () => { settings.result.current.dismiss(); });
    await settle();
    expect(auto.result.current.outcome).toBe('pending');
    // The control that shows it frees it.
    await act(async () => { auto.result.current.dismiss(); });
    await settle();
    expect(auto.result.current.outcome).toBe('idle');
    expect(auto.result.current.held()).toEqual([]);
  });

  it('a plain-id hold stored after the pill rendered free still refuses its press: the check is the admission, not the render', async () => {
    const auto = renderHook(() => useSaveSettings(ctx, 'auto'), { wrapper: wrap });
    await settle();
    expect(auto.result.current.outcome).toBe('idle');
    // The press handler this render made (it saw nothing held)...
    const stalePress = auto.result.current.run;
    // ...then another tab of the previous build stores its hold, before that press is admitted.
    await heldByPreviousBuild('saveSettings', { patch: { yolo: true } });
    let r!: { outcome: string; code?: string };
    await act(async () => { r = await stalePress({ patch: { yolo: false } } as never); });
    expect(r).toMatchObject({ outcome: 'not_sent', code: 'READ_BACK_FIRST' });
    await settle();
    expect(writes()).toEqual([]);
    expect(auto.result.current.outcome).toBe('pending');
  });
});

describe("a link's delete is that link's own, and nothing else's", () => {
  it('with no link id the control shows nothing, frees nothing of a pending Bot reset, and sends nothing', async () => {
    const action = renderHook(() => useBotAction({ ...ctx }), { wrapper: wrap });
    const noLink = renderHook(() => useBotAction({ ...ctx, linkId: '' }), { wrapper: wrap });
    lose = true;
    await act(async () => { await action.result.current.run({ action: 'reset' }); });
    await settle();
    expect(action.result.current.outcome).toBe('pending');
    expect(noLink.result.current.outcome).toBe('idle');
    expect(noLink.result.current.held()).toEqual([]);
    // The Link tab's Stop tracking (and its Check again) cannot release the Bot's operation.
    await act(async () => { noLink.result.current.dismiss(); await noLink.result.current.readBack(); });
    await settle();
    expect(action.result.current.outcome).toBe('pending');
    expect(action.result.current.held()).toHaveLength(1);
    const before = writes().length;
    let r!: { outcome: string; code?: string };
    await act(async () => { r = await noLink.result.current.run({ action: 'deleteLink' }); });
    expect(r.outcome).toBe('not_sent');
    expect(writes().length).toBe(before);
  });

  it("a link's held delete belongs to that link: the Bot's next link starts free, the old one shows it again, and the Bot's actions never show it", async () => {
    expect(changeId('botAction', { ...ctx, linkId: 'L1', slot: 'link.L1' })).not.toBe(changeId('botAction', { ...ctx, linkId: 'L2', slot: 'link.L2' }));
    lose = true;
    const h = renderHook((p: { linkId: string }) => useBotAction({ ...ctx, linkId: p.linkId }), { wrapper: wrap, initialProps: { linkId: 'L1' } });
    const action = renderHook(() => useBotAction({ ...ctx }), { wrapper: wrap });
    await settle();
    await act(async () => { await h.result.current.run({ action: 'deleteLink' }); });
    await settle();
    expect(h.result.current.outcome).toBe('pending');
    expect(action.result.current.outcome).toBe('idle');
    h.rerender({ linkId: 'L2' });
    await settle();
    expect(h.result.current.outcome).toBe('idle');
    h.rerender({ linkId: 'L1' });
    await settle();
    expect(h.result.current.outcome).toBe('pending');
  });

  it('after a remount with the deleted link gone and a replacement in place, the held delete is found by its stored link id and has its own controls', async () => {
    lose = true;
    const first = renderHook(() => useBotAction({ ...ctx, linkId: 'L1' }), { wrapper: wrap });
    await act(async () => { await first.result.current.run({ action: 'deleteLink' }); });
    await settle();
    // A reload: every mount gone. The page never reads L1 again (deleted); the Bot's link is L2.
    first.unmount();
    cleanup();
    lose = false;
    const ids = renderHook(() => useHeldLinkDeletes(BOT_KEY), { wrapper: wrap });
    const current = renderHook(() => useBotAction({ ...ctx, linkId: 'L2' }), { wrapper: wrap });
    await settle();
    expect(ids.result.current).toEqual(['L1']);
    expect(current.result.current.outcome).toBe('idle');
    // The previous build's held delete (plain id) is found the same way.
    await heldByPreviousBuild('botAction', { action: 'deleteLink', linkId: 'L0' });
    await settle();
    ids.rerender();
    expect(ids.result.current).toEqual(['L0', 'L1']);
    // Mounted: one banner per held delete, beside the replacement link; Stop tracking (warned) frees only its own.
    const view = render(<HeldLinkDeletes botKey={BOT_KEY} uid="u-chief" ids={ids.result.current} />, { wrapper: wrap });
    await settle();
    const banners = view.container.querySelectorAll('[data-outcome="pending"]');
    expect(banners.length).toBe(2);
    await userEvent.click(within(banners[1] as HTMLElement).getByRole('button', { name: K['err.stopTracking'] }));
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getByRole('button', { name: K['outcome.pending.dismissConfirm'] }));
    await settle();
    ids.rerender();
    await waitFor(() => expect(ids.result.current).toEqual(['L0']));
    expect(current.result.current.outcome).toBe('idle');
    expect(writes().filter((w) => w.startsWith('DELETE')).length).toBe(1);
  });
});
