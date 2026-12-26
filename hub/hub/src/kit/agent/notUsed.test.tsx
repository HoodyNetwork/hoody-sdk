// Vitest: an answer the agent did not take because its question was already answered. The conversation says so in one line, and
// what the person typed stays on screen in its box until they close it, so it is not lost. Nothing sends it again by itself.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import type { ActiveSource, Answer, ConvSnapshot, GateRef, SendOutcome } from './source';
import type { GateView } from './GateCard';
import { withGateArm } from './gateArm';
import { SessionView } from './SessionView';
import strings from './Conversation.strings.en.json';
import kitStrings from '../strings.en.json';

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'question', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const NOT_USED: SendOutcome = { k: 'refused', code: 'decided_elsewhere' };
const PORT = 'Which port should it use?';
const free: GateView = { kind: 'question', risk: '', question: PORT, options: [] };

/** A chat with one waiting question. Its answer closes the card and, when not used, writes the line in the same step; then the
 *  caller hears the outcome (as the engine and its source do it). */
function chat(gate: GateView, outcome: SendOutcome, sid = 's1') {
  let snap: ConvSnapshot = {
    facts: FACTS, title: 'Chat', blocks: [{ k: 'user', key: 'u1', text: 'Set it up', at: 1 }],
    gates: [{ key: 'g1', ref: { id: 'g1', generation: 1 }, gate, helper: false, addressing: false, held: null, decision: null }],
  };
  const subs = new Set<() => void>();
  const answer = vi.fn(async (_g: GateRef, _a: Answer): Promise<SendOutcome> => {
    const line = outcome === NOT_USED ? [{ k: 'decided' as const, key: 'd1', d: { kind: 'notUsed' as const, tool: '', text: PORT } }] : [];
    snap = { ...snap, gates: [], facts: { ...FACTS, gate: 'none' }, blocks: [...snap.blocks, ...line] };
    subs.forEach((f) => f());
    return outcome;
  });
  const source = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid }, snapshot: () => snap,
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    watch: () => {}, can: (a: Action) => can(a, snap.facts), send: vi.fn(), stop: vi.fn(), decide: vi.fn(), answer, check: vi.fn(), dismissDecision: vi.fn(), canDismiss: () => false,
  } as unknown as ActiveSource;
  return { source, answer };
}
const said = () => screen.queryAllByText(strings['agent.d.notUsed']);
const box = () => screen.queryByRole('textbox') as HTMLInputElement | HTMLTextAreaElement | null;
const press = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); await Promise.resolve(); }); };
const frame = () => act(async () => { await new Promise<void>((r) => { requestAnimationFrame(() => { r(); }); }); });
const type = (text: string, name: string = strings['agent.somethingElseField']) => { fireEvent.change(screen.getByRole('textbox', { name }), { target: { value: text } }); };

let restore: () => void;
beforeEach(() => { restore = withGateArm(0); });
afterEach(() => { cleanup(); restore(); });

