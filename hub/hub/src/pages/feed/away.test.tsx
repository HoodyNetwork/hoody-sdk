// Coming back after a while: the draft that nobody has opened is the first card, once, and the note says when the last answer
// was. First the rules alone (away.ts), then the deck, then the page over the sample engine.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent } from '@app/testing';
import { AWAY_MS, awayOf, dayName, dayOf, type NewCard } from './away';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { madeListOf, placesOf } from './parse';
import { cardStands, pressFirst, rig, type Rig } from './testRig';
import type { Made, Place } from './types';

const HOUR = 3_600_000;
/** A Friday, at noon by the clock of this computer. */
const FRIDAY = new Date(2026, 11, 25, 12).getTime();
const place = (id: string, at: number, more: Partial<Place> = {}): Place => ({ id, area: 'Refills', question: id, state: 'decided', value: `${id} it is`, short: '', bot: '', card: '', at, ...more });
const thing = (id: string, at: number, more: Partial<Made> = {}): Made => ({ id, title: id, kind: 'page', file: `${id}.html`, state: 'draft', version: 1, before: '', restsOn: [], open: [], stale: false, since: [], madeFor: '', why: '', seen: false, at, putInPath: '', ...more });

describe('what counts as away', () => {
  const long = FRIDAY - 40 * HOUR;
  it('over twelve hours since the last answer, and not a minute less', () => {
    expect(awayOf([place('a', FRIDAY - AWAY_MS)], [], FRIDAY)).toBeNull();
    expect(awayOf([place('a', FRIDAY - AWAY_MS - 60_000)], [], FRIDAY)).toMatchObject({ last: { place: 'a' }, made: null });
    // The last one counts, and only what the person decided.
    expect(awayOf([place('a', long), place('b', FRIDAY - HOUR)], [], FRIDAY)).toBeNull();
    expect(awayOf([place('a', long), place('b', FRIDAY - HOUR, { state: 'for_you' })], [], FRIDAY)?.last.place).toBe('a');
  });
  it('nothing without an answer, and nothing from an agent that does not say when', () => {
    expect(awayOf([], [thing('page', FRIDAY)], FRIDAY)).toBeNull();
    expect(awayOf([place('a', 0)], [thing('page', FRIDAY)], FRIDAY)).toBeNull();
  });
  it('the newest draft that came after the answer and was not opened', () => {
    const newest = (...made: Made[]): string | undefined => awayOf([place('a', long)], made, FRIDAY)?.made?.id;
    expect(newest(thing('one', long + HOUR), thing('two', long + 2 * HOUR))).toBe('two');
    expect(newest(thing('before', long - HOUR))).toBeUndefined();
    expect(newest(thing('seen', long + HOUR, { seen: true }))).toBeUndefined();
    expect(newest(thing('writing', long + HOUR, { state: 'writing' }), thing('rejected', long + HOUR, { state: 'rejected' }), thing('in', long + HOUR, { state: 'put_in' }))).toBeUndefined();
    // Made again: only the newer version is what is new.
    expect(newest(thing('old', long + HOUR), thing('again', long + 2 * HOUR, { before: 'old', seen: true }))).toBeUndefined();
  });
  it('it is the first draft only when nothing else was made', () => {
    expect(awayOf([place('a', long)], [thing('one', long + HOUR)], FRIDAY)?.first).toBe(true);
    expect(awayOf([place('a', long)], [thing('one', long + HOUR), thing('old', long - HOUR, { seen: true })], FRIDAY)?.first).toBe(false);
  });
  it('a day of this week has its name, an older one its date', () => {
    const at = (day: number, hour = 12): number => new Date(2026, 11, day, hour).getTime();
    expect(dayOf(at(25, 0), at(25, 13))).toBe('today');
    expect(dayOf(at(24, 23), FRIDAY)).toBe('yesterday');
    expect(dayName(at(19), dayOf(at(19), FRIDAY), FRIDAY, 'en')).toBe('Saturday');
    // A week ago has the name of today.
    expect(dayName(at(18), dayOf(at(18), FRIDAY), FRIDAY, 'en')).toBe('December 18');
    expect(dayName(new Date(2025, 11, 18).getTime(), 'date', FRIDAY, 'en')).toBe('December 18, 2025');
  });
});

