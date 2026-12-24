// ReviewChip: the button beside the chat's approval mode that says whether its work is reviewed automatically. It says only what a
// read of this chat shows (on, off, on but unable to run), no state while nothing is known, reads again when a reply ends, the chat
// wakes or a change of the setting ends, and opens the menu's own dialog; it sends nothing. In that dialog: what a review does and
// costs, and the way to Review now, which waits while the switch holds a change nobody saved.
import { boot } from '@core/test/env';
import type { Settled } from '@core/providers/types';
import type { agent, Target } from '@core';
import { can, type CapFacts, type ConversationSource, type ConvSnapshot } from '@kit';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sv from '@kit/agent/SessionView.strings.en.json';
import { isOff } from '@app/testing';
import newStrings from '../new/NewChat.strings.en.json';
import { attemptKey } from './closeAttempts';
import strings from './ConvMenu.strings.en.json';
import { ConvMenu, type MenuAsk } from './ConvMenu';
import { createRenameAttempts } from './renameAttempts';
import { createAutoReviewAttempts, createReviewNowAttempts, type AutoReviewAttempt, type AutoReviewAttempts } from './reviewAttempts';
import { ReviewChip } from './ReviewChip';

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  completedTurns: 2, prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const REF = { computer: 'atlas.1234', realm: 'global', sid: 's-1' };
const TARGET = { project: { id: 'a'.repeat(24) }, container: { id: 'b'.repeat(24), server_name: 'node' } } as unknown as Target;

