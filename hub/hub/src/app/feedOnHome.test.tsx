// Home draws the rows the Feed's manifest contributes: quietly under Needs you (QuietRows), and not as a framed card too.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { renderPage, screen } from './testing';
import { ContributionsProvider, contributionsOf } from '../shell/contributions';
import { QuietRows, toContributions } from '../pages/home/parts/contributions';
import { dropDecks } from '../pages/feed/data';
import { resetFixtureServer } from '../pages/feed/fixtures';
import feed from '../pages/feed/page';

const Rows = () => <ContributionsProvider pages={[feed]}><h1>Home</h1><QuietRows /></ContributionsProvider>;

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

it('Home shows the row of a started Feed', async () => {
  await renderPage({ ...feed, load: () => Promise.resolve({ default: Rows }) }, { state: 'running', path: '/feed' });
  expect(await screen.findByText('Candle shop: January is empty. Shall we start with refills?', undefined, { timeout: 5000 })).toBeVisible();
});

it("the rows are not one of Home's framed cards as well", () => {
  expect(contributionsOf([feed]).widgets).toHaveLength(1);
  expect(toContributions(contributionsOf([feed]).widgets)).toEqual([]);
});