describe('the deck', () => {
  const newCard = (r: Rig): NewCard => ({ kind: 'new', made: madeListOf(r.engine.madeList(r.feed))[0]!, last: { place: 'start', at: 1, day: 'weekday', now: 2 }, first: true });
  /** A Feed with a draft, and the agent's own card about it before all others. */
  const withDraft = async (): Promise<Rig> => {
    const r = rig();
    pressFirst(r);
    await r.clock.pass(10);
    const f = r.engine.feed(r.feed);
    r.engine.finish(f, { title: 'Your refill page', made: 'refills.html' });
    r.engine.bump(f);
    r.news();
    await r.clock.pass(10);
    return r;
  };
  it('puts the new draft before the question that stood there, and Next leads to that question', async () => {
    const r = await withDraft();
    const question = r.current().title;
    r.deck.cameBack(newCard(r));
    expect(r.deck.state().shown).toMatchObject({ type: 'own', own: { kind: 'new' } });
    r.deck.next();
    // Not the agent's card about the same draft: that one comes after the question.
    expect(r.current().title).toBe(question);
    pressFirst(r);
    expect(r.current()).toMatchObject({ kind: 'result', title: 'Ready to look at: Your refill page' });
  });
  it('news from the agent does not take it away, and once gone past it does not come again', async () => {
    const r = await withDraft();
    const card = newCard(r);
    r.deck.cameBack(card);
    r.engine.content(r.feed, card.made.id);
    r.news();
    expect(r.deck.state().shown).toMatchObject({ type: 'own', own: { kind: 'new' } });
    r.deck.next();
    r.deck.cameBack(card);
    expect(r.deck.state().shown?.type).toBe('card');
  });
  it('nothing new: the card stays, and what the last press of back then led to is no news any more', async () => {
    const r = await withDraft();
    const { shown, line } = r.deck.state();
    expect(line).toMatchObject({ type: 'pressed' });
    r.deck.cameBack(null);
    expect(r.deck.state()).toMatchObject({ shown, line: null });
  });
});

