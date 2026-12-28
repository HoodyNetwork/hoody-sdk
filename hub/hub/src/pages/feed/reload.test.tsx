// A reload with answers the agent has not confirmed: the page sends them again, whichever Feed is shown first.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { renderPage, userEvent } from '@app/testing';
import { fixtureWorld } from '@core';
import { cryptIdleForTests } from '@core/cryptStore';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { waiting } from './keep';
import page from './page';
import { onScreen } from './testRig';

/** The Feeds of the sample's computers whose answers wait in the storage. */
const left = (): number => fixtureWorld.computers.flatMap((c) => waiting(c.id)).length;
const reload = (): void => dropDecks(); // the tab's memory is gone, its storage is not

beforeEach(() => {
  reload();
  resetFixtureServer();
});
afterEach(async () => {
  reload();
  resetFixtureServer();
  await cryptIdleForTests();
});

it('they go out although their Feed is not shown, and then nothing waits any more', async () => {
  // Every answer is lost on its way back.
  const first = await renderPage(page, { state: 'waiting', path: '/feed' });
  await expect.poll(onScreen, { timeout: 5000 }).not.toBeNull();
  // A card that has just come up takes no press for a moment.
  await new Promise((done) => { setTimeout(done, 400); });
  await userEvent.click(onScreen()!.querySelector('[data-feed-answers] button')!);
  await expect.poll(left, { timeout: 5000 }).toBe(1);
  await cryptIdleForTests();
  first.unmount();
  reload();
  expect(left()).toBe(1);

  // The connection is well again, and the page that comes shows no card of that Feed.
  await renderPage(page, { state: 'two', path: '/feed?begin=1' });
  await expect.poll(() => engineOf('two')?.feeds.length ?? 0, { timeout: 5000 }).toBe(2);
  expect(onScreen()).toBeNull();
  await expect.poll(left, { timeout: 10_000 }).toBe(0);
});
