// drawn: what the line says from the press on, before the agent has answered, is known only to the running page
// What the page needs to work with a real Bot, each in the engine's own answer shape: the finished card, the switch
// "Send my answers to the Bot", an idea followed further than "Sent", and the answer the Bot would take. The first version of the
// engine says how it stands for a whole message only, so the sample's agent is cut down to that where it matters.
import { cryptIdleForTests } from '@core/cryptStore';
import { answers, reply, type FixtureRequest, type FixtureRule } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { dropDecks, keyOut } from './data';
import type { DeckState, Given } from './deck';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { cardOf, feedOf, workOf } from './parse';
import { routes } from './routes';
import { SAMPLE_MODELS, SampleEngine } from './sampleEngine';
import type { Card, Feed, Work } from './types';
import { sayOf, turned, type Looks } from './work';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); await cryptIdleForTests(); });

type Wire = Record<string, unknown>;
const SOON = { timeout: 15_000 };
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const part = (req: FixtureRequest, n: number): string => decodeURIComponent(req.path.split('/')[n] ?? '');
const agent = () => engineOf('chief')!;
const id = (): string => agent().feeds[0]!.wire.id;

/** What the first version sends of the Bot: a word for each message, and no word for each answer in it. */
function first(feed: Wire, settings: Wire = {}): Wire {
  const { no_card: _, work, ...rest } = feed;
  const { on_the_way: __, ...w } = work as Wire;
  const plain = ({ id: name, what, question, value, before }: Wire): Wire => ({ id: name, what, question, value, before });
  return {
    ...rest, settings: { ...feed.settings as Wire, ...settings },
    work: { ...w, waiting: (w.waiting as Wire[]).map(plain), sent: (w.sent as Wire[]).map(({ helps: _h, why: _w, began_at: _b, ended_at: _e, items, ...m }) => ({ ...m, items: (items as Wire[]).map(plain) })) },
  };
}
/** The first version of the engine: no finished cards, and `card` stands first where one is given. */
function firstVersion(card?: Wire): FixtureRule[] {
  const cards = (all: unknown): Wire[] => (all as Wire[]).filter((c) => c.kind !== 'outcome').map(({ goes_on_from: _, recommended: __, outcomes: ___, answers_point: ____, ...c }) => c);
  const paged = (p: Wire): Wire => ({ ...p, feed: first(p.feed as Wire), cards: [...(card ? [card] : []), ...cards(p.cards)] });
  return [
    reply(routes.list, () => { const all = agent()?.list().feeds as Wire[] | undefined; return answers.ok({ feeds: (all ?? []).map((f) => first(f)) }); }),
    reply(routes.cards, (req) => answers.ok(paged(agent().cards(id(), 5, Number(req.query.since ?? 0))))),
    reply(routes.answer, (req) => {
      const out = agent().answer(id(), part(req, 4), keyOut(part(req, 4))!, req.body as Wire);
      return answers.ok({ card: out.card, page: paged(out.page as Wire) });
    }),
  ];
}
const open = async (rules: FixtureRule[] = []) => {
  // The sample's agent is made by the first call that reaches it.
  await renderPage(page, { state: 'chief', path: '/feed' });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-card]') !== null, SOON).toBe(true);
  if (rules.length === 0) return;
  document.body.replaceChildren();
  dropDecks();
  await renderPage(page, { state: 'chief', path: '/feed', rules });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-card]') !== null, SOON).toBe(true);
};

// ── 1. finished things ───────────────────────────────────────────────────────────

const C51 = {
  id: 'c51', kind: 'outcome', from: 'bot', bot: 'chief', state: 'waiting', title: 'The refill costs $14 on the page now', body: '', choices: [], can: ['good', 'not_for_me', 'skip'], answers_point: 0,
  outcomes: [{
    point: 7, state: 'done', question: 'What should one refill cost?', value: '$14', title: 'The refill costs $14 on the page now', text: 'Price and basket show it.', needs: '',
    link: 'https://example.computers.hoody.com/shop', link_answers: 'no_frame', reply: 214, files: [{ path: 'shop/index.html', change: 'changed', kind: 'page', bytes: 5120, sum: '9f2c' }], files_more: 0,
  }],
};
const FILE = { path: 'shop/index.html', kind: 'page', encoding: 'utf-8', content: '<!doctype html><h1>Refills</h1>', same: true };

test('a card of the kind "outcome" is shown: what was made, "Look at it", and its link', async () => {
  // Nothing is laid out in a test, and without a width there is no picture of a page.
  const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
  onTestFinished(() => { wide.mockRestore(); });
  const asked: string[] = [];
  await open([...firstVersion(C51), reply(routes.file, (req) => { asked.push(req.path.slice(req.path.indexOf('/cards/'))); return answers.ok(FILE); })]);
  expect(title()).toBe('The refill costs $14 on the page now');
  for (const words of ['Chief', 'Price and basket show it.', 'After your answer “$14”']) expect(now()).toHaveTextContent(words);
  await expect.poll(() => now().querySelector('[data-real="page"]'), SOON).not.toBeNull();
  expect(asked[0]).toBe('/cards/c51/files/7/0');
  await userEvent.click(within(now()).getByRole('button', { name: 'Look at it' }));
  const sheet = await screen.findByRole('dialog');
  await expect.poll(() => decodeURIComponent(sheet.querySelector('[data-feed-whole] img')?.getAttribute('src') ?? ''), SOON).toContain('<h1>Refills</h1>');
  expect(within(sheet).getByRole('link', { name: /^Open the page/ })).toHaveAttribute('href', 'https://example.computers.hoody.com/shop');
}, 40_000);

