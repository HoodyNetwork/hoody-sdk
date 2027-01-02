// Vitest: while somebody waits for the free server, the Free card asks for a star (WaitStar.tsx): only on the list, for who pays
// for no server, until it was followed once. In every other state it is not there, also not while all are in use.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, freeTierRoute, reply, setupFixtures, type FixtureRule } from '@core';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import page from '../../plans/page';
// eslint-disable-next-line hub/page-boundaries -- the line is the first page's (links.ts loadStar): its words and its one read
import star from '../../home/parts/star.strings.en.json';
// eslint-disable-next-line hub/page-boundaries -- as above
import { SDK_REPO, socialStatsRoute, starsRead } from '../../home/stars';
import words from './strings.en.json';

const WAIT = { timeout: 15_000 };
const SLOW = 40_000;
const { open } = window;
beforeEach(() => {
  starsRead.now = null;
  starsRead.stars = null;
  // Set, not spied on: only an assignment reaches the simulated browser's own window, through which its links open.
  window.open = () => null;
});
afterEach(() => { window.open = open; });

type Kind = Parameters<typeof setupFixtures>[0];
type Opts = NonNullable<Parameters<typeof setupFixtures>[1]>;
const counted = reply(socialStatsRoute, answers.ok({ data: { github: 1000 } }));
/** Plans of an account in this state of its free server; `state` is the sample behind it. */
const plans = (kind: Kind, o: { stars?: FixtureRule; state?: string; more?: Opts } = {}) => renderPage(page, {
  path: '/plans', state: o.state ?? 'eligible',
  rules: [...setupFixtures(kind, { full: true, ...o.more }).filter((r) => r.route === (freeTierRoute as unknown)), o.stars ?? counted],
});
const card = (title: string) => screen.findByRole('region', { name: title }, WAIT);
const line = () => screen.queryByText(star.wait);

it('on the list: one line and the button with the number, in the card', async () => {
  await plans('waiting');
  const inCard = within(await card(words['list.title']));
  expect(await inCard.findByText(star.wait, undefined, WAIT)).toBeInTheDocument();
  const link = await inCard.findByRole('link', { name: star.named_other.replace('{{n}}', '1,000') }, WAIT);
  expect(link.getAttribute('href')).toBe(SDK_REPO);
  expect(link.getAttribute('target')).toBe('_blank');
  // The page's one highlighted button.
  expect([...document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]')]).toEqual([link]);
}, SLOW);

it('without a number the button shows its words alone', async () => {
  await plans('waiting', { stars: reply(socialStatsRoute, answers.refused(500, 'SERVER_ERROR')) });
  expect((await screen.findByRole('link', { name: star.name }, WAIT)).textContent).toBe(star.go);
}, SLOW);

it('followed: the line goes, and the focus moves to the title of the page', async () => {
  await plans('waiting');
  await userEvent.click(await screen.findByRole('link', { name: new RegExp(`^${star.name}`) }, WAIT));
  await waitFor(() => expect(line()).toBeNull(), WAIT);
  expect(document.activeElement?.tagName).toBe('H1');
  expect(await card(words['list.title'])).toBeInTheDocument();
}, SLOW);

it.each([['capacity', {}, words['capacity.title']], ['held',{ claim: true }, words['ready.title']], ['invite', {}, words['invite.title']], ['review', {}, words['review.title']]] as [Kind, Opts, string][])('%s %o: none', async (kind, more, title) => {
  const r = await plans(kind, { more });
  await card(title);
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
  expect(line()).toBeNull();
}, SLOW);

it('none for who pays for a server while on the list', async () => {
  const r = await plans('waiting', { state: 'many' });
  await card(words['list.title']);
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
  expect(line()).toBeNull();
}, SLOW);
