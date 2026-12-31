// ConvMenu: Automatic review and Review now. The items follow the capability table (setAutoReview, reviewNow) and say why when
// refused. The switch reads the chat first, says what decides its review, and saves the chat's own layer with only `enabled`
// changed (the layer read again at Save, so another client's change is kept); a lost answer locks it until a read shows exactly
// that layer. Review now sends {report_only} once under a key of its own (review and fix by default); a lost answer is "may have
// gone through": no read proves it and it is never sent again, so the warned Stop tracking is the one way out; a refusal is
// said in plain words. Every read of the chat is a read of that chat in its realm; Save sends only while its press still holds.
import { boot, TARGET } from '@core/test/env';
import { can, interpolate, type Capability, type CapFacts, type ConversationSource, type ConvSnapshot } from '@kit';
// eslint-disable-next-line no-restricted-imports -- provide the computer list in the test
import { ShellDataProvider } from '@shell/context';
import type { Settled } from '@core/providers/types';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toasts = vi.hoisted(() => [] as Array<{ title: string }>);
vi.mock('@kit/states/Toast', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: { title: string }) => { toasts.push(c); return 'k'; } }));
// The model field as it is, its props kept so that a test can pick a model without the computer's list.
const field = vi.hoisted(() => ({ now: null as unknown }));
vi.mock('../agents/ReviewModel', async (orig) => {
  const real = await orig<{ ReviewModel: (p: ReviewModelProps) => ReactNode }>();
  return { ...real, ReviewModel: (p: ReviewModelProps) => { field.now = p; return real.ReviewModel(p); } };
});
import sv from '@kit/agent/SessionView.strings.en.json';
import strings from './ConvMenu.strings.en.json';
import { ConvMenu } from './ConvMenu';
import { createAutoReviewAttempts, createReviewNowAttempts, type AutoReviewAttempts, type ReviewNowAttempts } from './reviewAttempts';
import { createRenameAttempts } from './renameAttempts';
import type { agent } from '@core';
import type { ReactNode } from 'react';
import type { ReviewModelProps } from '../agents/ReviewModel';
import { isOff } from '@app/testing';

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  completedTurns: 2, prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const SNAP: ConvSnapshot = {
  facts: FACTS, title: 'Fix the cart total', gates: [],
  blocks: [{ k: 'user', key: 'u1', text: 'Round the cart total half up.', at: 1 }, { k: 'reply', key: 'r1', text: 'Done in cart.ts.', streaming: false, final: true, cost: null, at: 2 }],
  meta: { computer: 'atlas', realm: 'Personal', status: 'idle' },
};
const REF = { computer: 'atlas.1234', realm: 'global', sid: 's-1' };
const source = (facts: Partial<CapFacts> = {}): ConversationSource => {
  const snap = { ...SNAP, facts: { ...FACTS, ...facts } };
  return { kind: 'session', ref: REF, snapshot: () => snap, subscribe: () => () => {}, watch: () => {}, can: (a) => can(a, snap.facts) as Capability };
};
const ok = (body: unknown): Settled<unknown> => ({ ok: true, body });
const err = (kind: 'pending' | 'failed', status: number, code = ''): Settled<unknown> => ({ ok: false, err: { kind, code, status, retryAfter: null, details: {} } });

const EFFECTIVE = { enabled: false, reviewer_model: '', verifier_model: '', max_rounds: 2, min_severity: 'medium', verify: true, max_cost_usd: 0, max_wall_ms: 600000, source: 'default', allowed: true };
const chatRead = (auto: Record<string, unknown> | null, extra: Record<string, unknown> = {}) => ok({ session: { id: 's-1', realm: 'global', ...(auto ? { auto_review: auto } : {}), ...extra } });