// ── 2. the switch ────────────────────────────────────────────────────────────────

describe('"Send my answers to the Bot"', () => {
  const row = async (): Promise<HTMLElement | null> => {
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await screen.findByRole('menuitem', { name: 'Settings' });
    return screen.queryByRole('menuitemcheckbox', { name: 'Send my answers to the Bot' });
  };
  /** Every word the line says from now on. */
  const listen = (): string[] => {
    const all: string[] = [];
    new MutationObserver(() => { if (all.at(-1) !== line()) all.push(line()); }).observe(document.body, { subtree: true, childList: true, characterData: true });
    return all;
  };

  test('it is on. Turned off, the Feed only asks: the line says so from the press on, and the Bot hears of no answer', async () => {
    const sent: unknown[] = [];
    await open([reply(routes.update, async (req) => {
      sent.push(req.body);
      await new Promise((r) => { setTimeout(r, 400); });
      return answers.ok(agent().patch(id(), req.body as Wire));
    })]);
    const it_ = await row();
    expect(it_).toHaveAttribute('aria-checked', 'true');
    const said = listen();
    await userEvent.click(it_!);
    expect(line()).toBe('This Feed only asks. Your answers stay here.');
    await expect.poll(() => sent, SOON).toEqual([{ dispatch: 'off' }]);
    await userEvent.click(within(now()).getByRole('button', { name: 'The demo' }));
    // "Noted" stands for a few seconds only: whether it was said, not whether it is there at the moment somebody looks.
    await expect.poll(() => said.some((x) => x.startsWith('Noted')), SOON).toBe(true);
    await expect.poll(line, SOON).toBe('This Feed only asks. Your answers stay here.');
    expect((agent().list().feeds as { settings: Wire; work: { state: string; waiting: Wire[]; sent: Wire[] } }[])[0]).toMatchObject({ settings: { dispatch: 'off' }, work: { state: 'off', waiting: [], sent: [{ id: 'd0' }] } });
    expect(said.filter((x) => /Sent to|is waiting for your answer/.test(x))).toEqual([]);
    expect(await row()).toHaveAttribute('aria-checked', 'false');
  }, 40_000);

  test('a Feed that was made with an older agent is off; turned on, the next answer goes to the Bot', async () => {
    await open();
    agent().patch(id(), { dispatch: 'off' });
    await expect.poll(line, SOON).toBe('This Feed only asks. Your answers stay here.');
    const it_ = await row();
    expect(it_).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(it_!);
    expect(line()).toBe('Chief is waiting for your answer.');
    await expect.poll(() => (agent().list().feeds as { settings: Wire }[])[0]!.settings.dispatch, SOON).toBe('auto');
    await userEvent.click(within(now()).getByRole('button', { name: 'The demo' }));
    expect(line()).toBe('Sent to Chief. The result comes here as a card.Undo');
  }, 40_000);

  test('refused: it stands as it was, and the page says that it did not work', async () => {
    await open([reply(routes.update, answers.refused(409, 'busy'))]);
    await userEvent.click((await row())!);
    await expect.poll(line, SOON).toBe('Chief is waiting for your answer.');
    expect(await row()).toHaveAttribute('aria-checked', 'true');
    expect(document.body).toHaveTextContent(/did not work|not saved|couldn.t|could not/i);
  }, 40_000);

  test('an agent without the switch: no line for it', async () => {
    await open([reply(routes.list, () => { const [f] = agent().list().feeds as { settings: Wire }[]; const { dispatch: _, ...settings } = f!.settings; return answers.ok({ feeds: [{ ...f, settings }] }); }),
      reply(routes.cards, (req) => { const p = agent().cards(id(), 5, Number(req.query.since ?? 0)) as { feed: { settings: Wire } }; const { dispatch: _, ...settings } = p.feed.settings; return answers.ok({ ...p, feed: { ...p.feed, settings } }); })]);
    expect(await row()).toBeNull();
  }, 40_000);

  test('read from `settings.dispatch`, sent under that name, and a word this page does not know is no switch', () => {
    const engine = new SampleEngine();
    const wire = engine.create({ name: 'A', goal: 'B', bots: ['chief'], models: SAMPLE_MODELS.auto });
    const read = (dispatch?: unknown): unknown => feedOf({ ...wire, settings: { ...wire.settings as Wire, ...(dispatch === undefined ? {} : { dispatch }) } }).settings.dispatch;
    expect([read('auto'), read('off'), read('sometimes'), read()]).toEqual(['auto', 'off', undefined, undefined]);
  });
  test('while it is being turned the line goes by the press; a Feed without a Bot stays one', () => {
    const work = (state: Work['state']): Work => ({ state, bot: 'chief', sendsAt: null, trouble: '', waiting: [], sent: [], onTheWay: null });
    expect([turned(work('idle'), 'off')?.state, turned(work('off'), 'auto')?.state, turned(work('waits'), 'auto')?.state, turned(work('no_bot'), 'off')?.state, turned(work('idle'), null)?.state, turned(null, 'off')]).toEqual(['off', 'idle', 'waits', 'no_bot', 'idle', null]);
  });
});

