// ChatSettings: Details → Session's own automatic-review and helpers settings of the open chat. One state read shows both; each
// Save changes only what the person changed, after a fresh read that must still show what the section showed (read, compare,
// save); a lost answer is "may have gone through" with Check again and the warned Stop tracking, never a resend; a change the
// menu holds for the same chat locks the section here too; a refusal is said in plain words.
import { boot, calls, onFetch, TARGET, type Reply } from '@core/test/env';
import { can, interpolate, type Capability, type CapFacts, type ConversationSource, type ConvSnapshot } from '@kit';
// eslint-disable-next-line no-restricted-imports -- provide the computer list in the test
import { ShellDataProvider } from '@shell/context';
import type { Settled } from '@core/providers/types';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { agent, Target } from '@core';
import { isOff } from '@app/testing';
import menu from './ConvMenu.strings.en.json';
import strings from './ChatSettings.strings.en.json';
import { ChatSettings } from './ChatSettings';
import { attemptKey } from './closeAttempts';
import { checkAutoReview, createAutoReviewAttempts, createHelpersAttempts, type AutoReviewAttempts, type HelpersAttempts } from './reviewAttempts';

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  completedTurns: 2, prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const SNAP = { facts: FACTS, title: 'Fix the cart total', gates: [], blocks: [], meta: { computer: 'atlas', realm: 'Personal', status: 'idle' } } as unknown as ConvSnapshot;
const REF = { computer: 'atlas.1234', realm: 'global', sid: 's-1' };
const source = (facts: Partial<CapFacts> = {}): ConversationSource => {
  const snap = { ...SNAP, facts: { ...FACTS, ...facts } };
  return { kind: 'session', ref: REF, snapshot: () => snap, subscribe: () => () => {}, watch: () => {}, can: (a) => can(a, snap.facts) as Capability };
};
const ok = (body: unknown): Settled<unknown> => ({ ok: true, body });
const err = (kind: 'pending' | 'failed', status: number, code = ''): Settled<unknown> => ({ ok: false, err: { kind, code, status, retryAfter: null, details: {} } });

const AR = { enabled: false, reviewer_model: '', verifier_model: '', max_rounds: 2, min_severity: 'medium', verify: true, max_cost_usd: 0, max_wall_ms: 600000, source: 'default', allowed: true };
const HC = { parallel_helpers: 'auto', max_parallel_helpers: 0, limit: 0, source: 'default' };
const state = (ar: Record<string, unknown> = AR, hc: Record<string, unknown> = HC) => ok({ session_id: 's-1', live: true, auto_review: ar, helper_concurrency: hc });
const saved = ok({ status: 200, body: { status: 'ok' } });

type HFake = agent.ParallelHelpersApi & { set: ReturnType<typeof vi.fn>; state: ReturnType<typeof vi.fn> };
type RFake = agent.AutoReviewApi & { set: ReturnType<typeof vi.fn>; read: ReturnType<typeof vi.fn> };
const helpers = (st: () => Settled<unknown> = () => state()): HFake => ({ set: vi.fn(() => Promise.resolve(saved)), state: vi.fn(() => Promise.resolve(st())) }) as unknown as HFake;
const reviews = (): RFake => ({
  set: vi.fn(() => Promise.resolve(saved)), read: vi.fn(() => Promise.resolve(err('failed', 500, 'internal_error'))),
  review: vi.fn(), reports: vi.fn(), tasks: vi.fn(),
}) as unknown as RFake;

