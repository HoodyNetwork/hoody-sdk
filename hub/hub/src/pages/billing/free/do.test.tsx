// Vitest: "What you can do with Hoody" on Plans: four equal cards for who has no server, right after the plans; they explain and lead
// nowhere. Nothing of it for who has a server.
import { expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import page from '../../plans/page';
import words from './do.strings.en.json';

const WAIT = { timeout: 15_000 };
const PATH = '/plans';

it('no server: one heading, four cards, no link and no button in them', async () => {
  renderPage(page, { path: PATH, state: 'buyer' });
  const block = await screen.findByRole('region', { name: words.title }, WAIT);
  const cards = within(block).getAllByRole('heading', { level: 2 }).slice(1);
  expect(cards.map((h) => h.textContent)).toEqual([words.bots, words.computers, words.web, words.ai]);
  expect(within(block).queryAllByRole('link')).toEqual([]);
  expect(within(block).queryAllByRole('button')).toEqual([]);
  for (const text of [words['bots.text'], words['computers.text'], words['web.text'], words['ai.text']]) expect(within(block).getByText(text)).toBeDefined();
}, 40_000);

it('with a server: none of it', async () => {
  renderPage(page, { path: PATH, state: 'many' });
  await screen.findByRole('heading', { name: 'Included with every server' }, WAIT);
  expect(screen.queryByRole('region', { name: words.title })).toBeNull();
}, 40_000);
