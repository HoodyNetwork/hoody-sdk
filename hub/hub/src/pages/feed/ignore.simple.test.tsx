// drawn: where the keyboard is and which card stands there after a press on Ignore, only the drawn page knows
// "Ignore" as somebody uses it: one quiet button on every card that asks or proposes something, one key, Undo in the line, and the
// card under "Earlier cards". What becomes of an ignored card in the line of cards: line.simple.test.tsx.
import { cryptIdleForTests } from '@core/cryptStore';
import { answers, reply, type FixtureRequest } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { dropDecks, keyOut } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { ignoreOf, isAnswered, isIgnored } from './ignore';
import page from './page';
import { routes } from './routes';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); await cryptIdleForTests(); });

const SOON = { timeout: 12_000 };
const PAGE = 'Your page is up. What should visitors see first?';
const NEXT = 'Two first lines for it. Which one sounds like you?';
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const names = (): string[] => within(now()).getAllByRole('button').map((x) => x.textContent);
const press = async (name: string): Promise<void> => { await userEvent.click(within(now()).getByRole('button', { name })); };
const part = (req: FixtureRequest, n: number): string => decodeURIComponent(req.path.split('/')[n] ?? '');
type Body = Record<string, unknown>;

async function open(state = 'chief', without: readonly string[] = [], cardsOf?: string) {
  const sent: string[] = [];
  const less = (raw: Body): Body => ({ ...raw, cards: (raw.cards as Body[]).map((c) => ({ ...c, ...(cardsOf === undefined ? {} : { bot: cardsOf }), can: [...(c.can as string[]).filter((k) => !without.includes(k)), ...(without.length > 0 && c.kind === 'idea' ? ['not_for_me'] : [])] })) });
  await renderPage(page, {
    state, path: '/feed', rules: [
      reply(routes.cards, (req) => { const e = engineOf(state)!; return answers.ok(less(e.cards(e.feeds[0]!.wire.id, 5, Number(req.query.since ?? 0)))); }),
      reply(routes.answer, (req) => {
        const e = engineOf(state)!;
        const body = req.body as Body;
        sent.push(String(body.kind));
        const out = e.answer(e.feeds[0]!.wire.id, part(req, 4), keyOut(part(req, 4))!, without.length > 0 && body.kind === 'not_for_me' ? { ...body, kind: 'ignore' } : body) as { card: Body; page: Body };
        return answers.ok({ ...out, page: less(out.page) });
      }),
    ],
  });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-card]') !== null, SOON).toBe(true);
  return sent;
}
const work = (): { waiting: unknown[]; sent: { id: string }[] } => (engineOf('chief')!.list().feeds as { work: ReturnType<typeof work> }[])[0]!.work;

test('one press: the next card is there at once, the line says "Ignored.", and the Bot hears nothing', async () => {
  const sent = await open();
  expect(names()).toEqual(['Look at it', 'The demo', 'The price', 'One sentence about what it does', 'In my words', 'Ignore', 'Later']);
  await press('Ignore');
  // At once, and not after a moment as with an answer.
  expect(title()).toBe(NEXT);
  expect(line()).toBe('Ignored. It does not come back in this Feed.Undo');
  await expect.poll(() => sent, SOON).toEqual(['ignore']);
  await expect.poll(line, SOON).toBe('Chief is waiting for your answer.');
  expect(work()).toMatchObject({ waiting: [], sent: [{ id: 'd0' }] });
}, 30_000);

test('Undo in the line: the card is there again, open', async () => {
  await open();
  await press('Ignore');
  await userEvent.click(screen.getByRole('button', { name: 'Undo: Ignore' }));
  await expect.poll(title, SOON).toBe(PAGE);
  expect(names()).toContain('Ignore');
  expect(now().querySelector('[data-ignored]')).toBeNull();
}, 30_000);

test('an idea has "Good idea" and "Ignore", and no third word for the same', async () => {
  await open();
  await press('Later');
  await press('Later');
  expect(title()).toMatch(/^17 people asked/);
  expect(names()).toEqual(['Look at it', 'Good idea, do it', 'In my words', 'Ignore', 'Next']);
}, 30_000);

test.each([['outPage', false], ['outNotDone', false], ['outSaid', false], ['outAsks', true], ['goesOn', true]])('%s: it can be ignored, %s', async (state, can) => {
  await open(state);
  expect(names().includes('Ignore')).toBe(can);
  // Always beside "Later".
  if (can) expect(names().slice(-2)).toEqual(['Ignore', 'Later']);
}, 30_000);

