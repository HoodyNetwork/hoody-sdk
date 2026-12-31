// The wall at rest: the list of computers is read again every few seconds, and nothing on the page is taken away and drawn anew by it.
import { expect, it } from 'vitest';
import { answers, containersRoute, fixtureWorld, queryClient, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const LONG = { timeout: 20_000 };
const LIMIT = 60_000;
const wall = () => screen.queryByRole('region', { name: strings.wall });
const readAgain = () => act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('/computers') }); });

/** How often the wall or a tile of it was taken off the page while `work` ran. */
async function takenAway(work: () => Promise<void>): Promise<number> {
  let n = 0;
  const count = (list: MutationRecord[]) => {
    for (const m of list) for (const x of m.removedNodes) if (x instanceof Element && (x.matches('section[aria-label], li') || x.querySelector('section[aria-label]'))) n++;
  };
  const watch = new MutationObserver(count);
  watch.observe(document.body, { childList: true, subtree: true });
  await work();
  count(watch.takeRecords());
  watch.disconnect();
  return n;
}

async function open() {
  let reads = 0, down = false;
  await renderPage(page, {
    path: '/browsers',
    rules: [reply(containersRoute, () => { reads++; return down ? answers.refused(500, 'INTERNAL_ERROR') : answers.ok({ data: { computers: [...fixtureWorld.computers] } }); })],
  });
  await waitFor(() => expect(wall()?.querySelector('li')).toBeTruthy(), LONG);
  return { reads: () => reads, breaks: (on: boolean) => { down = on; } };
}

it('three reads of the list take nothing off the wall', async () => {
  const { reads } = await open();
  const before = reads(), first = wall();
  expect(await takenAway(async () => { for (let i = 0; i < 3; i++) await readAgain(); })).toBe(0);
  expect(reads()).toBeGreaterThanOrEqual(before + 3);
  expect(wall()).toBe(first);
}, LIMIT);

it('an address that names a computer shows only its browsers, and a press shows all again', async () => {
  const [first] = fixtureWorld.computers.filter((c) => c.status === 'running');
  await renderPage(page, { path: '/browsers?computer=' + first!.id, rules: [reply(containersRoute, answers.ok({ data: { computers: [...fixtureWorld.computers] } }))] });
  await waitFor(() => expect(wall()?.querySelectorAll('li').length).toBeGreaterThan(0), LONG);
  const named = () => fixtureWorld.computers.filter((c) => c.id !== first!.id && wall()?.textContent?.includes(c.name));
  expect(named()).toEqual([]);
  const all = screen.getByRole('button', { name: strings.onlyOff.replace('{{name}}', first!.name) });
  expect(all).toHaveTextContent(strings.only.replace('{{name}}', first!.name));
  await userEvent.click(all);
  await waitFor(() => expect(named().length).toBeGreaterThan(0), LONG);
}, LIMIT);

it('a failed read keeps the wall, says so, and a press reads again', async () => {
  const { breaks } = await open();
  const first = wall();
  breaks(true);
  await readAgain();
  expect(await screen.findByText(strings.listOld, { exact: false }, LONG)).toBeInTheDocument();
  expect(wall()).toBe(first);
  expect(screen.queryByText(strings.needsComputer)).toBeNull();
  breaks(false);
  await userEvent.click(screen.getByRole('button', { name: strings.again }));
  await waitFor(() => expect(screen.queryByText(strings.listOld, { exact: false })).toBeNull(), LONG);
  expect(wall()).toBe(first);
}, LIMIT);
