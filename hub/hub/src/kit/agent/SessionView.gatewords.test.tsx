// What a person has written on a waiting question and not sent is there again when the same chat is drawn again: after another page,
// in the dock, on a Board tile. Never on another chat's card, never after the account or the realm changed, and no longer than the
// question waits: only a read of the chat that names its requests ends it, not a chat that is still loading.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bump } from '@core/ctx';
import type { CapFacts } from './capability';
import strings from './Conversation.strings.en.json';
import { withGateArm } from './gateArm';
import { SessionView } from './SessionView';
import { openMore } from './slim/openMore.testing';
import type { ActiveSource, ConvRef, ConvSnapshot, GateEntry } from './source';

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'question', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const QUESTION = {
  key: 'g1', ref: { id: 'g1', generation: 1 }, gate: { kind: 'question', risk: '', question: 'Which port should the site use?', options: [] },
  helper: false, addressing: false, held: null, decision: null,
} as unknown as GateEntry;
const APPROVAL = { ...QUESTION, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: 'git push' } } } as unknown as GateEntry;
const snap = (gates: readonly GateEntry[], o: Partial<ConvSnapshot> = {}, f: Partial<CapFacts> = {}): ConvSnapshot => ({
  facts: { ...FACTS, ...f }, title: 'Site', gates, blocks: [{ k: 'user', key: 'u1', text: 'Put the site online', at: 1 }], turnConfirmed: true, ...o,
});
const HERE: ConvRef = { computer: 'atlas.1234', realm: 'global', sid: 's1' };

function chat(s: ConvSnapshot, ref: ConvRef = HERE): ActiveSource {
  const done = vi.fn(async () => ({ k: 'done' as const }));
  return {
    kind: 'session', ref, snapshot: () => s, subscribe: () => () => undefined, watch: () => undefined, can: () => ({ ok: true }),
    send: done, stop: done, decide: done, answer: done, check: done, dismissDecision: () => undefined, canDismiss: () => false,
  } as unknown as ActiveSource;
}
const draw = (s: ConvSnapshot, ref?: ConvRef) => render(<SessionView source={chat(s, ref)} size="l" typing />);
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox');
const write = (words: string) => { fireEvent.change(box(), { target: { value: words } }); };

let restore = withGateArm(0);
afterEach(() => {
  cleanup();
  act(() => { bump('switch'); });
  restore();
  restore = withGateArm(0);
});

describe('the words on a waiting card', () => {
  it('an answer not sent is there again when the chat is drawn again', () => {
    const first = draw(snap([QUESTION]));
    write('8080, behind the proxy');
    first.unmount();
    draw(snap([QUESTION]));
    expect(box()).toHaveValue('8080, behind the proxy');
  });

  it('so is the reason for a No', () => {
    const first = draw(snap([APPROVAL]));
    openMore();
    fireEvent.click(screen.getByRole('button', { name: strings['agent.addReason'] }));
    write('Push only after the tests');
    first.unmount();
    draw(snap([APPROVAL]));
    expect(box()).toHaveValue('Push only after the tests');
  });

  it("another chat's request of the same number starts empty, and does not end the first one's words", () => {
    const first = draw(snap([QUESTION]));
    write('8080');
    first.unmount();
    const other = draw(snap([QUESTION]), { ...HERE, sid: 's2' });
    expect(box()).toHaveValue('');
    other.unmount();
    draw(snap([QUESTION]));
    expect(box()).toHaveValue('8080');
  });

  it('a chat that is still loading ends nothing; one read without the request does', () => {
    const first = draw(snap([QUESTION]));
    write('8080');
    first.unmount();
    draw(snap([], { turnConfirmed: undefined }, { state: 'loading' })).unmount();
    draw(snap([], { saved: { at: 1 } })).unmount();
    draw(snap([], { activity: { phase: 'catching_up' } })).unmount();
    const back = draw(snap([QUESTION]));
    expect(box()).toHaveValue('8080');
    back.unmount();
    draw(snap([])).unmount();
    draw(snap([QUESTION]));
    expect(box()).toHaveValue('');
  });

  it('a question the agent named without its number yet ends nothing; the words are there once it has it', () => {
    // As ask/gates.ts draws it: no id, no generation, until the read that follows.
    const unnumbered = { ...QUESTION, key: 'd:question:1', ref: { id: '', generation: -1 }, addressing: true } as unknown as GateEntry;
    const first = draw(snap([QUESTION]));
    write('8080');
    first.unmount();
    const again = draw(snap([unnumbered]));
    expect(screen.queryByDisplayValue('8080')).toBeNull();
    again.unmount();
    const back = draw(snap([QUESTION]));
    expect(box()).toHaveValue('8080');
    back.unmount();
    // Every waiting question numbered, and this one not among them: its words go.
    draw(snap([{ ...QUESTION, key: 'g2', ref: { id: 'g2', generation: 1 } } as unknown as GateEntry])).unmount();
    draw(snap([QUESTION]));
    expect(box()).toHaveValue('');
  });

  for (const why of ['switch', 'signout'] as const) {
    it(`nothing is kept over ${why === 'switch' ? 'a realm switch' : 'a sign-out'}`, () => {
      const first = draw(snap([QUESTION]));
      write('8080');
      first.unmount();
      act(() => { bump(why); });
      draw(snap([QUESTION]));
      expect(box()).toHaveValue('');
    });
  }
});
