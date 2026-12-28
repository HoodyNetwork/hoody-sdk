// drawn: it looks at every single drawing of the page for one that shows an earlier state again
// After a finished step never the earlier state again, not even for a moment. Every drawing is written down while a read that was
// taken before the third answer comes in late: after the agent has confirmed that answer, and while the answer is still on its way.
import { cryptIdleForTests } from '@core/cryptStore';
import { answers, reply, type FixtureRequest } from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { dropDecks } from './data';
import type { DeckState, Outgoing } from './deck';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import type { Card, Feed, Work } from './types';
import { onTheWay, workNow } from './work';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); await cryptIdleForTests(); });

const SOON = { timeout: 5000 };
const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
const part = (req: FixtureRequest, n: number): string => decodeURIComponent(req.path.split('/')[n] ?? '');
/** A door that is opened once. */
const door = (): { open: () => void; opened: Promise<void> } => {
  let open = (): void => undefined;
  const opened = new Promise<void>((r) => { open = r; });
  return { open: () => open(), opened };
};

const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
interface Drawn { card: number; answered: number; onTheWay: number; line: string }
const drawn = (): Drawn => {
  const line = document.querySelector('[data-feed-line]')?.textContent ?? '';
  return { card: Number(now().dataset.feedStop), answered: document.querySelectorAll('[data-answered]').length, onTheWay: Number(/^(\d+) things/.exec(line)?.[1] ?? (line.startsWith('Sent to') ? 1 : 0)), line };
};

test.each([['after the agent has confirmed the third answer', false], ['while the third answer is still on its way', true]])('an older read that comes in %s never wins', async (_, isOnItsWay) => {
  const read = door();
  const answer = door();
  let reads = 0;
  let isHeld = false;
  let older: unknown = null;
  const engine = () => engineOf('chief')!;
  const feed = (): string => engine().feeds[0]!.wire.id;
  const rules = [
    reply(routes.cards, async (req) => {
      const n = ++reads;
      // The second read is the older one: what it holds was true after two answers, and it arrives when the door opens.
      if (n === 2) {
        await read.opened;
        return answers.ok(older);
      }
      if (n > 2) await sleep(150);
      return answers.ok(engine().cards(feed(), 5, Number(req.query.since ?? 0)));
    }),
    reply(routes.answer, async (req) => {
      const card = part(req, 4);
      const out = engine().answer(feed(), card, JSON.stringify([card, req.body]), req.body as Record<string, unknown>);
      if (isHeld) await answer.opened;
      return answers.ok(out);
    }),
  ];
  await renderPage(page, { state: 'chief', path: '/feed', rules });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-answers] button') !== null, SOON).toBe(true);
  const press = async (n: number): Promise<void> => {
    await userEvent.click(now().querySelector<HTMLElement>('[data-feed-answers] button')!);
    await expect.poll(() => drawn().card, SOON).toBe(n);
  };
  await press(1);
  await press(2);
  await expect.poll(() => engine().feeds[0]!.answered, SOON).toBe(2);
  await sleep(100);
  older = structuredClone(engine().cards(feed(), 5, 0));
  isHeld = isOnItsWay;

  const all: Drawn[] = [];
  const watch = new MutationObserver(() => { all.push(drawn()); });
  watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  await press(3);
  if (!isOnItsWay) await expect.poll(() => (document.querySelector('[data-feed-run]') ? engine().feeds[0]!.answered : 0), SOON).toBe(3);
  await sleep(100);
  const readsBefore = reads;
  read.open();
  // It has come in: the next read was asked for.
  await expect.poll(() => reads, SOON).toBeGreaterThan(readsBefore);
  await sleep(300);
  answer.open();
  await sleep(500);
  watch.disconnect();

  const from = all.findIndex((x) => x.answered === 3);
  expect(from).toBeGreaterThanOrEqual(0);
  const after = [...all.slice(from), drawn()];
  expect(after.filter((x) => x.answered < 3 || x.onTheWay < 3)).toEqual([]);
  expect(after.map((x) => x.card)).toEqual([...after.map((x) => x.card)].sort((a, b) => a - b));
  expect(drawn()).toMatchObject({ card: 3, answered: 3, onTheWay: 3 });
}, 30_000);

test('Undo counts from its press on, before the agent has said anything', async () => {
  const back = door();
  await renderPage(page, { state: 'chief', path: '/feed', rules: [reply(routes.undo, async () => { await back.opened; return answers.ok(engineOf('chief')!.undo(engineOf('chief')!.feeds[0]!.wire.id, '')); })] });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-answers] button') !== null, SOON).toBe(true);
  for (const n of [1, 2]) {
    await userEvent.click(now().querySelector<HTMLElement>('[data-feed-answers] button')!);
    await expect.poll(() => drawn().card, SOON).toBe(n);
  }
  await expect.poll(() => drawn().line, SOON).toBe('2 things on their wayUndo');
  await sleep(200);
  const all: Drawn[] = [];
  const watch = new MutationObserver(() => { all.push(drawn()); });
  watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  await userEvent.click(within(document.querySelector<HTMLElement>('[data-feed-line]')!).getByRole('button', { name: /^Undo/ }));
  await expect.poll(() => drawn().answered, SOON).toBe(1);
  await sleep(200);
  back.open();
  await sleep(300);
  watch.disconnect();
  const after = all.slice(all.findIndex((x) => x.answered === 1));
  expect(after.filter((x) => x.onTheWay > 1)).toEqual([]);
  expect(screen.queryByText('2 things on their way')).toBeNull();
}, 30_000);

test('what is on its way from here counts once, also while the agent names it already', () => {
  const card = (id: string): Card => ({ id, kind: 'question', place: '', title: id }) as Card;
  const out = (id: string): Outgoing => ({ type: 'answer', key: `key-${id}`, card: card(id), press: { kind: 'choice', value: 'Yes' }, revision: 1, tries: 1, notBefore: 0 });
  const back = (id: string): Outgoing => ({ type: 'undo', key: `key-${id}`, card: card(id), tries: 0, notBefore: 0 });
  const item = (id: string) => ({ id, what: 'decided', question: id, value: 'Yes', before: '' });
  const state = (work: Partial<Work>, outbox: Outgoing[]): Pick<DeckState, 'feed' | 'outbox'> =>
    ({ feed: { work: { state: 'idle', bot: 'chief', sendsAt: null, trouble: '', waiting: [], sent: [], onTheWay: null, ...work } } as unknown as Feed, outbox });
  const of = (work: Partial<Work>, outbox: Outgoing[]) => { const x = workNow(state(work, outbox))!; return [x.state, onTheWay(x)]; };
  expect(of({}, [out('a')])).toEqual(['waits', 1]);
  expect(of({ state: 'waits', waiting: [item('a')] }, [out('a')])).toEqual(['waits', 1]);
  expect(of({ state: 'waits', waiting: [item('a')], onTheWay: 4 }, [out('a'), out('b')])).toEqual(['waits', 5]);
  expect(of({ state: 'waits', waiting: [item('a')], onTheWay: 1 }, [back('a')])).toEqual(['idle', 0]);
  expect(of({}, [out('a'), back('a')])).toEqual(['idle', 0]);
  // With "Only ask me" the Bot hears of nothing by itself.
  expect(of({ state: 'off' }, [out('a')])).toEqual(['off', 0]);
});
