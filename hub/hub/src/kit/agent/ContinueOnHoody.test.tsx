// Vitest: Continue on Hoody as a menu item and as the offer under a turn that met its model's limit. It never runs by itself, it is a
// target of its own beside Fork this chat, and the offer stands only under the newest such line.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toasts = vi.hoisted(() => [] as Array<{ title: string; body?: string; tone?: string; id?: string }>);
vi.mock('../states/Toast', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: (typeof toasts)[number]) => { toasts.push(c); return 'k'; } }));
import { can, type CapFacts } from './capability';
import { ContinueOnHoody, continueOnHoodyItems, forkWholeItems, type ForkHost, type TurnItems } from './ForkMenu';
import type { RateLimitReading } from './rateLimit';
import { SessionView } from './SessionView';
import { limitKeyOf, type ConvBlock, type ConvSnapshot, type ConversationSource, type ForkOutcome, type ForkRowView } from './source';
import strings from './ForkMenu.strings.en.json';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' }, completedTurns: 3,
};
function hosted(o: { f?: Partial<CapFacts>; go?: () => Promise<ForkOutcome>; rows?: readonly ForkRowView[]; without?: boolean } = {}) {
  const fork = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 'plain' }));
  const go = vi.fn(o.go ?? (async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 'new' })));
  const check = vi.fn(async (): Promise<ForkOutcome> => ({ k: 'opened', sid: 'new' }));
  const open = vi.fn(() => true);
  const host: ForkHost = {
    source: () => ({ can: (a) => can(a, { ...facts, ...o.f }), fork, ...(o.without ? {} : { continueOnHoody: go }), checkFork: check, forks: () => o.rows ?? [] }), open,
  };
  return { host, fork, go, check, open };
}
const user = (key: string): ConvBlock => ({ k: 'user', key, text: 'Go on', at: 1000 });
const limit = (key: string): ConvBlock => ({ k: 'line', key, text: 'The model is busy or at its limit.', tone: 'bad', limit: true });
const view = (blocks: ConvBlock[], use: () => TurnItems, reading: RateLimitReading | null = null) => {
  const s: ConvSnapshot = { facts, title: 'Fix it', blocks, gates: [], meta: { computer: 'atlas', realm: 'Work', status: 'idle' } };
  const source: ConversationSource = { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {}, can: () => ({ ok: false, reason: 'read_only' }) };
  return render(<SessionView source={source} size="l" limitOffer={<ContinueOnHoody use={use} reading={reading} />} />);
};
const button = () => screen.queryByRole('button', { name: strings['tm.hoody'] });
const reading = (status: string): RateLimitReading => ({
  status, usingOverage: false, overageStatus: '', rev: 1, epoch: 1,
  windows: [{ name: 'five_hour', utilization: 1, hasUtilization: true, resetsAt: Math.floor(Date.now() / 1000) + 600, limiting: true }],
});

