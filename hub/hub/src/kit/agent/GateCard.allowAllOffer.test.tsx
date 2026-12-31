// Vitest: a host may name the card's wider choice itself (an offer: its words and its press), as the Bots page does for a Bot's
// own Allow everything. The card shows the host's words in place of its own, asks the host on a press and decides nothing,
// and holds it back on a helper's call and while a decision is on its way, as with a plain press handler. Every wider choice
// stands behind More, never beside Allow once and Deny; Allow for this session says there what it covers.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GateAllowAll, GateCard, type CardProps, type GateView } from './GateCard';
import { openMore } from './slim/openMore.testing';
import mode from './ApprovalMode.strings.en.json';

const bash: GateView = { kind: 'confirm', risk: 'write', tool: 'bash', params: { command: 'npm install chart.js' }, offerSession: true };
const plain: GateView = { kind: 'confirm', risk: 'write', tool: 'bash', params: { command: 'npm install chart.js' } };
const props = (o: Partial<CardProps> = {}): CardProps => ({ gate: bash, pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...o });
const LABEL = 'Allow everything for this Bot’s tasks…';
/** The card, with what stands behind More open. */
const draw = (card: ReactElement) => { const r = render(card); openMore(); return r; };
const withOffer = (p: CardProps, onPress: () => void) => draw(<GateAllowAll.Provider value={{ label: LABEL, onPress }}><GateCard {...p} /></GateAllowAll.Provider>);
const withChatWide = (p: CardProps, ask: (() => void) | null) => draw(<GateAllowAll.Provider value={ask}><GateCard {...p} /></GateAllowAll.Provider>);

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

describe('the wider choices behind More', () => {
  it('none of them shows before More is pressed', () => {
    render(<GateAllowAll.Provider value={{ label: LABEL, onPress: vi.fn() }}><GateCard {...props()} /></GateAllowAll.Provider>);
    expect(screen.queryByRole('button', { name: LABEL })).toBeNull();
    expect(screen.queryByText(mode['am.card.session.bash'])).toBeNull();
    openMore();
    expect(screen.getByRole('button', { name: LABEL })).toBeTruthy();
    expect(screen.getByText(mode['am.card.session.bash'])).toBeTruthy();
  });
  it('without Allow for session: the host\'s offer alone', () => {
    withOffer(props({ gate: plain }), vi.fn());
    expect(screen.getByRole('button', { name: LABEL })).toBeTruthy();
    expect(screen.queryByText(mode['am.card.session.bash'])).toBeNull();
  });
  it('the AI page\'s chat-wide offer (a press handler) keeps the card\'s own words, and a press asks the page', () => {
    const ask = vi.fn();
    withChatWide(props({ gate: plain }), ask);
    fireEvent.click(screen.getByRole('button', { name: mode['am.card.all'] }));
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('no offer at all (the Board, the dock): no wider choice', () => {
    withChatWide(props({ gate: plain }), null);
    expect(screen.queryByRole('button', { name: mode['am.card.all'] })).toBeNull();
  });
});
