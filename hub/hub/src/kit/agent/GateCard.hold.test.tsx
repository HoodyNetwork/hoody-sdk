// Vitest: the cards as the conversation draws them. Several cards at once (two helpers and the main agent): each press names its own
// card. A Strict chat whose approvals this page does not hold: the card says who has them, Take over asks for them, and the choices
// come back with the approvals; a refusal for another reason keeps its own words and has no Take over.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { can, cardFacts, type CapFacts } from './capability';
import { SessionView } from './SessionView';
import type { ApproverPhase } from './approver-types';
import type { ActiveSource, ConvSnapshot, GateEntry } from './source';
import approver from './Approver.strings.en.json';
import strings from './Conversation.strings.en.json';
import why from './SessionView.strings.en.json';
import { withGateArm } from './gateArm';

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'confirm', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const gate = (id: string, o: Partial<GateEntry> = {}): GateEntry => ({
  key: id, ref: { id, generation: 1 }, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: `run ${id}` } }, helper: false, addressing: false, held: null, decision: null, ...o,
});

/** A live chat with `gates`; `phase`: how the page stands with a Strict chat's approvals (absent: an ordinary chat). */
function chat(gates: GateEntry[], phase?: ApproverPhase) {
  const subs = new Set<() => void>(), decided: [string, string][] = [];
  let now = phase, takes = 0;
  const build = (): ConvSnapshot => ({
    facts: { ...FACTS, ...(now ? { approval: 'always' as const, prereq: { ...FACTS.prereq, approver: now === 'held' ? 'held' as const : now === 'elsewhere' ? 'elsewhere' as const : 'missing' as const } } : {}) },
    title: 'Fix it', blocks: [{ k: 'user', key: 'u1', text: 'Fix it', at: 1 }], gates, meta: { computer: 'atlas', realm: 'Work', status: 'needs' },
  });
  let snap = build();
  const source = {
    kind: 'session', mode: 'active', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => snap, watch: () => {},
    subscribe: (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; },
    can: (a, g) => { const c = g && snap.gates.find((x) => x.ref.id === g.id); return can(a, c ? cardFacts(snap.facts, c) : snap.facts); },
    send: () => Promise.resolve({ k: 'done' as const }),
    decide: (g, d) => { decided.push([g.id, d.choice]); return Promise.resolve({ k: 'done' as const }); },
    canDismiss: () => false,
    ...(now ? { approvals: { phase: () => now!, take: () => { takes += 1; return Promise.resolve(now === 'held'); } } } : {}),
  } as Partial<ActiveSource> as ActiveSource;
  return { source, decided, takes: () => takes, set: (p: ApproverPhase) => act(() => { now = p; snap = build(); subs.forEach((f) => f()); }) };
}
const cardOf = (id: string) => document.querySelector<HTMLElement>(`[data-gate-key="${id}:${id}:1"]`)!;
const once = new RegExp(`^${strings['agent.allowOnce']}`);

let restore = () => {};
beforeEach(() => { restore = withGateArm(0); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); restore(); vi.unstubAllGlobals(); });

describe('several cards at once', () => {
  it('each press names its own card', async () => {
    const c = chat([gate('main'), gate('h1', { helper: true, helperName: 'reviewer' }), gate('h2', { helper: true })]);
    render(<SessionView source={c.source} size="l" typing />);
    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(within(cardOf('h1')).getByText('Asked by a helper: reviewer')).toBeTruthy();
    expect(within(cardOf('h2')).getByText('Asked by a helper.')).toBeTruthy();
    expect(within(cardOf('main')).queryByText(/Asked by a helper/)).toBeNull();
    fireEvent.click(within(cardOf('h2')).getByRole('button', { name: once }));
    fireEvent.click(within(cardOf('main')).getByRole('button', { name: once }));
    fireEvent.click(within(cardOf('h1')).getByRole('button', { name: /^Deny/ }));
    expect(c.decided).toEqual([['h2', 'once'], ['main', 'once'], ['h1', 'deny']]);
  });
  it('a card nobody can answer from here says so, and the one beside it is still answered', async () => {
    const c = chat([gate('view', { gate: { ...gate('view').gate, blocked: 'policy' } }), gate('h1', { helper: true })]);
    render(<SessionView source={c.source} size="l" typing />);
    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(within(cardOf('view')).getByText(strings['agent.onlyStarterNoStop'])).toBeTruthy();
    expect(within(cardOf('view')).queryByRole('button', { name: once })).toBeNull();
    fireEvent.click(within(cardOf('h1')).getByRole('button', { name: once }));
    expect(c.decided).toEqual([['h1', 'once']]);
  });
});