let ra: AutoReviewAttempts, ha: HelpersAttempts;
beforeEach(() => { boot(); ra = createAutoReviewAttempts(); ha = createHelpersAttempts(); });
afterEach(() => cleanup());
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
function show(h: HFake, r: RFake = reviews(), src: ConversationSource = source()) {
  return render(<ChatSettings target={TARGET} session="s-1" realm="global" source={src} helpersApi={h} reviewApi={r} reviewAttempts={ra} helpersAttempts={ha} />);
}
const section = (title: string) => screen.getByRole('heading', { name: title }).closest('section') as HTMLElement;
const saveIn = (title: string) => within(section(title)).getByRole('button', { name: strings['cs.save'] });
async function pick(label: string, option: string) {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(label) }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('reading', () => {
  it('names the chat computer when its settings turn review off', async () => {
    const h = helpers(() => state({ ...AR, source: 'settings', allowed: false }));
    render(<ShellDataProvider value={{ realms: [], realmId: 'global', computers: [{ id: TARGET.container.id, name: 'atlas' }] }}>
      <ChatSettings target={TARGET} session="s-1" realm="global" source={source()} helpersApi={h} reviewApi={reviews()} reviewAttempts={ra} helpersAttempts={ha} />
    </ShellDataProvider>);
    expect(await screen.findByText(interpolate(menu['autoReview.src.settings'], { computer: 'atlas' }))).toBeInTheDocument();
  });
  it('one state read shows what decides each setting; nothing to save until something changes', async () => {
    const h = helpers();
    show(h);
    await flush();
    expect(h.state).toHaveBeenCalledTimes(1);
    expect(screen.getByText(menu['autoReview.src.default'])).toBeInTheDocument();
    expect(screen.getByText(new RegExp(strings['helpers.now.none']))).toBeInTheDocument();
    expect(isOff(saveIn(strings['review.title']))).toBe(true);
    expect(isOff(saveIn(strings['helpers.title']))).toBe(true);
  });
  it('a chat asleep on the computer says so; a read it cannot use offers Try again', async () => {
    const h = helpers(() => ok({ session_id: 's-1', live: false }));
    show(h);
    await flush();
    expect(screen.getByText(strings['cs.asleep'])).toBeInTheDocument();
    cleanup();
    const bad = helpers(() => state({ ...AR, source: 'box' }));
    show(bad);
    await flush();
    expect(screen.getByText(strings['cs.readFailed'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['cs.retry'] }));
    await flush();
    expect(bad.state).toHaveBeenCalledTimes(2);
  });
});

describe('automatic review', () => {
  it('Save sends the chat\'s own layer with only what changed, after a fresh read; 200 ok says Saved', async () => {
    const own = { ...AR, max_rounds: 3, reviewer_model: 'openai/gpt-5', source: 'default', session: { max_rounds: 3, reviewer_model: 'openai/gpt-5' } };
    const h = helpers(() => state(own));
    const r = reviews();
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(h.state).toHaveBeenCalledTimes(3); // opening, Save's fresh read, the read after the change settled
    expect(r.set).toHaveBeenCalledTimes(1);
    expect(r.set).toHaveBeenCalledWith('s-1', { max_rounds: 3, reviewer_model: 'openai/gpt-5', enabled: true }, 'global', null);
    expect(await screen.findByText(strings['cs.saved'])).toBeInTheDocument();
  });
  it('"not set for this chat" removes the member from the chat\'s own layer', async () => {
    const own = { ...AR, max_rounds: 3, source: 'default', session: { max_rounds: 3 } };
    const r = reviews();
    show(helpers(() => state(own)), r);
    await flush();
    await pick(strings['review.rounds'], strings['cs.unsetNow'].replace('{{value}}', '3'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).toHaveBeenCalledWith('s-1', {}, 'global', null);
  });
  it('read, compare, save: settings changed elsewhere since they were read send nothing and say so', async () => {
    let n = 0;
    const h = helpers(() => (++n === 1 ? state() : state({ ...AR, max_rounds: 4, source: 'default', session: { max_rounds: 4 } })));
    const r = reviews();
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).not.toHaveBeenCalled();
    expect(screen.getByText(strings['cs.changed'])).toBeInTheDocument();
  });
  it('a lost answer is "may have gone through": Check again reads it back, nothing is resent', async () => {
    const h = helpers();
    const r = reviews();
    r.set.mockResolvedValueOnce(err('pending', 503, 'admission_unconfirmed'));
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(screen.getByText(strings['cs.dismissWarn'])).toBeInTheDocument();
    expect(isOff(screen.getByRole('switch'))).toBe(true);
    r.read.mockResolvedValueOnce(ok({ session: { id: 's-1', realm: 'global', auto_review: { ...AR, enabled: true, source: 'session', session: { enabled: true } } } }));
    await userEvent.click(screen.getByRole('button', { name: /check again/i }));
    await flush();
    expect(r.set).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(strings['cs.dismissWarn'])).toBeNull();
  });
  it('a change the menu holds for this chat locks the section here, with its Check again', async () => {
    const key = attemptKey({ computer: REF.computer, realm: 'global', sid: 's-1', target: TARGET.container.id });
    ra.set({ key, chat: { computer: REF.computer, realm: 'global', sid: 's-1', target: TARGET.container.id }, sid: 's-1', realm: 'global', calls: reviews(), layer: { enabled: true }, revision: null, phase: 'unknown' });
    show(helpers());
    await flush();
    expect(isOff(screen.getByRole('switch'))).toBe(true);
    expect(within(section(strings['review.title'])).getByRole('button', { name: /check again/i })).toBeInTheDocument();
  });
  it('a refusal is said in plain words', async () => {
    const r = reviews();
    r.set.mockResolvedValueOnce(err('failed', 409, 'auto_review_disabled'));
    show(helpers(), r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(screen.getByText(menu['review.err.disabled'])).toBeInTheDocument();
  });
  it('a chat asleep on the computer (its capability) cannot change it', async () => {
    show(helpers(), reviews(), source({ asleep: true }));
    await flush();
    // Soft-disabled: it keeps its focus and says why (the chat's own reason).
    const sw = screen.getByRole('switch');
    expect(sw.hasAttribute('disabled') || sw.getAttribute('aria-disabled') === 'true').toBe(true);
    expect(isOff(saveIn(strings['review.title']))).toBe(true);
  });
});

