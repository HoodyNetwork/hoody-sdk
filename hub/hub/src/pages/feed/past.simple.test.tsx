// drawn: that each button a card offers is one the agent takes shows only when the button itself is pressed
// Gone past, back again, and pressed: every kind of card still takes its answer then, as its buttons say. Lost once: the agent took
// that for a question only, the page offered the buttons on every card, and this sample was kinder than the agent. It decides now
// exactly as the agent does (sampleEngine.ts takesLater).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, userEvent, within } from '@app/testing';
import { dropDecks } from './data';
import { EngineError } from './sampleEngine';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { onScreen } from './testRig';

const start = (): void => {
  dropDecks();
  resetFixtureServer();
};
beforeEach(start);
afterEach(start);

const SOON = { timeout: 12_000 };
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const feedOf = (state: string) => engineOf(state)!.feeds[0]!;
const cardOf = (state: string, id: string) => feedOf(state).cards.find((c) => c.id === id)!;

/** The state it stands in, its kind, the button that is pressed on it, and the answer the agent gets. */
const KINDS = [
  ['running', 'question', /^Landing page/, 'choice'],
  ['idea', 'idea', /^Good idea/, 'good'],
  ['draftCard', 'result', /^Looks good/, 'good'],
  ['take', 'take', /^Take them/, 'take_all'],
  ['forYou', 'for_you', /^All fine/, 'all_fine'],
] as const;

/** Opens it, goes past its first card and comes back to it. Answers the card's id. */
async function pastAndBack(state: string, kind: string): Promise<string> {
  await renderPage(page, { state, path: '/feed' });
  await expect.poll(onScreen, SOON).not.toBeNull();
  expect(onScreen()).toHaveAttribute('data-feed-card', kind);
  const asked = title();
  const { id } = feedOf(state).cards.find((c) => c.kind === kind && c.state === 'waiting')!;
  await userEvent.keyboard('{ArrowDown}');
  await expect.poll(title, SOON).not.toBe(asked);
  await expect.poll(() => cardOf(state, id).answer?.kind, SOON).toBe('skip');
  await userEvent.keyboard('{ArrowUp}');
  await expect.poll(title, SOON).toBe(asked);
  return id;
}

