// Vitest: a host may name the card's wider choice itself (an offer: its words and its press), as the Bots page does for a Bot's
// own Allow everything. The card shows the host's words in place of its own, asks the host on a press and decides nothing,
// and holds it back on a helper's call and while a decision is on its way, as with a plain press handler. Beside the host's
// offer the scope line names Allow once and Deny as the call-only choices; the chat-wide offer (the AI page's plain press
// handler) keeps the line it always had: "Applies to this call only." without Allow for session, the session line with it.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GateAllowAll, GateCard, type CardProps, type GateView } from './GateCard';
import mode from './ApprovalMode.strings.en.json';
import strings from './Conversation.strings.en.json';

const bash: GateView = { kind: 'confirm', risk: 'write', tool: 'bash', params: { command: 'npm install chart.js' }, offerSession: true };
const plain: GateView = { kind: 'confirm', risk: 'write', tool: 'bash', params: { command: 'npm install chart.js' } };
const props = (o: Partial<CardProps> = {}): CardProps => ({ gate: bash, pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...o });
const LABEL = 'Allow everything for this Bot’s tasks…';
const withOffer = (p: CardProps, onPress: () => void) => render(<GateAllowAll.Provider value={{ label: LABEL, onPress }}><GateCard {...p} /></GateAllowAll.Provider>);
const withChatWide = (p: CardProps, ask: (() => void) | null) => render(<GateAllowAll.Provider value={ask}><GateCard {...p} /></GateAllowAll.Provider>);

afterEach(cleanup);

describe('a host\'s own offer on the card', () => {
  it('shows the host\'s words, not the card\'s, and a press asks the host only', () => {
    const ask = vi.fn();
    const p = props();
    withOffer(p, ask);
    expect(screen.queryByRole('button', { name: mode['am.card.all'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: LABEL }));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(p.onDecide).not.toHaveBeenCalled();
  });
  it('is not shown on a helper\'s call', () => {
    withOffer(props({ helper: { name: 'tests' } }), vi.fn());
    expect(screen.queryByRole('button', { name: LABEL })).toBeNull();
  });
  it('waits while a decision is on its way', () => {
    const ask = vi.fn();
    withOffer(props({ pending: true }), ask);
    fireEvent.click(screen.getByRole('button', { name: LABEL }));
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('the scope line beside the wider choice', () => {
  it('beside the host\'s offer, without Allow for session: Allow once and Deny are the call-only choices', () => {
    withOffer(props({ gate: plain }), vi.fn());
    expect(screen.getByRole('button', { name: LABEL })).toBeTruthy();
    expect(screen.getByText(strings['agent.coversSession'])).toBeTruthy();
    expect(screen.queryByText(strings['agent.coversCall'])).toBeNull();
  });
  it('beside the host\'s offer, with Allow for session: the same line', () => {
    withOffer(props(), vi.fn());
    expect(screen.getByText(strings['agent.coversSession'])).toBeTruthy();
    expect(screen.queryByText(strings['agent.coversCall'])).toBeNull();
  });
  it('the AI page\'s chat-wide offer (a press handler) keeps its words and line: "Applies to this call only." without session', () => {
    const ask = vi.fn();
    withChatWide(props({ gate: plain }), ask);
    fireEvent.click(screen.getByRole('button', { name: mode['am.card.all'] }));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(screen.getByText(strings['agent.coversCall'])).toBeTruthy();
    expect(screen.queryByText(strings['agent.coversSession'])).toBeNull();
  });
  it('the AI page\'s chat-wide offer with Allow for session: the session line, as it always was', () => {
    withChatWide(props(), vi.fn());
    expect(screen.getByRole('button', { name: mode['am.card.all'] })).toBeTruthy();
    expect(screen.getByText(strings['agent.coversSession'])).toBeTruthy();
  });
  it('no offer at all (the Board, the dock): the line as before', () => {
    withChatWide(props({ gate: plain }), null);
    expect(screen.getByText(strings['agent.coversCall'])).toBeTruthy();
  });
});