describe('helpers', () => {
  it('One at a time sends parallel_helpers off and keeps the max the chat set', async () => {
    const h = helpers(() => state(AR, { parallel_helpers: 'auto', max_parallel_helpers: 4, limit: 4, source: 'session', session: { max_parallel_helpers: 4 } }));
    show(h);
    await flush();
    expect(screen.getByText(new RegExp(strings['helpers.now.limit'].replace('{{n}}', '4')))).toBeInTheDocument();
    await pick(strings['helpers.mode'], strings['helpers.mode.off']);
    await userEvent.click(saveIn(strings['helpers.title']));
    await flush();
    expect(h.set).toHaveBeenCalledTimes(1);
    expect(h.set).toHaveBeenCalledWith('s-1', { max_parallel_helpers: 4, parallel_helpers: 'off' }, 'global', null);
  });
  it('a refused setting is said in plain words; a lost answer offers Check again on the chat\'s state', async () => {
    const h = helpers();
    h.set.mockResolvedValueOnce(err('failed', 400, 'parallel_helpers_invalid'));
    show(h);
    await flush();
    await pick(strings['helpers.mode'], strings['helpers.mode.off']);
    await userEvent.click(saveIn(strings['helpers.title']));
    await flush();
    expect(screen.getByText(strings['helpers.err.invalid'])).toBeInTheDocument();
    h.set.mockResolvedValueOnce(err('pending', 0, 'network'));
    await userEvent.click(saveIn(strings['helpers.title']));
    await flush();
    const calls = h.state.mock.calls.length;
    h.state.mockResolvedValueOnce(state(AR, { parallel_helpers: 'off', max_parallel_helpers: 0, limit: 1, source: 'session', session: { parallel_helpers: 'off' } }));
    await userEvent.click(within(section(strings['helpers.title'])).getByRole('button', { name: /check again/i }));
    await flush();
    expect(h.state.mock.calls.length).toBeGreaterThan(calls);
    expect(h.set).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(within(section(strings['helpers.title'])).queryByRole('button', { name: /check again/i })).toBeNull());
  });
});