beforeEach(() => { toasts.length = 0; vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('the offer under a limit', () => {
  it('stands under the newest limit line, says this chat stays, does nothing by itself, and one press continues and opens the new chat', async () => {
    const h = hosted();
    view([user('u1'), limit('l1'), user('u2'), limit('l2')], continueOnHoodyItems(h.host));
    expect(screen.getAllByText(strings['tm.hoodyDesc'])).toHaveLength(1);
    expect(h.go).not.toHaveBeenCalled();
    await userEvent.click(button()!);
    await waitFor(() => expect(h.open).toHaveBeenCalledWith('new'));
    expect(h.go).toHaveBeenCalledTimes(1);
    expect(h.fork).not.toHaveBeenCalled();
  });
  it('a used-up plan is told from a busy minute, and both offer it', () => {
    view([user('u1'), limit('l1')], continueOnHoodyItems(hosted().host), reading('rejected'));
    // Until when, where the reading names it; without a time it says "for now".
    const [before, after] = strings['tm.hoodyUsedUntil'].split('{{time}}') as [string, string];
    expect(screen.getByText((x) => x.startsWith(before) && x.endsWith(after) && /\b\d{1,2}:\d\d\b/.test(x))).toBeTruthy();
    expect(button()).toBeTruthy();
    cleanup();
    const timeless = reading('rejected');
    view([user('u1'), limit('l1')], continueOnHoodyItems(hosted().host), { ...timeless, windows: timeless.windows.map((w) => ({ ...w, resetsAt: 0 })) });
    expect(screen.getByText(strings['tm.hoodyUsed'])).toBeTruthy();
    cleanup();
    view([user('u1'), limit('l1')], continueOnHoodyItems(hosted().host), reading('allowed'));
    expect(screen.getByText(strings['tm.hoodyDesc'])).toBeTruthy();
    expect(button()).toBeTruthy();
  });
  it('goes once a message was sent after the limit, and is absent for a source that cannot', () => {
    expect(limitKeyOf([user('u1'), limit('l1'), user('u2')])).toBeNull();
    expect(limitKeyOf([user('u1'), limit('l1')])).toBe('l1');
    view([user('u1'), limit('l1'), user('u2')], continueOnHoodyItems(hosted().host));
    expect(button()).toBeNull();
    cleanup();
    view([user('u1'), limit('l1')], continueOnHoodyItems(hosted({ without: true }).host));
    expect(button()).toBeNull();
  });
  it('while it cannot be done the button is off, and a press does nothing', async () => {
    const h = hosted({ f: { reach: 'unreachable' } });
    view([user('u1'), limit('l1')], continueOnHoodyItems(h.host));
    expect(button()!.getAttribute('aria-disabled') ?? String((button() as HTMLButtonElement).disabled)).toBe('true');
    fireEvent.click(button()!);
    await new Promise((r) => setTimeout(r, 0));
    expect(h.go).not.toHaveBeenCalled();
    expect(toasts).toEqual([]);
  });
  it('a refusal says why and opens nothing', async () => {
    const h = hosted({ go: async () => ({ k: 'refused', words: 'The agent needs an update.', reason: 'refused' }) });
    view([user('u1'), limit('l1')], continueOnHoodyItems(h.host));
    await userEvent.click(button()!);
    await waitFor(() => expect(toasts).toMatchObject([{ title: strings['tm.wholeRefused'], body: 'The agent needs an update.' }]));
    expect(h.open).not.toHaveBeenCalled();
  });
});

describe('beside Fork this chat', () => {
  function Both({ host }: { host: ForkHost }) {
    const [a, b] = [forkWholeItems(host), continueOnHoodyItems(host)];
    return <Items use={() => ({ items: [...a().items, ...b().items] })} />;
  }
  function Items({ use }: { use: () => TurnItems }) {
    const useAll = use;
    return <>{useAll().items.map((x) => <button key={x.id} type="button" data-id={x.id} aria-disabled={x.isDisabled} onClick={() => { void x.onAction?.(); }}>{x.label}</button>)}</>;
  }
  const ids = () => screen.getAllByRole('button').map((b) => b.getAttribute('data-id'));
  const row = (o: Partial<ForkRowView> = {}): ForkRowView => ({ k1: 'hx-1', parent: 's', turn: null, bad: false, hidden: false, mine: false, ...o });

  it('an unconfirmed one turns only its own item into Check, and a Check never makes a second chat', async () => {
    const h = hosted({ rows: [row({ hoody: true })] });
    render(<Both host={h.host} />);
    expect(ids()).toEqual(['fork-whole', 'fork-hoody-check']);
    await act(async () => { screen.getAllByRole('button')[1]!.click(); });
    expect(h.check).toHaveBeenCalledWith('hx-1');
    expect(h.go).not.toHaveBeenCalled();
    cleanup();
    render(<Both host={hosted({ rows: [row()] }).host} />);
    expect(ids()).toEqual(['fork-whole-check', 'fork-hoody']);
  });
});
