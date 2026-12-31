// A Bot's agents under its row in the window of what works: up to three by name; of many only those that wait for the person, at most
// three, and one row with the number of the others leads to the Bot's page Tasks.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AgentsOf } from './Agents';

const world = vi.hoisted(() => ({ tasks: 0, chats: [] as Record<string, unknown>[] }));
vi.mock('../../menuWork', () => ({ useMenuBots: () => [{ key: 'chief', tasks: world.tasks }], useAllMenuChats: () => [...world.chats] }));
vi.mock('../../pageLinks', () => ({ usePageLink: () => ({ href: '/ai' }) }));

const agent = (n: number, waiting = false, bot = 'chief') => ({ tail: `/c/${bot}-${n}`, title: `${bot} ${n}`, active: true, waiting, bot, provider: 'claude' });
const rows = (tasks: number, chats: Record<string, unknown>[], href = '/bots?sel=chief') => {
  Object.assign(world, { tasks, chats });
  render(<AgentsOf bot="chief" name="Chief" href={href} close={() => {}} />);
  const list = screen.queryByRole('list', { name: 'Agents of Chief' });
  return list ? within(list).getAllByRole('link').map((x) => [x.textContent ?? '', x.getAttribute('href') ?? '']) : [];
};
afterEach(cleanup);

it('up to three by name, those that wait first, none of another Bot', () => {
  expect(rows(2, [agent(1), agent(2, true), agent(3, true, 'scout')])).toEqual([['chief 2Waits for you', '/ai/c/chief-2'], ['chief 1Working', '/ai/c/chief-1']]);
});

it('30 at work: the one that waits and the way to the others', () => {
  const got = rows(30, [...Array.from({ length: 29 }, (_, i) => agent(i)), agent(99, true)]);
  expect(got).toEqual([['chief 99Waits for you', '/ai/c/chief-99'], ['29 more tasks', '/bots?sel=chief&tab=work']]);
});

it('many that wait: three of them, then the way to the others', () => {
  const got = rows(30, Array.from({ length: 30 }, (_, i) => agent(i, i < 9)), '/bots?sel=chief&tab=work');
  expect(got).toHaveLength(4);
  expect(got[3]).toEqual(['27 more tasks', '/bots?sel=chief&tab=work']);
});

it("none waits: one row with the Bot's own number, also where the chats read so far are fewer", () => {
  expect(rows(200, Array.from({ length: 12 }, (_, i) => agent(i))).map(([text]) => text)).toEqual(['200 tasks at work']);
});

it('nothing at work: no list', () => {
  expect(rows(0, [])).toEqual([]);
});
