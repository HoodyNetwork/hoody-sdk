// Vitest: a domain's DNS and Orders name their card as its other tabs do: the title on the card's shade, its sign before it.
import { afterEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

it.each([['dns', strings['dns.title']], ['orders', strings['orders.title']]])('the card of %s has the title shade and a sign', async (tab, title) => {
  await renderPage(page, { path: `/domains/ada.dev?tab=${tab}` });
  const head = await screen.findByRole('heading', { name: title });
  // The place the shade is drawn for (kit/pro/pro.css): the first section of the marked card.
  expect(head.closest('[data-own-title="first"] > :first-child > section:first-of-type > header')).toBeTruthy();
  expect(head.querySelector('svg')).toBeTruthy();
});
