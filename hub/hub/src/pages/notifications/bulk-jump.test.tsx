// Mark read for several notices stops at the first one that did not go through and opens it, so its answer is read where it
// stands. A person who opened another notice while the requests ran keeps that one: the line above the list names the failed one.
import { answers, bootFixtureCore, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, expect, it } from 'vitest';
import kitStrings from '@kit/strings.en.json';
import { routes } from './data';
import { resetFixtureServer } from './fixtures';
import { inboxTestkit } from './inbox.testkit';
import page from './page';
import strings from './strings.en.json';

const { firstRowIds, pickRows, bulkReadButton } = inboxTestkit(kitStrings);
const T = { timeout: 8000 };

const marks: string[] = [];
/** Each mark is refused, the bulk run's first one after a while. */
const refused = reply(routes.markRead, (req) => {
  marks.push(req.path);
  return { ...answers.refused(409, 'ACK_FAILED'), ...(marks.length === 1 ? { delayMs: 1200 } : {}) };
});

beforeEach(() => {
  bootFixtureCore();
  resetFixtureServer();
  marks.length = 0;
});

async function pressForTwo() {
  const r = await renderPage(page, { state: 'many', path: '/notifications', rules: [refused] });
  const ids = await firstRowIds(3);
  await pickRows(ids.slice(0, 2));
  await userEvent.click(await bulkReadButton());
  await waitFor(() => expect(marks).toHaveLength(1), T);
  return { r, first: ids[0] as string, other: ids[2] as string };
}
const openId = (r: Awaited<ReturnType<typeof renderPage>>) => (r.router.state.location.search as Record<string, string | undefined>).sel;
const named = () => screen.queryAllByText(new RegExp(strings.failedNamed.split('{{title}}')[0]!.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

it('a notice opened while the marks run stays open; the one that failed is named above the list', async () => {
  const { r, other } = await pressForTwo();
  await act(async () => { await r.router.navigate({ to: '/notifications', search: { sel: other } } as never); });
  await waitFor(() => expect(openId(r)).toBe(other), T);
  await act(async () => void (await new Promise((z) => setTimeout(z, 1800))));
  expect(openId(r)).toBe(other);
  expect(named().length).toBeGreaterThan(0);
}, 40_000);

it('control: with nothing opened meanwhile the one that failed is opened', async () => {
  const { r, first } = await pressForTwo();
  await waitFor(() => expect(openId(r)).toBe(first), T);
}, 40_000);