describe('what a Save proves', () => {
  it('a lost answer that a read then shows applies now, but its save was never confirmed: not "Saved"', async () => {
    const h = helpers();
    const r = reviews();
    r.set.mockResolvedValueOnce(err('pending', 503, 'admission_unconfirmed'));
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    // The panel's own read after the check still shows the change.
    h.state.mockResolvedValue(state({ ...AR, enabled: true, source: 'session', session: { enabled: true } }));
    r.read.mockResolvedValueOnce(ok({ session: { id: 's-1', realm: 'global', auto_review: { ...AR, enabled: true, source: 'session', session: { enabled: true } } } }));
    await userEvent.click(screen.getByRole('button', { name: /check again/i }));
    await flush();
    expect(screen.queryByText(strings['cs.saved'])).toBeNull();
    expect(screen.getByText(menu['review.appliesUnconfirmed'])).toBeInTheDocument();
  });
  it('a section compares with what it showed when its change began: another section\'s Save in between does not hide a change made elsewhere', async () => {
    let n = 0;
    const two = state({ ...AR, max_rounds: 2, source: 'default', session: { max_rounds: 2 } });
    const five = state({ ...AR, max_rounds: 5, source: 'default', session: { max_rounds: 5 } });
    const h = helpers(() => (++n === 1 ? two : five));
    const r = reviews();
    show(h, r);
    await flush();
    await pick(strings['review.rounds'], '3');
    // Helpers saved first: its fresh read brings the review rounds another client set (5).
    await pick(strings['helpers.mode'], strings['helpers.mode.off']);
    await userEvent.click(saveIn(strings['helpers.title']));
    await flush();
    expect(h.set).toHaveBeenCalledTimes(1);
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).not.toHaveBeenCalled();
    expect(within(section(strings['review.title'])).getByText(strings['cs.changed'])).toBeInTheDocument();
  });
  it('a review the agent already says will not run shows why, with the switch still able to turn it off', async () => {
    show(helpers(() => state({ ...AR, enabled: true, source: 'session', session: { enabled: true }, refusal: 'auto_review_refused_lead', refusal_reason: 'x' })));
    await flush();
    expect(screen.getByText(menu['review.err.lead'])).toBeInTheDocument();
    expect(screen.queryByText(menu['autoReview.src.session.on'])).toBeNull();
    const sw = screen.getByRole('switch');
    expect(sw).toBeChecked();
    expect(sw.hasAttribute('disabled') || sw.getAttribute('aria-disabled') === 'true').toBe(false);
  });
});

describe('a change left unsettled when Details closed', () => {
  it('reopened, its Check again that finds it applied still says the save was not confirmed (both sections)', async () => {
    const h = helpers();
    const r = reviews();
    r.set.mockResolvedValueOnce(err('pending', 0, 'network'));
    h.set.mockResolvedValueOnce(err('pending', 0, 'network'));
    const first = show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    await pick(strings['helpers.mode'], strings['helpers.mode.off']);
    await userEvent.click(saveIn(strings['helpers.title']));
    await flush();
    first.unmount();
    // From here every read of the chat's state holds both changes.
    h.state.mockResolvedValue(state({ ...AR, enabled: true, source: 'session', session: { enabled: true } }, { parallel_helpers: 'off', max_parallel_helpers: 0, limit: 1, source: 'session', session: { parallel_helpers: 'off' } }));
    show(h, r);
    await flush();
    r.read.mockResolvedValueOnce(ok({ session: { id: 's-1', realm: 'global', auto_review: { ...AR, enabled: true, source: 'session', session: { enabled: true } } } }));
    await userEvent.click(within(section(strings['review.title'])).getByRole('button', { name: /check again/i }));
    await flush();
    expect(within(section(strings['review.title'])).getByText(menu['review.appliesUnconfirmed'])).toBeInTheDocument();
    await userEvent.click(within(section(strings['helpers.title'])).getByRole('button', { name: /check again/i }));
    await flush();
    expect(within(section(strings['helpers.title'])).getByText(menu['review.appliesUnconfirmed'])).toBeInTheDocument();
  });
});

describe('"applies now" against the latest read', () => {
  it('a newer read that no longer shows the change: no "applies now", it says the settings changed elsewhere', async () => {
    let n = 0;
    const off = state();
    const on = state({ ...AR, enabled: true, source: 'session', session: { enabled: true } });
    const elsewhere = state({ ...AR, enabled: false, source: 'session', session: { enabled: false } });
    const h = helpers(() => { n++; return n <= 2 ? off : elsewhere; });
    const r = reviews();
    r.set.mockResolvedValueOnce(err('pending', 0, 'network'));
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    r.read.mockResolvedValueOnce(ok({ session: { id: 's-1', realm: 'global', auto_review: { ...AR, enabled: true, source: 'session', session: { enabled: true } } } }));
    void on;
    await userEvent.click(within(section(strings['review.title'])).getByRole('button', { name: /check again/i }));
    await flush();
    await flush();
    expect(within(section(strings['review.title'])).queryByText(menu['review.appliesUnconfirmed'])).toBeNull();
    expect(within(section(strings['review.title'])).getByText(strings['cs.changed'])).toBeInTheDocument();
  });
});