describe('the page', () => {
  const start = (): void => { dropDecks(); resetFixtureServer(); };
  beforeEach(start);
  afterEach(() => {
    vi.restoreAllMocks();
    start();
  });
  const open = (state: string, path = '/feed') => renderPage(page, { state, path });
  const kind = (): string | null | undefined => document.querySelector('[data-feed-card]')?.getAttribute('data-feed-card');
  const button = async (name: string | RegExp): Promise<HTMLElement> => {
    const found = await screen.findByRole('button', { name }, { timeout: 5000 });
    await cardStands();
    return found;
  };
  /** What the line below the card says: the small line that names it, and the words under that; without its buttons. */
  const note = (): string => [...document.querySelectorAll('[data-feed-note] [data-literal]')].map((x) => x.textContent).join(' ');
  const pageOf = (state: string) => engineOf(state)!.feeds[0]!.made.find((m) => m.file === 'refills.html')!;
  const SATURDAY = (days: number): string => dayName(Date.now() - days * 24 * HOUR, 'weekday', Date.now(), 'en');

  it('begins with the draft nobody has opened, and stays there while it counts as opened', async () => {
    const seen: (string | null | undefined)[] = [];
    const watch = new MutationObserver(() => { const k = kind(); if (k && k !== seen.at(-1)) seen.push(k); });
    watch.observe(document.body, { childList: true, subtree: true });
    await open('away');
    expect(await screen.findByRole('heading', { name: 'New draft: Your refill page' }, { timeout: 5000 })).toBeVisible();
    expect(screen.getByText(`New since ${SATURDAY(6)}`)).toBeVisible();
    expect(screen.getByText('4 of your answers are on it. Still open: Photo.')).toBeVisible();
    expect(note()).toContain(`Your last answer, on ${SATURDAY(6)}: Keep your glass. Fill it again.`);
    // Its beginning stands on the page as well, so for the agent it is opened now.
    await expect.poll(() => pageOf('away').seen).toBe(true);
    await new Promise((r) => { setTimeout(r, 1200); });
    expect(kind()).toBe('own-new');
    // No question stood there before it.
    expect(seen).toEqual(['own-new']);
    watch.disconnect();
    await userEvent.click(await button('Next'));
    await expect.poll(kind).toBe('question');
  });
  it('"Answer what is open" opens the Map there; answered, the card is gone and does not come back', async () => {
    const r = await open('away');
    await userEvent.click(await button('Answer what is open: Photo'));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer to: Photo' }, { timeout: 5000 }), 'The empty glass');
    await userEvent.click(screen.getByRole('button', { name: 'Use this' }));
    await expect.poll(kind, { timeout: 5000 }).toBe('question');
    r.unmount();
    // As after a reload: nothing is left on the device.
    dropDecks();
    await open('away');
    await expect.poll(kind, { timeout: 5000 }).toBe('question');
    await expect.poll(note).toContain('You decided: Photo The empty glass');
  });
  it('another answer given on the Map leaves the card, and so does one from another device, which it then no longer asks for', async () => {
    await open('away');
    await button('Answer what is open: Photo');
    await userEvent.click(await button('Change First line'));
    const field = await screen.findByRole('textbox', { name: 'Your answer to: First line' }, { timeout: 5000 });
    await userEvent.clear(field);
    await userEvent.type(field, 'Bring it back');
    await userEvent.click(screen.getByRole('button', { name: 'Use this' }));
    await expect.poll(() => placesOf(engineOf('away')!.map(engineOf('away')!.feeds[0]!.wire.id)).find((p) => p.id === 'line')?.value).toBe('Bring it back');
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByRole('heading', { name: 'New draft: Your refill page' })).toBeVisible();
    engineOf('away')!.decide(engineOf('away')!.feeds[0]!.wire.id, 'photo', 'The empty glass');
    await expect.poll(() => screen.queryByRole('button', { name: 'Answer what is open: Photo' }), { timeout: 5000 }).toBeNull();
    expect(kind()).toBe('own-new');
    expect(screen.queryByText(/Still open/)).toBeNull();
  });
  it('a tab that lay hidden over night and is looked at again: the new draft first, and typed words are still there after it', async () => {
    const real = Date.now;
    let later = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + later);
    const look = vi.spyOn(document, 'visibilityState', 'get');
    const see = async (how: 'hidden' | 'visible'): Promise<void> => {
      look.mockReturnValue(how);
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    };
    await open('played');
    await expect.poll(kind, { timeout: 5000 }).toBe('question');
    await userEvent.click(await button('In my words'));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), 'The regulars');
    // A look at another tab for an hour is the same visit.
    await see('hidden');
    later = HOUR;
    await see('visible');
    expect(kind()).toBe('question');
    await see('hidden');
    later = 14 * HOUR;
    const engine = engineOf('played')!;
    const f = engine.feeds[0]!;
    engine.finish(f, { title: 'Your January plan', made: 'plan.md' });
    f.cards = f.cards.filter((c) => c.kind !== 'result');
    engine.bump(f);
    await see('visible');
    expect(await screen.findByRole('heading', { name: 'New draft: Your January plan' }, { timeout: 5000 })).toBeVisible();
    expect(note()).toMatch(/^Your last answer, (today|yesterday): Keep your glass\. Fill it again\./);
    await userEvent.click(await button('Next'));
    expect(await screen.findByRole('textbox', { name: 'Your answer' }, { timeout: 5000 })).toHaveValue('The regulars');
  });
  it('"Open the draft" opens it', async () => {
    await open('away');
    await userEvent.click(await button('Open the draft'));
    expect(await screen.findByRole('dialog', undefined, { timeout: 5000 })).toHaveTextContent('Your refill page');
  });
  it('gone past where nothing of the draft stands beside it, it does not come back either', async () => {
    const r = await open('away', '/feed?view=card');
    const next = await button('Next');
    expect(kind()).toBe('own-new');
    expect(pageOf('away').seen).toBe(false);
    await userEvent.click(next);
    await expect.poll(() => pageOf('away').seen).toBe(true);
    r.unmount();
    dropDecks();
    await open('away', '/feed?view=card');
    await expect.poll(kind, { timeout: 5000 }).toBe('question');
  });
  it('nothing new: the question stands first, and the note has the day', async () => {
    await open('awayNothing');
    await expect.poll(kind, { timeout: 5000 }).toBe('question');
    const at = Date.now() - 9 * 24 * HOUR;
    await expect.poll(note).toContain(`Your last answer, on ${dayName(at, 'date', Date.now(), 'en')}: Keep your glass. Fill it again.`);
  });
  it('an answer of a moment ago: no such card and no day', async () => {
    await open('played');
    await expect.poll(kind, { timeout: 5000 }).toBeTruthy();
    await expect.poll(note).not.toBe('');
    expect(kind()).not.toBe('own-new');
    expect(note()).not.toContain('Your last answer');
  });
});