describe('gone past, back, and pressed', () => {
  it.each(KINDS)('%s: the agent takes the answer to the %s', async (state, kind, button, answer) => {
    const id = await pastAndBack(state, kind);
    await userEvent.click(within(now()).getByRole('button', { name: button }));
    await expect.poll(() => cardOf(state, id).answer?.kind, SOON).toBe(answer);
    expect(cardOf(state, id).state).toBe('answered');
    expect(document.body).not.toHaveTextContent('did not need this any more');
  }, 40_000);

  it('outPage: a finished thing of the Bot as well', async () => {
    const id = await pastAndBack('outPage', 'outcome');
    await userEvent.click(within(now()).getByRole('button', { name: /^Looks good/ }));
    await expect.poll(() => cardOf('outPage', id).answer?.kind, SOON).toBe('good');
  }, 40_000);

  // It is kept at the Bot, which knows no going past: the agent before took it as well.
  it.each([false, true])('notice: the answer is taken (the agent as it was before: %s)', async (isBefore) => {
    const id = await pastAndBack('notice', 'notice');
    engineOf('notice')!.isBefore1228 = isBefore;
    await userEvent.click(within(now()).getByRole('button', { name: /^Repair it/ }));
    await expect.poll(() => cardOf('notice', id).answer?.kind, SOON).toBe('repair');
    expect(document.body).not.toHaveTextContent('did not need this any more');
  }, 40_000);

  it('taken back again: it is a card gone past, not one that waits, and still takes its answer', async () => {
    const id = await pastAndBack('draftCard', 'result');
    const press = async (): Promise<void> => {
      await userEvent.click(within(now()).getByRole('button', { name: /^Looks good/ }));
      await expect.poll(() => cardOf('draftCard', id).answer?.kind, SOON).toBe('good');
    };
    await press();
    const e = engineOf('draftCard')!;
    const page = e.undo(String(feedOf('draftCard').wire.id), '');
    expect(cardOf('draftCard', id)).toMatchObject({ state: 'skipped', answer: { kind: 'skip' } });
    expect((page.cards as { id: string }[]).map((c) => c.id)).not.toContain(id);
    e.answer(String(feedOf('draftCard').wire.id), id, 'once more', { kind: 'good' });
    expect(cardOf('draftCard', id).state).toBe('answered');
    expect(() => e.answer(String(feedOf('draftCard').wire.id), id, 'and again', { kind: 'good' })).toThrow(new EngineError(409, 'card_closed', { state: 'answered' }));
  }, 40_000);

  it('a second time past is refused, on every kind', async () => {
    for (const [state, kind] of KINDS) {
      const view = await renderPage(page, { state, path: '/feed' });
      await expect.poll(onScreen, SOON).not.toBeNull();
      const f = feedOf(state);
      const { id } = f.cards.find((c) => c.kind === kind && c.state === 'waiting')!;
      const skip = (key: string) => () => engineOf(state)!.answer(String(f.wire.id), id, key, { kind: 'skip' });
      expect(skip('one')).not.toThrow();
      expect(skip('two')).toThrow(new EngineError(409, 'card_closed', { state: 'skipped' }));
      view.unmount();
      start();
    }
  }, 60_000);

  it('a draft that went out of date meanwhile takes none, and its card says so', async () => {
    const id = await pastAndBack('draftCard', 'result');
    feedOf('draftCard').made.find((m) => m.id === cardOf('draftCard', id).made)!.stale = true;
    await userEvent.click(within(now()).getByRole('button', { name: /^Looks good/ }));
    await expect.poll(() => document.body.textContent, SOON).toContain('did not need this any more');
    expect(cardOf('draftCard', id).answer?.kind).toBe('skip');
  }, 40_000);
});

describe('the agent as it was until 28 December', () => {
  it.each(KINDS.filter(([, kind]) => kind !== 'question'))('%s: refuses the answer to the %s, and the page does not look as if it had been taken', async (state, kind, button) => {
    await renderPage(page, { state, path: '/feed' });
    await expect.poll(onScreen, SOON).not.toBeNull();
    engineOf(state)!.isBefore1228 = true;
    const { id } = feedOf(state).cards.find((c) => c.kind === kind && c.state === 'waiting')!;
    const asked = title();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(() => cardOf(state, id).answer?.kind, SOON).toBe('skip');
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe(asked);
    await userEvent.click(within(now()).getByRole('button', { name: button }));
    await expect.poll(() => document.body.textContent, SOON).toContain('did not need this any more');
    expect(cardOf(state, id).answer?.kind).toBe('skip');
  }, 40_000);

  it('the sample itself: the same press, taken from a question and refused with the agent’s own code from an idea', async () => {
    for (const [state, kind, body, isTaken] of [
      ['running', 'question', { kind: 'own', text: 'A page' }, true],
      ['idea', 'idea', { kind: 'good' }, false],
    ] as const) {
      const view = await renderPage(page, { state, path: '/feed' });
      await expect.poll(onScreen, SOON).not.toBeNull();
      const e = engineOf(state)!;
      e.isBefore1228 = true;
      const f = feedOf(state);
      const { id } = f.cards.find((c) => c.kind === kind && c.state === 'waiting')!;
      e.answer(String(f.wire.id), id, 'past', { kind: 'skip' });
      const again = (): unknown => e.answer(String(f.wire.id), id, 'again', body);
      if (isTaken) expect(again).not.toThrow();
      else expect(again).toThrow(new EngineError(409, 'card_closed', { state: 'skipped' }));
      view.unmount();
    }
  });
});