describe('right after Check again settles a change', () => {
  it('while the panel reads the chat again, it says the change applies, never that it changed elsewhere', async () => {
    const h = helpers();
    const r = reviews();
    r.set.mockResolvedValueOnce(err('pending', 0, 'network'));
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    // The panel's read after the check never answers.
    h.state.mockImplementation(() => new Promise(() => {}));
    r.read.mockResolvedValueOnce(ok({ session: { id: 's-1', realm: 'global', auto_review: { ...AR, enabled: true, source: 'session', session: { enabled: true } } } }));
    await userEvent.click(within(section(strings['review.title'])).getByRole('button', { name: /check again/i }));
    await flush();
    expect(within(section(strings['review.title'])).queryByText(strings['cs.changed'])).toBeNull();
    expect(within(section(strings['review.title'])).getByText(menu['review.appliesUnconfirmed'])).toBeInTheDocument();
  });
});

describe('which read is the latest word on a settled change', () => {
  const onRead = () => ok({ session: { id: 's-1', realm: 'global', auto_review: { ...AR, enabled: true, source: 'session', session: { enabled: true } } } });
  it('a read that started before Check again and answers after it cannot say the change is gone', async () => {
    const h = helpers();
    const r = reviews();
    r.set.mockResolvedValueOnce(err('pending', 0, 'network'));
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    // A Helpers Save starts its fresh read while the old review layer still applies; it answers late.
    let late: (v: Settled<unknown>) => void = () => {};
    h.state.mockImplementationOnce(() => new Promise((res) => { late = res; }));
    await pick(strings['helpers.mode'], strings['helpers.mode.off']);
    await userEvent.click(saveIn(strings['helpers.title']));
    await flush();
    // Check again verifies the review change; the panel's own read after it never answers.
    h.state.mockImplementation(() => new Promise(() => {}));
    r.read.mockResolvedValueOnce(onRead());
    await userEvent.click(within(section(strings['review.title'])).getByRole('button', { name: /check again/i }));
    await flush();
    await act(async () => { late(state()); await new Promise((x) => setTimeout(x, 5)); });
    expect(within(section(strings['review.title'])).queryByText(strings['cs.changed'])).toBeNull();
    expect(within(section(strings['review.title'])).getByText(menu['review.appliesUnconfirmed'])).toBeInTheDocument();
  });
  it('a change settled through the menu: a later read that no longer shows it still says it changed elsewhere', async () => {
    const h = helpers();
    const r = reviews();
    r.set.mockResolvedValueOnce(err('pending', 0, 'network'));
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    // Another client turned it off after the menu's Check again saw it.
    h.state.mockResolvedValue(state({ ...AR, enabled: false, source: 'session', session: { enabled: false } }));
    const key = attemptKey({ computer: REF.computer, realm: 'global', sid: 's-1', target: TARGET.container.id });
    const a = ra.get(key)!;
    r.read.mockResolvedValueOnce(onRead());
    await act(async () => { await checkAutoReview(ra, a); await new Promise((x) => setTimeout(x, 5)); });
    await flush();
    expect(within(section(strings['review.title'])).queryByText(menu['review.appliesUnconfirmed'])).toBeNull();
    expect(within(section(strings['review.title'])).getByText(strings['cs.changed'])).toBeInTheDocument();
  });
});

