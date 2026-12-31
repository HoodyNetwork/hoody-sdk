// drawn: whether both views of one Feed show the same answer is only seen where both are on the screen
// The Feed beside one Bot: only its cards, one deck for both views, and the way to all of them.
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, reply, versionRoute, type FixtureRule } from '@core';
import Beside from './beside';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { createLine } from './line';
import page from './page';
import example from './parts/Example.strings.en.json';
import { pageOf } from './parse';
import { routes } from './routes';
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
/** The sample where the others ask and Support desk does not. */
const quiet = () => {
  const engine = engineOf('besideQuiet')!;
  return { engine, id: String(engine.feeds[0]!.wire.id) };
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

  const open = (state: string, rules: FixtureRule[] = [], host: { end?: ReactNode; menuAt?: HTMLElement } = { end: <button type="button">Close it</button> }) => renderPage(
    { ...page, load: () => Promise.resolve({ default: () => <Beside target={`computer~realm~${DESK}`} {...host} /> }) },
    { state, path: '/feed?host=bots', rules },
  );
  const whole = (): HTMLElement | null => document.querySelector('[data-feed-elsewhere]');

  it('none of its own on an older agent, which never names one Bot: the example and a Feed of its own are offered too', async () => {
    let asked = 0;
    await open('besideQuiet', [
      reply(versionRoute, () => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [{ name: 'feeds', supported: true, available: true }] })),
      reply(routes.cards, () => { asked += 1; const { engine, id } = quiet(); return answers.ok(engine.cards(id, 5, 0)); }),
    ]);
    await screen.findByRole('button', { name: example.see }, { timeout: 5000 });
    expect(asked).toBeGreaterThan(0);
    expect(document.querySelector('[data-feed-older]')).not.toBeNull();
    expect(onScreen()).toBeNull();
  }, 20_000);

  it.each([['nothing_new', true], ['busy', false]])('none of its own and the Feed says %s: the example is offered: %s', async (code, isOffered) => {
    let asked = 0;
    await open('besideQuiet', [reply(routes.cards, () => {
      asked += 1;
      const { engine, id } = quiet();
      const said = engine.cards(id, 5, 0, DESK);
      return answers.ok({ ...said, feed: { ...(said.feed as Record<string, unknown>), problem: { code, message: '', until: null, at: new Date().toISOString() } } });
    })]);
    await expect.poll(() => asked, { timeout: 5000 }).toBeGreaterThan(0);
    await expect.poll(() => whole()?.textContent, { timeout: 5000 }).toContain('3 more questions from other Bots in this Feed.');
    expect(screen.queryByRole('button', { name: example.see }) !== null).toBe(isOffered);
  }, 20_000);

  it('none of its own: how many the others ask, and that leads to the whole Feed', async () => {
    const { router } = await open('besideQuiet');
    await expect.poll(() => whole()?.textContent, { timeout: 5000 }).toContain('3 more questions from other Bots in this Feed.');
    expect(onScreen()).toBeNull();
    // It shows what a card looks like, right there, and that one asks no Bot.
    expect(document.querySelector('[data-try-card]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: example.see }));
    const card = within(await screen.findByRole('group', { name: example.label }));
    expect(card.getByText(example.tag)).toBeVisible();
    const before = JSON.stringify(engineOf('besideQuiet')!.feeds[0]!.cards);
    await userEvent.click(card.getByRole('button', { name: example.demo }));
    await expect.poll(() => card.getByRole('status').textContent, { timeout: 5000 }).toContain('writes this page and shows you the draft.');
    expect(card.getByRole('button', { name: example.demo })).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.stringify(engineOf('besideQuiet')!.feeds[0]!.cards)).toBe(before);
    await userEvent.click(screen.getByRole('button', { name: example.hide }));
    expect(document.querySelector('[data-try-card]')).toBeNull();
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

  it('the sentence about the Feed goes with the first answer, and the line about the Bot stays the same element', async () => {
    // Nothing was decided in this Feed yet: only then the sentence stands there. The list is the first answer that counts it.
    await open('besideOthers', [reply(routes.list, () => {
      const engine = engineOf('besideOthers')!;
      engine.feeds[0]!.places.splice(0);
      return answers.ok(engine.list());
    })]);
    await expect.poll(onScreen, { timeout: 5000 }).not.toBeNull();
    const line = ():Element | null => document.querySelector('[data-feed-run] [data-beside] [role="status"]');
    const before = line();
    expect(before).not.toBeNull();
    expect(document.querySelector('[data-feed-what]')).not.toBeNull();
    await userEvent.click(document.querySelector<HTMLElement>('[data-now] [data-feed-answers] button')!);
    await expect.poll(() => document.querySelector('[data-feed-what]'), { timeout: 5000 }).toBeNull();
    expect(line()).toBe(before);
  }, 20_000);

  it('in a panel whose head has the menu, only the line about the Bot stands over the cards: no info sign, no empty row', async () => {
    const menuAt = document.body.appendChild(document.createElement('span'));
    onTestFinished(() => { menuAt.remove(); });
    await open('besideOthers', [], { menuAt });
    await expect.poll(onScreen, { timeout: 5000 }).not.toBeNull();
    expect(document.querySelector('[data-feed-what]')).toBeNull();
    const head = document.querySelector('[data-feed-run] [data-beside]')!;
    expect(within(head as HTMLElement).queryByRole('button', { name: /^About/ })).toBeNull();
    expect([...head.children].filter((x) => x.textContent === '')).toEqual([]);
  }, 20_000);
});
