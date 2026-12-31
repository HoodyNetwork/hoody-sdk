// Vitest: the message box drawn anew in one step. The log is taller while the box is gone, Safari cuts its place to the end it has
// then, and the box is back before anything is told: the same sizes, a place further up, and nobody touched it. It stays at its end.
// A reader who went up stays where they are.
import { act, fireEvent, render, screen } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { can, type Action, type CapFacts } from './capability';
import type { ConvSnapshot, ConversationSource } from './source';
import { SessionView } from './SessionView';

const facts: CapFacts = {
  mode: 'read', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const talk: ConvSnapshot = { facts, title: 'Fix tests', gates: [], blocks: [
  { k: 'user', key: 'u1', text: 'Fix the tests', at: 1 },
  { k: 'reply', key: 'r1', text: 'Done', streaming: false, final: true, cost: null, at: null },
] };
const source: ConversationSource = { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => talk, subscribe: () => () => {}, watch: () => {}, can: (a: Action) => can(a, facts) };

const END = 400; // 500 px of talk in a box of 100
let now = 0;

function open(of: ConversationSource = source) {
  boot();
  render(<div><SessionView source={of} size="l" typing /><div data-testid="lane"><i /></div></div>);
  const log = screen.getByRole('log');
  Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => 500 });
  Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => 100 });
  let top = 0; // no further than the end, as a browser keeps it
  Object.defineProperty(log, 'scrollTop', { configurable: true, get: () => top, set: (to: number) => { top = Math.max(0, Math.min(to, log.scrollHeight - log.clientHeight)); } });
  log.scrollTop = END;
  fireEvent.scroll(log);
  return log;
}
/** The box goes and comes back; the browser has cut the place meanwhile. */
const redraw = (log: HTMLElement, to: number) => act(async () => {
  const lane = screen.getByTestId('lane');
  lane.firstElementChild!.remove();
  log.scrollTop = to;
  lane.append(document.createElement('i'));
  await Promise.resolve();
});

describe('the message box drawn anew', () => {
  beforeEach(() => { now = Date.now(); vi.spyOn(Date, 'now').mockImplementation(() => now); });
  afterEach(() => { vi.restoreAllMocks(); });

  it.each([0, 60_000])('a log at its end stays there (%d ms after it opened)', async (later) => {
    const log = open();
    now += later;
    await redraw(log, END - 40);
    fireEvent.scroll(log);
    expect(log.scrollTop).toBe(END);
    expect(screen.queryByRole('button', { name: 'Jump to newest' })).toBeNull();
  });

  // The saved copy of a turn takes the live one's place while the box under the log grows: less is lost than the place was cut by.
  it.each([[0, 390], [60_000, 355]])('the talk itself drawn anew, shorter, in a lower log: at its end only while the chat opens (%d ms)', async (later, stands) => {
    const log = open();
    now += later;
    Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => 480 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => 90 });
    log.scrollTop = 355;
    await act(async () => { log.firstElementChild!.append(document.createElement('i')); await Promise.resolve(); });
    expect(log.scrollTop).toBe(stands);
  });

  it('a reader further up stays there', async () => {
    const log = open();
    log.scrollTop = 200;
    fireEvent.scroll(log);
    await redraw(log, 190);
    expect(log.scrollTop).toBe(190);
  });

  it('"Saved history updated above" goes up there, though its button leaves beside the log', async () => {
    let told: ConvSnapshot = { ...talk, blocks: [{ k: 'user', key: 'saved-0', text: 'From the phone', at: 1 }, ...talk.blocks], historyVersion: {} };
    const subs = new Set<() => void>();
    const log = open({ ...source, snapshot: () => told, subscribe: (on) => { subs.add(on); return () => subs.delete(on); } });
    told = { ...told, historyVersion: {} };
    act(() => { subs.forEach((on) => on()); });
    expect(log.scrollTop).toBe(END);
    const saved = log.querySelector('[data-saved-message]')!;
    saved.scrollIntoView = () => { log.scrollTop = END - 45; };
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Saved history updated above' })); await Promise.resolve(); });
    fireEvent.scroll(log);
    expect(log.scrollTop).toBe(END - 45);
  });

  it('a hand on the log: its move up is the reader\'s, also as the box is drawn anew', async () => {
    const log = open();
    fireEvent.wheel(log, { deltaY: -40 });
    await redraw(log, END - 40);
    fireEvent.scroll(log);
    expect(log.scrollTop).toBe(END - 40);
  });
});