describe('the revision of what was read (an agent that reports one)', () => {
  const REV = '3f2a9c01d4e5b6a7', HREV = 'a1b2c3d4e5f60718';
  it('each Save sends the revision its fresh read reported; a 412 says the settings changed elsewhere', async () => {
    const h = helpers(() => state({ ...AR, session_revision: REV }, { ...HC, session_revision: HREV }));
    const r = reviews();
    r.set.mockResolvedValueOnce(err('failed', 412, 'precondition_failed'));
    show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).toHaveBeenCalledWith('s-1', { enabled: true }, 'global', REV);
    expect(screen.getByText(menu['review.err.changed'])).toBeInTheDocument();
    await pick(strings['helpers.mode'], strings['helpers.mode.off']);
    await userEvent.click(saveIn(strings['helpers.title']));
    await flush();
    expect(h.set).toHaveBeenCalledWith('s-1', { parallel_helpers: 'off' }, 'global', HREV);
  });
  it('an agent that reports none: sent without one, as before', async () => {
    const r = reviews();
    show(helpers(), r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).toHaveBeenCalledWith('s-1', { enabled: true }, 'global', null);
  });
});

describe('a Save whose fresh read was overtaken', () => {
  it('builds on the latest read shown, never on an older answer: a limit another client set meanwhile is not overwritten', async () => {
    const h = helpers();
    const r = reviews();
    r.set.mockResolvedValueOnce(err('pending', 0, 'network'));
    show(h, r);
    await flush();
    // An automatic-review change is left unresolved.
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    // A Helpers Save starts its fresh read, which answers late with the old layer.
    let late: (v: Settled<unknown>) => void = () => {};
    h.state.mockImplementationOnce(() => new Promise((res) => { late = res; }));
    await pick(strings['helpers.mode'], strings['helpers.mode.off']);
    await userEvent.click(saveIn(strings['helpers.title']));
    await flush();
    // The review settles; the panel's read after it shows a helper limit another client set (4).
    h.state.mockResolvedValue(state({ ...AR, enabled: true, source: 'session', session: { enabled: true } }, { parallel_helpers: 'auto', max_parallel_helpers: 4, limit: 4, source: 'session', session: { max_parallel_helpers: 4 } }));
    r.read.mockResolvedValueOnce(ok({ session: { id: 's-1', realm: 'global', auto_review: { ...AR, enabled: true, source: 'session', session: { enabled: true } } } }));
    await userEvent.click(within(section(strings['review.title'])).getByRole('button', { name: /check again/i }));
    await flush();
    await act(async () => { late(state()); await new Promise((x) => setTimeout(x, 5)); });
    expect(h.set).not.toHaveBeenCalled();
    expect(within(section(strings['helpers.title'])).getByText(strings['cs.changed'])).toBeInTheDocument();
  });
});

describe('an unsettled change while the settings cannot be read', () => {
  for (const [name, answer] of [['the read fails', () => err('failed', 500, 'internal_error')], ['the chat is asleep', () => ok({ session_id: 's-1', live: false })]] as const) {
    it(`${name}: the unsettled Helpers change keeps its "may have gone through", Check again and Stop tracking`, async () => {
      const h = helpers();
      h.set.mockResolvedValueOnce(err('pending', 0, 'network'));
      const first = show(h);
      await flush();
      await pick(strings['helpers.mode'], strings['helpers.mode.off']);
      await userEvent.click(saveIn(strings['helpers.title']));
      await flush();
      first.unmount();
      h.state.mockImplementation(() => Promise.resolve(answer()));
      show(h);
      await flush();
      expect(screen.getByRole('button', { name: /check again/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /stop tracking/i })).toBeInTheDocument();
    });
  }
});

describe('another chat in the same panel', () => {
  it('a draft made for one chat is not carried to the next: the next chat shows its own settings with nothing to save', async () => {
    const h = { set: vi.fn(() => Promise.resolve(saved)), state: vi.fn((sid: string) => Promise.resolve(ok({ session_id: sid, live: true, auto_review: AR, helper_concurrency: HC }))) } as unknown as HFake;
    const r = reviews();
    const other: ConversationSource = { ...source(), ref: { ...REF, sid: 's-2' } };
    const view = render(<ChatSettings target={TARGET} session="s-1" realm="global" source={source()} helpersApi={h} reviewApi={r} reviewAttempts={ra} helpersAttempts={ha} />);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('switch')).toBeChecked();
    view.rerender(<ChatSettings target={TARGET} session="s-2" realm="global" source={other} helpersApi={h} reviewApi={r} reviewAttempts={ra} helpersAttempts={ha} />);
    await flush();
    expect(h.state).toHaveBeenLastCalledWith('s-2', 'global');
    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(isOff(saveIn(strings['review.title']))).toBe(true);
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).not.toHaveBeenCalled();
  });
});