const sessions = (read: () => Promise<Settled<unknown>>) => ({ read: vi.fn(read), rename: vi.fn() }) as unknown as agent.SessionApi & { read: ReturnType<typeof vi.fn> };
type ReviewFake = agent.AutoReviewApi & { set: ReturnType<typeof vi.fn>; review: ReturnType<typeof vi.fn>; tasks: ReturnType<typeof vi.fn>; read: ReturnType<typeof vi.fn> };
const reviews = (o: Partial<Record<'set' | 'review' | 'tasks', (...a: unknown[]) => Promise<Settled<unknown>>>> = {}): ReviewFake => ({
  set: vi.fn(o.set ?? (() => Promise.resolve(ok({ status: 200, body: { status: 'ok' } })))),
  review: vi.fn(o.review ?? (() => Promise.resolve(ok({ status: 202, body: { session_id: 's-1', task_id: 'task_abc' } })))),
  reports: vi.fn(() => Promise.resolve(ok({ session_id: 's-1', reports: [] }))),
  tasks: vi.fn(o.tasks ?? (() => Promise.resolve(ok({ items: [] })))),
  read: vi.fn(() => Promise.resolve(chatRead(EFFECTIVE))),
}) as unknown as ReviewFake;

let sw: AutoReviewAttempts, rn: ReviewNowAttempts;
beforeEach(() => { boot(); sw = createAutoReviewAttempts(); rn = createReviewNowAttempts(); toasts.length = 0; });
afterEach(() => cleanup());

const openMenu = async () => { await userEvent.click(await screen.findByRole('button', { name: strings['menu.label'] })); };
const item = (name: string) => screen.findByRole('menuitem', { name: new RegExp(name.replace('…', '')) });
const menuText = () => screen.getByRole('menu').textContent ?? '';
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
// The review's reads of the chat are the test's chat reads (`api.read`), so each test drives them in one place.
function menu(src: ConversationSource, api: agent.SessionApi, r: agent.AutoReviewApi) {
  (r as ReviewFake).read = (api as unknown as { read: ReviewFake['read'] }).read;
  return render(<ConvMenu attempts={createRenameAttempts()} source={src} target={TARGET} api={api} reviewApi={r} autoReviewAttempts={sw} reviewNowAttempts={rn} />, {
    wrapper: ({ children }) => <ShellDataProvider value={{ realms: [], realmId: 'global', computers: [{ id: TARGET.container.id, name: 'atlas' }] }}>{children}</ShellDataProvider>,
  });
}
const openAuto = async () => { await openMenu(); await userEvent.click(await item(strings['menu.autoReview'])); return screen.findByRole('alertdialog'); };
const openReview = async () => { await openMenu(); await userEvent.click(await item(strings['menu.reviewNow'])); return screen.findByRole('alertdialog'); };
const save = (d: HTMLElement) => within(d).getByRole('button', { name: strings['autoReview.save'] });
const go = (d: HTMLElement) => within(d).getByRole('button', { name: strings['reviewNow.go'] });