/** A chat whose facts the test moves. */
function chat(first: Partial<CapFacts> = {}) {
  let snap = { facts: { ...FACTS, ...first }, title: 'Fix the cart total', gates: [], blocks: [], meta: { computer: 'atlas', realm: 'Personal', status: 'idle' } } as ConvSnapshot;
  const heard = new Set<() => void>();
  const source: ConversationSource = {
    kind: 'session', ref: REF, snapshot: () => snap, subscribe: (f) => { heard.add(f); return () => { heard.delete(f); }; }, watch: () => {}, can: (a) => can(a, snap.facts),
  };
  return { source, move: (f: Partial<CapFacts>) => act(() => { snap = { ...snap, facts: { ...snap.facts, ...f } }; heard.forEach((x) => x()); }) };
}
const AUTO = { enabled: false, reviewer_model: '', verifier_model: '', max_rounds: 2, min_severity: 'medium', verify: true, max_cost_usd: 0, max_wall_ms: 600000, source: 'default', allowed: true };
const ON = { ...AUTO, enabled: true, source: 'session', session: { enabled: true } };
const HELPERS = { parallel_helpers: 'auto', max_parallel_helpers: 4, limit: 4, source: 'default' };
const ok = (body: unknown): Settled<unknown> => ({ ok: true, body });
const stateOf = (auto: Record<string, unknown>, sid = 's-1') => ok({ session_id: sid, live: true, helper_concurrency: HELPERS, auto_review: auto });
const LOST: Settled<unknown> = { ok: false, err: { kind: 'pending', code: '', status: 0, retryAfter: null, details: {} } };

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const named = (state: string) => strings['chip.name'].replace('{{state}}', state);
const chip = () => screen.getByRole('button', { name: /automatic review of the agent's work$/ });

let store: AutoReviewAttempts;
beforeEach(() => { boot(); store = createAutoReviewAttempts(); });
afterEach(() => cleanup());

function draw(source: ConversationSource, state: (...a: unknown[]) => Promise<Settled<unknown>>, onOpen = vi.fn()) {
  const api = { state: vi.fn(state) };
  const ui = (sid = 's-1', details = '') => <ReviewChip source={source} target={TARGET} session={sid} realm="global" details={details} onOpen={onOpen} api={api as unknown as agent.ParallelHelpersApi} attempts={store} />;
  const r = render(ui());
  return { api, onOpen, other: (sid: string) => r.rerender(ui(sid)), details: (open: string) => r.rerender(ui('s-1', open)) };
}

describe('the review button says what holds for this chat', () => {
  it.each([
    ['off', AUTO, 'chip.off'],
    ['on', ON, 'chip.on'],
    ['on, but the agent would refuse to run it', { ...ON, refusal: 'auto_review_refused_lead' }, 'chip.blocked'],
    ['turned off by the computer, whatever the chat asked for', { ...AUTO, source: 'settings', allowed: false, session: { enabled: true } }, 'chip.off'],
  ] as const)('%s', async (_what, auto, word) => {
    const h = draw(chat().source, () => Promise.resolve(stateOf(auto)));
    await flush();
    expect(chip()).toHaveTextContent(strings[word]);
    expect(chip()).toHaveAccessibleName(named(strings[word]));
    expect(h.api.state).toHaveBeenCalledWith('s-1', 'global');
  });

  it('names no state while it is read, when the read fails, and for another chat’s read', async () => {
    let answer: (r: Settled<unknown>) => void = () => undefined;
    const h = draw(chat().source, () => new Promise((r) => { answer = r; }));
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    await act(async () => answer(LOST));
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    // The page shows another chat now: what the first one answers says nothing of it.
    h.other('s-1b');
    const late = answer;
    h.other('s-2');
    await act(async () => late(stateOf(ON, 's-1b')));
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    await act(async () => answer(stateOf(AUTO, 's-2')));
    expect(chip()).toHaveAccessibleName(named(strings['chip.off']));
    // A state that shows goes with its chat: the next one has none until it is read.
    h.other('s-3');
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
  });

  it('a computer that stops takes the state with it and is asked nothing; back again, the chat is read anew', async () => {
    const c = chat({ reach: 'unreachable' });
    let auto: Record<string, unknown> = ON;
    let answer: ((r: Settled<unknown>) => void) | null = null;
    const h = draw(c.source, () => (answer ? new Promise((r) => { answer = r; }) : Promise.resolve(stateOf(auto))));
    await flush();
    expect(h.api.state).not.toHaveBeenCalled();
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    c.move({ reach: 'ok' });
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.on']);
    c.move({ reach: 'unreachable' });
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    // Back, and the read is still out: what was known before the stop is not said again.
    auto = AUTO; answer = () => undefined;
    c.move({ reach: 'ok' });
    await flush();
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    await act(async () => answer!(stateOf(AUTO)));
    expect(chip()).toHaveTextContent(strings['chip.off']);
    expect(h.api.state).toHaveBeenCalledTimes(2);
  });

  const MOVES: [string, Partial<CapFacts>, Partial<CapFacts>][] = [
    ['wakes', { asleep: true }, { asleep: false }], ['falls asleep', {}, { asleep: true }], ['closes', {}, { state: 'closed' }],
  ];
  it.each(MOVES)('reads again when the chat %s', async (_what, before, after) => {
    const c = chat(before);
    const h = draw(c.source, () => Promise.resolve(stateOf(AUTO)));
    await flush();
    expect(h.api.state).toHaveBeenCalledTimes(1);
    c.move(after);
    await flush();
    expect(h.api.state).toHaveBeenCalledTimes(2);
  });

  it('a chat that is still opening is not read', async () => {
    const c = chat({ state: 'loading' });
    const h = draw(c.source, () => Promise.resolve(stateOf(ON)));
    await flush();
    expect(h.api.state).not.toHaveBeenCalled();
    c.move({ state: 'idle' });
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.on']);
  });

  it('reads again when Details closes or leaves the Session tab, where the chat’s agent and settings change, and at the press that opens the dialog', async () => {
    let auto: Record<string, unknown> = AUTO;
    const h = draw(chat().source, () => Promise.resolve(stateOf(auto)));
    await flush();
    h.details('session');
    await flush();
    auto = ON;
    h.details('edits');
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.on']);
    h.details('session');
    await flush();
    auto = AUTO;
    h.details('');
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.off']);
    auto = ON;
    h.details('session');
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.on']);
    // Another window turned it off: the dialog's own read shows that, and so does the button behind it.
    auto = AUTO;
    await userEvent.click(chip());
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.off']);
  });

  it('reads again when a reply starts and ends, so a change made elsewhere shows', async () => {
    const c = chat();
    let auto: Record<string, unknown> = AUTO;
    const h = draw(c.source, () => Promise.resolve(stateOf(auto)));
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.off']);
    auto = ON;
    c.move({ turn: true, state: 'running' });
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.on']);
    c.move({ turn: false, state: 'idle' });
    await flush();
    expect(h.api.state).toHaveBeenCalledTimes(3);
    // Nothing that says nothing about it reads.
    c.move({ queued: true });
    await flush();
    expect(h.api.state).toHaveBeenCalledTimes(3);
  });

  it('claims no state while a change is out or its answer was lost, and reads what holds once it ends', async () => {
    let answer: ((r: Settled<unknown>) => void) | null = null;
    const h = draw(chat().source, () => (answer ? new Promise((r) => { answer = r; }) : Promise.resolve(stateOf(AUTO))));
    await flush();
    expect(chip()).toHaveTextContent(strings['chip.off']);
    const c = { computer: REF.computer, realm: 'global', sid: 's-1', target: TARGET.container.id };
    const a = { key: attemptKey(c), chat: c, sid: 's-1', realm: 'global', calls: {}, layer: { enabled: true }, revision: null, phase: 'sending' } as unknown as AutoReviewAttempt;
    act(() => { store.set(a); });
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    act(() => { store.lost(a); });
    await flush();
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    expect(h.api.state).toHaveBeenCalledTimes(1);
    answer = () => undefined;
    act(() => { store.end(a, 'done'); });
    await flush();
    // The change is through and the read of it still out: the word from before the change does not come back.
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    await act(async () => answer!(stateOf(ON)));
    expect(chip()).toHaveTextContent(strings['chip.on']);
  });

  it('opens the dialog; for a chat asleep it opens nothing and says why, as the menu does', async () => {
    const awake = draw(chat().source, () => Promise.resolve(stateOf(AUTO)));
    await flush();
    await userEvent.click(chip());
    expect(awake.onOpen).toHaveBeenCalledTimes(1);
    cleanup();
    const asleep = draw(chat({ asleep: true }).source, () => Promise.resolve(ok({ session_id: 's-1', live: false })));
    await flush();
    expect(isOff(chip())).toBe(true);
    expect(chip()).toHaveAccessibleDescription(sv['sv.why.asleep']);
    await userEvent.click(chip());
    expect(asleep.onOpen).not.toHaveBeenCalled();
  });

  it('a computer that is not reached: the button says so, but not a second time under the band that says it already', async () => {
    const off = { reach: 'unreachable', state: 'loading' } as const;
    const ui = (banded: boolean) => <ReviewChip source={chat(off).source} target={TARGET} session="s-1" realm="global" banded={banded} onOpen={onOpen} api={api as unknown as agent.ParallelHelpersApi} attempts={store} />;
    const onOpen = vi.fn(), api = { state: vi.fn() };
    render(ui(false));
    expect(isOff(chip())).toBe(true);
    expect(chip()).toHaveAccessibleDescription(sv['sv.why.unreachable']);
    cleanup();
    render(ui(true));
    expect(chip()).toHaveAccessibleName(named(strings['chip.unknown']));
    expect(chip()).toBeDisabled();
    expect(screen.queryByText(sv['sv.why.unreachable'])).toBeNull();
    fireEvent.click(chip());
    expect(onOpen).not.toHaveBeenCalled();
    expect(api.state).not.toHaveBeenCalled();
  });
});

describe('the dialog the button opens', () => {
  const REVIEW = (read: Record<string, unknown>) => ({
    set: vi.fn(() => Promise.resolve(ok({ status: 200, body: { status: 'ok' } }))), review: vi.fn(() => Promise.resolve(ok({ status: 202, body: { session_id: 's-1', task_id: 't' } }))),
    reports: vi.fn(), tasks: vi.fn(), read: vi.fn(() => Promise.resolve(ok({ session: { id: 's-1', realm: 'global', auto_review: read } }))),
  });
  const ask: MenuAsk = { what: 'autoReview', n: 1 };
  const open = async (source: ConversationSource, r: ReturnType<typeof REVIEW>) => {
    const done = vi.fn();
    render(<ConvMenu source={source} target={null} api={{} as agent.SessionApi} reviewApi={r as unknown as agent.AutoReviewApi} attempts={createRenameAttempts()} autoReviewAttempts={store} reviewNowAttempts={createReviewNowAttempts()} ask={ask} onAskDone={done} />);
    const d = await screen.findByRole('alertdialog');
    await flush();
    expect(done).toHaveBeenCalledWith(1);
    return d;
  };
  const now = (d: HTMLElement) => within(d).getByRole('button', { name: strings['menu.reviewNow'] });

  it('says what a review does and costs, and leads to Review now in its own place', async () => {
    const r = REVIEW(AUTO);
    const d = await open(chat().source, r);
    expect(within(d).getByText(newStrings['autoReview.on'])).toBeInTheDocument();
    await userEvent.click(now(d));
    await flush();
    const next = await screen.findByRole('alertdialog', { name: strings['reviewNow.title'] });
    expect(within(next).getByText(strings['reviewNow.body'])).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog', { name: strings['autoReview.title'] })).toBeNull();
    // Opening either sends nothing.
    expect(r.review).not.toHaveBeenCalled();
    expect(r.set).not.toHaveBeenCalled();
  });

  it('Review now waits while the switch holds a change nobody saved, and says so', async () => {
    const d = await open(chat().source, REVIEW(AUTO));
    expect(isOff(now(d))).toBe(false);
    await userEvent.click(within(d).getByRole('switch'));
    expect(isOff(now(d))).toBe(true);
    expect(now(d)).toHaveAccessibleDescription(strings['autoReview.nowUnsaved']);
    await userEvent.click(now(d));
    expect(screen.queryByRole('alertdialog', { name: strings['reviewNow.title'] })).toBeNull();
    await userEvent.click(within(d).getByRole('switch'));
    expect(isOff(now(d))).toBe(false);
  });

  it('Review now waits while a saved change is out or its answer was lost, and asks for nothing the locked switch cannot do', async () => {
    const c = { computer: REF.computer, realm: 'global', sid: 's-1', target: 'api' };
    const a = { key: attemptKey(c), chat: c, sid: 's-1', realm: 'global', calls: {}, layer: { enabled: true }, revision: null, phase: 'sending' } as unknown as AutoReviewAttempt;
    const d = await open(chat().source, REVIEW(AUTO));
    await userEvent.click(within(d).getByRole('switch'));
    expect(now(d)).toHaveAccessibleDescription(strings['autoReview.nowUnsaved']);
    act(() => { store.set(a); });
    expect(isOff(now(d))).toBe(true);
    expect(now(d)).toHaveAccessibleDescription(strings['autoReview.nowWaits']);
    act(() => { store.lost(a); });
    await flush();
    expect(isOff(now(d))).toBe(true);
    expect(now(d)).toHaveAccessibleDescription(strings['autoReview.nowWaits']);
  });

  it('Save’s own read failed: the change is still unsaved, so Review now waits and nothing was sent', async () => {
    const r = REVIEW(AUTO);
    const d = await open(chat().source, r);
    await userEvent.click(within(d).getByRole('switch'));
    r.read.mockResolvedValueOnce(LOST as never);
    await userEvent.click(within(d).getByRole('button', { name: strings['autoReview.save'] }));
    await flush();
    expect(within(d).getByText(strings['autoReview.readFailed'])).toBeInTheDocument();
    expect(r.set).not.toHaveBeenCalled();
    expect(isOff(now(d))).toBe(true);
    expect(now(d)).toHaveAccessibleDescription(strings['autoReview.nowUnsaved']);
  });

  it('while a reply runs the switch still works, and Review now says why it waits', async () => {
    const d = await open(chat({ turn: true, state: 'running' }).source, REVIEW(AUTO));
    expect(isOff(now(d))).toBe(true);
    expect(now(d)).toHaveAccessibleDescription(sv['sv.why.turn_in_flight']);
    expect(within(d).getByRole('switch')).toBeEnabled();
  });
});