// The panel's other tabs, another chat and closing it take the section away.
describe('left and opened again', () => {
  it('changes not saved yet are still there, in both sections, and Save sends them', async () => {
    const h = helpers();
    const r = reviews();
    const first = show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await pick(strings['helpers.mode'], strings['helpers.mode.off']);
    first.unmount();
    show(h, r);
    await flush();
    expect(screen.getByRole('switch')).toBeChecked();
    expect(isOff(saveIn(strings['helpers.title']))).toBe(false);
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).toHaveBeenCalledWith('s-1', { enabled: true }, 'global', null);
  });
  it('settings changed elsewhere meanwhile: Save compares with what the change was made on, sends nothing and says so', async () => {
    let now = AR as Record<string, unknown>;
    const h = helpers(() => state(now));
    const r = reviews();
    const first = show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    first.unmount();
    now = { ...AR, max_rounds: 4, source: 'default', session: { max_rounds: 4 } };
    show(h, r);
    await flush();
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).not.toHaveBeenCalled();
    expect(screen.getByText(strings['cs.changed'])).toBeInTheDocument();
  });
  it('a Save that went through while the section was away leaves nothing to save', async () => {
    let now = AR as Record<string, unknown>;
    let answer = () => {};
    const h = helpers(() => state(now));
    const r = reviews();
    r.set.mockImplementationOnce(() => new Promise((res) => { answer = () => res(saved); }));
    const first = show(h, r);
    await flush();
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).toHaveBeenCalledTimes(1);
    first.unmount();
    now = { ...AR, enabled: true, source: 'session', session: { enabled: true } };
    await act(async () => { answer(); });
    await flush();
    show(h, r);
    await flush();
    expect(screen.getByRole('switch')).toBeChecked();
    expect(isOff(saveIn(strings['review.title']))).toBe(true);
    // A change made now is compared with these settings, not with those before that Save.
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(r.set).toHaveBeenCalledTimes(2);
  });
});

describe('the computer moved to another routing node', () => {
  it('a Save whose fresh read is out when core rebuilds the Target (same computer) is still sent', async () => {
    const statePaths: string[] = [];
    let release: (() => void) | null = null;
    onFetch((c) => {
      const p = new URL(c.url).pathname;
      if (c.method === 'GET' && p.endsWith('/sessions/s-1/state')) {
        statePaths.push(p);
        const reply: Reply = { status: 200, body: { session_id: 's-1', live: true, auto_review: AR, helper_concurrency: HC } };
        // The second read is Save's fresh read: held until the Target has been rebuilt.
        return statePaths.length === 2 ? new Promise<Reply>((res) => { release = () => res(reply); }) : reply;
      }
      if (c.method === 'PUT' && p.endsWith('/sessions/s-1/auto-review')) return { status: 200, body: { status: 'ok' } };
      return { status: 404, body: {} };
    });
    const view = render(<ChatSettings target={TARGET} session="s-1" realm="global" source={source()} reviewAttempts={ra} helpersAttempts={ha} />);
    await flush();
    expect(statePaths).toHaveLength(1);
    await userEvent.click(screen.getByRole('switch'));
    await userEvent.click(saveIn(strings['review.title']));
    await flush();
    expect(statePaths).toHaveLength(2);
    // Core's computer rows name another node: a new Target object with the same ids.
    const moved: Target = { project: { id: TARGET.project.id }, container: { id: TARGET.container.id, server_name: 'sv2' } };
    view.rerender(<ChatSettings target={moved} session="s-1" realm="global" source={source()} reviewAttempts={ra} helpersAttempts={ha} />);
    await flush();
    // The same computer keeps its calls: no read again on the rebuild.
    expect(statePaths).toHaveLength(2);
    await act(async () => { release?.(); await new Promise((x) => setTimeout(x, 5)); });
    await flush();
    const puts = calls.filter((c) => c.method === 'PUT' && new URL(c.url).pathname.endsWith('/sessions/s-1/auto-review'));
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toEqual({ enabled: true });
  });
});