describe('a chat that asks every time (Strict)', () => {
  it('held elsewhere: says so and offers Take over; still held says that; the choices come with the approvals', async () => {
    const c = chat([gate('a')], 'elsewhere');
    render(<SessionView source={c.source} size="l" typing />);
    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(screen.getByText(approver['approver.elsewhere'])).toBeTruthy();
    fireEvent.click(within(cardOf('a')).getByRole('button', { name: once }));
    expect(c.decided).toEqual([]);
    const take = screen.getByRole('button', { name: approver['approver.takeOver'] });
    take.focus();
    await act(async () => { fireEvent.click(take); });
    expect(c.takes()).toBe(1);
    expect(screen.getByText(approver['approver.stillHeld'])).toBeTruthy();
    c.set('held');
    expect(screen.queryByRole('button', { name: approver['approver.takeOver'] })).toBeNull();
    expect(document.activeElement?.closest('button'), 'the keyboard is on the card, on no choice').toBeNull();
    fireEvent.click(within(cardOf('a')).getByRole('button', { name: once }));
    expect(c.decided).toEqual([['a', 'once']]);
    c.set('elsewhere');
    expect(screen.getByText(approver['approver.elsewhere']), 'held in between: "still held" is over').toBeTruthy();
  });
  it('while Take over is on its way the card says so', async () => {
    const c = chat([gate('a')], 'expired');
    let answer: (held: boolean) => void = () => undefined;
    Object.assign(c.source.approvals!, { take: () => new Promise<boolean>((r) => { answer = r; }) });
    render(<SessionView source={c.source} size="l" typing />);
    await act(() => new Promise((r) => setTimeout(r, 40)));
    fireEvent.click(screen.getByRole('button', { name: approver['approver.takeOver'] }));
    c.set('acquiring');
    expect(screen.getByText(approver['approver.taking'])).toBeTruthy();
    expect(screen.queryByText(approver['approver.required'])).toBeNull();
    c.set('elsewhere');
    await act(async () => { answer(false); });
    expect(screen.getByText(approver['approver.stillHeld'])).toBeTruthy();
  });
  it('a second press at the place of Take over allows nothing: the choices have to stand still first', async () => {
    let now = 10_000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(20, 300, 200, 44));
    try {
      const c = chat([gate('a')], 'elsewhere');
      render(<SessionView source={c.source} size="l" typing />);
      await act(() => new Promise((r) => setTimeout(r, 40)));
      now += 5_000;
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: approver['approver.takeOver'] })); });
      c.set('held');
      await act(() => new Promise((r) => setTimeout(r, 40)));
      const press = () => {
        const b = within(cardOf('a')).getByRole('button', { name: once });
        fireEvent.pointerDown(b, { pointerType: 'mouse', button: 0, width: 1, height: 1 });
        fireEvent.click(b);
      };
      now += 200;
      press();
      expect(c.decided).toEqual([]);
      now += 600;
      press();
      expect(c.decided).toEqual([['a', 'once']]);
    } finally { vi.restoreAllMocks(); }
  });
  it('while the page is getting them there is nothing to press; run out, Take over is there', async () => {
    const c = chat([gate('a')], 'acquiring');
    render(<SessionView source={c.source} size="l" typing />);
    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(screen.getByText(approver['approver.taking'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: approver['approver.takeOver'] })).toBeNull();
    c.set('expired');
    expect(screen.getByText(approver['approver.expired'])).toBeTruthy();
    expect(screen.getByRole('button', { name: approver['approver.takeOver'] })).toBeTruthy();
  });
  it('a request only the program that started the chat can answer has no Take over, and speaks of stopping only where a Stop is', async () => {
    const c = chat([gate('view', { gate: { ...gate('view').gate, blocked: 'policy' } })], 'elsewhere');
    const r1 = render(<SessionView source={c.source} size="l" typing stop={{ busy: false, onPress: () => {} }} />);
    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(screen.getByText(strings['agent.onlyStarter'])).toBeTruthy();
    // Another window holds this chat's approvals: this one is given no Stop.
    r1.rerender(<SessionView source={c.source} size="l" typing stop={null} />);
    expect(screen.queryByText(strings['agent.onlyStarter'])).toBeNull();
    expect(screen.getByText(strings['agent.onlyStarterNoStop'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: approver['approver.takeOver'] })).toBeNull();
    expect(why['sv.why.gate_policy']).toMatch(/program that started this chat/);
  });
});