describe('an answer that was not used', () => {
  it('says so once, keeps the typed words in their box, and offers no way to send them', async () => {
    const c = chat(free, NOT_USED);
    render(<SessionView source={c.source} size="l" />);
    await frame();
    type('9090, behind the proxy');
    await press(strings['agent.sendAnswer']);
    expect(said()).toHaveLength(1);
    expect(box()?.value).toBe('9090, behind the proxy');
    expect(box()?.readOnly).toBe(true);
    expect(screen.getByText(PORT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['agent.sendAnswer'] })).toBeNull();
    // Closed: the card folds to the conversation's own line, and nothing was sent again.
    await frame();
    await press(kitStrings['action.close']);
    expect(box()).toBeNull();
    expect(said()).toHaveLength(1);
    expect(document.querySelector('[data-decision="notUsed"]')).not.toBeNull();
    expect(c.answer).toHaveBeenCalledTimes(1);
  });

  it('of a choice that asks for words the words stay; a choice alone leaves only the line', async () => {
    const plan: GateView = { ...free, choices: [{ title: 'Accept', description: 'Start', input: false }, { title: 'Modify', description: 'Say what to change', input: true }] };
    const c = chat(plan, NOT_USED);
    const { unmount } = render(<SessionView source={c.source} size="l" />);
    await frame();
    fireEvent.click(screen.getByRole('radio', { name: /^Modify/ }));
    type('Use Postgres');
    await press(strings['agent.sendAnswer']);
    expect(c.answer).toHaveBeenCalledExactlyOnceWith({ id: 'g1', generation: 1 }, { choice: 'Modify', text: 'Use Postgres' });
    expect(said()).toHaveLength(1);
    expect(box()?.value).toBe('Use Postgres');
    unmount();
    const other = chat(plan, NOT_USED);
    render(<SessionView source={other.source} size="l" />);
    await frame();
    fireEvent.click(screen.getByRole('radio', { name: /^Accept/ }));
    await press(strings['agent.sendAnswer']);
    expect(said()).toHaveLength(1);
    expect(box()).toBeNull();
  });

  it('a press on its way when the card changed does not close the box', async () => {
    let at = 0;
    restore();
    restore = withGateArm(600, () => at);
    const c = chat(free, NOT_USED);
    render(<SessionView source={c.source} size="l" />);
    await frame();
    at = 5000;
    type('mine');
    await press(strings['agent.sendAnswer']);
    await frame();
    at = 5100;
    await press(kitStrings['action.close']);
    expect(box()?.value).toBe('mine');
    at = 6000;
    await press(kitStrings['action.close']);
    expect(box()).toBeNull();
  });

  it('the keyboard the answered card had goes to the box\'s card, never away from a field the person is in', async () => {
    const c = chat(free, NOT_USED);
    const view = render(<><textarea aria-label="Message" /><SessionView source={c.source} size="l" /></>);
    await frame();
    type('mine');
    screen.getByRole('button', { name: strings['agent.sendAnswer'] }).focus();
    await press(strings['agent.sendAnswer']);
    await waitFor(() => { expect(document.activeElement).toBe(screen.getByRole('region', { name: strings['agent.d.notUsed'] })); });
    view.unmount();

    const d = chat(free, NOT_USED);
    render(<><textarea aria-label="Message" /><SessionView source={d.source} size="l" typing /></>);
    await frame();
    type('mine');
    const other = screen.getByRole('textbox', { name: 'Message' });
    other.focus();
    await press(strings['agent.sendAnswer']);
    expect(screen.getByRole('region', { name: strings['agent.d.notUsed'] })).toBeTruthy();
    expect(document.activeElement).toBe(other);
  });

  it('an answer picked from the list is not typed: the line alone', async () => {
    const c = chat({ kind: 'question', risk: '', question: PORT, options: ['8080', '3000'] }, NOT_USED);
    render(<SessionView source={c.source} size="l" />);
    await frame();
    fireEvent.click(screen.getByRole('radio', { name: '8080' }));
    await press(strings['agent.sendAnswer']);
    expect(said()).toHaveLength(1);
    expect(box()).toBeNull();
    expect(screen.queryByRole('button', { name: kitStrings['action.close'] })).toBeNull();
  });

  it('several questions: only the typed answers stay, each under its question', async () => {
    const c = chat({ kind: 'question', risk: '', questions: [{ id: 'a', question: PORT, options: ['8080', '3000'] }, { id: 'constructor', question: 'Which name?', options: [] }] }, NOT_USED);
    render(<SessionView source={c.source} size="l" />);
    await frame();
    fireEvent.click(screen.getByRole('radio', { name: '8080' }));
    type('atlas-dashboard', strings['agent.somethingElseFieldN'].replace('{{n}}', '2'));
    await press(strings['agent.sendAnswer']);
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect((screen.getByRole('textbox', { name: strings['agent.somethingElseFieldN'].replace('{{n}}', '2') }) as HTMLInputElement).value).toBe('atlas-dashboard');
    expect(screen.getByText('Which name?', { exact: false })).toBeTruthy();
    expect(screen.queryByText(PORT, { exact: false })).toBeNull();
  });

  it.each([['taken', { k: 'done' }], ['refused for another reason', { k: 'refused', code: 'not_applied' }], ['not known', { k: 'unknown' }]] as [string, SendOutcome][])('an answer that was %s keeps no box', async (_n, outcome) => {
    const c = chat(free, outcome);
    render(<SessionView source={c.source} size="l" />);
    await frame();
    type('mine');
    await press(strings['agent.sendAnswer']);
    expect(said()).toHaveLength(0);
    expect(box()).toBeNull();
  });

  it('belongs to its own chat: another chat in the same view does not show it', async () => {
    const c = chat(free, NOT_USED);
    const view = render(<SessionView source={c.source} size="l" />);
    await frame();
    type('mine');
    await press(strings['agent.sendAnswer']);
    expect(box()?.value).toBe('mine');
    view.rerender(<SessionView source={chat({ kind: 'question', risk: '', question: 'Other?', options: ['x', 'y'] }, NOT_USED, 's2').source} size="l" />);
    expect(box()).toBeNull();
  });
});