describe('the menu items follow the capability table', () => {
  it('an idle chat with a finished turn offers both', async () => {
    menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), reviews());
    await openMenu();
    expect(await item(strings['menu.autoReview'])).not.toHaveAttribute('aria-disabled', 'true');
    expect(await item(strings['menu.reviewNow'])).not.toHaveAttribute('aria-disabled', 'true');
  });
  it('while a turn runs the setting still changes, Review now waits and says why', async () => {
    menu(source({ state: 'running', turn: true }), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), reviews());
    await openMenu();
    expect(await item(strings['menu.autoReview'])).not.toHaveAttribute('aria-disabled', 'true');
    expect(await item(strings['menu.reviewNow'])).toHaveAttribute('aria-disabled', 'true');
    expect(menuText()).toContain(sv['sv.why.turn_in_flight']);
  });
  it('a closed chat offers neither', async () => {
    menu(source({ state: 'closed' }), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), reviews());
    await openMenu();
    expect(await item(strings['menu.autoReview'])).toHaveAttribute('aria-disabled', 'true');
    expect(await item(strings['menu.reviewNow'])).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('Automatic review: the switch', () => {
  it('reads the chat and says what decides its review now', async () => {
    menu(source(), sessions(() => Promise.resolve(chatRead({ ...EFFECTIVE, enabled: true, source: 'agent' }))), reviews());
    const d = await openAuto();
    await flush();
    expect(within(d).getByText(strings['autoReview.src.agent.on'])).toBeInTheDocument();
    expect(within(d).getByRole('switch')).toBeChecked();
    expect(isOff(save(d))).toBe(true); // nothing changed yet
  });
  it("saves the chat's own layer with only enabled changed, once; 200 ok closes it", async () => {
    const r = reviews();
    menu(source(), sessions(() => Promise.resolve(chatRead({ ...EFFECTIVE, max_rounds: 3, reviewer_model: 'openai/gpt-5', source: 'default', session: { max_rounds: 3, reviewer_model: 'openai/gpt-5' } }))), r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    await userEvent.click(save(d));
    await flush();
    expect(r.set).toHaveBeenCalledTimes(1);
    expect(r.set).toHaveBeenCalledWith('s-1', { max_rounds: 3, reviewer_model: 'openai/gpt-5', enabled: true }, 'global', null);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
  it('opened to review with another model, its Save leads on to Review now once one was chosen; opened as the setting, it only closes', async () => {
    const chat = () => sessions(() => Promise.resolve(chatRead(EFFECTIVE)));
    const asked = (what: 'otherReviewer' | 'autoReview', n: number) => {
      const r = reviews(), api = chat();
      (r as ReviewFake).read = (api as unknown as { read: ReviewFake['read'] }).read;
      render(<ConvMenu ask={{ what, n }} attempts={createRenameAttempts()} source={source()} target={TARGET} api={api} reviewApi={r} autoReviewAttempts={createAutoReviewAttempts()} reviewNowAttempts={rn} />, {
        wrapper: ({ children }) => <ShellDataProvider value={{ realms: [], realmId: 'global', computers: [{ id: TARGET.container.id, name: 'atlas' }] }}>{children}</ShellDataProvider>,
      });
      return r;
    };
    const saveIt = async (what: 'model' | 'switch') => {
      const d = await screen.findByRole('alertdialog');
      await flush();
      if (what === 'switch') await userEvent.click(within(d).getByRole('switch'));
      else act(() => { (field.now as ReviewModelProps).onPick('reviewer_model', 'openai/gpt-5', false); });
      await userEvent.click(save(d));
      await flush();
    };
    const r = asked('otherReviewer', 1);
    await saveIt('model');
    expect(r.set).toHaveBeenCalledExactlyOnceWith('s-1', { reviewer_model: 'openai/gpt-5' }, 'global', null);
    await waitFor(() => expect(screen.getByRole('alertdialog', { name: strings['reviewNow.title'] })).toBeInTheDocument());
    // Nothing is reviewed before the person says so there.
    expect(r.review).not.toHaveBeenCalled();
    cleanup();
    // Only the switch was saved: the same model would review again, so nothing opens by itself.
    const same = asked('otherReviewer', 2);
    await saveIt('switch');
    expect(same.set).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    cleanup();
    asked('autoReview', 3);
    await saveIt('model');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
  it("Save reads the chat again: a member another client set while the dialog was open is kept", async () => {
    const r = reviews();
    const api = sessions(() => Promise.resolve(chatRead({ ...EFFECTIVE, source: 'default', session: { max_rounds: 3 } })));
    api.read.mockResolvedValueOnce(chatRead({ ...EFFECTIVE, max_rounds: 2, source: 'default', session: { max_rounds: 2 } }));
    menu(source(), api, r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    api.read.mockResolvedValueOnce(chatRead({ ...EFFECTIVE, max_rounds: 4, reviewer_model: 'openai/gpt-5', source: 'default', session: { max_rounds: 4, reviewer_model: 'openai/gpt-5' } }));
    await userEvent.click(save(d));
    await flush();
    expect(api.read).toHaveBeenCalledTimes(2);
    expect(r.set).toHaveBeenCalledWith('s-1', { max_rounds: 4, reviewer_model: 'openai/gpt-5', enabled: true }, 'global', null);
  });
  it('a read at Save it cannot use sends nothing and offers Try again', async () => {
    const r = reviews();
    const api = sessions(() => Promise.resolve(chatRead(EFFECTIVE)));
    menu(source(), api, r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    api.read.mockResolvedValueOnce(err('failed', 500, 'internal_error'));
    await userEvent.click(save(d));
    await flush();
    expect(r.set).not.toHaveBeenCalled();
    expect(within(d).getByText(strings['autoReview.readFailed'])).toBeInTheDocument();
  });
  it('a 200 that is not the documented saved answer is "may have gone through", not saved', async () => {
    const r = reviews({ set: () => Promise.resolve(ok({ status: 200, body: { status: 'ok', session_id: 's-other' } })) });
    menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    await userEvent.click(save(d));
    await flush();
    expect(within(d).getByRole('button', { name: /check again/i })).toBeInTheDocument();
  });
  it('Save sends nothing once the press no longer holds: the chat changed while its fresh read was out', async () => {
    const r = reviews();
    let answer: (v: Settled<unknown>) => void = () => {};
    const api = sessions(() => Promise.resolve(chatRead(EFFECTIVE)));
    const view = menu(source(), api, r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    api.read.mockImplementationOnce(() => new Promise((res) => { answer = res; }));
    await userEvent.click(save(d));
    const other = { ...source(), ref: { ...REF, sid: 's-2' } } as ConversationSource;
    view.rerender(<ConvMenu attempts={createRenameAttempts()} source={other} target={TARGET} api={api} reviewApi={r} autoReviewAttempts={sw} reviewNowAttempts={rn} />);
    await act(async () => { answer(chatRead(EFFECTIVE)); await new Promise((x) => setTimeout(x, 5)); });
    expect(r.set).not.toHaveBeenCalled();
  });
  it('a read of another realm is no read: Try again, nothing to save', async () => {
    const r = reviews();
    menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE, { realm: '0123456789abcdef01234567' }))), r);
    const d = await openAuto();
    await flush();
    expect(within(d).getByText(strings['autoReview.readFailed'])).toBeInTheDocument();
    expect(isOff(save(d))).toBe(true);
  });
  it('this computer turned review off while the dialog was open: Save shows it and sends nothing', async () => {
    const r = reviews();
    const api = sessions(() => Promise.resolve(chatRead(EFFECTIVE)));
    menu(source(), api, r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    api.read.mockResolvedValueOnce(chatRead({ ...EFFECTIVE, source: 'settings', allowed: false }));
    await userEvent.click(save(d));
    await flush();
    expect(r.set).not.toHaveBeenCalled();
    expect(within(d).getByText(interpolate(strings['autoReview.src.settings'], { computer: 'atlas' }))).toBeInTheDocument();
    expect(within(d).getByRole('switch')).not.toBeChecked();
  });
  it("while this computer turns review off, the switch still clears the chat's own On", async () => {
    const r = reviews();
    const off = { ...EFFECTIVE, source: 'settings', allowed: false, session: { enabled: true, max_rounds: 3 }, max_rounds: 3 };
    menu(source(), sessions(() => Promise.resolve(chatRead(off))), r);
    const d = await openAuto();
    await flush();
    expect(within(d).getByText(interpolate(strings['autoReview.src.settings.chatOn'], { computer: 'atlas' }))).toBeInTheDocument();
    expect(within(d).getByRole('switch')).toBeChecked();
    await userEvent.click(within(d).getByRole('switch'));
    await userEvent.click(save(d));
    await flush();
    expect(r.set).toHaveBeenCalledWith('s-1', { enabled: false, max_rounds: 3 }, 'global', null);
  });
  it('after Check again settles a lost save, the switch starts from what the chat holds now, and changing it again can be saved', async () => {
    const r = reviews({ set: () => Promise.resolve(err('pending', 503, 'admission_unconfirmed')) });
    const api = sessions(() => Promise.resolve(chatRead(EFFECTIVE)));
    menu(source(), api, r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    await userEvent.click(save(d));
    await flush();
    const on = chatRead({ ...EFFECTIVE, enabled: true, source: 'session', session: { enabled: true } });
    api.read.mockResolvedValueOnce(on).mockResolvedValueOnce(on);
    await userEvent.click(within(d).getByRole('button', { name: /check again/i }));
    await flush();
    await flush();
    expect(within(d).getByText(strings['review.appliesUnconfirmed'])).toBeInTheDocument();
    expect(within(d).getByRole('switch')).toBeChecked();
    await userEvent.click(within(d).getByRole('switch'));
    expect(isOff(save(d))).toBe(false);
    // Changing it again clears the earlier outcome: the line says what Save will do.
    expect(within(d).queryByText(strings['review.appliesUnconfirmed'])).toBeNull();
    expect(within(d).getByText(strings['autoReview.will.off'])).toBeInTheDocument();
  });
  it('"applies now" is said only while the latest read still shows the change', async () => {
    const r = reviews({ set: () => Promise.resolve(err('pending', 503, 'admission_unconfirmed')) });
    const api = sessions(() => Promise.resolve(chatRead(EFFECTIVE)));
    menu(source(), api, r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    await userEvent.click(save(d));
    await flush();
    // Check again sees it; another client turns it off before the dialog reads the chat again.
    api.read.mockResolvedValueOnce(chatRead({ ...EFFECTIVE, enabled: true, source: 'session', session: { enabled: true } }))
      .mockResolvedValueOnce(chatRead({ ...EFFECTIVE, enabled: false, source: 'session', session: { enabled: false } }));
    await userEvent.click(within(d).getByRole('button', { name: /check again/i }));
    await flush();
    await flush();
    expect(within(d).queryByText(strings['review.appliesUnconfirmed'])).toBeNull();
    expect(within(d).getByText(strings['autoReview.src.session.off'])).toBeInTheDocument();
  });
  it('Save sends the revision its fresh read reported (If-Match); a 412 says the settings changed elsewhere', async () => {
    const REV = '3f2a9c01d4e5b6a7';
    const r = reviews({ set: () => Promise.resolve(err('failed', 412, 'precondition_failed')) });
    menu(source(), sessions(() => Promise.resolve(chatRead({ ...EFFECTIVE, session_revision: REV }))), r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    await userEvent.click(save(d));
    await flush();
    expect(r.set).toHaveBeenCalledWith('s-1', { enabled: true }, 'global', REV);
    expect(within(d).getByText(strings['review.err.changed'])).toBeInTheDocument();
  });
  it('a computer that turns review off: the switch is off and locked, and says so', async () => {
    menu(source(), sessions(() => Promise.resolve(chatRead({ ...EFFECTIVE, source: 'settings', allowed: false }))), reviews());
    const d = await openAuto();
    await flush();
    expect(within(d).getByText(interpolate(strings['autoReview.src.settings'], { computer: 'atlas' }))).toBeInTheDocument();
    expect(isOff(within(d).getByRole('switch'))).toBe(true);
  });
  it('an enabled review that will not run says why in plain words', async () => {
    menu(source(), sessions(() => Promise.resolve(chatRead({ ...EFFECTIVE, enabled: true, source: 'session', session: { enabled: true }, refusal: 'auto_review_refused_freehand', refusal_reason: 'x' }))), reviews());
    const d = await openAuto();
    await flush();
    expect(within(d).getByText(strings['review.err.freehand'])).toBeInTheDocument();
  });
  it('a read it cannot trust offers Try again and no save', async () => {
    const api = sessions(() => Promise.resolve(chatRead({ ...EFFECTIVE, source: 'box' })));
    menu(source(), api, reviews());
    const d = await openAuto();
    await flush();
    expect(within(d).getByText(strings['autoReview.readFailed'])).toBeInTheDocument();
    expect(isOff(save(d))).toBe(true);
    await userEvent.click(within(d).getByRole('button', { name: strings['autoReview.retry'] }));
    await flush();
    expect(api.read).toHaveBeenCalledTimes(2);
  });
  it('a refusal stays in the dialog in plain words; nothing is resent', async () => {
    const r = reviews({ set: () => Promise.resolve(err('failed', 409, 'auto_review_disabled')) });
    menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
    const d = await openAuto();
    await flush();
    await userEvent.click(within(d).getByRole('switch'));
    await userEvent.click(save(d));
    await flush();
    expect(within(d).getByText(strings['review.err.disabled'])).toBeInTheDocument();
    expect(r.set).toHaveBeenCalledTimes(1);
  });
  describe('a lost answer', () => {
    it('locks the switch: only Check again, which closes it only when the chat holds exactly the layer sent', async () => {
      const r = reviews({ set: () => Promise.resolve(err('pending', 503, 'admission_unconfirmed')) });
      const api = sessions(() => Promise.resolve(chatRead(EFFECTIVE)));
      menu(source(), api, r);
      const d = await openAuto();
      await flush();
      await userEvent.click(within(d).getByRole('switch'));
      await userEvent.click(save(d));
      await flush();
      expect(isOff(save(d))).toBe(true);
      expect(isOff(within(d).getByRole('switch'))).toBe(true);
      // A read that still shows the old setting proves nothing: it stays.
      api.read.mockResolvedValueOnce(chatRead(EFFECTIVE));
      await userEvent.click(within(d).getByRole('button', { name: /check again/i }));
      await flush();
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
      // Nor does a 404 (also a realm or login this caller cannot see now): it stays unknown, not "gone".
      api.read.mockResolvedValueOnce(err('failed', 404, 'not_found'));
      await userEvent.click(within(d).getByRole('button', { name: /check again/i }));
      await flush();
      expect(within(d).getByRole('button', { name: /check again/i })).toBeInTheDocument();
      expect(within(d).queryByText(strings['review.err.gone'])).toBeNull();
      // A read that shows the layer sent proves it applies now, not that its save was confirmed: the dialog says so and stays
      // (the dialog's own read of the chat, just after, still shows it).
      api.read.mockResolvedValue(chatRead({ ...EFFECTIVE, enabled: true, source: 'session', session: { enabled: true } }));
      await userEvent.click(within(d).getByRole('button', { name: /check again/i }));
      await flush();
      expect(within(d).getByText(strings['review.appliesUnconfirmed'])).toBeInTheDocument();
      expect(within(d).queryByRole('button', { name: /check again/i })).toBeNull();
      expect(r.set).toHaveBeenCalledTimes(1);
    });
    it('reopening the dialog restores it locked; Stop tracking (warned) ends only the record and sends nothing', async () => {
      const r = reviews({ set: () => Promise.resolve(err('pending', 0, 'network')) });
      menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
      let d = await openAuto();
      await flush();
      await userEvent.click(within(d).getByRole('switch'));
      await userEvent.click(save(d));
      await flush();
      await userEvent.click(within(d).getByRole('button', { name: /cancel/i }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      d = await openAuto();
      await flush();
      expect(within(d).getByRole('button', { name: /check again/i })).toBeInTheDocument();
      expect(within(d).getByText(strings['autoReview.dismissWarn'])).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: strings['autoReview.dismiss'] }));
      await flush();
      expect(within(d).queryByRole('button', { name: /check again/i })).toBeNull();
      expect(r.set).toHaveBeenCalledTimes(1);
    });
  });
});

describe('Review now', () => {
  it('review and fix by default: {report_only:false} under a fresh key, sent once; started says so and closes', async () => {
    const r = reviews();
    menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
    const d = await openReview();
    await userEvent.click(go(d));
    await flush();
    expect(r.review).toHaveBeenCalledTimes(1);
    const [sid, reportOnly, key, realm] = r.review.mock.calls[0] as [string, boolean, string, string];
    expect([sid, reportOnly, realm]).toEqual(['s-1', false, 'global']);
    expect(key).toMatch(/^hub-/);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(toasts.map((x) => x.title)).toEqual([strings['reviewNow.startedFix']]);
  });
  it('Report only sends report_only true', async () => {
    const r = reviews();
    menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
    const d = await openReview();
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['reviewNow.report']) }));
    await userEvent.click(go(d));
    await flush();
    expect(r.review.mock.calls[0]?.[1]).toBe(true);
    expect(toasts.map((x) => x.title)).toEqual([strings['reviewNow.startedReport']]);
  });
  it('a second press mints a new key (a refused first, then another try)', async () => {
    let n = 0;
    const r = reviews({ review: () => Promise.resolve(++n === 1 ? err('failed', 409, 'auto_review_busy') : ok({ status: 202, body: { session_id: 's-1', task_id: 'task_b' } })) });
    menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
    const d = await openReview();
    await userEvent.click(go(d));
    await flush();
    expect(within(d).getByText(strings['review.err.busy'])).toBeInTheDocument();
    await userEvent.click(go(d));
    await flush();
    expect(r.review).toHaveBeenCalledTimes(2);
    expect(r.review.mock.calls[0]?.[2]).not.toBe(r.review.mock.calls[1]?.[2]);
  });
  it.each([
    ['auto_review_nothing_to_review', 409, 'review.err.nothing'],
    ['auto_review_failed', 503, 'review.err.failed'],
    ['auto_review_refused_reviewer', 422, 'review.err.reviewer'],
    ['not_found', 404, 'review.err.gone'],
  ] as const)('%s is said in plain words', async (code, status, words) => {
    menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), reviews({ review: () => Promise.resolve(err('failed', status, code)) }));
    const d = await openReview();
    await userEvent.click(go(d));
    await flush();
    expect(within(d).getByText(strings[words])).toBeInTheDocument();
  });
  describe('a lost answer', () => {
    it('"may have gone through": no Check again and no resend, only the warned Stop tracking', async () => {
      const r = reviews({ review: () => Promise.resolve(err('pending', 503, 'admission_unconfirmed')) });
      menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
      const d = await openReview();
      await userEvent.click(go(d));
      await flush();
      expect(isOff(go(d))).toBe(true);
      expect(d.querySelector('[data-outcome="pending"]')).not.toBeNull();
      expect(within(d).queryByRole('button', { name: /check again/i })).toBeNull();
      expect(within(d).queryByRole('button', { name: /send again/i })).toBeNull();
      expect(within(d).getByRole('button', { name: strings['reviewNow.dismiss'] })).toBeInTheDocument();
      expect(r.review).toHaveBeenCalledTimes(1);
      expect(r.tasks).not.toHaveBeenCalled();
    });
    it('Stop tracking (warned) ends it and sends nothing; the next press is a new key', async () => {
      const r = reviews({ review: () => Promise.resolve(err('pending', 0, 'network')) });
      menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
      const d = await openReview();
      await userEvent.click(go(d));
      await flush();
      expect(within(d).getByText(strings['reviewNow.dismissWarn'])).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: strings['reviewNow.dismiss'] }));
      await flush();
      expect(isOff(go(d))).toBe(false);
      expect(r.review).toHaveBeenCalledTimes(1);
    });
  });
});

describe('Review now: the "started" words name this chat only while it is the one shown', () => {
  it('an answer that lands after the chat menu left the screen shows no toast', async () => {
    let answer: (v: Settled<unknown>) => void = () => {};
    const r = reviews({ review: () => new Promise((res) => { answer = res; }) });
    const view = menu(source(), sessions(() => Promise.resolve(chatRead(EFFECTIVE))), r);
    const d = await openReview();
    await userEvent.click(go(d));
    await flush();
    view.unmount();
    await act(async () => { answer(ok({ status: 202, body: { session_id: 's-1', task_id: 'task_a' } })); await new Promise((x) => setTimeout(x, 5)); });
    expect(toasts).toEqual([]);
  });
});
