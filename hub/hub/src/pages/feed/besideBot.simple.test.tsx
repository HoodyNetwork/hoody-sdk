// drawn: whether both views of one Feed show the same answer is only seen where both are on the screen
// The Feed beside one Bot: only its cards, one deck for both views, and the way to all of them.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import Beside from './beside';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { createLine } from './line';
import page from './page';
import { pageOf } from './parse';
import { EngineError } from './sampleEngine';
import { onScreen, rig, type Rig } from './testRig';
import type { Card } from './types';

const DESK = 'support-desk';
const SCOUT = 'scout';

/** What the agent says to who sees all of them, and to who sees only one Bot's. */
const both = (r: Rig) => ({
  all: (): boolean => r.deck.receive(pageOf(r.engine.cards(r.feed, 5, r.deck.heard()))),
  desk: (): boolean => r.deck.receive(pageOf(r.engine.cards(r.feed, 5, r.deck.heard(DESK), DESK)), DESK),
});
/** Seven waiting questions: the last one alone is Support desk's, so the first five of the Feed do not have it. */
const laid = () => {
  const r = rig({ start: false });
  r.engine.start(r.feed);
  const f = r.engine.feeds[0]!;
  for (const x of f.script.filter((c) => c.kind === 'question').slice(0, 9)) r.engine.put(f, x);
  f.script = [];
  f.jobs = [];
  f.wire.bots = [DESK, SCOUT];
  const waiting = f.cards.filter((c) => c.state === 'waiting' && c.kind === 'question').slice(0, 7);
  f.cards = waiting;
  waiting.forEach((c, i) => { c.bot = i === 6 ? DESK : SCOUT; });
  r.engine.bump(f);
  return { r, f, its: waiting[6]!, first: waiting[0]!, view: both(r) };
};
/** Support desk's one card, as the view beside it has it. */
const its_ = (r: Rig): Card => createLine(r.deck, DESK).state().stops[0]!.card;

describe('one deck for both views', () => {
  it('a card far behind stands beside its Bot, and the whole Feed keeps its own first ones', () => {
    const { r, its, first, view } = laid();
    view.all();
    expect(r.deck.state().order).not.toContain(its.id);
    view.desk();
    expect(createLine(r.deck, DESK).state().stops.map((x) => x.card.id)).toEqual([its.id]);
    expect(createLine(r.deck).state().stops[0]!.card.id).toBe(first.id);
    expect(r.deck.state().elsewhere[DESK]).toBe(6);
  });

  it('an answer given in one stands in the other and goes out once, and so does its Undo', async () => {
    const { r, its, view } = laid();
    view.all();
    view.desk();
    const card = its_(r);
    const key = r.deck.post(card, { kind: 'choice', choice: 'a' });
    expect(key).not.toBeNull();
    // The other view has the same answer already, before anything came back, so a second press there does nothing.
    expect(r.deck.post(card, { kind: 'choice', choice: 'b' })).toBeNull();
    await r.clock.pass(300);
    view.all();
    view.desk();
    expect(r.deck.state().order).not.toContain(its.id);
    expect(r.sent.filter((x) => x.type === 'answer')).toHaveLength(1);
    expect(r.deck.takeBack(key!)).toBe(true);
    await r.clock.pass(300);
    view.desk();
    view.all();
    expect(r.deck.state().order).toContain(its.id);
    expect(r.sent.map((x) => x.type)).toEqual(['answer', 'undo']);
  });

  it('the page an answer brings has the cards of all: beside the Bot it is asked again', async () => {
    const { r, its, view } = laid();
    view.desk();
    const before = r.deck.heard(DESK);
    expect(r.deck.post(its_(r), { kind: 'choice', choice: 'a' })).not.toBeNull();
    await r.clock.pass(300);
    expect(its.state).toBe('answered');
    expect(r.deck.state().revision).toBeGreaterThan(before);
    expect(r.deck.heard(DESK)).toBe(before);
  });

  it('once nobody is beside the Bot, only what the agent names waits', () => {
    const { r, its, view } = laid();
    view.desk();
    r.deck.leaves(DESK);
    view.all();
    expect(r.deck.state().order).not.toContain(its.id);
  });

  it('a Bot that was taken out: the agent refuses, and its card counts as one of the others', () => {
    const { r, f } = laid();
    f.wire.bots = [DESK];
    expect(pageOf(r.engine.cards(r.feed, 5, 0, DESK)).waitingElsewhere).toBe(6);
    expect(() => r.engine.cards(r.feed, 5, 0, SCOUT)).toThrow(EngineError);
  });
});

describe('beside the chat', () => {
  beforeAll(async () => { await import('./view'); }, 30_000);
  beforeEach(() => { dropDecks(); resetFixtureServer(); });
  afterEach(() => { dropDecks(); resetFixtureServer(); });

  const open = (state: string) => renderPage(
    { ...page, load: () => Promise.resolve({ default: () => <Beside target={`computer~realm~${DESK}`} end={<button type="button">Close it</button>} /> }) },
    { state, path: '/feed?host=bots' },
  );
  const whole = (): HTMLElement | null => document.querySelector('[data-feed-elsewhere]');

  it('none of its own: how many the others ask, and that leads to the whole Feed', async () => {
    const { router } = await open('besideQuiet');
    await expect.poll(() => whole()?.textContent, { timeout: 5000 }).toBe('3 more questions from other Bots in this Feed.');
    expect(onScreen()).toBeNull();
    await userEvent.click(within(whole()!).getByRole('button'));
    await expect.poll(() => router.state.location.href).toContain(String(engineOf('besideQuiet')!.feeds[0]!.wire.id));
  }, 20_000);

  it('two of its own: these alone stand there, and what the host gives stands before "More"', async () => {
    await open('besideOthers');
    await expect.poll(onScreen, { timeout: 5000 }).not.toBeNull();
    const bots = engineOf('besideOthers')!.feeds[0]!.cards.filter((c) => c.state === 'waiting');
    const names = [...document.querySelectorAll('[data-feed-run] section[aria-label], [data-feed-run] [data-now]')].map((x) => x.getAttribute('aria-label'));
    for (const c of bots.filter((x) => x.bot !== DESK)) expect(names).not.toContain(c.title);
    const end = screen.getByRole('button', { name: 'Close it' });
    const more = document.querySelector('[data-feed-run] button[aria-haspopup]')!;
    expect(end.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 20_000);
});