test('one key does the same, once for each press, and never while somebody writes', async () => {
  await open();
  await userEvent.keyboard('i');
  expect(title()).toBe(NEXT);
  expect(line()).toBe('Ignored. It does not come back in this Feed.Undo');
  await press('In my words');
  await userEvent.type(within(now()).getByRole('textbox', { name: 'In your words' }), 'fifi');
  expect(within(now()).getByRole('textbox', { name: 'In your words' })).toHaveValue('fifi');
  expect(title()).toBe(NEXT);
}, 30_000);

test('one goes back to it: it says "Ignored", still takes an answer, and is not left for later', async () => {
  const sent = await open();
  await press('Ignore');
  await userEvent.keyboard('{ArrowUp}');
  await expect.poll(title, SOON).toBe(PAGE);
  expect(now()).toHaveTextContent('Ignored');
  expect(now()).not.toHaveTextContent('Left for later');
  expect(names()).toEqual(['Look at it', 'The demo', 'The price', 'One sentence about what it does', 'In my words', 'Next']);
  // To go past it once more says nothing new.
  await press('Next');
  await userEvent.keyboard('{ArrowUp}');
  await press('The demo');
  await expect.poll(() => sent, SOON).toEqual(['ignore', 'choice']);
  await expect.poll(() => (work().waiting as { value: string }[]).map((x) => x.value), SOON).toEqual(['The demo']);
}, 30_000);

test('"Earlier cards": it stands there as "Ignored", and one press leads to it', async () => {
  await open();
  await press('Ignore');
  await press('Later');
  await userEvent.click(screen.getByRole('button', { name: 'More' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Earlier cards' }));
  const sheet = await screen.findByRole('dialog');
  // The one that was only gone past does not stand there.
  expect(within(sheet).getAllByRole('button', { name: /^Go to the card/ })).toHaveLength(1);
  expect(sheet).toHaveTextContent(`${PAGE}Ignored`);
  await userEvent.click(within(sheet).getByRole('button', { name: `Go to the card “${PAGE}”` }));
  await expect.poll(title, SOON).toBe(PAGE);
}, 30_000);

test('five in a row: no question why, no message, only the line', async () => {
  await open();
  const words: string[] = [];
  for (let i = 0; i < 5; i++) {
    const was = title();
    await press('Ignore');
    expect(title()).not.toBe(was);
    words.push(line());
    expect(screen.queryByRole('dialog')).toBeNull();
    // Always a card of the story, with its own answers.
    expect(now().querySelector('[data-feed-card="question"], [data-feed-card="idea"]')).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  }
  expect(new Set(words)).toEqual(new Set(['Ignored. It does not come back in this Feed.Undo']));
}, 30_000);

test('an agent that does not know it yet: an idea is ignored by its "not for me", and a question shows no button', async () => {
  const sent = await open('chief', ['ignore']);
  expect(names().slice(-2)).toEqual(['In my words', 'Later']);
  await userEvent.keyboard('i');
  expect(title()).toBe(PAGE);
  await press('Later');
  await press('Later');
  expect(names()).toEqual(['Look at it', 'Good idea, do it', 'In my words', 'Ignore', 'Next']);
  await press('Ignore');
  expect(line()).toBe('Ignored. It does not come back in this Feed.Undo');
  await expect.poll(() => sent.at(-1), SOON).toBe('not_for_me');
}, 30_000);

test('what counts as ignored, and what as an answer', () => {
  const press_ = (kind: 'question' | 'idea' | 'outcome' | 'notice', can: string[]) => ignoreOf({ kind, can: can as never })?.kind ?? null;
  expect([press_('question', ['choice', 'ignore']), press_('question', ['choice']), press_('idea', ['good', 'not_for_me']), press_('idea', ['good', 'not_for_me', 'ignore']), press_('idea', ['good']), press_('outcome', ['good', 'not_for_me', 'ignore']), press_('notice', ['ignore'])])
    .toEqual(['ignore', null, 'not_for_me', 'ignore', null, null, null]);
  expect([isIgnored({ kind: 'question' }, { kind: 'ignore' }), isIgnored({ kind: 'idea' }, { kind: 'not_for_me' }), isIgnored({ kind: 'outcome' }, { kind: 'not_for_me' }), isIgnored({ kind: 'question' }, { kind: 'skip' })]).toEqual([true, true, false, false]);
  expect([isAnswered({ kind: 'question' }, { kind: 'choice' }), isAnswered({ kind: 'outcome' }, { kind: 'not_for_me' }), isAnswered({ kind: 'question' }, { kind: 'ignore' }), isAnswered({ kind: 'question' }, { kind: 'skip' })]).toEqual([true, true, false, false]);
});
