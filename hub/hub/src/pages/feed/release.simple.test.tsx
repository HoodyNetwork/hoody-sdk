// drawn: which way stands open after a press (Undo, the menu, the answers) is seen only on the running page
// Small things people met in the running Feed: Undo that went away, a way to "Made" that was none, "Sent" where nothing went out.
import { cryptIdleForTests } from '@core/cryptStore';
import { answers, reply, type FixtureRule } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import { moreButton } from './testRig';
import type { Outcome } from './types';
import { wentPast } from './work';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); await cryptIdleForTests(); });

const SOON = { timeout: 10_000 };
const PAGE = 'Your page is up. What should visitors see first?';
const NEXT = 'Two first lines for it. Which one sounds like you?';
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => document.querySelector('[data-now]')?.getAttribute('aria-label') ?? '';
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const press = async (name: string): Promise<void> => { await userEvent.click(within(now()).getByRole('button', { name })); };
const open = async (state: string, rules: FixtureRule[] = []): Promise<void> => {
  await renderPage(page, { state, path: '/feed', rules });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-card]') !== null, SOON).toBe(true);
};

test('an answer, then "Later" on the next card at once: Undo stands there still, and takes the answer back', async () => {
  await open('chief');
  await press('The demo');
  await expect.poll(title, SOON).toBe(NEXT);
  await press('Later');
  await expect.poll(title, SOON).not.toBe(NEXT);
  expect(line()).toMatch(/^Sent to Chief.*Undo$/);
  await userEvent.click(screen.getByRole('button', { name: 'Undo: The demo' }));
  await expect.poll(title, SOON).toBe(PAGE);
  expect(within(now()).getByRole('button', { name: 'The demo' })).toBeEnabled();
  expect(engineOf('chief')!.feeds[0]!.cards.find((c) => c.title === PAGE)!.answer).toBeNull();
}, 30_000);

describe('what is said of a card one goes past', () => {
  const made = (state: Outcome['state']): Outcome[] => [{ state } as Outcome];
  test('a draft of the Feed is found under Made; what a Bot finished is not, so nothing is said; what is not done comes back', () => {
    expect(wentPast({ kind: 'result' })).toEqual({ is: 'next' });
    expect(wentPast({ kind: 'outcome', outcomes: made('done') })).toBeNull();
    expect(wentPast({ kind: 'outcome', outcomes: made('not_done') })).toEqual({ is: 'later' });
    expect(wentPast({ kind: 'question' })).toEqual({ is: 'later' });
  });
});

test('the list of made things cannot be read: "Made" stands in the menu, and its sheet can try again', async () => {
  await open('chief', [reply(routes.made, answers.refused(500, 'internal'))]);
  await expect.poll(async () => {
    await userEvent.click(moreButton()!);
    if (screen.queryByRole('menuitem', { name: 'Made' })) return true;
    await userEvent.keyboard('{Escape}');
    return false;
  }, { ...SOON, interval: 200 }).toBe(true);
  await userEvent.click(screen.getByRole('menuitem', { name: 'Made' }));
  expect(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Try again' }, SOON)).toBeEnabled();
}, 30_000);

test('with a connection the pressed answer says "Sent"', async () => {
  await open('chief');
  const first = now();
  await press('The demo');
  expect(first.querySelector('[data-feed-just]')).toHaveTextContent('Sent');
}, 30_000);
test('without a connection it says nothing there: the line says that the answer is kept here', async () => {
  let isGone = false;
  await open('chief', [reply(routes.cards, (req) => (isGone ? answers.lost() : answers.ok(engineOf('chief')!.cards(String(engineOf('chief')!.feeds[0]!.wire.id), 5, Number(req.query.since ?? 0))))), reply(routes.answer, () => answers.lost())]);
  isGone = true;
  await expect.poll(line, SOON).toMatch(/connection/i);
  const card = now();
  await press('The demo');
  expect(card.querySelector('[data-picked]')).toHaveTextContent('The demo');
  expect(card.querySelector('[data-feed-just]')).toBeNull();
  expect(line()).not.toMatch(/Sent/);
}, 30_000);

test('"Later" and "Ignore" side by side: one line says what the two do; a finished card has none', async () => {
  await open('chief');
  expect(now().querySelector('[data-feed-tells]')).toHaveTextContent("Later: it comes back. Ignore: it won't.");
  await press('In my words');
  expect(now().querySelector('[data-feed-tells]')).toBeNull();
  document.body.replaceChildren();
  dropDecks();
  await open('outNothing');
  expect(now().querySelector('[data-feed-tells]')).toBeNull();
}, 30_000);

test.each(['idea', 'question'])('an older agent, and a card one went past (%s): only a question still takes an answer', async (kind) => {
  await open('olderAgent', kind === 'question' ? [] : [reply(routes.cards, (req) => {
    const engine = engineOf('olderAgent')!;
    const said = engine.cards(String(engine.feeds[0]!.wire.id), 5, Number(req.query.since ?? 0));
    return answers.ok({ ...said, cards: (said.cards as Record<string, unknown>[]).map((c) => ({ ...c, kind, can: ['good', 'not_for_me', 'skip'], choices: [], show: undefined })) });
  })]);
  expect(now().querySelector('[data-feed-card]')).toHaveAttribute('data-feed-card', kind);
  const before = title();
  expect(now().querySelector('[data-feed-answers]')).not.toBeNull();
  await press('Later');
  await expect.poll(title, SOON).not.toBe(before);
  await userEvent.keyboard('{ArrowUp}');
  await expect.poll(title, SOON).toBe(before);
  expect(now().querySelector('[data-feed-answers]') !== null).toBe(kind === 'question');
  expect(within(now()).queryByRole('button', { name: 'Ignore' })).toBeNull();
  // Its key does no more than the button that is not there.
  await userEvent.keyboard('i');
  expect(document.querySelector('[data-ignored]')).toBeNull();
  expect(title()).toBe(before);
}, 30_000);
