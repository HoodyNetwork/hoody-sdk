// The working bar's words say what the turn waits on: compacting the conversation, a step (named in the trail), the reply being written,
// the model thinking. A host that says nothing more keeps the generic line.
import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import type { ConvBlock, ConvSnapshot, ConversationSource } from './source';
import { SessionView } from './SessionView';
import strings from './SessionView.strings.en.json';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const user: ConvBlock = { k: 'user', key: 'u1', text: 'Fix the checkout tests', at: 1 };
const running: ConvBlock = { k: 'steps', key: 't1', label: '1 step', state: 'running', rows: [{ id: 'b', state: 'running', verb: 'Run', summary: 'npm test' }] };
const streaming: ConvBlock = { k: 'reply', key: 'r', text: 'So', streaming: true, final: false, cost: null, at: null };
const snap = (o: Partial<ConvSnapshot> = {}): ConvSnapshot => ({ facts, title: 'Fix tests', gates: [], blocks: [user], ...o });
const source = (s: ConvSnapshot): ConversationSource => ({ kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {}, can: (a: Action) => can(a, s.facts) });
const bar = () => document.querySelector<HTMLElement>('[data-work-bar]')!;
const words = () => within(bar()).getByRole('status').textContent;

describe('SessionView working bar words', () => {
  it('compacting: says so, with why, and never Working', () => {
    render(<SessionView source={source(snap({ work: 'compacting' }))} size="l" />);
    expect(words()).toBe(strings['sv.work.compacting']);
    expect(within(bar()).getByText(strings['sv.work.compactingWhy'])).toBeTruthy();
    expect(within(bar()).queryByText(strings['sv.work.working'])).toBeNull();
  });
  it('waiting on the model: Thinking', () => {
    render(<SessionView source={source(snap({ work: 'thinking' }))} size="l" />);
    expect(words()).toBe(strings['sv.work.thinking']);
    expect(within(bar()).getByRole('status')).toBeVisible();
  });
  it('a step runs: names the step in the trail and announces the phase in the bar', () => {
    render(<SessionView source={source(snap({ work: 'thinking', blocks: [user, running] }))} size="l" />);
    expect(words()).toBe(strings['sv.work.step']);
    const log = within(document.querySelector<HTMLElement>('[role="log"]')!);
    expect(log.getByText('Run')).toBeTruthy();
    expect(log.getByText('npm test')).toBeTruthy();
    expect(within(bar()).queryByText('npm test')).toBeNull();
  });
  it('the reply streams: Writing the reply', () => {
    render(<SessionView source={source(snap({ work: 'thinking', blocks: [user, streaming] }))} size="l" />);
    // Copy on the person's message has a status line of its own, empty until it is pressed.
    expect([...document.querySelectorAll('[role=status]')].map((el) => el.textContent).filter(Boolean)).toEqual([strings['sv.work.writing']]);
  });
  it('a host that says nothing more keeps the generic line', () => {
    render(<SessionView source={source(snap())} size="l" />);
    expect(words()).toBe(strings['sv.work.working']);
  });
});

describe('SessionView working bar mark', () => {
  it('a running turn shows the Hub mark, alive as in the Bot chat, decorative (the words beside it are the status)', () => {
    render(<SessionView source={source(snap())} size="l" />);
    const mark = bar().querySelector('[data-live-mark]');
    expect(mark).not.toBeNull();
    expect(mark!.textContent).toBe('');
    expect(mark!.querySelectorAll('svg:not([aria-hidden="true"]), [role]')).toHaveLength(0);
    expect(bar().querySelector('[data-hoody-loader]')).toBeNull();
    expect(within(bar()).getAllByRole('status')).toHaveLength(1);
  });
});
