// A question that was skipped and comes back by itself: it can be answered where it stands. The sample engine (fixtures.ts)
// answers.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { cardStands } from './testRig';

const FIRST = 'January is empty. Shall we start with refills?';
const STATE = 'running';
const feed = () => engineOf(STATE)!.feeds[0]!;
const place = () => feed().places.find((p) => p.id === feed().cards.find((c) => c.title === FIRST)!.place)!;
const choices = () => feed().cards.find((c) => c.title === FIRST)!.choices;
const title = () => document.querySelector('[data-feed-question]')?.textContent ?? '';
const kind = () => document.querySelector('[data-feed-card]')?.getAttribute('data-feed-card') ?? '';
const answers = () => [...document.querySelectorAll<HTMLElement>('[data-feed-answers] button')];
const press = async (name: string): Promise<void> => {
  await cardStands();
  await userEvent.click(await screen.findByRole('button', { name }, { timeout: 5000 }));
};

/** The first question is the only one left, new ones take an hour; it is skipped, and gone on until it comes back. */
const back = async (): Promise<void> => {
  const r = await renderPage(page, { state: STATE, path: '/feed' });
  await screen.findByText(FIRST, undefined, { timeout: 5000 });
  const f = feed();
  const first = f.cards.find((c) => c.title === FIRST)!;
  for (const c of f.cards) if (c !== first && c.state === 'waiting') c.state = 'skipped';
  f.places = f.places.filter((p) => p.id === first.place);
  f.jobs = [{ kind: 'cards', title: 'New questions', made: '', since: Date.now(), until: Date.now() + 3_600_000 }];
  engineOf(STATE)!.bump(f);
  r.unmount();
  dropDecks();
  await renderPage(page, { state: STATE, path: '/feed' });
  await screen.findByText(FIRST, undefined, { timeout: 5000 });
  await press('Skip');
  for (let i = 0; i < 6 && kind() !== 'own-open'; i++) {
    await expect.poll(kind).toMatch(/^own-/);
    if (kind() !== 'own-open') await press('Next');
  }
  expect(kind()).toBe('own-open');
  await cardStands();
};

const start = () => {
  dropDecks();
  resetFixtureServer();
};
beforeEach(start);
afterEach(start);

describe('a skipped question that comes back', () => {
  it('stands there in its own words, says why, and has its answers', async () => {
    await back();
    expect(title()).toBe(FIRST);
    expect(document.querySelector('[data-feed-card]')).toHaveTextContent('Still open. You skipped this.');
    expect(answers().length).toBeGreaterThan(1);
    expect(screen.queryByRole('button', { name: 'Answer it on the Map' })).toBeNull();
  });

  it('an answer is on the Map, the next card comes, and the line above says what was answered', async () => {
    await back();
    const said = choices()[0]!.text;
    await userEvent.click(answers()[0]!);
    await expect.poll(() => place().state).toBe('decided');
    expect(place().value).toBe(said);
    await expect.poll(title).not.toBe(FIRST);
    await expect.poll(() => document.querySelector('[data-feed-note]')?.textContent).toContain(said);
  });

  it('the keys 1 to 4 answer it too', async () => {
    await back();
    const said = choices()[1]!.text;
    await userEvent.keyboard('2');
    await expect.poll(() => place().value).toBe(said);
  });

  it('one’s own words are written on the Map, at this question', async () => {
    await back();
    await press('In my words');
    expect(await screen.findByRole('dialog', undefined, { timeout: 5000 })).toHaveTextContent('Map');
    expect(await screen.findByRole('textbox', undefined, { timeout: 5000 })).toBeVisible();
  });

  it('answered on the Map meanwhile: the card says so and offers no answer that would write over it', async () => {
    await back();
    await press('In my words');
    const box = await screen.findByRole('textbox', undefined, { timeout: 5000 });
    await userEvent.clear(box);
    await userEvent.type(box, 'Only on Mondays');
    await userEvent.click(await screen.findByRole('button', { name: 'Use this' }));
    // At once, before the Map is read again: on a wide page the card stands beside it.
    await expect.poll(() => document.querySelector('[data-feed-card]')?.textContent).toContain('Decided: Only on Mondays');
    expect(title()).toBe(FIRST);
    expect(answers()).toEqual([]);
    await userEvent.click(screen.getAllByRole('button', { name: /^Close/ })[0]!);
    await expect.poll(() => document.querySelector('[role=dialog]')).toBeNull();
    await cardStands();
    await userEvent.keyboard('1');
    await new Promise((r) => setTimeout(r, 1000));
    expect(place().value).toBe('Only on Mondays');
    await press('Next');
    await expect.poll(title).not.toBe(FIRST);
  });

  it('an answer that could not be written leaves the question there, and says so', async () => {
    await back();
    const f = feed();
    f.places = [];
    await userEvent.click(answers()[0]!);
    expect(await screen.findByRole('alert', undefined, { timeout: 5000 })).toBeVisible();
    expect(title()).toBe(FIRST);
    expect(answers()[0]).toBeEnabled();
  });
});