// ── 3. an idea ───────────────────────────────────────────────────────────────────

test('"Good idea" is followed further than "Sent": the first version names it idea:<card id>, and says it for the message', async () => {
  await open(firstVersion());
  await userEvent.click(within(now()).getByRole('button', { name: 'Later' }));
  await userEvent.click(within(now()).getByRole('button', { name: 'Later' }));
  expect(title()).toMatch(/^17 people asked/);
  const place = now().dataset.feedStop!;
  await userEvent.click(within(now()).getByRole('button', { name: 'Good idea, do it' }));
  await expect.poll(() => (agent().list().feeds as { work: { sent: { items: { id: string }[] }[] } }[])[0]!.work.sent[0]!.items[0]!.id, SOON).toMatch(/^idea:card_/);
  // Back on the card itself: the line speaks of that answer alone.
  await expect.poll(() => now().dataset.feedStop, SOON).not.toBe(place);
  await userEvent.keyboard('{ArrowUp}');
  await expect.poll(() => now().dataset.feedStop, SOON).toBe(place);
  const said: string[] = [];
  await expect.poll(() => { if (said.at(-1) !== line()) said.push(line()); return line(); }, SOON).toMatch(/^Chief answered: The reply is written\./);
  expect(said).toContain('Chief is working on it.');
}, 40_000);

test.each([['an idea', 'idea', 'idea:c7', 'good'], ['"Not like this" on a finished card', 'outcome', 'outcome:c7:9', 'not_for_me']] as const)('%s is found by the name the engine gives it', (_, kind, name, press) => {
  const card = { id: 'c7', kind, place: '', title: 'T' } as Card;
  const work = (state: string): Work => workOf({ state: 'idle', bot: 'chief', sends_at: null, trouble: '', waiting: [], sent: [{ id: 'd3', message: 'msg_81', at: '2026-12-27T03:00:00Z', state, turn: 'turn_40', reply: state === 'answered' ? 212 : 0, text: state === 'answered' ? 'It is done.' : '', items: [{ id: name, what: 'wanted', question: 'T', value: '', before: '' }] }] })!;
  const given: Record<string, Given> = { c7: { key: 'k', card, press: { kind: press, value: 'x' }, stands: 'taken' } };
  const looks: Looks = { fresh: [], cardOf: () => undefined, isAhead: () => false };
  const say = (state: string) => sayOf({ given, feed: { work: work(state) } as Feed } satisfies Pick<DeckState, 'given' | 'feed'>, card, looks);
  expect([say('sent')?.is, say('working')?.is, say('answered')?.is, say('over')?.is]).toEqual(['sent', 'working', 'answered', 'over']);
});

// ── 4. the answer the Bot would take ─────────────────────────────────────────────

describe('"Chief would take this"', () => {
  const Q = {
    id: 'c60', kind: 'question', from: 'made', bot: 'chief', state: 'waiting', title: 'What should one refill cost?', body: '', can: ['choice', 'own', 'skip', 'unsure'], place: 'price', answers_point: 0, outcomes: [],
    choices: [{ id: 'a', text: '$14', sub: 'the wax costs you $5' }, { id: 'b', text: '$18', sub: '' }],
    suggested: { choice: 'b', text: '$18', reason: 'Others ask that much.', source: 'the web', by: 'Hoody AI', sure: 0.9, care: '', proposal: false },
  };
  test('it reads `recommended`, and what Hoody AI has suggested says nothing of the Bot', () => {
    expect(cardOf({ ...Q, recommended: 'a' })).toMatchObject({ recommended: 'a' });
    expect(cardOf({ ...Q, recommended: '' })).not.toHaveProperty('recommended');
    expect(cardOf(Q)).not.toHaveProperty('recommended');
  });
  test.each([['recommended: "a"', { recommended: 'a' }, [true, false]], ['none is sent', {}, [false, false]]])('on the page, %s', async (_, more, takes) => {
    await open(firstVersion({ ...Q, ...more }));
    expect(title()).toBe('What should one refill cost?');
    const all = within(now()).getAllByRole('button', { name: /^\$/ });
    expect(all.map((x) => /Chief would take this/.test(x.textContent))).toEqual(takes);
    // The reason stands with the answer, in the engine's own words for it.
    expect(all[0]).toHaveTextContent('the wax costs you $5');
  }, 40_000);
});
