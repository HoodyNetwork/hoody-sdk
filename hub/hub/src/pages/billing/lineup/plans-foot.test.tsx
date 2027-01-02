// Vitest: the last line under the plans (PlansFoot.tsx): the facts with their tips, the SDK's repository with its stars, the kind of price.
import { beforeEach, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, setupFixtures, type FixtureRule } from '@core';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import page from '../../plans/page';
// eslint-disable-next-line hub/page-boundaries -- the link is the first page's (links.ts loadStarLink): its one read
import { SDK_REPO, socialStatsRoute, starsRead } from '../../home/stars';
import words from './PlansFoot.strings.en.json';
import lineup from './strings.en.json';

const WAIT = { timeout: 15_000 };
const SLOW = 40_000;
beforeEach(() => {
  starsRead.now = null;
  starsRead.stars = null;
});

const counted = (n: number) => reply(socialStatsRoute, answers.ok({ data: { github: n } }));
const plans = (stars: FixtureRule, rules: FixtureRule[] = [], state?: string) => renderPage(page, { path: '/plans', ...(state ? { state } : {}), rules: [...rules, stars] });
/** The line itself: the list of facts and what stands at its end. */
const foot = async () => within((await screen.findByText(words.http, undefined, WAIT)).closest('ul')!.parentElement!);

it.each([['with a server', undefined, []], ['without a server', 'eligible', setupFixtures('waiting', { full: true })]] as [string, string | undefined, FixtureRule[]][])('%s: seven facts, the stars and the kind of price', async (_name, state, rules) => {
  await plans(counted(1000), rules, state);
  const line = await foot();
  for (const id of ['sites', 'http', 'api', 'agents', 'root', 'folders', 'pay'] as const) expect(line.getByText(words[id])).toBeInTheDocument();
  const link = await line.findByRole('link', { name: /1,000 stars/ }, WAIT);
  expect(link.getAttribute('href')).toBe(SDK_REPO);
  expect(line.getByText(lineup.vat)).toBeInTheDocument();
}, SLOW);

it('one star is one star', async () => {
  await plans(counted(1));
  expect(await (await foot()).findByRole('link', { name: /1 star$/ }, WAIT)).toBeInTheDocument();
}, SLOW);

it('without a number the link shows the name alone', async () => {
  const r = await plans(reply(socialStatsRoute, answers.refused(500, 'SERVER_ERROR')));
  const line = await foot();
  const link = await line.findByRole('link', { name: /^GitHub/ }, WAIT);
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
  expect(link.textContent).toMatch(/^GitHub$/);
}, SLOW);

it('a fact says what is meant and leads to the docs', async () => {
  await plans(counted(1000));
  await userEvent.click((await foot()).getByRole('button', { name: new RegExp(words.http) }));
  expect(await screen.findByText(words['http.tip'], undefined, WAIT)).toBeInTheDocument();
  expect((await screen.findByRole('link', { name: new RegExp(words.docs) }, WAIT)).getAttribute('href')).toMatch(/^https:\/\/docs\.hoody\.com\//);
}, SLOW);
